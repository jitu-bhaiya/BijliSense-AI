import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  DownloadCloud,
  ExternalLink,
  FileEdit,
  FileText,
  Info,
  KeyRound,
  Lightbulb,
  Loader2,
  Pencil,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  Zap,
} from 'lucide-react';
import BillScanner from '../components/BillScanner.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { billFetchApi } from '../services/api.ts';
import type {
  BillScanResult,
  FetchedBillAnalysisResponse,
  FetchedElectricityBill,
  OfficialBillerInfo,
} from '../types/index.ts';
import { COMMON_PROVIDERS_BY_STATE, INDIAN_STATES, formatInr } from '../utils/indianStates.ts';
import { translateState } from '../utils/i18nHelpers.ts';

type FieldErrors = {
  state?: string;
  providerName?: string;
  consumerNumber?: string;
  mobileNumber?: string;
  otp?: string;
  manualUnits?: string;
  manualAmount?: string;
  reviewUnits?: string;
  reviewAmount?: string;
};

type InputMethod = 'bbps' | 'upload' | 'manual';

function maskMobileClient(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  const last4 = digits.slice(-4) || '****';
  return `+91 ••••••${last4}`;
}

export default function FetchBillPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const reviewSectionRef = useRef<HTMLElement | null>(null);
  const uploadSectionRef = useRef<HTMLDivElement | null>(null);

  const defaultState =
    user?.profile?.state && (INDIAN_STATES as readonly string[]).includes(user.profile.state)
      ? user.profile.state
      : 'Karnataka';
  const defaultProviders = COMMON_PROVIDERS_BY_STATE[defaultState] || [];
  const defaultProvider =
    user?.profile?.electricityProvider && defaultProviders.includes(user.profile.electricityProvider)
      ? user.profile.electricityProvider
      : defaultProviders[0] || '';

  // Active input method tab (BBPS Fetch | Upload Bill OCR | Manual Entry)
  const [activeMethod, setActiveMethod] = useState<InputMethod>('bbps');

  // Step 1: Fetch Form State
  const [state, setState] = useState<string>(defaultState);
  const [providerOption, setProviderOption] = useState<string>(defaultProvider || '__other__');
  const [customProvider, setCustomProvider] = useState<string>(
    defaultProvider ? '' : user?.profile?.electricityProvider || ''
  );
  const [consumerNumber, setConsumerNumber] = useState<string>('');
  const [mobileNumber, setMobileNumber] = useState<string>(
    user?.phone ? user.phone.replace(/^\+91/, '').replace(/\D/g, '').slice(-10) : ''
  );

  // Live BBPS status & workflow state
  const [liveBbpsConfigured, setLiveBbpsConfigured] = useState<boolean | null>(null);
  const [fetching, setFetching] = useState<boolean>(false);
  const [loadingDemo, setLoadingDemo] = useState<boolean>(false);
  const [verifyingOtp, setVerifyingOtp] = useState<boolean>(false);
  const [analyzing, setAnalyzing] = useState<boolean>(false);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [ocrConfidenceNote, setOcrConfidenceNote] = useState<string | null>(null);

  // Provider OTP state (shown only when real provider requests OTP)
  const [otpChallenge, setOtpChallenge] = useState<{
    otpSessionId: string;
    maskedMobile: string;
    message: string;
    billerInfo: OfficialBillerInfo;
  } | null>(null);
  const [otpInput, setOtpInput] = useState<string>('');

  // Unconfigured BBPS fallback notice
  const [unconfiguredInfo, setUnconfiguredInfo] = useState<{
    billerInfo: OfficialBillerInfo;
    message: string;
  } | null>(null);

  // Manual Entry fallback fields
  const [manualMonth, setManualMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [manualBillNumber, setManualBillNumber] = useState<string>('');
  const [manualUnits, setManualUnits] = useState<string>('');
  const [manualAmount, setManualAmount] = useState<string>('');
  const [manualDueDate, setManualDueDate] = useState<string>('');

  // Step 2: Reviewed Bill (Before Analysis)
  const [reviewedBill, setReviewedBill] = useState<FetchedElectricityBill | null>(null);
  const [editingOcrBill, setEditingOcrBill] = useState<boolean>(false);
  const [missingUnitsInput, setMissingUnitsInput] = useState<string>('');
  const [missingAmountInput, setMissingAmountInput] = useState<string>('');
  const [explanationLanguage, setExplanationLanguage] = useState<'en' | 'hi'>(language);

  // Step 3: Gemini AI Analysis Result
  const [analysisResult, setAnalysisResult] = useState<FetchedBillAnalysisResponse | null>(null);

  useEffect(() => {
    setExplanationLanguage(language);
  }, [language]);

  useEffect(() => {
    let active = true;
    billFetchApi
      .status()
      .then((res) => {
        if (active) setLiveBbpsConfigured(res.liveBbpsConfigured);
      })
      .catch(() => {
        if (active) setLiveBbpsConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const stateProviders = useMemo(() => COMMON_PROVIDERS_BY_STATE[state] || [], [state]);

  const resolvedProviderName = useMemo(() => {
    if (providerOption === '__other__') return customProvider.trim();
    return providerOption.trim();
  }, [providerOption, customProvider]);

  const handleStateChange = (nextState: string, preferredProvider?: string | null) => {
    setState(nextState);
    const providers = COMMON_PROVIDERS_BY_STATE[nextState] || [];
    if (preferredProvider) {
      const matched = providers.find(
        (p) =>
          p.toLowerCase() === preferredProvider.toLowerCase() ||
          p.toLowerCase().includes(preferredProvider.toLowerCase()) ||
          preferredProvider.toLowerCase().includes(p.toLowerCase())
      );
      if (matched) {
        setProviderOption(matched);
        setCustomProvider('');
      } else {
        setProviderOption('__other__');
        setCustomProvider(preferredProvider);
      }
    } else if (providers.length > 0) {
      setProviderOption(providers[0]);
      setCustomProvider('');
    } else {
      setProviderOption('__other__');
    }
    setFieldErrors((prev) => ({ ...prev, state: undefined, providerName: undefined }));
  };

  const switchToUploadBill = () => {
    setActiveMethod('upload');
    setGlobalError(null);
    setTimeout(() => {
      uploadSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const scrollToReview = () => {
    setTimeout(() => {
      reviewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const validateFetchInputs = (): boolean => {
    const errors: FieldErrors = {};

    if (!state.trim()) {
      errors.state = t('Please select your state.', 'कृपया अपना राज्य चुनें।');
    }

    if (!resolvedProviderName || resolvedProviderName.length < 2) {
      errors.providerName = t(
        'Please select or enter your electricity provider.',
        'कृपया अपना बिजली प्रदाता चुनें या दर्ज करें।'
      );
    }

    const cleanConsumer = consumerNumber.trim();
    if (!cleanConsumer) {
      errors.consumerNumber = t(
        'Consumer / bill number is required.',
        'उपभोक्ता / बिल नंबर आवश्यक है।'
      );
    } else if (cleanConsumer.length < 5 || cleanConsumer.length > 35) {
      errors.consumerNumber = t(
        'Enter a valid consumer / bill number (5 to 35 characters).',
        'कृपया 5 से 35 अक्षरों का मान्य उपभोक्ता / बिल नंबर दर्ज करें।'
      );
    } else if (!/^[A-Za-z0-9/_-]+$/.test(cleanConsumer)) {
      errors.consumerNumber = t(
        'Use only letters, numbers, -, _, or / without spaces.',
        'केवल अक्षर, अंक, -, _, या / का उपयोग करें (बिना स्पेस के)।'
      );
    }

    const mobileDigits = mobileNumber.replace(/\D/g, '');
    const normalized10 =
      mobileDigits.length === 12 && mobileDigits.startsWith('91')
        ? mobileDigits.slice(2)
        : mobileDigits.length === 11 && mobileDigits.startsWith('0')
          ? mobileDigits.slice(1)
          : mobileDigits;

    if (!/^[6-9]\d{9}$/.test(normalized10)) {
      errors.mobileNumber = t(
        'Enter a valid 10-digit Indian mobile number starting with 6–9.',
        'कृपया 6–9 से शुरू होने वाला 10 अंकों का मान्य भारतीय मोबाइल नंबर दर्ज करें।'
      );
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleFetchBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalError(null);
    setInfoNotice(null);
    setOcrConfidenceNote(null);

    if (!validateFetchInputs()) return;

    setFetching(true);
    setOtpChallenge(null);
    setUnconfiguredInfo(null);
    setReviewedBill(null);
    setEditingOcrBill(false);
    setAnalysisResult(null);

    try {
      const response = await billFetchApi.fetch({
        state,
        providerName: resolvedProviderName,
        consumerNumber: consumerNumber.trim(),
        mobileNumber: mobileNumber.trim(),
        useDemoSample: false,
      });

      if (response.mode === 'unconfigured') {
        setLiveBbpsConfigured(false);
        setUnconfiguredInfo({
          billerInfo: response.billerInfo,
          message: response.message,
        });
      } else if (response.mode === 'otp_required') {
        setOtpChallenge({
          otpSessionId: response.otpSessionId,
          maskedMobile: response.maskedMobile,
          message: response.message,
          billerInfo: response.billerInfo,
        });
        setOtpInput('');
      } else if (response.mode === 'fetched') {
        setReviewedBill(response.bill);
        setMissingUnitsInput(response.bill.unitsKwh ? String(response.bill.unitsKwh) : '');
        setMissingAmountInput(response.bill.billAmountInr ? String(response.bill.billAmountInr) : '');
        setInfoNotice(response.message);
        scrollToReview();
      }
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : t('Could not fetch electricity bill.', 'बिजली बिल फ़ेच नहीं हो सका।')
      );
    } finally {
      setFetching(false);
    }
  };

  const handleLoadDemoSample = async () => {
    setGlobalError(null);
    setInfoNotice(null);
    setOcrConfidenceNote(null);

    const demoConsumer = consumerNumber.trim().length >= 5 ? consumerNumber.trim() : 'CA-DEMO-88412';
    const digits = mobileNumber.replace(/\D/g, '');
    const demoMobile = /^[6-9]\d{9}$/.test(digits.slice(-10)) ? digits.slice(-10) : '9876543210';

    if (!consumerNumber.trim()) setConsumerNumber(demoConsumer);
    if (!mobileNumber.trim()) setMobileNumber(demoMobile);

    setLoadingDemo(true);
    setOtpChallenge(null);
    setEditingOcrBill(false);
    setAnalysisResult(null);

    try {
      const response = await billFetchApi.fetch({
        state,
        providerName: resolvedProviderName || stateProviders[0] || 'BESCOM',
        consumerNumber: demoConsumer,
        mobileNumber: demoMobile,
        useDemoSample: true,
      });

      if (response.mode === 'fetched') {
        setReviewedBill(response.bill);
        setMissingUnitsInput(response.bill.unitsKwh ? String(response.bill.unitsKwh) : '');
        setMissingAmountInput(response.bill.billAmountInr ? String(response.bill.billAmountInr) : '');
        setInfoNotice(
          t(
            'Demo Mode sample bill loaded. Review the clearly labelled sample fields below before running AI analysis.',
            'डेमो मोड सैंपल बिल लोड किया गया। एआई विश्लेषण चलाने से पहले नीचे दिए सैंपल विवरण की समीक्षा करें।'
          )
        );
        scrollToReview();
      }
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : t('Unable to load demo sample bill.', 'डेमो सैंपल बिल लोड नहीं हो सका।')
      );
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleVerifyProviderOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallenge) return;

    setGlobalError(null);
    const trimmedOtp = otpInput.trim();
    if (!/^\d{4,8}$/.test(trimmedOtp)) {
      setFieldErrors((prev) => ({
        ...prev,
        otp: t(
          'Enter the 4 to 8 digit OTP received from your electricity provider.',
          'अपने बिजली प्रदाता से प्राप्त 4 से 8 अंकों का ओटीपी दर्ज करें।'
        ),
      }));
      return;
    }

    setFieldErrors((prev) => ({ ...prev, otp: undefined }));
    setVerifyingOtp(true);

    try {
      const response = await billFetchApi.verifyOtp({
        otpSessionId: otpChallenge.otpSessionId,
        otp: trimmedOtp,
        state,
        providerName: resolvedProviderName,
        consumerNumber: consumerNumber.trim(),
        mobileNumber: mobileNumber.trim(),
      });

      if (response.mode === 'fetched') {
        setOtpChallenge(null);
        setReviewedBill(response.bill);
        setEditingOcrBill(false);
        setMissingUnitsInput(response.bill.unitsKwh ? String(response.bill.unitsKwh) : '');
        setMissingAmountInput(response.bill.billAmountInr ? String(response.bill.billAmountInr) : '');
        setInfoNotice(response.message);
        scrollToReview();
      }
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : t('Provider OTP verification failed.', 'प्रदाता ओटीपी सत्यापन विफल रहा।')
      );
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleBillScanExtracted = (extracted: BillScanResult) => {
    setGlobalError(null);
    setUnconfiguredInfo(null);
    setOtpChallenge(null);

    const detectedState =
      extracted.state && (INDIAN_STATES as readonly string[]).includes(extracted.state)
        ? extracted.state
        : state;
    const detectedProvider =
      extracted.provider || resolvedProviderName || (COMMON_PROVIDERS_BY_STATE[detectedState]?.[0] ?? 'Local DISCOM');

    if (detectedState !== state || extracted.provider) {
      handleStateChange(detectedState, extracted.provider || null);
    }
    if (extracted.meterNumber && !consumerNumber.trim()) {
      setConsumerNumber(extracted.meterNumber);
    }

    const periodText =
      extracted.billingPeriod ||
      (extracted.billingMonth
        ? `${extracted.billingMonth}${extracted.billingDays ? ` (${extracted.billingDays} days)` : ''}`
        : null);

    const scannedBill: FetchedElectricityBill = {
      source: 'uploaded_bill',
      isDemoSample: false,
      state: detectedState,
      providerName: detectedProvider,
      billerId: unconfiguredInfo?.billerInfo.bbpsBillerId || 'OCR_UPLOAD',
      officialPortalUrl: unconfiguredInfo?.billerInfo.officialPortalUrl || 'https://www.bharatbillpay.com/',
      consumerNumber: extracted.meterNumber || consumerNumber.trim() || '',
      maskedMobile: mobileNumber.trim() ? maskMobileClient(mobileNumber) : '',
      consumerName: extracted.consumerName ?? null,
      billNumber: extracted.billNumber ?? null,
      billingPeriod: periodText,
      billingMonth: extracted.billingMonth || null,
      unitsKwh: extracted.unitsKwh ?? null,
      billAmountInr: extracted.billAmountInr ?? null,
      dueDate: extracted.dueDate || null,
      billStatus: t('Extracted via OCR (Verify before analysis)', 'ओसीआर द्वारा प्राप्त (विश्लेषण से पहले जांचें)'),
      billerRefId: null,
      fetchedAt: new Date().toISOString(),
    };

    setReviewedBill(scannedBill);
    setEditingOcrBill(false);
    setMissingUnitsInput(scannedBill.unitsKwh ? String(scannedBill.unitsKwh) : '');
    setMissingAmountInput(scannedBill.billAmountInr ? String(scannedBill.billAmountInr) : '');
    setOcrConfidenceNote(extracted.confidenceNote || null);
    setAnalysisResult(null);
    setInfoNotice(
      t(
        'Bill scanned via OCR! Please verify the extracted figures below (or click "Edit OCR Details" to adjust any field) before clicking "Analyze My Bill".',
        'ओसीआर से बिल स्कैन हो गया है! "मेरा बिल विश्लेषित करें" पर क्लिक करने से पहले नीचे निकाले गए विवरण की जांच करें (ज़रूरत हो तो "निकाले गए विवरण बदलें" पर क्लिक करें)।'
      )
    );
    scrollToReview();
  };

  const handleConfirmManualEntry = (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalError(null);
    setOcrConfidenceNote(null);
    const errors: FieldErrors = {};

    const unitsNum = Number(manualUnits);
    const amountNum = Number(manualAmount);

    if (!Number.isFinite(unitsNum) || unitsNum <= 0 || unitsNum > 20000) {
      errors.manualUnits = t(
        'Enter valid units consumed (1 to 20,000 kWh).',
        'कृपया मान्य बिजली यूनिट (1 से 20,000 यूनिट) दर्ज करें।'
      );
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > 500000) {
      errors.manualAmount = t(
        'Enter a valid bill amount in ₹ (1 to 5,00,000).',
        'कृपया ₹ में मान्य बिल राशि (1 से 5,00,000) दर्ज करें।'
      );
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      return;
    }

    setFieldErrors((prev) => ({ ...prev, manualUnits: undefined, manualAmount: undefined }));

    const manualBill: FetchedElectricityBill = {
      source: 'manual_entry',
      isDemoSample: false,
      state,
      providerName: resolvedProviderName || stateProviders[0] || 'Local DISCOM',
      billerId: unconfiguredInfo?.billerInfo.bbpsBillerId || 'MANUAL',
      officialPortalUrl: unconfiguredInfo?.billerInfo.officialPortalUrl || 'https://www.bharatbillpay.com/',
      consumerNumber: consumerNumber.trim() || '',
      maskedMobile: mobileNumber.trim() ? maskMobileClient(mobileNumber) : '',
      consumerName: null,
      billNumber: manualBillNumber.trim() || null,
      billingPeriod: manualMonth || null,
      billingMonth: manualMonth || null,
      unitsKwh: unitsNum,
      billAmountInr: amountNum,
      dueDate: manualDueDate || null,
      billStatus: t('Manual Entry (Not Provider-Verified)', 'मैनुअल प्रविष्टि (प्रदाता द्वारा सत्यापित नहीं)'),
      billerRefId: null,
      fetchedAt: new Date().toISOString(),
    };

    setReviewedBill(manualBill);
    setEditingOcrBill(false);
    setMissingUnitsInput(String(unitsNum));
    setMissingAmountInput(String(amountNum));
    setAnalysisResult(null);
    setInfoNotice(
      t(
        'Manual bill details prepared for review. Confirm the summary below and click "Analyze My Bill".',
        'मैनुअल बिल विवरण समीक्षा के लिए तैयार है। नीचे पुष्टि करें और "मेरा बिल विश्लेषित करें" पर क्लिक करें।'
      )
    );
    scrollToReview();
  };

  const updateReviewedField = <K extends keyof FetchedElectricityBill>(
    field: K,
    value: FetchedElectricityBill[K]
  ) => {
    setReviewedBill((prev) => (prev ? { ...prev, [field]: value } : prev));
  };

  const handleAnalyzeConfirmedBill = async () => {
    if (!reviewedBill) return;
    setGlobalError(null);

    const unitsNum =
      reviewedBill.unitsKwh !== null ? reviewedBill.unitsKwh : Number(missingUnitsInput);
    const amountNum =
      reviewedBill.billAmountInr !== null ? reviewedBill.billAmountInr : Number(missingAmountInput);

    const errors: FieldErrors = {};
    if (!Number.isFinite(unitsNum) || unitsNum <= 0 || unitsNum > 20000) {
      errors.reviewUnits = t(
        'Units consumed could not be read. Please enter the kWh from your bill copy to run AI analysis.',
        'खर्च यूनिट पढ़ी नहीं जा सकी। एआई विश्लेषण के लिए कृपया अपने बिल से बिजली यूनिट दर्ज करें।'
      );
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > 500000) {
      errors.reviewAmount = t(
        'Bill amount could not be read. Please enter the ₹ total from your bill copy to run AI analysis.',
        'बिल राशि पढ़ी नहीं जा सकी। एआई विश्लेषण के लिए कृपया अपने बिल की ₹ राशि दर्ज करें।'
      );
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      return;
    }

    setFieldErrors((prev) => ({ ...prev, reviewUnits: undefined, reviewAmount: undefined }));
    setAnalyzing(true);

    try {
      const result = await billFetchApi.analyze({
        fetchedBillId: reviewedBill.id || null,
        state: reviewedBill.state,
        providerName: reviewedBill.providerName,
        consumerNumber: reviewedBill.consumerNumber || undefined,
        billNumber: reviewedBill.billNumber,
        billingPeriod: reviewedBill.billingPeriod,
        billingMonth: reviewedBill.billingMonth,
        unitsKwh: unitsNum,
        billAmountInr: amountNum,
        dueDate: reviewedBill.dueDate,
        billStatus: reviewedBill.billStatus,
        isDemoSample: reviewedBill.isDemoSample,
        language: explanationLanguage,
      });

      setAnalysisResult(result);
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : t('AI analysis failed. Please try again.', 'एआई विश्लेषण विफल रहा। कृपया पुनः प्रयास करें।')
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleResetAll = () => {
    setOtpChallenge(null);
    setUnconfiguredInfo(null);
    setReviewedBill(null);
    setEditingOcrBill(false);
    setOcrConfidenceNote(null);
    setAnalysisResult(null);
    setGlobalError(null);
    setInfoNotice(null);
    setFieldErrors({});
  };

  const notProvidedLabel =
    reviewedBill?.source === 'uploaded_bill'
      ? t('Not detected in bill image', 'बिल इमेज में नहीं मिला')
      : t('Not provided by biller', 'प्रदाता द्वारा उपलब्ध नहीं');

  return (
    <div className="space-y-6">
      {/* Page Hero & Integration Status */}
      <div className="rounded-xl bg-gradient-to-r from-[#0B1F3A] to-[#134E4A] text-white p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-teal-300">
            <DownloadCloud className="h-3.5 w-3.5" />
            <span>
              {t(
                'BBPS Fetch · Bill Image / PDF OCR · Gemini AI Analysis',
                'बीबीपीएस फ़ेच · बिल फोटो / पीडीएफ ओसीआर · एआई विश्लेषण'
              )}
            </span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold">
            {t('Fetch & Analyze My Electricity Bill', 'मेरा बिजली बिल फ़ेच व विश्लेषित करें')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            {t(
              'Fetch your bill via an authorized BBPS provider, or capture / upload a photo or PDF of your electricity bill for instant OCR extraction and Hindi/English Gemini AI analysis.',
              'अधिकृत बीबीपीएस प्रदाता से बिल फ़ेच करें, या तुरंत ओसीआर स्कैन और हिन्दी/अंग्रेज़ी एआई विश्लेषण के लिए अपने बिजली बिल की फोटो खींचें या पीडीएफ अपलोड करें।'
            )}
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-2 shrink-0">
          {liveBbpsConfigured === true ? (
            <div className="inline-flex items-center gap-2 rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-3 py-2 text-xs font-medium text-emerald-100">
              <ShieldCheck className="h-4 w-4 text-emerald-300 shrink-0" />
              <span>{t('Live BBPS Provider Connected', 'लाइव बीबीपीएस प्रदाता कनेक्ट है')}</span>
            </div>
          ) : liveBbpsConfigured === false ? (
            <div className="inline-flex items-center gap-2 rounded-lg bg-amber-500/20 border border-amber-300/40 px-3 py-2 text-xs font-medium text-amber-100">
              <Info className="h-4 w-4 text-amber-300 shrink-0" />
              <span>
                {t(
                  'Direct BBPS Unavailable · Upload Bill (OCR) Ready',
                  'लाइव बीबीपीएस उपलब्ध नहीं · बिल अपलोड (ओसीआर) तैयार'
                )}
              </span>
            </div>
          ) : null}

          {activeMethod !== 'upload' && (
            <button
              type="button"
              onClick={switchToUploadBill}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white text-[#0B1F3A] hover:bg-teal-50 transition-colors"
            >
              <Camera className="h-3.5 w-3.5 text-teal-700" />
              <span>{t('Upload / Capture Bill (OCR)', 'बिल अपलोड / फोटो लें (ओसीआर)')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Global Error Alert with Instant Upload Bill OCR Fallback */}
      {globalError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-4 flex flex-wrap items-start justify-between gap-3 text-sm text-red-900 dark:text-red-200"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
            <div className="space-y-0.5">
              <p className="font-semibold">{t('Action could not be completed', 'अनुरोध पूरा नहीं हो सका')}</p>
              <p className="text-xs sm:text-sm opacity-95">{globalError}</p>
            </div>
          </div>
          {activeMethod === 'bbps' && (
            <button
              type="button"
              onClick={switchToUploadBill}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-700 hover:bg-red-600 text-white shrink-0"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{t('Upload Bill Photo / PDF Instead', 'इसके बजाय बिल फोटो / पीडीएफ अपलोड करें')}</span>
            </button>
          )}
        </div>
      )}

      {infoNotice && (
        <div
          role="status"
          className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-teal-900 dark:text-teal-200"
        >
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-teal-700 dark:text-teal-400" />
          <span>{infoNotice}</span>
        </div>
      )}

      {/* Step 1: Method Switcher + Active Input Panel */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-teal-700 dark:text-teal-400">
              {t('Step 1 of 3', 'चरण 1 / 3')}
            </p>
            <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
              {t('Choose How to Load Your Electricity Bill', 'अपना बिजली बिल लोड करने का तरीका चुनें')}
            </h3>
          </div>
          {(reviewedBill || otpChallenge || unconfiguredInfo) && (
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t('Start Fresh', 'नया प्रयास करें')}</span>
            </button>
          )}
        </div>

        {/* Accessible 3-Tab Input Selector */}
        <div
          role="tablist"
          aria-label={t('Bill input method', 'बिल दर्ज करने का तरीका')}
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeMethod === 'bbps'}
            onClick={() => {
              setActiveMethod('bbps');
              setGlobalError(null);
            }}
            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
              activeMethod === 'bbps'
                ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 ring-1 ring-teal-500/30'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <DownloadCloud
              className={`h-5 w-5 shrink-0 mt-0.5 ${
                activeMethod === 'bbps' ? 'text-teal-700 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('Fetch via Provider API', 'प्रदाता एपीआई से फ़ेच करें')}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {t('Live BBPS lookup with consumer no. & mobile', 'उपभोक्ता नंबर व मोबाइल से बीबीपीएस फ़ेच')}
              </p>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeMethod === 'upload'}
            onClick={() => {
              setActiveMethod('upload');
              setGlobalError(null);
            }}
            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
              activeMethod === 'upload'
                ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 ring-1 ring-teal-500/30'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <ScanLine
              className={`h-5 w-5 shrink-0 mt-0.5 ${
                activeMethod === 'upload' ? 'text-teal-700 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('Upload Bill (OCR)', 'बिल अपलोड करें (ओसीआर)')}
                </p>
                {liveBbpsConfigured === false && (
                  <span className="rounded bg-teal-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {t('Ready', 'तैयार')}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {t('Capture photo or upload JPG, PNG, WebP, PDF', 'कैमरा फोटो लें या बिल इमेज/पीडीएफ अपलोड करें')}
              </p>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeMethod === 'manual'}
            onClick={() => {
              setActiveMethod('manual');
              setGlobalError(null);
            }}
            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
              activeMethod === 'manual'
                ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 ring-1 ring-teal-500/30'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <FileEdit
              className={`h-5 w-5 shrink-0 mt-0.5 ${
                activeMethod === 'manual' ? 'text-teal-700 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('Enter Details Manually', 'विवरण मैनुअल दर्ज करें')}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {t('Type units (kWh) & bill amount (₹) directly', 'यूनिट और राशि (₹) सीधे भरें')}
              </p>
            </div>
          </button>
        </div>

        {/* TAB 1: Direct BBPS Provider Fetch Form */}
        {activeMethod === 'bbps' && (
          <form onSubmit={handleFetchBill} noValidate className="space-y-4 pt-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* State Select */}
              <div className="space-y-1.5">
                <label
                  htmlFor="fetch-state"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t('State / Union Territory', 'राज्य / केंद्र शासित प्रदेश')} *
                </label>
                <select
                  id="fetch-state"
                  value={state}
                  onChange={(e) => handleStateChange(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.state)}
                  aria-describedby={fieldErrors.state ? 'fetch-state-err' : undefined}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {translateState(st, language)}
                    </option>
                  ))}
                </select>
                {fieldErrors.state && (
                  <p id="fetch-state-err" className="text-xs text-red-600 dark:text-red-400">
                    {fieldErrors.state}
                  </p>
                )}
              </div>

              {/* Provider Select */}
              <div className="space-y-1.5">
                <label
                  htmlFor="fetch-provider"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t('Electricity Provider (DISCOM)', 'बिजली प्रदाता (बिजली कंपनी)')} *
                </label>
                <select
                  id="fetch-provider"
                  value={providerOption}
                  onChange={(e) => {
                    setProviderOption(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, providerName: undefined }));
                  }}
                  aria-invalid={Boolean(fieldErrors.providerName)}
                  aria-describedby={fieldErrors.providerName ? 'fetch-provider-err' : undefined}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  {stateProviders.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                  <option value="__other__">
                    {t('Other provider (enter manually)', 'अन्य प्रदाता (नाम लिखें)')}
                  </option>
                </select>

                {providerOption === '__other__' && (
                  <input
                    type="text"
                    value={customProvider}
                    onChange={(e) => {
                      setCustomProvider(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, providerName: undefined }));
                    }}
                    placeholder={t('Enter your DISCOM / provider name', 'अपने बिजली बोर्ड का नाम लिखें')}
                    className="mt-2 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                )}

                {fieldErrors.providerName && (
                  <p id="fetch-provider-err" className="text-xs text-red-600 dark:text-red-400">
                    {fieldErrors.providerName}
                  </p>
                )}
              </div>

              {/* Consumer / Bill Number */}
              <div className="space-y-1.5">
                <label
                  htmlFor="fetch-consumer"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t('Consumer / CA / K-Number / Bill Number', 'उपभोक्ता / सीए / के-नंबर / बिल नंबर')} *
                </label>
                <input
                  id="fetch-consumer"
                  type="text"
                  autoComplete="off"
                  value={consumerNumber}
                  onChange={(e) => {
                    setConsumerNumber(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, consumerNumber: undefined }));
                  }}
                  placeholder={t('e.g., CA9012457812 or 320313008332', 'जैसे: 9012457812 या 320313008332')}
                  aria-invalid={Boolean(fieldErrors.consumerNumber)}
                  aria-describedby={fieldErrors.consumerNumber ? 'fetch-consumer-err' : 'fetch-consumer-hint'}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
                {fieldErrors.consumerNumber ? (
                  <p id="fetch-consumer-err" className="text-xs text-red-600 dark:text-red-400">
                    {fieldErrors.consumerNumber}
                  </p>
                ) : (
                  <p id="fetch-consumer-hint" className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t(
                      'Printed near the top of your electricity bill (Consumer No. / Account ID / K-Number).',
                      'यह आपके बिजली बिल के ऊपरी हिस्से पर (उपभोक्ता नंबर / खाता संख्या / के-नंबर) लिखा होता है।'
                    )}
                  </p>
                )}
              </div>

              {/* Registered Mobile Number */}
              <div className="space-y-1.5">
                <label
                  htmlFor="fetch-mobile"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t('Registered Mobile Number', 'पंजीकृत मोबाइल नंबर')} *
                </label>
                <div className="flex">
                  <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-mono text-slate-600 dark:text-slate-300">
                    +91
                  </span>
                  <input
                    id="fetch-mobile"
                    type="tel"
                    inputMode="numeric"
                    maxLength={13}
                    autoComplete="tel-national"
                    value={mobileNumber}
                    onChange={(e) => {
                      setMobileNumber(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, mobileNumber: undefined }));
                    }}
                    placeholder="9876543210"
                    aria-invalid={Boolean(fieldErrors.mobileNumber)}
                    aria-describedby={fieldErrors.mobileNumber ? 'fetch-mobile-err' : 'fetch-mobile-hint'}
                    className="w-full rounded-r-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
                {fieldErrors.mobileNumber ? (
                  <p id="fetch-mobile-err" className="text-xs text-red-600 dark:text-red-400">
                    {fieldErrors.mobileNumber}
                  </p>
                ) : (
                  <p id="fetch-mobile-hint" className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t(
                      'Used only for BBPS lookup or provider OTP verification. Never stored in full or shared with AI.',
                      'केवल बीबीपीएस बिल खोज या प्रदाता ओटीपी सत्यापन के लिए उपयोग किया जाता है। पूरा नंबर सेव या एआई को साझा नहीं किया जाता।'
                    )}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={fetching || loadingDemo}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 transition-colors disabled:opacity-60"
                >
                  {fetching ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <DownloadCloud className="h-4 w-4" />
                  )}
                  <span>
                    {fetching
                      ? t('Fetching from Provider...', 'प्रदाता से बिल फ़ेच हो रहा है...')
                      : t('Fetch Electricity Bill', 'बिजली बिल फ़ेच करें')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={switchToUploadBill}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold border border-teal-600/60 text-teal-800 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/40 hover:bg-teal-100/70 dark:hover:bg-teal-900/40 transition-colors"
                >
                  <Upload className="h-4 w-4" />
                  <span>{t('Upload Bill (OCR)', 'बिल अपलोड करें (ओसीआर)')}</span>
                </button>
              </div>

              {liveBbpsConfigured === false && (
                <button
                  type="button"
                  disabled={loadingDemo || fetching}
                  onClick={handleLoadDemoSample}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors disabled:opacity-60"
                >
                  {loadingDemo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>{t('Try Demo Mode Sample Bill', 'डेमो मोड सैंपल बिल आज़माएं')}</span>
                </button>
              )}
            </div>
          </form>
        )}

        {/* TAB 2: Upload Bill (Camera Capture & Image / PDF OCR) */}
        {activeMethod === 'upload' && (
          <div ref={uploadSectionRef} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="ocr-state"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t('State (optional — auto-detected from bill if visible)', 'राज्य (वैकल्पिक — बिल में होने पर अपने आप चुना जाएगा)')}
                </label>
                <select
                  id="ocr-state"
                  value={state}
                  onChange={(e) => handleStateChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {translateState(st, language)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="ocr-provider"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t('Electricity Provider (optional — auto-detected)', 'बिजली प्रदाता (वैकल्पिक — अपने आप पहचाना जाएगा)')}
                </label>
                <select
                  id="ocr-provider"
                  value={providerOption}
                  onChange={(e) => setProviderOption(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                >
                  {stateProviders.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                  <option value="__other__">
                    {t('Other provider (enter manually)', 'अन्य प्रदाता (नाम लिखें)')}
                  </option>
                </select>
                {providerOption === '__other__' && (
                  <input
                    type="text"
                    value={customProvider}
                    onChange={(e) => setCustomProvider(e.target.value)}
                    placeholder={t('Enter your DISCOM / provider name', 'अपने बिजली बोर्ड का नाम लिखें')}
                    className="mt-2 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                )}
              </div>
            </div>

            <BillScanner
              onExtracted={handleBillScanExtracted}
              onError={(msg) => setGlobalError(msg)}
            />

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-start gap-2">
                <Camera className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                <span>
                  {t(
                    'Use bright lighting and keep the bill flat so units (kWh), bill amount (₹), and due date are crisp.',
                    'अच्छी रोशनी में बिल को सीधा रखकर फोटो लें ताकि यूनिट, बिल राशि (₹) और अंतिम तिथि साफ़ दिखे।'
                  )}
                </span>
              </div>
              <div className="flex items-start gap-2">
                <FileText className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                <span>
                  {t(
                    'Supports downloaded DISCOM e-bill PDFs as well as JPG, PNG, and WebP photos (up to 6 MB).',
                    'डाउनलोड की गई बिजली कंपनी ई-बिल पीडीएफ और जेपीजी, पीएनजी, वेबपी फोटो (6 एमबी तक) दोनों समर्थित हैं।'
                  )}
                </span>
              </div>
              <div className="flex items-start gap-2">
                <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                <span>
                  {t(
                    'Only visibly printed fields are extracted. You can review and edit every field before AI analysis.',
                    'केवल बिल पर साफ़ छपे विवरण ही निकाले जाते हैं। एआई विश्लेषण से पहले आप हर जानकारी जांच व सुधार सकते हैं।'
                  )}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Manual Bill Details Entry */}
        {activeMethod === 'manual' && (
          <form
            onSubmit={handleConfirmManualEntry}
            noValidate
            className="space-y-4 pt-1"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="manual-state" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('State / Union Territory', 'राज्य / केंद्र शासित प्रदेश')}
                </label>
                <select
                  id="manual-state"
                  value={state}
                  onChange={(e) => handleStateChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {translateState(st, language)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="manual-provider" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('Electricity Provider (DISCOM)', 'बिजली प्रदाता (बिजली कंपनी)')}
                </label>
                <select
                  id="manual-provider"
                  value={providerOption}
                  onChange={(e) => setProviderOption(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {stateProviders.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                  <option value="__other__">
                    {t('Other provider (enter manually)', 'अन्य प्रदाता (नाम लिखें)')}
                  </option>
                </select>
                {providerOption === '__other__' && (
                  <input
                    type="text"
                    value={customProvider}
                    onChange={(e) => setCustomProvider(e.target.value)}
                    placeholder={t('Enter your DISCOM / provider name', 'अपने बिजली बोर्ड का नाम लिखें')}
                    className="mt-2 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label htmlFor="manual-month" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('Billing Month', 'बिल महीना')}
                </label>
                <input
                  id="manual-month"
                  type="month"
                  value={manualMonth}
                  onChange={(e) => setManualMonth(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="manual-units" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('Units Consumed (kWh)', 'खर्च यूनिट')} *
                </label>
                <input
                  id="manual-units"
                  type="number"
                  step="0.1"
                  min={1}
                  value={manualUnits}
                  onChange={(e) => {
                    setManualUnits(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, manualUnits: undefined }));
                  }}
                  placeholder={t('e.g., 320', 'जैसे: 320')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
                {fieldErrors.manualUnits && (
                  <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.manualUnits}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="manual-amount" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('Total Bill Amount (₹)', 'कुल बिल राशि (₹)')} *
                </label>
                <input
                  id="manual-amount"
                  type="number"
                  step="1"
                  min={1}
                  value={manualAmount}
                  onChange={(e) => {
                    setManualAmount(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, manualAmount: undefined }));
                  }}
                  placeholder={t('e.g., 2680', 'जैसे: 2680')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
                {fieldErrors.manualAmount && (
                  <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.manualAmount}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="manual-bill-no" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('Bill Number (optional)', 'बिल नंबर (वैकल्पिक)')}
                </label>
                <input
                  id="manual-bill-no"
                  type="text"
                  value={manualBillNumber}
                  onChange={(e) => setManualBillNumber(e.target.value)}
                  placeholder={t('e.g., INV-2026-8841', 'जैसे: 2026-8841')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="manual-due-date" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('Due Date (optional)', 'अंतिम तिथि (वैकल्पिक)')}
                </label>
                <input
                  id="manual-due-date"
                  type="date"
                  value={manualDueDate}
                  onChange={(e) => setManualDueDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 transition-colors"
                >
                  {t('Review Manual Bill', 'मैनुअल बिल की समीक्षा करें')}
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Step 1b: Provider OTP Verification (ONLY when live authorized provider requests OTP) */}
      {otpChallenge && (
        <section className="bg-white dark:bg-slate-900 border-2 border-teal-500/60 dark:border-teal-600/60 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <KeyRound className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t('Provider OTP Verification Required', 'बिजली प्रदाता ओटीपी सत्यापन आवश्यक')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {otpChallenge.message}
              </p>
              <p className="text-xs font-mono text-teal-700 dark:text-teal-400">
                {t('Registered mobile:', 'पंजीकृत मोबाइल:')} {otpChallenge.maskedMobile} ·{' '}
                {otpChallenge.billerInfo.name}
              </p>
            </div>
          </div>

          <form onSubmit={handleVerifyProviderOtp} className="flex flex-wrap items-start gap-3">
            <div className="flex-1 min-w-[200px] max-w-xs space-y-1">
              <label htmlFor="provider-otp" className="sr-only">
                {t('Provider OTP', 'प्रदाता ओटीपी')}
              </label>
              <input
                id="provider-otp"
                type="text"
                inputMode="numeric"
                maxLength={8}
                value={otpInput}
                onChange={(e) => {
                  setOtpInput(e.target.value.replace(/\D/g, ''));
                  setFieldErrors((prev) => ({ ...prev, otp: undefined }));
                }}
                placeholder={t('Enter provider OTP', 'प्रदाता ओटीपी दर्ज करें')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono tracking-widest text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
              {fieldErrors.otp && (
                <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.otp}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={verifyingOtp}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 disabled:opacity-60"
            >
              {verifyingOtp ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>
                {verifyingOtp
                  ? t('Verifying OTP...', 'ओटीपी सत्यापित हो रहा है...')
                  : t('Verify OTP & Fetch Bill', 'ओटीपी सत्यापित करें और बिल लाएं')}
              </span>
            </button>
          </form>
        </section>
      )}

      {/* Unconfigured Live BBPS Honest Notice & 3 Fallback Options */}
      {unconfiguredInfo && !reviewedBill && activeMethod === 'bbps' && (
        <section className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-amber-950 dark:text-amber-100">
                {t(
                  'Live BBPS Biller Credentials Are Not Configured on This Server',
                  'इस सर्वर पर लाइव बीबीपीएस बिलर क्रेडेंशियल कॉन्फ़िगर नहीं हैं'
                )}
              </h3>
              <p className="text-xs sm:text-sm text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                {t(
                  `We do not fabricate live responses or fake OTP verification for ${unconfiguredInfo.billerInfo.name}. Upload a photo or PDF of your bill for OCR extraction, enter your bill manually, or preview Demo Mode below:`,
                  `हम ${unconfiguredInfo.billerInfo.name} के लिए नकली लाइव उत्तर या नकली ओटीपी सत्यापन नहीं बनाते। अभी ओसीआर के लिए अपने बिल की फोटो/पीडीएफ अपलोड करें, विवरण मैनुअल दर्ज करें, या डेमो मोड आज़माएं:`
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={switchToUploadBill}
              className="text-left rounded-xl bg-white dark:bg-slate-900 border-2 border-teal-600/80 p-4 hover:bg-teal-50/40 dark:hover:bg-teal-950/40 transition-colors space-y-1.5"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 dark:text-teal-300">
                <Camera className="h-4 w-4" />
                {t('1. Upload Bill Image / PDF (OCR)', '1. बिल फोटो / पीडीएफ अपलोड करें (ओसीआर)')}
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {t(
                  'Capture a photo or upload your real electricity bill PDF/image so Gemini Vision extracts every visible field for review.',
                  'अपने असली बिजली बिल की फोटो लें या पीडीएफ अपलोड करें ताकि स्मार्ट स्कैनर सभी विवरण अपने आप पढ़ सके।'
                )}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveMethod('manual')}
              className="text-left rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-4 hover:border-teal-600 transition-colors space-y-1.5"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] dark:text-slate-200">
                <FileEdit className="h-4 w-4" />
                {t('2. Enter Bill Manually', '2. बिल विवरण मैनुअल दर्ज करें')}
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {t(
                  'Type the exact units (kWh), bill amount (₹), and due date from your bill copy for genuine AI analysis.',
                  'सटीक एआई विश्लेषण के लिए अपने बिल से यूनिट, राशि (₹) और अंतिम तिथि दर्ज करें।'
                )}
              </p>
            </button>

            <button
              type="button"
              onClick={handleLoadDemoSample}
              disabled={loadingDemo}
              className="text-left rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 p-4 hover:border-teal-600 dark:hover:border-teal-500 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <Sparkles className="h-4 w-4" />
                  {t('3. Demo Mode (Sample)', '3. डेमो मोड (सैंपल)')}
                </span>
                {loadingDemo && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {t(
                  'Load a clearly labelled illustrative sample bill for your selected DISCOM to preview the full review & AI analysis workflow.',
                  'पूर्ण समीक्षा और एआई विश्लेषण प्रक्रिया देखने के लिए स्पष्ट रूप से चिह्नित सैंपल बिल लोड करें।'
                )}
              </p>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-amber-900/80 dark:text-amber-300/80">
            <span>
              {t(
                'Need to download your official bill PDF from the utility website first?',
                'क्या आप बिजली विभाग की आधिकारिक वेबसाइट से अपना बिल पीडीएफ डाउनलोड करना चाहते हैं?'
              )}
            </span>
            <a
              href={unconfiguredInfo.billerInfo.officialPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-teal-800 dark:text-teal-300 hover:underline"
            >
              <span>
                {t(
                  `Open ${unconfiguredInfo.billerInfo.name} Portal`,
                  `${unconfiguredInfo.billerInfo.name} पोर्टल खोलें`
                )}
              </span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>
      )}

      {/* Step 2: Review Fetched / OCR-Extracted Bill Details Before AI Analysis */}
      {reviewedBill && (
        <section
          ref={reviewSectionRef}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="space-y-1">
              <p className="text-[11px] font-mono uppercase tracking-wider text-teal-700 dark:text-teal-400">
                {t('Step 2 of 3 · Review Before Analysis', 'चरण 2 / 3 · विश्लेषण से पहले समीक्षा')}
              </p>
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                <span>{t('Bill Details Returned for Confirmation', 'पुष्टि के लिए प्राप्त बिल विवरण')}</span>
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(reviewedBill.source === 'uploaded_bill' || reviewedBill.source === 'manual_entry') && (
                <button
                  type="button"
                  onClick={() => setEditingOcrBill((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Pencil className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                  <span>
                    {editingOcrBill
                      ? t('Done Editing', 'संपादन पूरा हुआ')
                      : t('Edit Extracted Details', 'निकाले गए विवरण बदलें')}
                  </span>
                </button>
              )}

              {/* Honest Source Badge */}
              {reviewedBill.source === 'bbps_live' ? (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {t('Authorized BBPS Provider Response', 'अधिकृत बीबीपीएस प्रदाता से प्राप्त')}
                </span>
              ) : reviewedBill.source === 'demo_sample' ? (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 px-3 py-1 text-xs font-semibold text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {t('Demo Mode · Sample Bill (Not Live Utility Data)', 'डेमो मोड · सैंपल बिल (लाइव बिल डेटा नहीं)')}
                </span>
              ) : reviewedBill.source === 'uploaded_bill' ? (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 px-3 py-1 text-xs font-semibold text-sky-900 dark:text-sky-200">
                  <ScanLine className="h-3.5 w-3.5" />
                  {t('Extracted via Bill OCR (Verify Fields)', 'बिल ओसीआर द्वारा प्राप्त (विवरण जांचें)')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <FileEdit className="h-3.5 w-3.5" />
                  {t('Manual User Entry', 'मैनुअल उपयोगकर्ता प्रविष्टि')}
                </span>
              )}
            </div>
          </div>

          {ocrConfidenceNote && reviewedBill.source === 'uploaded_bill' && (
            <div className="rounded-lg bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 px-3.5 py-2.5 text-xs text-sky-950 dark:text-sky-200 flex items-start gap-2">
              <ScanLine className="h-4 w-4 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">{t('OCR Scan Note:', 'ओसीआर स्कैन नोट:')}</span>{' '}
                <span>{ocrConfidenceNote}</span>
              </div>
            </div>
          )}

          {/* Editable OCR Verification Drawer (when user clicks Edit Extracted Details) */}
          {editingOcrBill &&
            (reviewedBill.source === 'uploaded_bill' || reviewedBill.source === 'manual_entry') && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-teal-500/40 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    {t('Units Consumed (kWh)', 'खर्च यूनिट')} *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={1}
                    value={reviewedBill.unitsKwh ?? ''}
                    onChange={(e) => {
                      const val = e.target.value ? Number(e.target.value) : null;
                      updateReviewedField('unitsKwh', val && val > 0 ? val : null);
                      setMissingUnitsInput(e.target.value);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    {t('Bill Amount (₹)', 'बिल राशि (₹)')} *
                  </label>
                  <input
                    type="number"
                    step="1"
                    min={1}
                    value={reviewedBill.billAmountInr ?? ''}
                    onChange={(e) => {
                      const val = e.target.value ? Number(e.target.value) : null;
                      updateReviewedField('billAmountInr', val && val > 0 ? val : null);
                      setMissingAmountInput(e.target.value);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    {t('Consumer / K-Number', 'उपभोक्ता / के-नंबर')}
                  </label>
                  <input
                    type="text"
                    value={reviewedBill.consumerNumber}
                    onChange={(e) => updateReviewedField('consumerNumber', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    {t('Bill Number', 'बिल नंबर')}
                  </label>
                  <input
                    type="text"
                    value={reviewedBill.billNumber || ''}
                    onChange={(e) => updateReviewedField('billNumber', e.target.value || null)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    {t('Billing Period', 'बिल अवधि')}
                  </label>
                  <input
                    type="text"
                    value={reviewedBill.billingPeriod || ''}
                    onChange={(e) => updateReviewedField('billingPeriod', e.target.value || null)}
                    placeholder={t('e.g., Oct 2026', 'जैसे: अक्टूबर 2026')}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    {t('Due Date', 'अंतिम तिथि')}
                  </label>
                  <input
                    type="date"
                    value={reviewedBill.dueDate || ''}
                    onChange={(e) => updateReviewedField('dueDate', e.target.value || null)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    {t('Provider (DISCOM)', 'बिजली प्रदाता')}
                  </label>
                  <input
                    type="text"
                    value={reviewedBill.providerName}
                    onChange={(e) => updateReviewedField('providerName', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    {t('State', 'राज्य')}
                  </label>
                  <select
                    value={reviewedBill.state}
                    onChange={(e) => updateReviewedField('state', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {translateState(st, language)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

          {/* Exact Provider / OCR Bill Fields Grid (Never Invents Missing Values) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t('Consumer Name', 'उपभोक्ता का नाम')}
              </p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {reviewedBill.consumerName || (
                  <span className="text-xs font-normal italic text-slate-400 dark:text-slate-500">
                    {notProvidedLabel}
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t('Consumer Number', 'उपभोक्ता नंबर')}
              </p>
              <p className="text-sm font-mono font-semibold text-slate-900 dark:text-white">
                {reviewedBill.consumerNumber || (
                  <span className="text-xs font-sans font-normal italic text-slate-400 dark:text-slate-500">
                    {notProvidedLabel}
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t('Bill Number', 'बिल नंबर')}
              </p>
              <p className="text-sm font-mono font-semibold text-slate-900 dark:text-white">
                {reviewedBill.billNumber || (
                  <span className="text-xs font-sans font-normal italic text-slate-400 dark:text-slate-500">
                    {notProvidedLabel}
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t('State & Provider', 'राज्य व प्रदाता')}
              </p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {reviewedBill.providerName} · {translateState(reviewedBill.state, language)}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t('Billing Period', 'बिल अवधि')}
              </p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {reviewedBill.billingPeriod || reviewedBill.billingMonth || (
                  <span className="text-xs font-normal italic text-slate-400 dark:text-slate-500">
                    {notProvidedLabel}
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t('Units Consumed', 'खर्च बिजली यूनिट')}
              </p>
              {reviewedBill.unitsKwh !== null ? (
                <p className="text-base font-mono font-bold text-[#0B1F3A] dark:text-teal-300 tabular-nums">
                  {reviewedBill.unitsKwh} {t('kWh', 'यूनिट')}
                </p>
              ) : (
                <div className="space-y-1">
                  <p className="text-[11px] italic text-amber-700 dark:text-amber-400">{notProvidedLabel}</p>
                  <input
                    type="number"
                    step="0.1"
                    min={1}
                    value={missingUnitsInput}
                    onChange={(e) => {
                      setMissingUnitsInput(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, reviewUnits: undefined }));
                    }}
                    placeholder={t('Enter kWh from bill', 'बिल से यूनिट दर्ज करें')}
                    aria-label={t('Enter missing units consumed (kWh)', 'छूटी हुई बिजली यूनिट दर्ज करें')}
                    className="w-full rounded-md border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                  {fieldErrors.reviewUnits && (
                    <p className="text-[11px] text-red-600 dark:text-red-400">{fieldErrors.reviewUnits}</p>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t('Bill Amount', 'कुल बिल राशि')}
              </p>
              {reviewedBill.billAmountInr !== null ? (
                <p className="text-base font-mono font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                  {formatInr(reviewedBill.billAmountInr)}
                </p>
              ) : (
                <div className="space-y-1">
                  <p className="text-[11px] italic text-amber-700 dark:text-amber-400">{notProvidedLabel}</p>
                  <input
                    type="number"
                    step="1"
                    min={1}
                    value={missingAmountInput}
                    onChange={(e) => {
                      setMissingAmountInput(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, reviewAmount: undefined }));
                    }}
                    placeholder={t('Enter ₹ from bill', 'बिल से ₹ राशि दर्ज करें')}
                    aria-label={t('Enter missing bill amount (₹)', 'छूटी हुई बिल राशि दर्ज करें')}
                    className="w-full rounded-md border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                  {fieldErrors.reviewAmount && (
                    <p className="text-[11px] text-red-600 dark:text-red-400">{fieldErrors.reviewAmount}</p>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t('Due Date & Bill Status', 'अंतिम तिथि व स्थिति')}
              </p>
              <p className="text-sm font-mono font-semibold text-slate-900 dark:text-white">
                {reviewedBill.dueDate || (
                  <span className="text-xs font-sans font-normal italic text-slate-400 dark:text-slate-500">
                    {notProvidedLabel}
                  </span>
                )}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {t('Status:', 'स्थिति:')} {reviewedBill.billStatus || notProvidedLabel}
              </p>
            </div>
          </div>

          {/* Privacy Note + Language Picker + Confirm & Analyze My Bill CTA */}
          <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0" />
                <span>
                  {t('Privacy-Preserving Gemini Analysis', 'गोपनीयता-सुरक्षित एआई विश्लेषण')}
                </span>
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {t(
                  'Only state, provider, billing period, units (kWh), bill amount, and due date are sent to our Gemini backend. Your mobile number, consumer name, and account ID are never sent to AI.',
                  'केवल राज्य, प्रदाता, बिल अवधि, यूनिट, बिल राशि और अंतिम तिथि हमारे एआई सर्वर को भेजी जाती है। आपका मोबाइल नंबर, नाम या खाता संख्या एआई को कभी नहीं भेजा जाता।'
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-1">
                <button
                  type="button"
                  onClick={() => setExplanationLanguage('en')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                    explanationLanguage === 'en'
                      ? 'bg-[#0B1F3A] dark:bg-teal-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {t('English', 'अंग्रेज़ी')}
                </button>
                <button
                  type="button"
                  onClick={() => setExplanationLanguage('hi')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                    explanationLanguage === 'hi'
                      ? 'bg-[#0B1F3A] dark:bg-teal-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  हिन्दी
                </button>
              </div>

              <button
                type="button"
                disabled={analyzing}
                onClick={handleAnalyzeConfirmedBill}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 transition-colors disabled:opacity-60 shadow-sm"
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>
                  {analyzing
                    ? t('Analyzing with Gemini AI...', 'एआई विश्लेषण हो रहा है...')
                    : t('Analyze My Bill', 'मेरा बिल विश्लेषित करें')}
                </span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Step 3: Gemini AI Bill Explanation Output */}
      {analysisResult && (
        <section className="space-y-5">
          {/* Header + Summary Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[11px] font-mono uppercase tracking-wider text-teal-700 dark:text-teal-400">
                  {t('Step 3 of 3 · Gemini AI Bill Explanation', 'चरण 3 / 3 · एआई बिल विश्लेषण')}
                </p>
                <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  {t('Current Bill & Electricity Consumption Summary', 'वर्तमान बिल और बिजली खपत सारांश')}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {analysisResult.isDemoSample && (
                  <span className="rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 px-2.5 py-1 text-xs font-semibold text-amber-900 dark:text-amber-200">
                    {t('Demo Sample Analysis', 'डेमो सैंपल विश्लेषण')}
                  </span>
                )}
                <span className="rounded-md bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-3 py-1 text-xs font-semibold text-teal-800 dark:text-teal-300">
                  {analysisResult.ai.efficiencyLabel}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('Units Consumed', 'कुल खपत')}</p>
                <p className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {analysisResult.metrics.unitsKwh}{' '}
                  <span className="text-xs font-normal text-slate-500">{t('kWh', 'यूनिट')}</span>
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('Total Bill', 'कुल बिल')}</p>
                <p className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {formatInr(analysisResult.metrics.billAmountInr)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('Daily Average', 'दैनिक औसत')}</p>
                <p className="font-mono text-xl font-bold text-teal-700 dark:text-teal-400 tabular-nums mt-0.5">
                  {analysisResult.metrics.avgDailyKwh}{' '}
                  <span className="text-xs font-normal text-slate-500">{t('kWh/day', 'यूनिट/दिन')}</span>
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('Effective Rate', 'औसत दर')}</p>
                <p className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  ₹{analysisResult.metrics.effectiveRateInr}
                  <span className="text-xs font-normal text-slate-500">/{t('kWh', 'यूनिट')}</span>
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {analysisResult.ai.consumptionSummary}
            </p>

            {/* State Tariff Slab Reference */}
            {analysisResult.slabBreakdown.breakdown.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    {t(
                      `Indicative ${analysisResult.slabBreakdown.state} Tariff Slab Reference`,
                      `${translateState(analysisResult.slabBreakdown.state, language)} संकेतात्मक टैरिफ स्लैब संदर्भ`
                    )}
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {t('Top slab rate:', 'शीर्ष स्लैब दर:')} ₹{analysisResult.slabBreakdown.marginalRateInr}/{t('kWh', 'यूनिट')}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {analysisResult.slabBreakdown.breakdown.map((slab) => (
                    <div
                      key={slab.label}
                      className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs flex items-center justify-between"
                    >
                      <div>
                        <p className="font-medium text-slate-800 dark:text-slate-200">{slab.label}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {slab.unitsInSlab} {t('kWh', 'यूनिट')} × ₹{slab.ratePerUnit}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatInr(slab.amountInr)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Previous Bill Comparison — ONLY shown with numbers when genuine previous bill exists */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-3">
            <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t('Comparison with Previous Bill', 'पिछले बिल के साथ तुलना')}
            </h4>

            {analysisResult.previousBill ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('Previous Recorded Bill', 'पिछला दर्ज बिल')} ({analysisResult.previousBill.billingMonth})
                    </p>
                    <p className="font-mono text-base font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {analysisResult.previousBill.unitsKwh} {t('kWh', 'यूनिट')} ·{' '}
                      {formatInr(analysisResult.previousBill.billAmountInr)}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('Units Change', 'यूनिट में बदलाव')}</p>
                    <p
                      className={`font-mono text-base font-semibold mt-0.5 inline-flex items-center gap-1 tabular-nums ${
                        analysisResult.previousBill.unitsDeltaKwh > 0
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {analysisResult.previousBill.unitsDeltaKwh > 0 ? (
                        <ArrowUpRight className="h-4 w-4" />
                      ) : (
                        <ArrowDownRight className="h-4 w-4" />
                      )}
                      {analysisResult.previousBill.unitsDeltaKwh > 0 ? '+' : ''}
                      {analysisResult.previousBill.unitsDeltaKwh} {t('kWh', 'यूनिट')}
                      {analysisResult.previousBill.unitsDeltaPct !== null
                        ? ` (${analysisResult.previousBill.unitsDeltaPct > 0 ? '+' : ''}${analysisResult.previousBill.unitsDeltaPct}%)`
                        : ''}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('Bill Amount Change', 'बिल राशि में बदलाव')}
                    </p>
                    <p
                      className={`font-mono text-base font-semibold mt-0.5 inline-flex items-center gap-1 tabular-nums ${
                        analysisResult.previousBill.billDeltaInr > 0
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {analysisResult.previousBill.billDeltaInr > 0 ? (
                        <ArrowUpRight className="h-4 w-4" />
                      ) : (
                        <ArrowDownRight className="h-4 w-4" />
                      )}
                      {analysisResult.previousBill.billDeltaInr > 0 ? '+' : ''}
                      {formatInr(analysisResult.previousBill.billDeltaInr)}
                      {analysisResult.previousBill.billDeltaPct !== null
                        ? ` (${analysisResult.previousBill.billDeltaPct > 0 ? '+' : ''}${analysisResult.previousBill.billDeltaPct}%)`
                        : ''}
                    </p>
                  </div>
                </div>

                {analysisResult.ai.previousBillComparison && (
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {analysisResult.ai.previousBillComparison}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {t(
                  'No previous electricity bill is recorded in your account yet for comparison. Once you analyze a second billing cycle, month-over-month comparisons will appear here automatically.',
                  'तुलना के लिए आपके खाते में अभी कोई पिछला बिजली बिल दर्ज नहीं है। जब आप अगले बिल चक्र का विश्लेषण करेंगे, तो माह-दर-माह तुलना यहाँ अपने आप दिखेगी।'
                )}
              </p>
            )}
          </div>

          {/* Two-Column Grid: Possible Reasons (Labelled as Estimates) + Practical Energy-Saving Suggestions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {t('Possible Reasons for Increased Usage', 'अधिक खपत के संभावित कारण')}
                </h4>
                <span className="rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                  {t('Estimates Only · Not Direct Meter Data', 'केवल अनुमान · प्रत्यक्ष मीटर माप नहीं')}
                </span>
              </div>

              <div className="space-y-3">
                {analysisResult.ai.possibleIncreaseReasons.map((item, idx) => (
                  <div
                    key={`${item.factor}-${idx}`}
                    className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.factor}</p>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {t('Practical Energy-Saving Suggestions', 'व्यावहारिक बिजली बचत सुझाव')}
                </h4>
              </div>

              <ul className="space-y-2.5">
                {analysisResult.ai.savingSuggestions.map((tip, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/60 p-3 text-xs sm:text-sm text-slate-800 dark:text-slate-200"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Indicative Solar Guidance (Never Claims Guaranteed Savings) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sun className="h-5 w-5 text-amber-500" />
                <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {t('Indicative Rooftop Solar Guidance', 'संकेतात्मक रूफटॉप सोलर मार्गदर्शन')}
                </h4>
              </div>
              <span className="rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                {t('Indicative Estimate · Savings Not Guaranteed', 'संकेतात्मक अनुमान · बचत की गारंटी नहीं')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-lg bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-900/60 p-3.5">
                <p className="text-xs text-slate-600 dark:text-slate-400">{t('Indicative System Size', 'संकेतात्मक क्षमता')}</p>
                <p className="font-mono text-lg font-bold text-[#0B1F3A] dark:text-white tabular-nums mt-0.5">
                  ~{analysisResult.indicativeSolar.recommendedKw} {t('kW', 'किलोवाट')}
                </p>
              </div>
              <div className="rounded-lg bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-900/60 p-3.5">
                <p className="text-xs text-slate-600 dark:text-slate-400">{t('Indicative Generation', 'संकेतात्मक उत्पादन')}</p>
                <p className="font-mono text-lg font-bold text-teal-700 dark:text-teal-400 tabular-nums mt-0.5">
                  ~{analysisResult.indicativeSolar.monthlyGenerationKwh} {t('kWh/mo', 'यूनिट/माह')}
                </p>
              </div>
              <div className="rounded-lg bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-900/60 p-3.5">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t('Indicative Monthly Offset Range', 'संकेतात्मक मासिक बचत सीमा')}
                </p>
                <p className="font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                  {formatInr(analysisResult.indicativeSolar.monthlySavingMinInr)} –{' '}
                  {formatInr(analysisResult.indicativeSolar.monthlySavingMaxInr)}
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {analysisResult.ai.indicativeSolarGuidance}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-2xl">
                {analysisResult.indicativeSolar.disclaimer}
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  to="/app/solar"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60"
                >
                  <Sun className="h-3.5 w-3.5" />
                  <span>{t('Open Full Solar Calculator', 'पूरा सोलर कैलकुलेटर खोलें')}</span>
                </Link>
                {reviewedBill?.officialPortalUrl && (
                  <a
                    href={reviewedBill.officialPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    <span>{t('Official DISCOM Portal', 'आधिकारिक बिजली कंपनी पोर्टल')}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
