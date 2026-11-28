import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  ExternalLink,
  Info,
  Leaf,
  Sun,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { useTheme } from '../contexts/ThemeContext.tsx';
import { govHelpApi } from '../services/api.ts';
import type {
  ExistingSolarStatus,
  SolarSubsidyCalculationResponse,
  SolarSubsidyConnectionType,
} from '../types/index.ts';
import { INDIAN_STATES, formatInr } from '../utils/indianStates.ts';
import { translateState } from '../utils/i18nHelpers.ts';

export default function SolarSubsidyCalculatorPage() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { language, t } = useLanguage();

  const [state, setState] = useState<string>(user?.profile?.state || 'Karnataka');
  const [city, setCity] = useState<string>(user?.profile?.city || 'Bengaluru');
  const [monthlyBillInr, setMonthlyBillInr] = useState<string>('2800');
  const [monthlyKwh, setMonthlyKwh] = useState<string>('340');
  const [rooftopAreaSqft, setRooftopAreaSqft] = useState<string>(
    user?.profile?.rooftopAreaSqft ? String(user.profile.rooftopAreaSqft) : '350'
  );
  const [existingSolarStatus, setExistingSolarStatus] = useState<ExistingSolarStatus>('none');
  const [connectionType, setConnectionType] = useState<SolarSubsidyConnectionType>('residential');

  const [result, setResult] = useState<SolarSubsidyCalculationResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const isDark = theme === 'dark';
  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    borderRadius: '10px',
    border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    color: isDark ? '#F1F5F9' : '#0F172A',
    fontSize: '12px',
  };

  const runCalculation = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const payload = {
        state,
        city: city.trim() || state,
        monthlyBillInr: Math.max(50, Number(monthlyBillInr) || 0),
        monthlyKwh: Math.max(10, Number(monthlyKwh) || 0),
        rooftopAreaSqft: Math.max(50, Number(rooftopAreaSqft) || 0),
        existingSolarStatus,
        connectionType,
      };
      const data = await govHelpApi.calculateSolarSubsidy(payload);
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('Unable to calculate solar subsidy estimate.', 'सोलर सब्सिडी अनुमान की गणना नहीं हो सकी।')
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runCalculation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/app/gov-help"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t('Back to Government Benefits & Help', 'सरकारी लाभ व सहायता केंद्र पर लौटें')}</span>
          </Link>
          <h2 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-white tracking-tight">
            {t('Solar Subsidy Calculator', 'सोलर सब्सिडी कैलकुलेटर')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {t(
              'Deterministic rooftop solar capacity sizing, installation cost, central/state subsidy rules, payback period, and 10-year bill comparison.',
              'रूफटॉप सोलर क्षमता, कुल लागत, केंद्रीय/राज्य सब्सिडी नियम, पेबैक अवधि और 10-वर्षीय बिल तुलना की सटीक गणना।'
            )}
          </p>
        </div>

        <a
          href="https://pmsuryaghar.gov.in/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-teal-500 transition-colors"
        >
          <span>{t('Official PM Surya Ghar Portal', 'आधिकारिक पीएम सूर्य घर पोर्टल')}</span>
          <ExternalLink className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
        </a>
      </div>

      {/* Main Grid: Inputs Left, Results Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Input Form */}
        <form
          onSubmit={runCalculation}
          className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <Calculator className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t('Property & Consumption Inputs', 'संपत्ति व बिजली खपत विवरण')}
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('State / UT', 'राज्य / केंद्रशासित प्रदेश')}
              </label>
              <select
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {translateState(s, language)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('City / Town', 'शहर / कस्बा')}
              </label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={t('e.g. Jaipur, Bengaluru, Lucknow', 'जैसे जयपुर, बेंगलुरु, लखनऊ')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Connection Type', 'कनेक्शन का प्रकार')}
              </label>
              <select
                value={connectionType}
                onChange={(e) => setConnectionType(e.target.value as SolarSubsidyConnectionType)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="residential">{t('Residential (Domestic Household)', 'आवासीय (घरेलू कनेक्शन)')}</option>
                <option value="rwa_group_housing">{t('RWA / Group Housing Society', 'आरडब्ल्यूए / ग्रुप हाउसिंग सोसाइटी')}</option>
                <option value="commercial">{t('Commercial (Shop / Office / Business)', 'कमर्शियल (दुकान / ऑफिस / व्यवसाय)')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Average Monthly Electricity Bill (₹)', 'औसत मासिक बिजली बिल (₹)')}
              </label>
              <input
                type="number"
                required
                min={50}
                max={2000000}
                value={monthlyBillInr}
                onChange={(e) => setMonthlyBillInr(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Avg. Monthly Consumption (Units / kWh)', 'औसत मासिक खपत (यूनिट)')}
              </label>
              <input
                type="number"
                required
                min={10}
                max={100000}
                value={monthlyKwh}
                onChange={(e) => setMonthlyKwh(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Available Shadow-Free Rooftop Area (sq ft)', 'उपलब्ध छाया-मुक्त छत क्षेत्र (वर्ग फुट)')}
              </label>
              <input
                type="number"
                required
                min={50}
                max={100000}
                value={rooftopAreaSqft}
                onChange={(e) => setRooftopAreaSqft(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Existing Solar Installation Status', 'मौजूदा सोलर सिस्टम स्थिति')}
              </label>
              <select
                value={existingSolarStatus}
                onChange={(e) => setExistingSolarStatus(e.target.value as ExistingSolarStatus)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="none">{t('No existing solar installation', 'कोई मौजूदा सोलर प्लांट नहीं')}</option>
                <option value="existing_grid_tied">{t('Already have grid-tied rooftop solar', 'पहले से ग्रिड-कनेक्टेड सोलर लगा है')}</option>
                <option value="existing_off_grid">{t('Only small off-grid / inverter solar', 'केवल छोटा ऑफ-ग्रिड / इन्वर्टर सोलर है')}</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold bg-[#0B1F3A] dark:bg-teal-600 text-white hover:bg-[#14325B] dark:hover:bg-teal-500 disabled:opacity-60 transition-colors"
          >
            {loading ? t('Calculating...', 'गणना हो रही है...') : t('Calculate Solar & Subsidy', 'सोलर व सब्सिडी की गणना करें')}
          </button>

          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-xs text-red-900 dark:text-red-200 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </form>

        {/* Results Dashboard */}
        <div className="lg:col-span-8 space-y-5">
          {result && (
            <>
              {/* Subsidy Eligibility Status Banner */}
              <div
                className={`rounded-2xl border p-4 sm:p-5 flex items-start gap-3 ${
                  result.subsidyEligibilityStatus === 'eligible'
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100'
                    : result.subsidyEligibilityStatus === 'conditional'
                      ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100'
                      : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                }`}
              >
                {result.subsidyEligibilityStatus === 'eligible' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : result.subsidyEligibilityStatus === 'conditional' ? (
                  <AlertTriangle className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="h-5 w-5 text-slate-600 dark:text-slate-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 text-xs sm:text-sm">
                  <p className="font-bold">
                    {language === 'hi' && result.subsidyEligibilityHeadlineHi
                      ? result.subsidyEligibilityHeadlineHi
                      : result.subsidyEligibilityHeadline}
                  </p>
                  <p className="opacity-90 leading-relaxed">
                    {language === 'hi' && result.subsidyEligibilityReasonHi
                      ? result.subsidyEligibilityReasonHi
                      : result.subsidyEligibilityReason}
                  </p>
                  <p className="text-xs opacity-80">
                    {language === 'hi' && result.stateSubsidyNoteHi
                      ? result.stateSubsidyNoteHi
                      : result.stateSubsidyNote}
                  </p>
                </div>
              </div>

              {/* 4 Headline KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 space-y-1.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {t('Suitable System Size', 'उपयुक्त सोलर क्षमता')}
                  </p>
                  <p className="font-mono text-2xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                    {result.recommendedKw} {t('kW', 'किलोवाट')}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    ~{result.estimatedPanelsCount} {t('panels', 'पैनल')} · {result.requiredAreaSqft}{' '}
                    {t('sq ft', 'वर्ग फुट')}
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 space-y-1.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {t('Est. Total Subsidy', 'अनुमानित कुल सब्सिडी')}
                  </p>
                  <p className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatInr(result.totalSubsidyInr)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('Central:', 'केंद्रीय:')} {formatInr(result.centralSubsidyInr)}
                    {result.stateSubsidyInr > 0 ? ` + ${t('State:', 'राज्य:')} ${formatInr(result.stateSubsidyInr)}` : ''}
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 space-y-1.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {t('Est. Cost After Subsidy', 'सब्सिडी के बाद अनुमानित लागत')}
                  </p>
                  <p className="font-mono text-xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                    {formatInr(result.netCostMinInr)} – {formatInr(result.netCostMaxInr)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('Gross:', 'कुल:')} {formatInr(result.grossCostMinInr)} – {formatInr(result.grossCostMaxInr)}
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 space-y-1.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {t('Est. Net Payback', 'अनुमानित पेबैक अवधि')}
                  </p>
                  <p className="font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                    {result.netPaybackYearsMin}–{result.netPaybackYearsMax} {t('yrs', 'वर्ष')}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('Without subsidy:', 'बिना सब्सिडी:')} {result.grossPaybackYearsMin}–{result.grossPaybackYearsMax} {t('yrs', 'वर्ष')}
                  </p>
                </div>
              </div>

              {/* Before vs After Solar Comparison Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {t('Before vs. After Solar Bill', 'सोलर से पहले बनाम बाद में बिजली बिल')}
                    </h3>
                    <Sun className="h-4 w-4 text-amber-500" />
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3">
                      <p className="text-slate-500 dark:text-slate-400">{t('Current Monthly Bill', 'वर्तमान मासिक बिल')}</p>
                      <p className="font-mono text-lg font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                        {formatInr(result.beforeMonthlyBillInr)}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        {formatInr(result.beforeMonthlyBillInr * 12)} / {t('yr', 'वर्ष')}
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/70 p-3">
                      <p className="text-emerald-800 dark:text-emerald-300">{t('Est. Bill After Solar', 'सोलर के बाद अनुमानित बिल')}</p>
                      <p className="font-mono text-lg font-bold text-emerald-800 dark:text-emerald-300 mt-1 tabular-nums">
                        {formatInr(result.afterMonthlyBillMinInr)} – {formatInr(result.afterMonthlyBillMaxInr)}
                      </p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                        {t('Est. generation:', 'उत्पादन:')} ~{result.monthlyGenerationKwh}{' '}
                        {t('kWh/mo', 'यूनिट/माह')}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {t('Estimated Savings & Climate Impact', 'अनुमानित बचत व पर्यावरण लाभ')}
                    </h3>
                    <Leaf className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-600 dark:text-slate-400">{t('Monthly Electricity Savings', 'मासिक बिजली बचत')}</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatInr(result.monthlySavingMinInr)} – {formatInr(result.monthlySavingMaxInr)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-600 dark:text-slate-400">{t('Annual Electricity Savings', 'वार्षिक बिजली बचत')}</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatInr(result.annualSavingMinInr)} – {formatInr(result.annualSavingMaxInr)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-slate-600 dark:text-slate-400">{t('Annual CO₂ Offset (Indicative)', 'वार्षिक कार्बन बचत (अनुमानित)')}</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        ~{result.co2OffsetKgYear.toLocaleString('en-IN')} {t('kg', 'किग्रा')} (~{result.treesEquivalent} {t('trees', 'पेड़')})
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Interactive Charts */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                {/* Cost Breakdown Bar Chart */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {t('Installation Cost & Subsidy Breakdown (₹)', 'इंस्टॉलेशन लागत व सब्सिडी विवरण (₹)')}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('Midpoint benchmark cost vs. eligible subsidies', 'अनुमानित मध्य लागत बनाम पात्र सब्सिडी')}
                    </p>
                  </div>
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={result.costBreakdownChart.map((item) => ({
                          ...item,
                          displayLabel: language === 'hi' && item.labelHi ? item.labelHi : item.label,
                        }))}
                        margin={{ top: 10, right: 12, left: 4, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                        <XAxis dataKey="displayLabel" tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                        <YAxis
                          tick={{ fontSize: 11, fill: tickColor }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) =>
                            language === 'hi'
                              ? `₹${Math.round(Number(v) / 1000)} हज़ार`
                              : `₹${Math.round(Number(v) / 1000)}k`
                          }
                        />
                        <Tooltip
                          contentStyle={tooltipStyle}
                          formatter={(value: unknown) => [formatInr(Number(value)), t('Amount', 'राशि')]}
                        />
                        <Bar dataKey="amountInr" radius={[6, 6, 0, 0]} maxBarSize={46}>
                          {result.costBreakdownChart.map((entry) => (
                            <Cell key={entry.label} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 10-Year Cumulative Electricity Cost Comparison */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {t('10-Year Cumulative Expense: Grid vs. Solar', '10-वर्षीय संचयी बिजली खर्च: ग्रिड बनाम सोलर')}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('Includes net upfront solar cost & 4%/yr indicative tariff rise', 'सोलर नेट लागत व 4%/वर्ष संभावित टैरिफ वृद्धि सहित')}
                    </p>
                  </div>
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={result.yearlyComparison.map((pt) => ({
                          ...pt,
                          displayYear: language === 'hi' && pt.yearHi ? pt.yearHi : pt.year,
                        }))}
                        margin={{ top: 10, right: 12, left: 4, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                        <XAxis dataKey="displayYear" tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                        <YAxis
                          tick={{ fontSize: 11, fill: tickColor }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) =>
                            language === 'hi'
                              ? `₹${Math.round(Number(v) / 1000)} हज़ार`
                              : `₹${Math.round(Number(v) / 1000)}k`
                          }
                        />
                        <Tooltip
                          contentStyle={tooltipStyle}
                          formatter={(value: unknown, name: unknown) => [
                            formatInr(Number(value)),
                            name === 'cumulativeWithoutSolarInr'
                              ? t('Without Solar (Grid Only)', 'बिना सोलर (केवल ग्रिड)')
                              : t('With Solar (Net Cost + Remaining Bill)', 'सोलर के साथ (कुल खर्च)'),
                          ]}
                        />
                        <Area
                          type="monotone"
                          dataKey="cumulativeWithoutSolarInr"
                          stroke="#EF4444"
                          fill="#EF4444"
                          fillOpacity={0.08}
                          strokeWidth={2}
                        />
                        <Area
                          type="monotone"
                          dataKey="cumulativeWithSolarInr"
                          stroke="#0D9488"
                          fill="#0D9488"
                          fillOpacity={0.16}
                          strokeWidth={2.5}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Calculation Assumptions & Mandatory Disclaimer */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-400 font-mono">
                  <span>
                    {t('Yield:', 'उत्पादन:')} {result.assumptions.dailyYieldPerKw}{' '}
                    {t('kWh/kW/day', 'यूनिट/किलोवाट/दिन')}
                  </span>
                  <span>
                    {t('Effective Tariff:', 'औसत दर:')} ₹{result.assumptions.effectiveTariffInr}/
                    {t('kWh', 'यूनिट')}
                  </span>
                  <span>
                    {t('Benchmark Cost:', 'मानक लागत:')}{' '}
                    {language === 'hi' && result.assumptions.costPerKwRangeHi
                      ? result.assumptions.costPerKwRangeHi
                      : result.assumptions.costPerKwRange}
                  </span>
                  {result.wasAreaLimited && (
                    <span className="text-amber-700 dark:text-amber-400 font-sans font-semibold">
                      {t(
                        `Sized to fit ${result.inputs.rooftopAreaSqft} sq ft rooftop (${result.areaCappedKw} kW roof cap)`,
                        `आपकी ${result.inputs.rooftopAreaSqft} वर्ग फुट छत के अनुसार सीमित किया गया`
                      )}
                    </span>
                  )}
                </div>
                <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/70 px-3.5 py-2.5 flex items-start gap-2 text-amber-950 dark:text-amber-200 leading-relaxed">
                  <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
                  <span>
                    {language === 'hi' && result.disclaimerHi ? result.disclaimerHi : result.disclaimer}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
