import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { paymentsApi } from '../services/api.ts';
import type {
  CreatePaymentOrderResponse,
  PaymentMethod,
  PaymentReceiptRecord,
  VerifyBillResponse,
} from '../types/index.ts';
import { COMMON_PROVIDERS_BY_STATE, formatInr } from '../utils/indianStates.ts';
import { downloadDigitalReceipt, formatPaymentMethodLabel, PAYMENT_METHOD_LABELS } from '../utils/paymentReceipt.ts';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (resp: { error?: { description?: string } }) => void) => void;
    };
  }
}

export interface BillPaymentDraft {
  billId?: string | null;
  providerName: string;
  consumerNumber: string;
  billingMonth: string;
  dueDate?: string | null;
  amountInr: number;
  state?: string;
  existingReceiptId?: string | null;
}

interface BillPaymentModalProps {
  open: boolean;
  onClose: () => void;
  initialBill: BillPaymentDraft | null;
  onPaymentUpdated?: () => void;
}

type ModalStep = 'verify' | 'method' | 'receipt';

const METHOD_OPTIONS: Array<{
  id: PaymentMethod;
  title: string;
  titleHi: string;
  subtitle: string;
  subtitleHi: string;
  kind: 'upi' | 'qr' | 'card';
}> = [
  {
    id: 'gpay',
    title: 'Google Pay',
    titleHi: 'गूगल पे',
    subtitle: 'Pay via GPay UPI app or intent',
    subtitleHi: 'गूगल पे यूपीआई ऐप से भुगतान करें',
    kind: 'upi',
  },
  {
    id: 'phonepe',
    title: 'PhonePe',
    titleHi: 'फ़ोनपे',
    subtitle: 'Pay via PhonePe UPI app',
    subtitleHi: 'फ़ोनपे यूपीआई ऐप से भुगतान करें',
    kind: 'upi',
  },
  {
    id: 'upi_app',
    title: 'Other UPI Apps',
    titleHi: 'अन्य यूपीआई ऐप',
    subtitle: 'BHIM, Paytm, Cred, Amazon Pay',
    subtitleHi: 'भीम, पेटीएम, क्रेड, अमेज़न पे',
    kind: 'upi',
  },
  {
    id: 'upi_qr',
    title: 'UPI QR Code',
    titleHi: 'यूपीआई क्यूआर कोड',
    subtitle: 'Scan gateway-issued QR with any UPI app',
    subtitleHi: 'किसी भी यूपीआई ऐप से सत्यापित क्यूआर कोड स्कैन करें',
    kind: 'qr',
  },
  {
    id: 'netbanking_card',
    title: 'Cards / NetBanking',
    titleHi: 'कार्ड / नेटबैंकिंग',
    subtitle: 'Debit, Credit Card or NetBanking',
    subtitleHi: 'डेबिट, क्रेडिट कार्ड या नेटबैंकिंग',
    kind: 'card',
  },
];

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-razorpay-checkout="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpayCheckout = 'true';
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const inputCls =
  'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600';

export default function BillPaymentModal({
  open,
  onClose,
  initialBill,
  onPaymentUpdated,
}: BillPaymentModalProps) {
  const { user } = useAuth();
  const { language, t } = useLanguage();

  const [step, setStep] = useState<ModalStep>('verify');
  const [providerName, setProviderName] = useState('');
  const [consumerNumber, setConsumerNumber] = useState('');
  const [billingMonth, setBillingMonth] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [amountInr, setAmountInr] = useState('');
  const [stateName, setStateName] = useState('');

  const [verificationRes, setVerificationRes] = useState<VerifyBillResponse | null>(null);
  const [preferredMethod, setPreferredMethod] = useState<PaymentMethod>('upi_qr');
  const [orderResponse, setOrderResponse] = useState<CreatePaymentOrderResponse | null>(null);
  const [verifiedReceipt, setVerifiedReceipt] = useState<PaymentReceiptRecord | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !initialBill) return;
    setError(null);
    setInfoNote(null);
    setVerificationRes(null);
    setOrderResponse(null);
    setVerifiedReceipt(null);
    setIdempotencyKey(
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `bs-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    );

    setProviderName(initialBill.providerName || '');
    setConsumerNumber(initialBill.consumerNumber || '');
    setBillingMonth(initialBill.billingMonth || new Date().toISOString().slice(0, 7));
    setDueDate(initialBill.dueDate || '');
    setAmountInr(initialBill.amountInr > 0 ? String(Math.round(initialBill.amountInr)) : '');
    setStateName(initialBill.state || user?.profile?.state || '');
    setStep('verify');

    if (initialBill.existingReceiptId) {
      setBusy(true);
      paymentsApi
        .getReceipt(initialBill.existingReceiptId)
        .then((res) => {
          setVerifiedReceipt(res.receipt);
          setStep('receipt');
        })
        .catch(() => undefined)
        .finally(() => setBusy(false));
    }
  }, [open, initialBill, user?.profile?.state]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || !initialBill) return null;

  const suggestedProviders = stateName ? COMMON_PROVIDERS_BY_STATE[stateName] || [] : [];
  const parsedAmount = Number(amountInr) || 0;

  const handleVerifyBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoNote(null);

    if (providerName.trim().length < 2) {
      setError(t('Please enter your electricity provider name (e.g., BESCOM, MSEDCL).', 'कृपया अपनी बिजली कंपनी का नाम दर्ज करें (जैसे बेस्कॉम, महावितरण)।'));
      return;
    }
    if (consumerNumber.trim().length < 3) {
      setError(t('Please enter your valid consumer / account / CA number before proceeding.', 'आगे बढ़ने से पहले कृपया अपना मान्य कंज्यूमर / खाता / सीए नंबर दर्ज करें।'));
      return;
    }
    if (parsedAmount <= 0) {
      setError(t('Please enter a positive payable bill amount in INR.', 'कृपया रुपये में मान्य देय बिल राशि दर्ज करें।'));
      return;
    }

    setBusy(true);
    try {
      const res = await paymentsApi.verifyBill({
        billId: initialBill.billId || undefined,
        providerName: providerName.trim(),
        consumerNumber: consumerNumber.trim(),
        billingMonth,
        dueDate: dueDate || '',
        amountInr: parsedAmount,
        state: stateName,
        saveCorrections: true,
      });

      setVerificationRes(res);
      if (res.verification.verified && res.verification.verifiedPayableInr) {
        setAmountInr(String(res.verification.verifiedPayableInr));
      }
      if (res.verification.verifiedDueDate) {
        setDueDate(res.verification.verifiedDueDate);
      }

      if (res.alreadyPaid && res.existingReceiptId) {
        const receiptData = await paymentsApi.getReceipt(res.existingReceiptId);
        setVerifiedReceipt(receiptData.receipt);
        setStep('receipt');
        onPaymentUpdated?.();
        return;
      }

      setStep('method');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Unable to verify bill details.', 'बिल विवरण सत्यापित नहीं हो सका।'));
    } finally {
      setBusy(false);
    }
  };

  const handleInitiateOrder = async () => {
    setError(null);
    setInfoNote(null);
    setBusy(true);

    try {
      const verificationSource = verificationRes?.verification.verified ? 'biller_api' : 'unverified_manual';
      const verifiedPayableInr = verificationRes?.verification.verifiedPayableInr ?? null;

      const res = await paymentsApi.createOrder({
        billId: initialBill.billId || undefined,
        providerName: providerName.trim(),
        consumerNumber: consumerNumber.trim(),
        billingMonth,
        dueDate: dueDate || '',
        amountInr: parsedAmount,
        state: stateName,
        preferredMethod,
        verificationSource,
        verifiedPayableInr,
        idempotencyKey,
      });

      setOrderResponse(res);
      onPaymentUpdated?.();

      if (!res.gatewayConfigured) {
        setInfoNote(
          t(
            'Payment order created in Pending status, but server payment gateway credentials are not yet configured. Use the official provider portal below or configure Razorpay sandbox keys.',
            'भुगतान ऑर्डर लंबित स्थिति में बन गया है, लेकिन सर्वर पर पेमेंट गेटवे कुंजी अभी सेट नहीं है। नीचे दिए आधिकारिक पोर्टल का उपयोग करें।'
          )
        );
        return;
      }

      if (preferredMethod === 'upi_qr' && res.qrCode?.imageUrl) {
        setInfoNote(
          t(
            'Scan the verified gateway QR code below using Google Pay, PhonePe, Paytm, or any UPI app, then click Check Payment Status.',
            'नीचे दिए गए सत्यापित क्यूआर कोड को गूगल पे, फ़ोनपे, पेटीएम या किसी भी यूपीआई ऐप से स्कैन करें, फिर भुगतान स्थिति जांचें पर क्लिक करें।'
          )
        );
        return;
      }

      if (!res.checkoutConfig?.keyId || !res.checkoutConfig?.razorpayOrderId) {
        setError(t('Gateway order configuration was incomplete. Please try again.', 'गेटवे ऑर्डर विन्यास अधूरा था। कृपया पुनः प्रयास करें।'));
        return;
      }

      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        setError(t('Could not load Razorpay Checkout script. Please check your network or try UPI QR.', 'चेकआउट स्क्रिप्ट लोड नहीं हो सकी। कृपया अपना नेटवर्क जांचें या यूपीआई क्यूआर आज़माएं।'));
        return;
      }

      const rzp = new window.Razorpay({
        key: res.checkoutConfig.keyId,
        amount: res.checkoutConfig.amountPaise,
        currency: 'INR',
        name: 'BijliSense AI',
        description: `${providerName.trim()} Bill (${billingMonth}) · ${consumerNumber.trim()}`,
        order_id: res.checkoutConfig.razorpayOrderId,
        prefill: {
          name: user?.fullName || '',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        notes: {
          bijlisenseOrderId: res.order.id,
          consumerNumber: consumerNumber.trim(),
          billingMonth,
        },
        theme: { color: '#0B1F3A' },
        handler: async (gatewayResp: {
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
        }) => {
          setBusy(true);
          setError(null);
          try {
            const verified = await paymentsApi.verifyPayment({
              orderId: res.order.id,
              razorpayOrderId: gatewayResp.razorpay_order_id || '',
              razorpayPaymentId: gatewayResp.razorpay_payment_id || '',
              razorpaySignature: gatewayResp.razorpay_signature || '',
            });

            setOrderResponse((prev) => (prev ? { ...prev, order: verified.order } : prev));
            if (verified.verified && verified.receipt) {
              setVerifiedReceipt(verified.receipt);
              setStep('receipt');
              onPaymentUpdated?.();
            } else {
              setInfoNote(
                verified.message || t('Payment is Processing at gateway. Click Sync Status in a moment.', 'गेटवे पर भुगतान प्रक्रिया में है। कुछ क्षण बाद स्थिति जांचें।')
              );
              onPaymentUpdated?.();
            }
          } catch (verifyErr) {
            setError(
              verifyErr instanceof Error
                ? verifyErr.message
                : t('Gateway verification failed. Payment was not marked Paid.', 'गेटवे सत्यापन विफल रहा। भुगतान को पूर्ण नहीं माना गया है।')
            );
            onPaymentUpdated?.();
          } finally {
            setBusy(false);
          }
        },
        modal: {
          ondismiss: () => {
            setInfoNote(
              t(
                'Checkout closed before confirmation. If money was debited, click Sync Payment Status below.',
                'पुष्टि से पहले चेकआउट बंद हो गया। यदि राशि कट गई है, तो नीचे भुगतान स्थिति जांचें पर क्लिक करें।'
              )
            );
          },
        },
      });

      rzp.on('payment.failed', (failResp) => {
        setError(failResp?.error?.description || t('Payment failed at gateway. You can retry securely.', 'गेटवे पर भुगतान विफल रहा। आप सुरक्षित रूप से पुनः प्रयास कर सकते हैं।'));
        setIdempotencyKey(crypto.randomUUID());
        onPaymentUpdated?.();
      });

      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Unable to initiate payment order.', 'भुगतान ऑर्डर शुरू नहीं हो सका।'));
    } finally {
      setBusy(false);
    }
  };

  const handleSyncOrderStatus = async () => {
    if (!orderResponse?.order?.id) return;
    setBusy(true);
    setError(null);
    try {
      const synced = await paymentsApi.syncOrderStatus(orderResponse.order.id);
      setOrderResponse((prev) => (prev ? { ...prev, order: synced.order } : prev));
      if (synced.order.status === 'Paid' && synced.receipt) {
        setVerifiedReceipt(synced.receipt);
        setStep('receipt');
      } else if (synced.order.status === 'Failed') {
        setError(synced.order.failureReason || t('Gateway reported payment failure. You can create a fresh attempt.', 'गेटवे ने भुगतान विफल बताया। आप नया प्रयास कर सकते हैं।'));
        setIdempotencyKey(
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `bs-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
        );
      } else {
        setInfoNote(synced.message || t(`Current gateway status: ${synced.order.status}.`, `वर्तमान गेटवे स्थिति: ${synced.order.status}।`));
      }
      onPaymentUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not sync payment status.', 'भुगतान स्थिति अपडेट नहीं हो सकी।'));
    } finally {
      setBusy(false);
    }
  };

  const portalUrl =
    verificationRes?.verification.billerInfo.officialPortalUrl ||
    orderResponse?.billerInfo.officialPortalUrl ||
    'https://www.bharatbillpay.com/';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bill-payment-modal-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#0B1F3A] dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 id="bill-payment-modal-title" className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {t('Electricity Bill Payment', 'बिजली बिल भुगतान')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {step === 'verify'
                  ? t('Step 1 of 3 · Review & Verify Bill Details', 'चरण 1/3 · बिल विवरण जांचें व सत्यापित करें')
                  : step === 'method'
                    ? t('Step 2 of 3 · Choose Authorized Payment Method', 'चरण 2/3 · भुगतान का माध्यम चुनें')
                    : t('Step 3 of 3 · Verified Digital Receipt', 'चरण 3/3 · सत्यापित डिजिटल रसीद')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-5 max-h-[82dvh] overflow-y-auto overscroll-contain">
          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-red-900 dark:text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {infoNote && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{infoNote}</span>
            </div>
          )}

          {/* STEP 1: REVIEW & VERIFY BILL */}
          {step === 'verify' && (
            <form onSubmit={handleVerifyBill} className="space-y-4">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs text-slate-600 dark:text-slate-300">
                {t(
                  'Review and correct your electricity provider, consumer number, and bill amount. AI-extracted values are never treated as officially verified unless confirmed by an authorized BBPS biller feed.',
                  'अपनी बिजली कंपनी, कंज्यूमर नंबर और बिल राशि जांचें व सुधारें। बिना अधिकृत भारत बिल पे बिलर सत्यापन के एआई द्वारा निकाली गई राशि को आधिकारिक नहीं माना जाता।'
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('Electricity Provider / DISCOM', 'बिजली कंपनी / वितरण कंपनी')}
                  </label>
                  <input
                    type="text"
                    required
                    list="pay-provider-list"
                    value={providerName}
                    onChange={(e) => setProviderName(e.target.value)}
                    placeholder={t('e.g., BESCOM, MSEDCL, TPDDL', 'जैसे: बेस्कॉम, महावितरण, टाटा पावर')}
                    className={inputCls}
                  />
                  <datalist id="pay-provider-list">
                    {suggestedProviders.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('Consumer / Account / CA Number', 'कंज्यूमर / खाता / सीए नंबर')}
                  </label>
                  <input
                    type="text"
                    required
                    value={consumerNumber}
                    onChange={(e) => setConsumerNumber(e.target.value)}
                    placeholder={t('Enter consumer or CA number', 'कंज्यूमर या सीए नंबर दर्ज करें')}
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('Billing Month', 'बिल माह')}
                  </label>
                  <input
                    type="month"
                    required
                    value={billingMonth}
                    onChange={(e) => setBillingMonth(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('Due Date (Optional)', 'अंतिम तिथि (वैकल्पिक)')}
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('Payable Bill Amount (₹ INR)', 'देय बिल राशि (₹ रुपये)')}
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={500000}
                    value={amountInr}
                    onChange={(e) => setAmountInr(e.target.value)}
                    className={`${inputCls} font-mono text-base font-semibold tabular-nums`}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t('Cancel', 'रद्द करें')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {busy
                      ? t('Checking Biller...', 'बिलर जांचा जा रहा है...')
                      : t('Verify & Continue', 'सत्यापित करें और आगे बढ़ें')}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* STEP 2: PAYMENT METHODS & AUTHORIZED CHECKOUT */}
          {step === 'method' && verificationRes && (
            <div className="space-y-5">
              {/* Verification Notice */}
              {verificationRes.verification.verified ? (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3.5 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="font-semibold">
                      {t('Officially Verified via BBPS Biller Feed', 'भारत बिल पे द्वारा आधिकारिक रूप से सत्यापित')}
                    </p>
                    <p className="mt-0.5">{verificationRes.verification.message}</p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3.5 space-y-2 text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        {t('Official Biller Verification Unavailable', 'आधिकारिक बिलर सत्यापन उपलब्ध नहीं है')}
                      </p>
                      <p className="mt-0.5">{verificationRes.verification.message}</p>
                    </div>
                  </div>
                  <div className="pl-6">
                    <a
                      href={portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F3A] dark:text-teal-300 underline hover:no-underline"
                    >
                      <span>
                        {t(
                          `Pay or verify directly on ${verificationRes.verification.billerInfo.name} Portal`,
                          `${verificationRes.verification.billerInfo.name} के आधिकारिक पोर्टल पर जांचें या भुगतान करें`
                        )}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              )}

              {/* Order Summary Box */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">{t('Provider', 'बिजली कंपनी')}</span>
                  <p className="font-semibold text-slate-900 dark:text-white mt-0.5 truncate">{providerName}</p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">{t('Consumer No.', 'कंज्यूमर नं.')}</span>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 truncate">{consumerNumber}</p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">{t('Billing Month', 'बिल माह')}</span>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">{billingMonth}</p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">{t('Payable Amount', 'देय राशि')}</span>
                  <p className="font-mono text-base font-bold text-[#0B1F3A] dark:text-teal-400 tabular-nums">
                    {formatInr(parsedAmount)}
                  </p>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('Select Payment Method', 'भुगतान का तरीका चुनें')}
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {t('Gateway:', 'गेटवे:')} {verificationRes.gateway.providerName} ({verificationRes.gateway.mode})
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {METHOD_OPTIONS.map((m) => {
                    const active = preferredMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setPreferredMethod(m.id);
                          setOrderResponse(null);
                          setIdempotencyKey(crypto.randomUUID());
                        }}
                        className={`text-left rounded-xl border p-3 flex items-start gap-3 transition-colors ${
                          active
                            ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 ring-1 ring-teal-600'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                          {m.kind === 'qr' ? (
                            <QrCode className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                          ) : m.kind === 'card' ? (
                            <CreditCard className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                          ) : (
                            <Smartphone className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">{t(m.title, m.titleHi)}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{t(m.subtitle, m.subtitleHi)}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Gateway QR Display (Only if issued by Razorpay) */}
              {orderResponse?.gatewayConfigured && orderResponse.qrCode?.imageUrl && (
                <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/40 dark:bg-teal-950/30 p-5 text-center space-y-3">
                  <p className="text-xs font-semibold text-teal-900 dark:text-teal-200">
                    {t(
                      `Scan Authorized UPI QR Code · Payable ${formatInr(orderResponse.order.amountInr)}`,
                      `सत्यापित यूपीआई क्यूआर कोड स्कैन करें · देय राशि ${formatInr(orderResponse.order.amountInr)}`
                    )}
                  </p>
                  <div className="inline-block bg-white p-3 rounded-xl border border-slate-200">
                    <img
                      src={orderResponse.qrCode.imageUrl}
                      alt={`UPI Payment QR for ${formatInr(orderResponse.order.amountInr)}`}
                      className="w-48 h-48 object-contain mx-auto"
                    />
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                    {t('Order Ref:', 'ऑर्डर रेफ:')} {orderResponse.order.id.slice(0, 14)}… · {t('Single-use QR', 'सिंगल-यूज़ क्यूआर')}
                    {orderResponse.qrCode.expiresAt
                      ? ` · ${t('Expires', 'समाप्ति')} ${new Date(orderResponse.qrCode.expiresAt).toLocaleTimeString(language === 'hi' ? 'hi-IN' : 'en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`
                      : ''}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSyncOrderStatus}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-lg disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                    <span>{t('Check / Verify Payment Status', 'भुगतान स्थिति जांचें / सत्यापित करें')}</span>
                  </button>
                </div>
              )}

              {/* Honest Unconfigured Gateway Panel */}
              {orderResponse && !orderResponse.gatewayConfigured && (
                <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 space-y-2.5 text-xs">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {t('Gateway Keys Required for Live / Sandbox Checkout', 'लाइव / सैंडबॉक्स चेकआउट के लिए गेटवे कुंजी आवश्यक')}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {t(
                      'Your bill order was safely saved as Pending. Configure Razorpay keys on the server or continue via the official portal below.',
                      'आपका बिल ऑर्डर सुरक्षित रूप से लंबित स्थिति में सहेजा गया है। आप नीचे दिए आधिकारिक पोर्टल से भुगतान कर सकते हैं।'
                    )}
                  </p>
                  <a
                    href={orderResponse.billerInfo.officialPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg"
                  >
                    <span>
                      {t(
                        `Continue on ${orderResponse.billerInfo.name} Official Portal`,
                        `${orderResponse.billerInfo.name} आधिकारिक पोर्टल पर जारी रखें`
                      )}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setStep('verify');
                    setOrderResponse(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{t('Edit Bill Details', 'बिल विवरण बदलें')}</span>
                </button>

                <div className="flex flex-wrap items-center gap-2.5">
                  {orderResponse?.gatewayConfigured && !orderResponse.qrCode?.imageUrl && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSyncOrderStatus}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                      <span>{t('Sync Payment Status', 'भुगतान स्थिति जांचें')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleInitiateOrder}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg disabled:opacity-60"
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {busy
                        ? t('Initializing...', 'शुरू किया जा रहा है...')
                        : t(
                            `Pay ${formatInr(parsedAmount)} via ${PAYMENT_METHOD_LABELS[preferredMethod]}`,
                            `${METHOD_OPTIONS.find((m) => m.id === preferredMethod)?.titleHi || 'यूपीआई'} से ${formatInr(parsedAmount)} भुगतान करें`
                          )}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: VERIFIED RECEIPT */}
          {step === 'receipt' && verifiedReceipt && (
            <div className="space-y-5">
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 flex items-start gap-3">
                <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-base font-bold text-emerald-950 dark:text-emerald-100">
                    {t('Electricity Bill Payment Confirmed', 'बिजली बिल भुगतान सफल')}
                  </h3>
                  <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                    {t(
                      'Server-verified transaction recorded. Your bill is marked Paid and protected against duplicate charges.',
                      'सत्यापित लेनदेन दर्ज हो गया है। आपका बिल भुगतान हो चुका है और डुप्लिकेट शुल्क से सुरक्षित है।'
                    )}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">{t('Amount Paid', 'भुगतान राशि')}</span>
                  <span className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatInr(verifiedReceipt.amount_inr)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{t('Receipt Number', 'रसीद संख्या')}</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {verifiedReceipt.receipt_number}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{t('Provider', 'बिजली कंपनी')}</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {verifiedReceipt.provider_name}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{t('Consumer Number', 'कंज्यूमर नंबर')}</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {verifiedReceipt.consumer_number}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{t('Billing Month', 'बिल माह')}</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {verifiedReceipt.billing_month}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{t('Gateway Transaction Ref', 'ट्रांज़ैक्शन रेफरेंस')}</span>
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                    {verifiedReceipt.provider_payment_id}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{t('Payment Method', 'भुगतान माध्यम')}</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {language === 'hi'
                      ? METHOD_OPTIONS.find((m) => m.id === verifiedReceipt.payment_method)?.titleHi || formatPaymentMethodLabel(verifiedReceipt.payment_method)
                      : formatPaymentMethodLabel(verifiedReceipt.payment_method)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{t('Paid At', 'भुगतान समय')}</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {new Date(verifiedReceipt.paid_at).toLocaleString(language === 'hi' ? 'hi-IN' : 'en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => downloadDigitalReceipt(verifiedReceipt)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-lg"
                >
                  <Download className="h-4 w-4" />
                  <span>{t('Download Digital Receipt', 'डिजिटल रसीद डाउनलोड करें')}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t('Done', 'पूर्ण')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
