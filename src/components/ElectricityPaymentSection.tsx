import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  History,
  Receipt,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { paymentsApi } from '../services/api.ts';
import type { PayableBillSummary, PaymentSummaryResponse } from '../types/index.ts';
import { formatInr } from '../utils/indianStates.ts';
import {
  downloadDigitalReceipt,
  formatPaymentMethodLabel,
  getPaymentStatusClasses,
  getPaymentStatusLabel,
} from '../utils/paymentReceipt.ts';
import BillPaymentModal, { type BillPaymentDraft } from './BillPaymentModal.tsx';

export default function ElectricityPaymentSection() {
  const { language, t } = useLanguage();
  const [summary, setSummary] = useState<PaymentSummaryResponse | null>(null);
  const [selectedBillId, setSelectedBillId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);
  const [modalDraft, setModalDraft] = useState<BillPaymentDraft | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const loadSummary = useCallback(async () => {
    try {
      const res = await paymentsApi.summary();
      setSummary(res);
      setSelectedBillId((prev) => {
        if (prev && res.bills.some((b) => b.id === prev)) return prev;
        return res.bills[0]?.id || '';
      });
    } catch {
      // ignore initial transient fetch issues
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const handleOpenBillPayment = (bill: PayableBillSummary) => {
    setModalDraft({
      billId: bill.id,
      providerName: bill.providerName,
      consumerNumber: bill.consumerNumber,
      billingMonth: bill.billingMonth,
      dueDate: bill.dueDate,
      amountInr: bill.billAmountInr,
      state: bill.state,
      existingReceiptId: bill.paymentStatus === 'Paid' ? bill.receiptId : null,
    });
    setModalOpen(true);
  };

  const handleSyncOrder = async (orderId: string) => {
    setSyncingOrderId(orderId);
    try {
      await paymentsApi.syncOrderStatus(orderId);
      await loadSummary();
    } catch {
      // handled cleanly via UI refresh
    } finally {
      setSyncingOrderId(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 animate-pulse space-y-3">
        <div className="h-5 w-48 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-24 bg-slate-100 dark:bg-slate-800/60 rounded-lg" />
      </div>
    );
  }

  if (!summary || summary.bills.length === 0) {
    return null;
  }

  const activeBill = summary.bills.find((b) => b.id === selectedBillId) || summary.bills[0];

  return (
    <>
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h2 className="font-display text-base sm:text-lg font-bold text-[#0B1F3A] dark:text-white">
                {t('Electricity Bill Payment', 'ऑनलाइन बिजली बिल भुगतान')}
              </h2>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {summary.gateway.configured
                  ? `${t('Razorpay', 'रेज़रपे')} ${summary.gateway.mode === 'live' ? t('Live', 'लाइव') : t('Sandbox', 'सैंडबॉक्स')}`
                  : t('Gateway Setup Pending', 'गेटवे सेटअप लंबित')}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t(
                'Review consumer details, pay via UPI (Google Pay, PhonePe, UPI QR) or Card/NetBanking, and download verified digital receipts.',
                'उपभोक्ता विवरण जांचें, यूपीआई (गूगल पे, फ़ोनपे, क्यूआर कोड) या कार्ड/नेटबैंकिंग से भुगतान करें और डिजिटल रसीद डाउनलोड करें।'
              )}
            </p>
          </div>

          {summary.bills.length > 1 && (
            <select
              aria-label="Select bill cycle to pay"
              value={activeBill.id}
              onChange={(e) => setSelectedBillId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              {summary.bills.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.billingMonth} · {formatInr(b.billAmountInr)} ({getPaymentStatusLabel(b.paymentStatus, language)})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Primary Bill Payment Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 flex-1 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400">{t('Electricity Provider', 'बिजली कंपनी')}</span>
              <p className="font-semibold text-slate-900 dark:text-white mt-0.5">{activeBill.providerName}</p>
            </div>

            <div>
              <span className="text-slate-500 dark:text-slate-400">{t('Consumer / Account No.', 'उपभोक्ता / खाता संख्या')}</span>
              <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                {activeBill.consumerNumber || t('Not entered', 'दर्ज नहीं')}
              </p>
            </div>

            <div>
              <span className="text-slate-500 dark:text-slate-400">{t('Billing Month', 'बिल माह')}</span>
              <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                {activeBill.billingMonth}
              </p>
            </div>

            <div>
              <span className="text-slate-500 dark:text-slate-400">{t('Bill Amount', 'बिल राशि')}</span>
              <p className="font-mono text-base font-bold text-[#0B1F3A] dark:text-white mt-0.5 tabular-nums">
                {formatInr(activeBill.billAmountInr)}
              </p>
            </div>

            <div>
              <span className="text-slate-500 dark:text-slate-400">{t('Due Date', 'अंतिम तिथि')}</span>
              <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                {activeBill.dueDate || t('Not set', 'सेट नहीं')}
              </p>
            </div>

            <div>
              <span className="text-slate-500 dark:text-slate-400">{t('Payment Status', 'भुगतान स्थिति')}</span>
              <div className="mt-1">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${getPaymentStatusClasses(
                    activeBill.paymentStatus
                  )}`}
                >
                  {activeBill.paymentStatus === 'Paid' && <CheckCircle2 className="h-3 w-3" />}
                  {getPaymentStatusLabel(activeBill.paymentStatus, language)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {activeBill.paymentStatus === 'Paid' && activeBill.receiptId ? (
              <button
                type="button"
                onClick={() => handleOpenBillPayment(activeBill)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-900 dark:text-emerald-100 bg-emerald-100 dark:bg-emerald-900/50 hover:bg-emerald-200 dark:hover:bg-emerald-900 rounded-lg border border-emerald-300 dark:border-emerald-700 transition-colors"
              >
                <Receipt className="h-4 w-4" />
                <span>{t('View Verified Receipt', 'सत्यापित रसीद देखें')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleOpenBillPayment(activeBill)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg shadow-xs transition-colors"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{t('Pay Electricity Bill', 'बिजली बिल भरें')}</span>
              </button>
            )}

            {activeBill.latestOrderId &&
              (activeBill.paymentStatus === 'Pending' || activeBill.paymentStatus === 'Processing') &&
              summary.gateway.configured && (
                <button
                  type="button"
                  disabled={syncingOrderId === activeBill.latestOrderId}
                  onClick={() => handleSyncOrder(activeBill.latestOrderId!)}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      syncingOrderId === activeBill.latestOrderId ? 'animate-spin' : ''
                    }`}
                  />
                  <span>{t('Sync Status', 'स्थिति जांचें')}</span>
                </button>
              )}

            <a
              href={activeBill.officialPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900"
              title={t('Open Official Electricity Provider Portal', 'आधिकारिक बिजली कंपनी पोर्टल खोलें')}
            >
              <span>{t('Official Portal', 'आधिकारिक पोर्टल')}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {/* Payment History & Receipts */}
        {(summary.receipts.length > 0 || summary.orders.length > 0) && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <History className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
              <span>{t('Recent Payment Activity & Verified Receipts', 'हाल के भुगतान व सत्यापित रसीदें')}</span>
            </div>

            {summary.receipts.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {summary.receipts.slice(0, 4).map((rcpt) => (
                  <div
                    key={rcpt.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {rcpt.provider_name} · {rcpt.billing_month}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {rcpt.receipt_number} · {formatPaymentMethodLabel(rcpt.payment_method, language)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatInr(rcpt.amount_inr)}
                      </span>
                      <button
                        type="button"
                        onClick={() => downloadDigitalReceipt(rcpt)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title={t('Download Digital Receipt', 'डिजिटल रसीद डाउनलोड करें')}
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{t('Receipt', 'रसीद')}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {summary.orders.slice(0, 4).map((ord) => (
                  <div
                    key={ord.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {ord.providerName} · {ord.billingMonth}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {t('Consumer', 'उपभोक्ता')} {ord.consumerNumber} · {formatPaymentMethodLabel(ord.preferredMethod, language)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatInr(ord.amountInr)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${getPaymentStatusClasses(
                          ord.status
                        )}`}
                      >
                        {getPaymentStatusLabel(ord.status, language)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <BillPaymentModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        initialBill={modalDraft}
        onPaymentUpdated={loadSummary}
      />
    </>
  );
}
