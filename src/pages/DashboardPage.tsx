import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  DownloadCloud,
  FileSpreadsheet,
  FileWarning,
  Info,
  Landmark,
  MessageSquare,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { useTheme } from '../contexts/ThemeContext.tsx';
import ElectricityPaymentSection from '../components/ElectricityPaymentSection.tsx';
import { dashboardApi, toolsApi } from '../services/api.ts';
import type { AlertsResponse, ConsumptionPoint, DashboardOverview } from '../types/index.ts';
import { formatInr } from '../utils/indianStates.ts';
import { translateCity, translateState } from '../utils/i18nHelpers.ts';

export default function DashboardPage() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { language, t } = useLanguage();
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [series, setSeries] = useState<ConsumptionPoint[]>([]);
  const [alertsData, setAlertsData] = useState<AlertsResponse | null>(null);
  const [showAlertConfig, setShowAlertConfig] = useState(false);
  const [dailyBudgetInput, setDailyBudgetInput] = useState('12');
  const [dueDateInput, setDueDateInput] = useState('');
  const [dueAmountInput, setDueAmountInput] = useState('');
  const [savingAlerts, setSavingAlerts] = useState(false);
  const [monthsFilter, setMonthsFilter] = useState<3 | 6 | 12>(6);
  const [loading, setLoading] = useState(true);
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
    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
  };

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [ov, cons, alertsRes] = await Promise.all([
          dashboardApi.overview(),
          dashboardApi.consumption(monthsFilter),
          toolsApi.getAlerts().catch(() => null),
        ]);
        if (mounted) {
          setOverview(ov);
          setSeries(cons.series);
          if (alertsRes) {
            setAlertsData(alertsRes);
            setDailyBudgetInput(String(alertsRes.config.dailyKwhBudget));
            setDueDateInput(alertsRes.config.nextDueDate || '');
            setDueAmountInput(
              alertsRes.config.nextDueAmount ? String(alertsRes.config.nextDueAmount) : ''
            );
          }
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [monthsFilter]);

  const handleSaveAlertConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertsData) return;
    setSavingAlerts(true);
    try {
      await toolsApi.updateAlerts({
        dailyKwhBudget: Math.max(1, Number(dailyBudgetInput) || 12),
        monthlyInrBudget: alertsData.config.monthlyInrBudget,
        nextDueDate: dueDateInput || null,
        nextDueAmount: dueAmountInput ? Number(dueAmountInput) : null,
        reminderDaysBefore: alertsData.config.reminderDaysBefore,
      });
      const refreshed = await toolsApi.getAlerts();
      setAlertsData(refreshed);
      setShowAlertConfig(false);
    } catch {
      // keep panel open on error
    } finally {
      setSavingAlerts(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-32 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse p-5" />
        <div className="h-80 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-5 flex items-start gap-3 text-red-900 dark:text-red-200">
        <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-sm">{t('Could not load dashboard metrics', 'डैशबोर्ड डेटा लोड नहीं हो सका')}</p>
          <p className="text-sm">{error}</p>
        </div>
      </div>
    );
  }

  const firstName = user?.fullName?.split(' ')[0] || '';

  if (!overview || !overview.latestBill) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-8 sm:p-12 text-center max-w-2xl mx-auto space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
          <FileSpreadsheet className="h-7 w-7" />
        </div>
        <div className="space-y-2">
          <h2 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-white">
            {t(
              'Add your first electricity bill to see household analytics',
              'घरेलू बिजली विश्लेषण देखने के लिए अपना पहला बिल दर्ज करें'
            )}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
            {t(
              'Fetch or upload your latest electricity bill to view daily averages, slab trends, personalized savings steps, and rooftop solar sizing.',
              'दैनिक औसत, खपत विवरण, बचत सुझाव और सोलर आकार देखने के लिए अपना नवीनतम बिजली बिल फ़ेच या अपलोड करें।'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/app/fetch-bill"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-xl transition-colors"
          >
            <DownloadCloud className="h-4 w-4" />
            <span>{t('Fetch & Analyze My Bill', 'मेरा बिल फ़ेच व विश्लेषित करें')}</span>
          </Link>
          <Link
            to="/app/analyzer"
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-slate-800 hover:bg-[#14325B] dark:hover:bg-slate-700 rounded-xl transition-colors"
          >
            {t('Scan / Enter First Bill', 'पहला बिल स्कैन / दर्ज करें')}
          </Link>
        </div>
      </div>
    );
  }

  const { latestBill, previousBill, monthOverMonthKwhChangePct } = overview;

  return (
    <div className="space-y-6">
      {/* Consumer Account Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-1">
        <div className="space-y-0.5">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0A192F] dark:text-white tracking-tight">
            {firstName
              ? t(`Welcome back, ${firstName}`, `नमस्ते ${firstName}`)
              : t('Household Energy Overview', 'घरेलू बिजली सारांश')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {user?.profile?.city
              ? `${translateCity(user.profile.city, language)}, ${translateState(user.profile.state, language)}`
              : translateState(latestBill.state, language)}
            {latestBill.provider ? ` · ${latestBill.provider}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/app/fetch-bill"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold bg-[#0A192F] dark:bg-teal-600 text-white hover:bg-[#132A4A] dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <DownloadCloud className="h-4 w-4" />
            <span>{t('Fetch & Analyze Bill', 'बिल फ़ेच व विश्लेषण')}</span>
          </Link>
          <Link
            to="/app/analyzer"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0A192F] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            <span>{t('Scan Bill Photo', 'बिल फोटो स्कैन करें')}</span>
          </Link>
        </div>
      </div>

      {overview.containsDemoData && (
        <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-amber-950 dark:text-amber-200">
            <Info className="h-4 w-4 mt-0.5 shrink-0 text-amber-700 dark:text-amber-400" />
            <span>
              <strong>{t('Sample Data Active:', 'सैंपल डेटा सक्रिय:')}</strong>{' '}
              {t(
                'Viewing sample household records. Log your own bill anytime to analyze your real usage.',
                'अभी उदाहरण सैंपल डेटा दिख रहा है। अपने असली आंकड़ों के लिए कभी भी अपना बिल दर्ज करें।'
              )}
            </span>
          </div>
          <Link
            to="/app/analyzer"
            className="px-3.5 py-1.5 text-xs font-semibold bg-amber-900 dark:bg-amber-600 text-white rounded-lg hover:bg-amber-800 dark:hover:bg-amber-500 whitespace-nowrap shrink-0 transition-colors"
          >
            {t('Log Real Bill', 'असली बिल दर्ज करें')}
          </Link>
        </div>
      )}

      {/* Unified 4-Column Household Energy Statement Ledger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">{t('Monthly Consumption', 'मासिक बिजली खपत')}</span>
            <span className="font-mono tabular-nums">{latestBill.billingMonth}</span>
          </div>
          <div className="font-mono text-2xl sm:text-3xl font-bold text-[#0A192F] dark:text-white tabular-nums tracking-tight">
            {latestBill.unitsKwh}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">{t('kWh', 'यूनिट')}</span>
          </div>
          {monthOverMonthKwhChangePct !== null ? (
            <div
              className={`inline-flex items-center gap-1 text-xs font-medium ${
                monthOverMonthKwhChangePct <= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {monthOverMonthKwhChangePct <= 0 ? (
                <ArrowDownRight className="h-3.5 w-3.5" />
              ) : (
                <ArrowUpRight className="h-3.5 w-3.5" />
              )}
              <span className="tabular-nums">
                {monthOverMonthKwhChangePct > 0
                  ? `+${monthOverMonthKwhChangePct}%`
                  : `${monthOverMonthKwhChangePct}%`}{' '}
                {t('vs', 'बनाम')} {previousBill?.billingMonth}
              </span>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('Latest recorded billing cycle', 'नवीनतम दर्ज बिल चक्र')}
            </p>
          )}
        </div>

        <div className="p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">{t('Monthly Electricity Bill', 'मासिक बिजली बिल')}</span>
            <span className="truncate max-w-[110px]">{latestBill.provider || translateState(latestBill.state, language)}</span>
          </div>
          <div className="font-mono text-2xl sm:text-3xl font-bold text-[#0A192F] dark:text-white tabular-nums tracking-tight">
            {formatInr(latestBill.billAmountInr)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {t('Effective avg:', 'औसत दर:')} ₹{latestBill.effectiveRateInr}/{t('kWh', 'यूनिट')}
          </p>
        </div>

        <div className="p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">{t('Average Daily Usage', 'दैनिक औसत खपत')}</span>
            <span>{t('30-day avg', '30-दिन औसत')}</span>
          </div>
          <div className="font-mono text-2xl sm:text-3xl font-bold text-[#0A192F] dark:text-white tabular-nums tracking-tight">
            {latestBill.avgDailyKwh}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">{t('kWh/d', 'यूनिट/दिन')}</span>
          </div>
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
            {t('Status:', 'स्थिति:')} {overview.efficiencyLabel}
          </p>
        </div>

        <div className="p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">{t('Est. Monthly Savings', 'अनुमानित मासिक बचत')}</span>
            <span>{t('Active tips', 'सक्रिय सुझाव')}</span>
          </div>
          <div className="font-mono text-2xl sm:text-3xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums tracking-tight">
            {overview.estimatedMonthlySavingsInr > 0
              ? formatInr(overview.estimatedMonthlySavingsInr)
              : t('Run Tips', 'सुझाव देखें')}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {overview.estimatedMonthlySavingsKwh > 0
              ? `~${overview.estimatedMonthlySavingsKwh} ${t('kWh/mo indicative', 'यूनिट/माह अनुमानित')}`
              : t('Generate saving steps', 'बचत के उपाय पाएं')}
          </p>
        </div>
      </div>

      {/* Bill Due Date, Over-Usage & Slab Alerts */}
      {alertsData && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Bell className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <span>{t('Due Date & Over-Usage Alerts', 'अंतिम तिथि व अधिक खपत अलर्ट')}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {alertsData.latestMeter && (
                <Link
                  to="/app/tools"
                  className="text-xs font-mono text-teal-700 dark:text-teal-400 hover:underline tabular-nums"
                >
                  {t('Mid-month projection:', 'माह मध्य अनुमान:')} {alertsData.latestMeter.projected_monthly_kwh} {t('kWh', 'यूनिट')} ({formatInr(alertsData.latestMeter.projected_bill_inr)})
                </Link>
              )}
              <button
                type="button"
                onClick={() => setShowAlertConfig((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>
                  {showAlertConfig
                    ? t('Close Settings', 'सेटिंग बंद करें')
                    : t('Configure Alerts', 'अलर्ट सेट करें')}
                </span>
              </button>
            </div>
          </div>

          {showAlertConfig && (
            <form
              onSubmit={handleSaveAlertConfig}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 pb-1 border-t border-slate-100 dark:border-slate-800 items-end"
            >
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  {t('Daily Budget (kWh/day)', 'दैनिक सीमा (यूनिट/दिन)')}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={1}
                  value={dailyBudgetInput}
                  onChange={(e) => setDailyBudgetInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  {t('Next Bill Due Date', 'अगले बिल की अंतिम तिथि')}
                </label>
                <input
                  type="date"
                  value={dueDateInput}
                  onChange={(e) => setDueDateInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  {t('Due Amount (₹, optional)', 'देय राशि (₹, वैकल्पिक)')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={dueAmountInput}
                  onChange={(e) => setDueAmountInput(e.target.value)}
                  placeholder={t('e.g., 2650', 'उदा., 2650')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={savingAlerts}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-lg disabled:opacity-60 transition-colors"
              >
                {savingAlerts ? t('Saving...', 'सहेजा जा रहा है...') : t('Save Alert Rules', 'अलर्ट नियम सहेजें')}
              </button>
            </form>
          )}

          {alertsData.alerts.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {alertsData.alerts.map((al) => (
                <div
                  key={al.id}
                  className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
                    al.severity === 'urgent'
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
                      : al.severity === 'warning'
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">{al.title}</p>
                    <p className="mt-0.5 opacity-90 leading-relaxed">{al.message}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t(
                `All clear: your daily usage is within your ${alertsData.config.dailyKwhBudget} kWh/day budget. Set your next bill due date above to receive reminders.`,
                `सब ठीक है: आपकी दैनिक खपत ${alertsData.config.dailyKwhBudget} यूनिट/दिन की सीमा के भीतर है। भुगतान रिमाइंडर पाने के लिए ऊपर अंतिम तिथि सेट करें।`
              )}
            </p>
          )}
        </div>
      )}

      {/* Online Electricity Bill Payment Dashboard */}
      <ElectricityPaymentSection />

      {/* Charts & Solar Opportunity Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t('Monthly Consumption Trend', 'मासिक बिजली खपत रुझान')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t('Recorded kWh units across billing cycles', 'पिछले बिल चक्रों की बिजली यूनिट का विवरण')}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {([3, 6, 12] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMonthsFilter(m)}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                    monthsFilter === m
                      ? 'bg-white dark:bg-slate-950 text-[#0B1F3A] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {m}{t('M', ' माह')}
                </button>
              ))}
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="kwhFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown, name: unknown) => {
                    if (name === 'unitsKwh') return [`${value} ${t('kWh', 'यूनिट')}`, t('Consumption', 'बिजली खपत')];
                    return [formatInr(Number(value)), t('Bill Amount', 'बिल राशि')];
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="unitsKwh"
                  stroke="#0D9488"
                  strokeWidth={2.5}
                  fill="url(#kwhFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Rooftop Solar Opportunity */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t('Rooftop Solar Opportunity', 'रूफटॉप सोलर अवसर')}
              </h2>
              <Sun className="h-5 w-5 text-amber-500" />
            </div>

            {overview.solarOpportunity ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('Indicative Size', 'अनुमानित क्षमता')}</p>
                    <p className="font-mono text-2xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                      {overview.solarOpportunity.recommendedKw} {t('kW', 'किलोवाट')}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('Est. Generation', 'अनुमानित उत्पादन')}</p>
                    <p className="font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                      {overview.solarOpportunity.monthlyGenerationKwh}
                      <span className="text-xs font-normal text-slate-500 ml-1">{t('kWh', 'यूनिट')}</span>
                    </p>
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                  <p className="flex items-center justify-between">
                    <span>{t('Indicative monthly offset', 'अनुमानित मासिक बचत')}</span>
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatInr(overview.solarOpportunity.monthlySavingMinInr)} – {formatInr(overview.solarOpportunity.monthlySavingMaxInr)}
                    </span>
                  </p>
                  <p className="flex items-center justify-between">
                    <span>{t('Est. payback window', 'अनुमानित पेबैक अवधि')}</span>
                    <span className="font-mono font-medium tabular-nums">
                      {overview.solarOpportunity.paybackYearsMin}–{overview.solarOpportunity.paybackYearsMax} {t('yrs', 'वर्ष')}
                    </span>
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t(
                  'Check an indicative rooftop solar capacity and savings range tailored to your city and consumption.',
                  'अपने शहर और बिजली खपत के अनुसार रूफटॉप सोलर क्षमता और बचत जानें।'
                )}
              </p>
            )}
          </div>

          <Link
            to="/app/solar"
            className="block w-full text-center py-2.5 px-3 rounded-xl text-xs font-semibold bg-[#0B1F3A] dark:bg-teal-600 text-white hover:bg-[#14325B] dark:hover:bg-teal-500 transition-colors"
          >
            {overview.solarOpportunity
              ? t('Customize Solar Estimate', 'सोलर अनुमान बदलें')
              : t('Explore Solar Potential', 'सोलर क्षमता देखें')}
          </Link>
        </div>
      </div>

      {/* Previous Bill Comparison & High Consumption Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0A192F] dark:text-white">
              {t('Monthly Bill Comparison (₹)', 'मासिक बिल तुलना (₹)')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t('Rupee amount billed across cycles', 'पिछले बिल चक्रों की राशि (रुपये में)')}
            </p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value: unknown) => [formatInr(Number(value)), t('Bill', 'बिल')]}
                  contentStyle={tooltipStyle}
                />
                <Bar dataKey="billAmountInr" fill={isDark ? '#14B8A6' : '#0A192F'} radius={[5, 5, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0A192F] dark:text-white">
              {t('Likely High-Consumption Areas', 'अधिक बिजली खपत वाले मुख्य उपकरण')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t('Based on your latest bill analysis & logged appliances', 'आपके नवीनतम बिल विश्लेषण और दर्ज उपकरणों के आधार पर')}
            </p>
          </div>

          {overview.highConsumptionAreas.length > 0 ? (
            <div className="space-y-3.5">
              {overview.highConsumptionAreas.map((area) => (
                <div
                  key={area.area}
                  className="space-y-1.5 pb-3.5 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0"
                >
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{area.area}</span>
                    <span className="font-mono text-xs font-semibold text-teal-800 dark:text-teal-400 tabular-nums">
                      ~{area.estimatedSharePercent}% {t('share', 'हिस्सा')}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600 dark:bg-teal-500 rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(8, area.estimatedSharePercent))}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{area.reason}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t(
                  'Log appliances inside the Bill Analyzer to see detailed appliance load shares.',
                  'उपकरणों की हिस्सेदारी देखने के लिए बिल एनालाइज़र में अपने उपकरण दर्ज करें।'
                )}
              </p>
              <Link
                to="/app/analyzer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>{t('Open Bill Analyzer', 'बिल एनालाइज़र खोलें')}</span>
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Government Benefits & Help Section (Single-Elevation Hairline Ledger — Zero Nested Cards) */}
      <section className="space-y-3 pt-1">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{t('Verified Government Sources & Consumer Assistance', 'सत्यापित सरकारी योजनाएं व उपभोक्ता सहायता')}</span>
            </p>
            <h2 className="font-display text-lg font-bold text-[#0A192F] dark:text-white">
              {t('Government Benefits & Help', 'सरकारी लाभ व सहायता')}
            </h2>
          </div>
          <Link
            to="/app/gov-help"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
          >
            <span>{t('Open Full Hub', 'पूरा केंद्र खोलें')}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
          <Link
            to="/app/gov-help/benefits"
            className="group p-5 flex flex-col justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Landmark className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                <span className="font-mono text-[11px] font-semibold text-slate-400">01</span>
              </div>
              <h3 className="font-display text-sm font-bold text-[#0A192F] dark:text-white">
                {t('Government Benefit Finder', 'सरकारी लाभ व योजना खोजक')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t(
                  'Check PM Surya Ghar, PM-KUSUM, and verified state electricity subsidies for your state and DISCOM.',
                  'अपने राज्य और बिजली कंपनी के लिए पीएम सूर्य घर, पीएम-कुसुम और सत्यापित राज्य बिजली सब्सिडी जांचें।'
                )}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 group-hover:translate-x-0.5 transition-transform">
              <span>{t('Find Schemes', 'योजनाएं खोजें')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <Link
            to="/app/gov-help/solar-subsidy"
            className="group p-5 flex flex-col justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Sun className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                <span className="font-mono text-[11px] font-semibold text-slate-400">02</span>
              </div>
              <h3 className="font-display text-sm font-bold text-[#0A192F] dark:text-white">
                {t('Solar Subsidy Calculator', 'सोलर सब्सिडी कैलकुलेटर')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t(
                  'Estimate rooftop kW size, central/state subsidies, payback period, and 10-year electricity savings.',
                  'रूफटॉप सोलर क्षमता, केंद्रीय/राज्य सब्सिडी, पेबैक अवधि और 10-वर्षीय बिजली बचत का अनुमान लगाएं।'
                )}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 group-hover:translate-x-0.5 transition-transform">
              <span>{t('Calculate Subsidy', 'सब्सिडी गणना करें')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <Link
            to="/app/gov-help/complaints"
            className="group p-5 flex flex-col justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <FileWarning className="h-5 w-5 text-indigo-700 dark:text-indigo-400" />
                <span className="font-mono text-[11px] font-semibold text-slate-400">03</span>
              </div>
              <h3 className="font-display text-sm font-bold text-[#0A192F] dark:text-white">
                {t('Electricity Complaint Assistant', 'बिजली शिकायत सहायक')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t(
                  'Draft formal DISCOM complaints in Hindi or English, find official portals/1912, and track resolution.',
                  'हिंदी या अंग्रेज़ी में औपचारिक बिजली कंपनी शिकायत तैयार करें, आधिकारिक पोर्टल/1912 जानें और स्थिति ट्रैक करें।'
                )}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
              <span>{t('Draft / Track Issue', 'शिकायत लिखें / ट्रैक करें')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        </div>
      </section>
    </div>
  );
}
