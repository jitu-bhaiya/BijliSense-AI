import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  GitCompareArrows,
  Languages,
  Loader2,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Zap,
  MessageSquare,
} from 'lucide-react';
import BillPaymentModal from '../components/BillPaymentModal.tsx';
import BillScanner from '../components/BillScanner.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { electricityApi, toolsApi } from '../services/api.ts';
import type { ApplianceItem, BillAnalysis, BillScanResult, SlabCalculationResult, WhatIfResult } from '../types/index.ts';
import {
  APPLIANCE_PRESETS,
  COMMON_PROVIDERS_BY_STATE,
  INDIAN_STATES,
  formatInr,
} from '../utils/indianStates.ts';
import { translateApplianceName, translateState } from '../utils/i18nHelpers.ts';

const fieldCls =
  'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600';

export default function BillAnalyzerPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const currentMonth = new Date().toISOString().slice(0, 7);

  const [billingMonth, setBillingMonth] = useState(currentMonth);
  const [billingDays, setBillingDays] = useState('30');
  const [unitsKwh, setUnitsKwh] = useState('340');
  const [billAmountInr, setBillAmountInr] = useState('2650');
  const [state, setState] = useState(user?.profile?.state || 'Karnataka');
  const [provider, setProvider] = useState(user?.profile?.electricityProvider || '');
  const [familyMembers, setFamilyMembers] = useState(user?.profile?.familyMembers || 4);
  const [dueDate, setDueDate] = useState('');
  const [meterNumber, setMeterNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [appliances, setAppliances] = useState<ApplianceItem[]>([
    { name: '1.5 Ton Split AC', quantity: 1, dailyHours: 5, wattage: 1500, starRating: 3 },
    { name: 'Double-Door Refrigerator', quantity: 1, dailyHours: 24, wattage: 160, starRating: 3 },
  ]);

  const [autoFilledFields, setAutoFilledFields] = useState<string[]>([]);
  const [explanationLanguage, setExplanationLanguage] = useState<'en' | 'hi'>(language);
  const [previousBills, setPreviousBills] = useState<BillAnalysis[]>([]);
  const [slabPreview, setSlabPreview] = useState<SlabCalculationResult | null>(null);
  const [reductionKwh, setReductionKwh] = useState(45);
  const [whatIf, setWhatIf] = useState<WhatIfResult | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BillAnalysis | null>(null);
  const [payModalOpen, setPayModalOpen] = useState(false);

  const parsedUnits = Number(unitsKwh) || 0;
  const parsedAmount = Number(billAmountInr) || 0;
  const parsedDays = Math.min(95, Math.max(10, Number(billingDays) || 30));
  const liveDailyKwh = parsedUnits > 0 ? (parsedUnits / parsedDays).toFixed(2) : '0.00';
  const liveRate = parsedUnits > 0 && parsedAmount > 0 ? (parsedAmount / parsedUnits).toFixed(2) : '0.00';

  const suggestedProviders = COMMON_PROVIDERS_BY_STATE[state] || [];

  useEffect(() => {
    setExplanationLanguage(language);
  }, [language]);

  useEffect(() => {
    electricityApi
      .history()
      .then((res) => setPreviousBills(res.analyses || []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (parsedUnits <= 0) {
      setSlabPreview(null);
      setWhatIf(null);
      return;
    }
    const timer = window.setTimeout(() => {
      Promise.all([
        toolsApi.slabPreview(state, parsedUnits).catch(() => null),
        toolsApi.whatIf(state, parsedUnits, reductionKwh).catch(() => null),
      ]).then(([slabRes, whatIfRes]) => {
        if (slabRes) setSlabPreview(slabRes.slab);
        if (whatIfRes) setWhatIf(whatIfRes);
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [state, parsedUnits, reductionKwh]);

  const handleLoadDemoSpike = () => {
    setError(null);
    setBillingMonth(currentMonth);
    setBillingDays('30');
    setUnitsKwh('468');
    setBillAmountInr('3740');
    setState('Karnataka');
    setProvider('BESCOM');
    setFamilyMembers(4);
    const nextDue = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    setDueDate(nextDue);
    setMeterNumber('CA-88241092');
    setNotes('Summer AC + 2 geysers running daily');
    setAppliances([
      { name: '1.5 Ton Split AC', quantity: 1, dailyHours: 7, wattage: 1500, starRating: 3 },
      { name: '25L Storage Geyser', quantity: 2, dailyHours: 1.5, wattage: 2000, starRating: 3 },
      { name: 'Double-Door Refrigerator', quantity: 1, dailyHours: 24, wattage: 170, starRating: 3 },
    ]);
    setAutoFilledFields(['unitsKwh', 'billAmountInr', 'dueDate', 'billingMonth', 'billingDays']);
  };

  useEffect(() => {
    if (autoFilledFields.length === 0) return;
    const timer = window.setTimeout(() => setAutoFilledFields([]), 3000);
    return () => window.clearTimeout(timer);
  }, [autoFilledFields]);

  const handleBillExtracted = (ext: BillScanResult) => {
    setError(null);
    const updated: string[] = [];

    if (ext.unitsKwh && ext.unitsKwh > 0) {
      setUnitsKwh(String(Math.round(ext.unitsKwh)));
      updated.push('unitsKwh');
    }
    if (ext.billAmountInr && ext.billAmountInr > 0) {
      setBillAmountInr(String(Math.round(ext.billAmountInr)));
      updated.push('billAmountInr');
    }
    if (ext.billingMonth && /^\d{4}-\d{2}$/.test(ext.billingMonth)) {
      setBillingMonth(ext.billingMonth);
      updated.push('billingMonth');
    }
    if (ext.billingDays && ext.billingDays >= 10 && ext.billingDays <= 95) {
      setBillingDays(String(ext.billingDays));
      updated.push('billingDays');
    }
    if (ext.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(ext.dueDate)) {
      setDueDate(ext.dueDate);
      updated.push('dueDate');
    }
    if (ext.meterNumber) {
      setMeterNumber(ext.meterNumber);
      updated.push('meterNumber');
    }
    if (ext.provider) {
      setProvider(ext.provider);
      updated.push('provider');
    }
    if (ext.state) {
      const matched = INDIAN_STATES.find(
        (s) => s.toLowerCase() === ext.state!.trim().toLowerCase() || ext.state!.toLowerCase().includes(s.toLowerCase())
      );
      if (matched) {
        setState(matched);
        updated.push('state');
      }
    }

    setAutoFilledFields(updated);
  };

  const handleAddPreset = (presetName: string) => {
    const preset = APPLIANCE_PRESETS.find((p) => p.name === presetName);
    if (!preset) return;
    setAppliances((prev) => [...prev, { ...preset }]);
  };

  const handleAddCustom = () => {
    setAppliances((prev) => [
      ...prev,
      { name: 'Other Appliance', quantity: 1, dailyHours: 2, wattage: 200, starRating: 3 },
    ]);
  };

  const handleRemoveAppliance = (idx: number) => {
    setAppliances((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateAppliance = (idx: number, field: keyof ApplianceItem, value: string | number) => {
    setAppliances((prev) =>
      prev.map((ap, i) => (i === idx ? { ...ap, [field]: value } : ap))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (parsedUnits <= 0 || parsedAmount <= 0) {
      setError(
        t(
          'Please enter valid positive numbers for monthly units (kWh) and bill amount (₹).',
          'कृपया मासिक यूनिट और बिल राशि (₹) के लिए सही संख्या दर्ज करें।'
        )
      );
      return;
    }

    setLoading(true);
    try {
      const res = await electricityApi.analyze({
        billingMonth,
        billingDays: parsedDays,
        unitsKwh: parsedUnits,
        billAmountInr: parsedAmount,
        state,
        provider,
        familyMembers,
        dueDate: dueDate || undefined,
        meterNumber: meterNumber || undefined,
        notes,
        explanationLanguage,
        appliances,
      });
      setResult(res.analysis);
      electricityApi
        .history()
        .then((h) => setPreviousBills(h.analyses || []))
        .catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Unable to analyze bill.', 'बिल का विश्लेषण नहीं हो सका।'));
    } finally {
      setLoading(false);
    }
  };

  const baselinePreviousBill =
    previousBills.find((b) => b.billingMonth !== billingMonth) || previousBills[0] || null;

  const liveComparisonDeltaInr =
    baselinePreviousBill && parsedAmount > 0
      ? Math.round(parsedAmount - baselinePreviousBill.billAmountInr)
      : null;
  const liveComparisonDeltaKwh =
    baselinePreviousBill && parsedUnits > 0
      ? Number((parsedUnits - baselinePreviousBill.unitsKwh).toFixed(1))
      : null;
  const liveComparisonPct =
    baselinePreviousBill && baselinePreviousBill.billAmountInr > 0 && parsedAmount > 0
      ? Number((((parsedAmount - baselinePreviousBill.billAmountInr) / baselinePreviousBill.billAmountInr) * 100).toFixed(1))
      : null;

  return (
    <div className="space-y-6">
      {/* Flagship 3-Step Workflow Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono font-semibold text-teal-700 dark:text-teal-400">
            <span className="px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800">
              {t('1. Bill Scanner (Gemini Vision)', '1. बिल स्कैनर (स्मार्ट स्कैन)')}
            </span>
            <span aria-hidden="true">→</span>
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {t('2. Bill Comparison', '2. बिल तुलना')}
            </span>
            <span aria-hidden="true">→</span>
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {t('3. AI Explanation (EN / HI)', '3. एआई विश्लेषण (हिन्दी / अंग्रेज़ी)')}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {t(
              'Scan your electricity bill, compare month-on-month cost jumps, and get a plain-language explanation of what drove your bill.',
              'अपना बिजली बिल स्कैन करें, पिछले महीनों से तुलना करें और आसान भाषा में जानें कि बिल क्यों बढ़ा।'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadDemoSpike}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] dark:text-teal-200 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900/50 border border-teal-300 dark:border-teal-800 rounded-lg transition-colors shrink-0"
        >
          <Sparkles className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
          <span>{t('Load Sample Spike Bill (Demo)', 'सैंपल बढ़ा हुआ बिल भरें (डेमो)')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {t('Step 1 · Scan or Enter Electricity Bill', 'चरण 1 · बिल स्कैन करें या विवरण भरें')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t(
              'Capture/upload a bill photo or verify fields below before running comparison & AI explanation.',
              'बिल की फोटो अपलोड करें या नीचे विवरण जांचकर तुलना व एआई विश्लेषण शुरू करें।'
            )}
          </p>
        </div>

        {/* Dedicated AI Bill Photo / Camera / PDF Scanner */}
        <BillScanner
          onExtracted={handleBillExtracted}
          onError={(msg) => setError(msg)}
        />

        {error && (
          <div className="flex items-start gap-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-3 text-sm text-red-800 dark:text-red-300">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-1">
            <label htmlFor="bill-month" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Billing Month', 'बिल माह')}
            </label>
            <input
              id="bill-month"
              type="month"
              required
              value={billingMonth}
              onChange={(e) => setBillingMonth(e.target.value)}
              className={`${fieldCls} ${autoFilledFields.includes('billingMonth') ? 'ring-2 ring-emerald-500 border-emerald-500' : ''}`}
            />
          </div>

          <div className="sm:col-span-1">
            <label htmlFor="bill-days" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Cycle Days', 'बिल दिवस')}
            </label>
            <input
              id="bill-days"
              type="number"
              min={10}
              max={95}
              required
              value={billingDays}
              onChange={(e) => setBillingDays(e.target.value)}
              title={t('30 for monthly, 60 for bi-monthly bills', 'मासिक बिल के लिए 30, द्वि-मासिक के लिए 60')}
              className={`${fieldCls} font-mono tabular-nums ${autoFilledFields.includes('billingDays') ? 'ring-2 ring-emerald-500 border-emerald-500' : ''}`}
            />
          </div>

          <div className="sm:col-span-1">
            <label htmlFor="bill-units" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Total Units (kWh)', 'कुल यूनिट')}
            </label>
            <input
              id="bill-units"
              type="number"
              min={1}
              max={20000}
              required
              value={unitsKwh}
              onChange={(e) => setUnitsKwh(e.target.value)}
              className={`${fieldCls} font-mono tabular-nums ${autoFilledFields.includes('unitsKwh') ? 'ring-2 ring-emerald-500 border-emerald-500' : ''}`}
            />
          </div>

          <div className="sm:col-span-1">
            <label htmlFor="bill-amount" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Bill Amount (₹)', 'बिल राशि (₹)')}
            </label>
            <input
              id="bill-amount"
              type="number"
              min={1}
              max={500000}
              required
              value={billAmountInr}
              onChange={(e) => setBillAmountInr(e.target.value)}
              className={`${fieldCls} font-mono tabular-nums ${autoFilledFields.includes('billAmountInr') ? 'ring-2 ring-emerald-500 border-emerald-500' : ''}`}
            />
          </div>
        </div>

        {/* Live Calculation Preview */}
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div>
            <span className="text-slate-500 dark:text-slate-400">{t(`Daily Avg (${parsedDays}d): `, `दैनिक औसत (${parsedDays} दिन): `)}</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {liveDailyKwh} {t('kWh/day', 'यूनिट/दिन')}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">{t('Effective Avg Rate: ', 'प्रभावी औसत दर: ')}</span>
            <span className="font-mono font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
              ₹{liveRate}/{t('kWh', 'यूनिट')}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="bill-state" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('State', 'राज्य')}
            </label>
            <select
              id="bill-state"
              value={state}
              onChange={(e) => setState(e.target.value)}
              className={fieldCls}
            >
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s}>
                  {translateState(s, language)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="bill-provider" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Provider (Optional)', 'बिजली कंपनी (वैकल्पिक)')}
            </label>
            <input
              id="bill-provider"
              type="text"
              list="bill-provider-options"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              placeholder={suggestedProviders[0] || t('e.g., BESCOM', 'जैसे: बिजली कंपनी का नाम')}
              className={fieldCls}
            />
            <datalist id="bill-provider-options">
              {suggestedProviders.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="bill-family" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Family Members', 'परिवार के सदस्य')}
            </label>
            <input
              id="bill-family"
              type="number"
              min={1}
              max={20}
              value={familyMembers}
              onChange={(e) => setFamilyMembers(Number(e.target.value) || 1)}
              className={`${fieldCls} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="bill-due-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Payment Due Date (Optional, sets alert)', 'अंतिम तिथि (वैकल्पिक, अलर्ट हेतु)')}
            </label>
            <input
              id="bill-due-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={`${fieldCls} ${autoFilledFields.includes('dueDate') ? 'ring-2 ring-emerald-500 border-emerald-500' : ''}`}
            />
          </div>
          <div>
            <label htmlFor="bill-meter-no" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Consumer / Meter Number (Optional)', 'उपभोक्ता / मीटर नंबर (वैकल्पिक)')}
            </label>
            <input
              id="bill-meter-no"
              type="text"
              value={meterNumber}
              onChange={(e) => setMeterNumber(e.target.value)}
              placeholder={t('e.g., CA-90812411', 'जैसे: 90812411')}
              className={fieldCls}
            />
          </div>
        </div>

        {/* Live State Tariff Slab & Free-Unit Cross Alert */}
        {slabPreview && (
          <div
            className={`rounded-xl border p-4 space-y-2.5 text-xs ${
              slabPreview.alertLevel === 'crossed'
                ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-800'
                : slabPreview.alertLevel === 'warning'
                  ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                {slabPreview.alertLevel !== 'ok' && (
                  <AlertTriangle
                    className={`h-4 w-4 shrink-0 ${
                      slabPreview.alertLevel === 'crossed'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  />
                )}
                <span>{translateState(slabPreview.state, language)} {t('Tariff Slab & Free-Unit Check', 'टैरिफ स्लैब व फ्री-यूनिट जांच')}</span>
              </div>
              <span className="font-mono font-semibold text-teal-800 dark:text-teal-300 tabular-nums">
                {t('Est. Slab Bill:', 'अनुमानित स्लैब बिल:')} {formatInr(slabPreview.estimatedTotalInr)}
              </span>
            </div>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{slabPreview.alertMessage}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {slabPreview.discomNote} · {t('Current marginal rate:', 'वर्तमान मार्जिनल दर:')} ₹{slabPreview.marginalRateInr}/{t('kWh', 'यूनिट')} · {t('Fixed charge', 'फिक्स्ड चार्ज')} ~₹{slabPreview.fixedChargeInr}
            </p>

            {/* Interactive What-If Slab Simulator */}
            <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                  <span>{t('What-If Bill Drop Simulator', 'संभावित बिल बचत सिम्युलेटर')}</span>
                </span>
                {whatIf && (
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {t('Save', 'बचत')} {formatInr(whatIf.rupeesSavedInr)}/{t('mo', 'माह')} (-{whatIf.pctReduction}%) → {t('New Est.', 'नया अनुमान')}{' '}
                    {formatInr(whatIf.simulatedSlab.estimatedTotalInr)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: t('-45 kWh (AC 1hr/d less)', '-45 यूनिट (एसी 1 घंटा कम)'), kwh: 45 },
                  { label: t('-25 kWh (Geyser timer)', '-25 यूनिट (गीज़र टाइमर)'), kwh: 25 },
                  { label: t('-15 kWh (BLDC fans)', '-15 यूनिट (बीएलडीसी पंखे)'), kwh: 15 },
                ].map((preset) => (
                  <button
                    key={preset.kwh}
                    type="button"
                    onClick={() => setReductionKwh(preset.kwh)}
                    className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                      reductionKwh === preset.kwh
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                <div className="flex items-center gap-1 ml-auto">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">{t('Cut:', 'कटौती:')}</span>
                  <input
                    type="number"
                    min={0}
                    max={parsedUnits}
                    value={reductionKwh}
                    onChange={(e) => setReductionKwh(Math.max(0, Number(e.target.value) || 0))}
                    aria-label="Simulated kWh reduction"
                    className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[11px] font-mono text-slate-900 dark:text-slate-100"
                  />
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">{t('kWh', 'यूनिट')}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Appliances */}
        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('Appliance Details (Optional)', 'उपकरणों का विवरण (वैकल्पिक)')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('Helps pinpoint which appliance drives your bill', 'यह जानने में मदद करता है कि किस उपकरण से बिल बढ़ा')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Add preset appliance"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    handleAddPreset(e.target.value);
                    e.target.value = '';
                  }
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
              >
                <option value="">{t('+ Add Preset', '+ उपकरण जोड़ें')}</option>
                {APPLIANCE_PRESETS.map((p) => (
                  <option key={p.name} value={p.name}>
                    {translateApplianceName(p.name, language)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddCustom}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('Custom', 'अन्य जोड़ें')}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {appliances.map((ap, idx) => (
              <div
                key={`${ap.name}-${idx}`}
                className="grid grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-xs"
              >
                <input
                  type="text"
                  value={ap.name}
                  onChange={(e) => handleUpdateAppliance(idx, 'name', e.target.value)}
                  aria-label="Appliance name"
                  className="col-span-5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-slate-900 dark:text-slate-100"
                />
                <div className="col-span-2">
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={ap.quantity}
                    onChange={(e) => handleUpdateAppliance(idx, 'quantity', Number(e.target.value) || 1)}
                    title={t('Quantity', 'संख्या')}
                    aria-label="Quantity"
                    className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-2 py-1 font-mono text-center"
                  />
                </div>
                <div className="col-span-2">
                  <input
                    type="number"
                    min={0.5}
                    max={24}
                    step={0.5}
                    value={ap.dailyHours}
                    onChange={(e) => handleUpdateAppliance(idx, 'dailyHours', Number(e.target.value) || 1)}
                    title={t('Hours per day', 'घंटे/दिन')}
                    aria-label="Hours per day"
                    className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-2 py-1 font-mono text-center"
                  />
                </div>
                <div className="col-span-2">
                  <input
                    type="number"
                    min={5}
                    max={8000}
                    value={ap.wattage}
                    onChange={(e) => handleUpdateAppliance(idx, 'wattage', Number(e.target.value) || 100)}
                    title={t('Watts', 'वाट')}
                    aria-label="Wattage"
                    className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-2 py-1 font-mono text-center"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveAppliance(idx)}
                  aria-label="Remove appliance"
                  className="col-span-1 flex justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            {appliances.length > 0 && (
              <div className="grid grid-cols-12 gap-2 px-2.5 text-[11px] text-slate-400 dark:text-slate-500">
                <span className="col-span-5">{t('Appliance', 'उपकरण')}</span>
                <span className="col-span-2 text-center">{t('Qty', 'संख्या')}</span>
                <span className="col-span-2 text-center">{t('Hrs/day', 'घंटे/दिन')}</span>
                <span className="col-span-2 text-center">{t('Watts', 'वाट')}</span>
              </div>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="bill-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            {t('Notes (Optional)', 'नोट्स (वैकल्पिक)')}
          </label>
          <input
            id="bill-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('e.g., Guests visited for 10 days, extra AC use', 'उदा., 10 दिन मेहमान आए, एसी ज़्यादा चला')}
            className={fieldCls}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <Languages className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            <span>{t('AI Explanation Language', 'एआई विश्लेषण की भाषा')}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setExplanationLanguage('en')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                explanationLanguage === 'en'
                  ? 'bg-[#0B1F3A] dark:bg-teal-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              {t('English', 'अंग्रेज़ी')}
            </button>
            <button
              type="button"
              onClick={() => setExplanationLanguage('hi')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                explanationLanguage === 'hi'
                  ? 'bg-[#0B1F3A] dark:bg-teal-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              हिन्दी
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-60"
        >
          {loading
            ? t('Comparing Bills & Generating AI Explanation...', 'बिल तुलना व एआई विश्लेषण तैयार हो रहा है...')
            : t('Compare Bill & Generate AI Explanation', 'बिल तुलना व एआई विश्लेषण देखें')}
        </button>
      </form>

      {/* Right Result Panel: Step 2 (Comparison) + Step 3 (AI Explanation) */}
      <div className="lg:col-span-6 space-y-5">
        {loading && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
            <Zap className="h-8 w-8 text-teal-600 dark:text-teal-400 mx-auto animate-pulse" />
            <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t('Comparing against past cycles & generating Gemini explanation...', 'पिछले बिलों से तुलना व एआई विश्लेषण तैयार हो रहा है...')}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('Checking tariff slabs, appliance load shares, and month-on-month deltas.', 'टैरिफ स्लैब, उपकरण भार और मासिक अंतर की जांच हो रही है।')}
            </p>
          </div>
        )}

        {!loading && !result && (
          <div className="space-y-5">
            {/* Live Pre-Submit Bill Comparison Preview */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-[#0B1F3A] dark:text-white flex items-center gap-2">
                  <GitCompareArrows className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                  <span>{t('Step 2 · Live Bill Comparison Preview', 'चरण 2 · लाइव बिल तुलना पूर्वावलोकन')}</span>
                </h3>
                {liveComparisonPct !== null && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-mono font-semibold px-2 py-0.5 rounded ${
                      liveComparisonPct > 0
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                        : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    }`}
                  >
                    {liveComparisonPct > 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                    {liveComparisonPct > 0 ? `+${liveComparisonPct}%` : `${liveComparisonPct}%`} {t('vs prev', 'पिछले से')}
                  </span>
                )}
              </div>

              {baselinePreviousBill ? (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-teal-50/60 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 p-3 space-y-1">
                    <span className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
                      {t('Current Bill', 'वर्तमान बिल')} ({billingMonth})
                    </span>
                    <p className="font-mono text-lg font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                      {parsedAmount > 0 ? formatInr(parsedAmount) : '—'}
                    </p>
                    <p className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                      {parsedUnits > 0 ? `${parsedUnits} ${t('kWh', 'यूनिट')}` : '—'} · ₹{liveRate}/{t('kWh', 'यूनिट')}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {t('Previous Saved', 'पिछला सेव बिल')} ({baselinePreviousBill.billingMonth})
                    </span>
                    <p className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatInr(baselinePreviousBill.billAmountInr)}
                    </p>
                    <p className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      {baselinePreviousBill.unitsKwh} {t('kWh', 'यूनिट')} · ₹{baselinePreviousBill.effectiveRateInr}/{t('kWh', 'यूनिट')}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    'Once you save your first bill, every future scan automatically compares against your previous cycle.',
                    'पहला बिल सहेजने के बाद हर नया स्कैन अपने आप पिछले महीने से तुलना करेगा।'
                  )}
                </p>
              )}

              {liveComparisonDeltaInr !== null && liveComparisonDeltaKwh !== null && (
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 rounded-lg px-3 py-2 border border-slate-200 dark:border-slate-800">
                  {t('Difference:', 'अंतर:')}{' '}
                  <strong className="font-mono">
                    {liveComparisonDeltaInr >= 0 ? `+${formatInr(liveComparisonDeltaInr)}` : formatInr(liveComparisonDeltaInr)}
                  </strong>{' '}
                  ({liveComparisonDeltaKwh >= 0 ? `+${liveComparisonDeltaKwh}` : liveComparisonDeltaKwh} {t('kWh', 'यूनिट')}).{' '}
                  {t(
                    'Click Compare Bill & Generate AI Explanation to uncover why.',
                    'कारण जानने के लिए "बिल तुलना व एआई विश्लेषण देखें" बटन दबाएं।'
                  )}
                </p>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3.5">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t('Step 3 · What Gemini AI Will Explain', 'चरण 3 · एआई आपको क्या समझाएगा')}
              </h3>
              <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" />
                  <span>
                    {t(
                      'Plain-language explanation in English or Hindi showing why your bill moved up or down.',
                      'सरल हिन्दी या अंग्रेज़ी में बिल बढ़ने या घटने का पूरा विश्लेषण।'
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" />
                  <span>
                    {t(
                      `Exact ${state} slab charges and which appliances consumed the highest share.`,
                      `${translateState(state, language)} के स्लैब शुल्क और किस उपकरण ने सबसे ज़्यादा बिजली खर्च की।`
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" />
                  <span>
                    {t(
                      'Top practical steps to lower next month’s bill immediately.',
                      'अगले महीने का बिजली बिल तुरंत कम करने के व्यावहारिक उपाय।'
                    )}
                  </span>
                </li>
              </ul>
            </div>
          </div>
        )}

        {!loading && result && (
          <div className="space-y-5">
            {/* Step 2: Bill Comparison Card */}
            {result.comparison && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
                    <GitCompareArrows className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                    <span>{t('Step 2 · Bill Comparison', 'चरण 2 · बिल तुलना')}</span>
                  </h3>
                  {result.comparison.hasPreviousBill && result.comparison.billDeltaPct !== null ? (
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-mono font-semibold px-2.5 py-1 rounded-md ${
                        result.comparison.billDeltaPct > 0
                          ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800'
                          : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      }`}
                    >
                      {result.comparison.billDeltaPct > 0 ? (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowDownRight className="h-3.5 w-3.5" />
                      )}
                      {result.comparison.billDeltaPct > 0
                        ? `+${result.comparison.billDeltaPct}% (+${formatInr(result.comparison.billDeltaInr || 0)})`
                        : `${result.comparison.billDeltaPct}% (${formatInr(result.comparison.billDeltaInr || 0)})`}
                    </span>
                  ) : (
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {t(`vs ${result.comparison.typicalIndianHomeKwh} kWh typical home`, `${result.comparison.typicalIndianHomeKwh} यूनिट सामान्य घर की तुलना में`)}
                    </span>
                  )}
                </div>

                {result.comparison.hasPreviousBill &&
                result.comparison.previousBillAmountInr !== null &&
                result.comparison.previousUnitsKwh !== null ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800 p-3 space-y-1">
                        <span className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
                          {t('This Bill', 'यह बिल')} ({result.billingMonth})
                        </span>
                        <p className="font-mono text-lg font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                          {formatInr(result.billAmountInr)}
                        </p>
                        <p className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                          {result.unitsKwh} {t('kWh', 'यूनिट')} · ₹{result.effectiveRateInr}/{t('kWh', 'यूनिट')}
                        </p>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {t('Previous', 'पिछला')} ({result.comparison.previousBillMonth})
                        </span>
                        <p className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatInr(result.comparison.previousBillAmountInr)}
                        </p>
                        <p className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                          {result.comparison.previousUnitsKwh} {t('kWh', 'यूनिट')} · ₹{result.comparison.previousEffectiveRateInr}/{t('kWh', 'यूनिट')}
                        </p>
                      </div>
                    </div>

                    {/* Visual comparison bars */}
                    {(() => {
                      const maxAmt = Math.max(result.billAmountInr, result.comparison.previousBillAmountInr, 1);
                      const currW = Math.round((result.billAmountInr / maxAmt) * 100);
                      const prevW = Math.round((result.comparison.previousBillAmountInr / maxAmt) * 100);
                      return (
                        <div className="space-y-1.5 text-[11px]">
                          <div className="flex items-center gap-2">
                            <span className="w-16 font-mono text-slate-500 dark:text-slate-400 shrink-0">{t('Current', 'वर्तमान')}</span>
                            <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div className="h-full bg-teal-600 rounded-full" style={{ width: `${currW}%` }} />
                            </div>
                            <span className="w-16 text-right font-mono font-semibold tabular-nums">
                              {result.unitsKwh} {t('kWh', 'यूनिट')}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="w-16 font-mono text-slate-500 dark:text-slate-400 shrink-0">{t('Previous', 'पिछला')}</span>
                            <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div className="h-full bg-slate-400 dark:bg-slate-600 rounded-full" style={{ width: `${prevW}%` }} />
                            </div>
                            <span className="w-16 text-right font-mono font-semibold tabular-nums">
                              {result.comparison.previousUnitsKwh} {t('kWh', 'यूनिट')}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800 p-3 space-y-1">
                      <span className="text-[11px] font-medium text-teal-800 dark:text-teal-300">{t('Your Bill', 'आपका बिल')}</span>
                      <p className="font-mono text-lg font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                        {result.unitsKwh} {t('kWh', 'यूनिट')} ({formatInr(result.billAmountInr)})
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {t(`Typical ${result.familyMembers}-Person Home`, `सामान्य ${result.familyMembers} सदस्यीय घर`)}
                      </span>
                      <p className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                        ~{result.comparison.typicalIndianHomeKwh} {t('kWh', 'यूनिट')}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {result.comparison.vsTypicalHomePct > 0
                          ? `${result.comparison.vsTypicalHomePct}% ${t('above baseline', 'औसत से अधिक')}`
                          : `${Math.abs(result.comparison.vsTypicalHomePct)}% ${t('below baseline', 'औसत से कम')}`}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Step 3: Gemini AI Explanation Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {result.billingMonth} · {translateState(result.state, language)} {result.provider ? `· ${result.provider}` : ''}
                  </p>
                  <h3 className="font-display text-xl font-bold text-[#0B1F3A] dark:text-white mt-0.5 flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                    <span>{t('Step 3 · Gemini AI Explanation', 'चरण 3 · एआई विश्लेषण')}</span>
                  </h3>
                </div>
                <span className="text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-3 py-1 rounded-md">
                  {result.efficiencyLabel}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('Units', 'यूनिट')}</p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">{result.unitsKwh} {t('kWh', 'यूनिट')}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('Total Bill', 'कुल बिल')}</p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatInr(result.billAmountInr)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('Daily Avg', 'दैनिक औसत')}</p>
                  <p className="font-mono font-semibold text-teal-700 dark:text-teal-400 tabular-nums">{result.avgDailyKwh} {t('kWh/d', 'यूनिट/दिन')}</p>
                </div>
              </div>

              <div className="rounded-lg bg-teal-50/50 dark:bg-teal-950/25 border border-teal-200/80 dark:border-teal-900 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                    {result.explanationLanguage === 'hi' ? 'सरल हिंदी में विश्लेषण' : t('Why Your Bill Looks Like This', 'आपका बिल ऐसा क्यों है')}
                  </h4>
                  <span className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                    {result.explanationLanguage === 'hi' ? 'हिन्दी' : t('English', 'अंग्रेज़ी')}
                  </span>
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                  {result.plainSummary}
                </p>
              </div>

              {result.slabBreakdown && (
                <div className="space-y-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                      {translateState(result.slabBreakdown.state, language)} {t('Slab Breakdown', 'स्लैब विवरण')}
                    </h4>
                    <span className="text-xs font-mono text-teal-700 dark:text-teal-400 tabular-nums">
                      {t('Marginal', 'मार्जिनल')} ₹{result.slabBreakdown.marginalRateInr}/{t('kWh', 'यूनिट')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{result.slabBreakdown.alertMessage}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                    {result.slabBreakdown.breakdown.map((b) => (
                      <div
                        key={b.label}
                        className="flex items-center justify-between rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs"
                      >
                        <span className="text-slate-600 dark:text-slate-300">
                          {b.label} ({b.unitsInSlab} {t('u @', 'यूनिट ·')} ₹{b.ratePerUnit})
                        </span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                          {formatInr(b.amountInr)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('Appliance Share Breakdown', 'उपकरणों के अनुसार बिजली हिस्सेदारी')}
                </h4>
                {result.highConsumptionAreas.map((area) => (
                  <div key={area.area} className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white">
                      <span>{area.area}</span>
                      <span className="font-mono text-teal-700 dark:text-teal-400 tabular-nums">~{area.estimatedSharePercent}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-teal-600 rounded-full"
                        style={{ width: `${Math.min(100, Math.max(4, area.estimatedSharePercent))}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{area.reason}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('Practical Saving Suggestions', 'बचत के व्यावहारिक सुझाव')}
                </h4>
                <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                  {result.savingSuggestions.map((tip, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setPayModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>{t('Pay Electricity Bill', 'बिजली बिल भरें')} ({formatInr(result.billAmountInr)})</span>
                </button>
                <Link
                  to="/app/assistant"
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-lg"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>{t('Ask Follow-Up in AI Chat', 'एआई चैट में आगे पूछें')}</span>
                </Link>
                <Link
                  to="/app/reports"
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                >
                  <span>{t('View History & Reports', 'इतिहास व रिपोर्ट देखें')}</span>
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
      </div>

      <BillPaymentModal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        initialBill={
          result
            ? {
                billId: result.billId,
                providerName: result.provider || `${result.state} DISCOM`,
                consumerNumber: result.meterNumber || meterNumber || '',
                billingMonth: result.billingMonth,
                dueDate: result.dueDate || dueDate || null,
                amountInr: result.billAmountInr,
                state: result.state,
              }
            : null
        }
      />
    </div>
  );
}
