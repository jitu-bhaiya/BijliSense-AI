import React, { useEffect, useState } from 'react';
import { AlertCircle, Info, Leaf, Sun, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { solarApi } from '../services/api.ts';
import type { SolarEstimate } from '../types/index.ts';
import { INDIAN_STATES, ROOF_TYPES, formatInr } from '../utils/indianStates.ts';
import { translateCity, translateRoofType, translateState } from '../utils/i18nHelpers.ts';

const inputCls =
  'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600';

export default function SolarGuidancePage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const [state, setState] = useState(user?.profile?.state || 'Karnataka');
  const [city, setCity] = useState(user?.profile?.city || 'Bengaluru');
  const [monthlyKwh, setMonthlyKwh] = useState('420');
  const [monthlyBillInr, setMonthlyBillInr] = useState('3250');
  const [rooftopAreaSqft, setRooftopAreaSqft] = useState(
    user?.profile?.rooftopAreaSqft ? String(user.profile.rooftopAreaSqft) : '450'
  );
  const [roofType, setRoofType] = useState(user?.profile?.roofType || 'Flat RCC Concrete');
  const [includePmSuryaGhar, setIncludePmSuryaGhar] = useState(true);
  const [stateSubsidyInr, setStateSubsidyInr] = useState('0');

  const [history, setHistory] = useState<SolarEstimate[]>([]);
  const [selected, setSelected] = useState<SolarEstimate | null>(null);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    solarApi
      .history()
      .then((res) => {
        if (mounted) {
          setHistory(res.estimates);
          if (res.estimates.length > 0) {
            setSelected(res.estimates[0]);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setHistoryLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const kwh = Number(monthlyKwh);
    const bill = Number(monthlyBillInr);
    const area = rooftopAreaSqft.trim() ? Number(rooftopAreaSqft) : null;

    if (!kwh || kwh <= 0 || !bill || bill <= 0) {
      setError(
        t(
          'Please enter valid monthly consumption (kWh) and bill amount (₹).',
          'कृपया सही मासिक खपत (यूनिट) और बिल राशि (₹) दर्ज करें।'
        )
      );
      return;
    }

    setLoading(true);
    try {
      const res = await solarApi.estimate({
        state,
        city,
        monthlyKwh: kwh,
        monthlyBillInr: bill,
        rooftopAreaSqft: area,
        roofType,
        includePmSuryaGhar,
        stateSubsidyInr: Math.max(0, Number(stateSubsidyInr) || 0),
      });
      setSelected(res.estimate);
      setHistory((prev) => [res.estimate, ...prev]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('Unable to calculate solar estimate.', 'सोलर अनुमान की गणना करने में असमर्थ।')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await solarApi.remove(id);
      setHistory((prev) => {
        const next = prev.filter((item) => item.id !== id);
        if (selected?.id === id) {
          setSelected(next[0] || null);
        }
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('Unable to delete estimate.', 'अनुमान हटाने में असमर्थ।')
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Disclosure Banner */}
      <div className="rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
        <Info className="h-4 w-4 text-teal-700 dark:text-teal-400 mt-0.5 shrink-0" />
        <span>
          <strong>{t('Indicative Planning Tool:', 'सांकेतिक योजना टूल:')}</strong>{' '}
          {t(
            'Capacity, cost ranges, and savings below are indicative estimates derived from your inputs and regional solar yield benchmarks. They are not official quotes, professional site audits, statutory subsidy approvals, or guaranteed returns.',
            'नीचे दी गई क्षमता, लागत सीमा और बचत आपके इनपुट और क्षेत्रीय सोलर उत्पादन मानकों पर आधारित सांकेतिक अनुमान हैं। ये आधिकारिक कोटेशन, साइट ऑडिट, सब्सिडी स्वीकृति या गारंटीशुदा रिटर्न नहीं हैं।'
          )}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {t('Rooftop Solar Estimator', 'रूफटॉप सोलर अनुमानक')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('Tailored to your location and monthly bill', 'आपके स्थान और मासिक बिल के अनुसार')}
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-3 text-sm text-red-800 dark:text-red-300">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="solar-state" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('State', 'राज्य')}
              </label>
              <select
                id="solar-state"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className={inputCls}
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {translateState(s, language)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="solar-city" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('City', 'शहर')}
              </label>
              <input
                id="solar-city"
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="solar-kwh" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('Monthly Units (kWh)', 'मासिक बिजली खपत (यूनिट)')}
              </label>
              <input
                id="solar-kwh"
                type="number"
                required
                min={10}
                value={monthlyKwh}
                onChange={(e) => setMonthlyKwh(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="solar-bill" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('Monthly Bill (₹)', 'मासिक बिल (₹)')}
              </label>
              <input
                id="solar-bill"
                type="number"
                required
                min={100}
                value={monthlyBillInr}
                onChange={(e) => setMonthlyBillInr(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="solar-area" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('Rooftop Area (sq ft, optional)', 'छत का क्षेत्रफल (वर्ग फुट, वैकल्पिक)')}
              </label>
              <input
                id="solar-area"
                type="number"
                min={50}
                value={rooftopAreaSqft}
                onChange={(e) => setRooftopAreaSqft(e.target.value)}
                placeholder={t('e.g., 400', 'उदा., 400')}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="solar-roof" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('Roof Type', 'छत का प्रकार')}
              </label>
              <select
                id="solar-roof"
                value={roofType}
                onChange={(e) => setRoofType(e.target.value)}
                className={inputCls}
              >
                {ROOF_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {translateRoofType(rt, language)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={includePmSuryaGhar}
                onChange={(e) => setIncludePmSuryaGhar(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 dark:border-slate-700 text-teal-600 focus:ring-teal-600"
              />
              <span>
                <strong>{t('Apply PM Surya Ghar Muft Bijli Yojana Subsidy', 'पीएम सूर्य घर मुफ्त बिजली योजना सब्सिडी लागू करें')}</strong>
                <span className="block text-slate-500 dark:text-slate-400">
                  {t(
                    '₹30,000/kW up to 2 kW + ₹18,000 for 3rd kW (max ₹78,000 central subsidy)',
                    '2 किलोवाट तक ₹30,000/किलोवाट + तीसरे किलोवाट पर ₹18,000 (अधिकतम ₹78,000 केंद्रीय सब्सिडी)'
                  )}
                </span>
              </span>
            </label>

            <div>
              <label htmlFor="solar-state-subsidy" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('Additional State Subsidy (₹, optional)', 'अतिरिक्त राज्य सब्सिडी (₹, वैकल्पिक)')}
              </label>
              <input
                id="solar-state-subsidy"
                type="number"
                min={0}
                max={200000}
                value={stateSubsidyInr}
                onChange={(e) => setStateSubsidyInr(e.target.value)}
                placeholder={t('e.g., 15000 or 30000', 'उदा., 15000 या 30000')}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-lg transition-colors disabled:opacity-60"
          >
            {loading
              ? t('Calculating & Generating Guidance...', 'गणना और मार्गदर्शन तैयार हो रहा है...')
              : t('Calculate Indicative Solar Plan', 'सांकेतिक सोलर योजना की गणना करें')}
          </button>
        </form>

        {/* Results Panel */}
        <div className="lg:col-span-7 space-y-5">
          {selected ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {translateCity(selected.city, language)}, {translateState(selected.state, language)}{' '}
                    {selected.isDemoSample ? t('· Demo Sample', '· डेमो नमूना') : ''}
                  </p>
                  <h3 className="font-display text-xl font-bold text-[#0B1F3A] dark:text-white">
                    {t(`Indicative ${selected.recommendedKw} kW Rooftop System`, `सांकेतिक ${selected.recommendedKw} किलोवाट रूफटॉप सिस्टम`)}
                  </h3>
                </div>
                <Sun className="h-6 w-6 text-amber-500" />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('System Capacity', 'सिस्टम क्षमता')}</p>
                  <p className="font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {selected.recommendedKw} {t('kW', 'किलोवाट')}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('Gross Cost Range', 'कुल लागत सीमा')}</p>
                  <p className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                    {formatInr(selected.costMinInr)} – {formatInr(selected.costMaxInr)}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800">
                  <p className="text-xs text-teal-800 dark:text-teal-300">{t('PM Surya Ghar + State Subsidy', 'पीएम सूर्य घर + राज्य सब्सिडी')}</p>
                  <p className="font-mono text-lg font-semibold text-teal-800 dark:text-teal-300 tabular-nums mt-0.5">
                    {formatInr((selected.centralSubsidyInr || 0) + (selected.stateSubsidyInr || 0))}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('Net Cost After Subsidy', 'सब्सिडी के बाद शुद्ध लागत')}</p>
                  <p className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                    {formatInr(selected.netCostMinInr ?? selected.costMinInr)} –{' '}
                    {formatInr(selected.netCostMaxInr ?? selected.costMaxInr)}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('Potential Generation', 'संभावित बिजली उत्पादन')}</p>
                  <p className="font-mono text-lg font-semibold text-teal-700 dark:text-teal-400 tabular-nums mt-0.5">
                    ~{selected.monthlyGenerationKwh} {t('kWh/mo', 'यूनिट/माह')}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('Indicative Savings', 'अनुमानित बचत')}</p>
                  <p className="font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
                    {formatInr(selected.monthlySavingMinInr)} – {formatInr(selected.monthlySavingMaxInr)}/{t('mo', 'माह')}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('Post-Subsidy Payback', 'सब्सिडी के बाद वसूली अवधि')}</p>
                  <p className="font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {selected.netPaybackYearsMin ?? selected.paybackYearsMin}–
                    {selected.netPaybackYearsMax ?? selected.paybackYearsMax} {t('yrs', 'वर्ष')}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 col-span-2 sm:col-span-2">
                  <p className="text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                    <Leaf className="h-3.5 w-3.5" />
                    <span>{t('Annual CO2 Offset', 'वार्षिक कार्बन बचत')}</span>
                  </p>
                  <p className="font-mono text-sm font-semibold text-emerald-900 dark:text-emerald-200 tabular-nums mt-1">
                    {selected.co2OffsetKgYear} {t('kg CO2/year', 'किग्रा कार्बन/वर्ष')} (~{selected.treesEquivalent} {t('trees', 'पेड़')})
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('AI Rooftop Guidance', 'एआई रूफटॉप मार्गदर्शन')}
                </h4>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {selected.aiGuidance}
                </p>
              </div>

              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  {t('Transparent Assumptions & Official Reference', 'पारदर्शी मानक और आधिकारिक संदर्भ')}
                </p>
                <p>
                  {t(
                    `Daily regional yield benchmark: ~${selected.assumptions.avgDailyYieldPerKw} kWh/kW/day`,
                    `दैनिक क्षेत्रीय उत्पादन मानक: ~${selected.assumptions.avgDailyYieldPerKw} यूनिट/किलोवाट/दिन`
                  )}
                </p>
                <p>
                  {t(
                    `Effective bill rate: ₹${selected.assumptions.effectiveGridRateInr}/kWh`,
                    `प्रभावी बिल दर: ₹${selected.assumptions.effectiveGridRateInr}/यूनिट`
                  )}
                  {selected.assumptions.marginalSlabRateInr
                    ? t(
                        ` · Top marginal slab rate offset: ₹${selected.assumptions.marginalSlabRateInr}/kWh`,
                        ` · शीर्ष स्लैब दर बचत: ₹${selected.assumptions.marginalSlabRateInr}/यूनिट`
                      )
                    : ''}
                </p>
                <p>
                  {t('Benchmark installation cost:', 'मानक इंस्टॉलेशन लागत:')} {selected.assumptions.costRangePerKwInr}
                </p>
                {selected.assumptions.subsidyNote && <p>{selected.assumptions.subsidyNote}</p>}
                <p>{selected.assumptions.roofTypeNote}</p>
                <p className="pt-1">
                  {t('Verify current subsidy eligibility & empanelled vendors on', 'नवीनतम सब्सिडी पात्रता और पंजीकृत विक्रेता की जांच करें:')}{' '}
                  <a
                    href="https://pmsuryaghar.gov.in"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-teal-700 dark:text-teal-400 underline hover:text-teal-600"
                  >
                    pmsuryaghar.gov.in
                  </a>
                  .
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {historyLoading
                ? t('Loading saved estimates...', 'सेव किए गए अनुमान लोड हो रहे हैं...')
                : t('Run your first rooftop solar estimate using the form.', 'फॉर्म का उपयोग करके अपना पहला रूफटॉप सोलर अनुमान निकालें।')}
            </div>
          )}

          {history.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {t('Saved Solar Estimates', 'सेव किए गए सोलर अनुमान')}
              </h3>
              <div className="space-y-2">
                {history.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setSelected(item)}
                    className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs cursor-pointer transition-colors ${
                      selected?.id === item.id
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/50'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {item.recommendedKw} {t('kW', 'किलोवाट')} · {translateCity(item.city, language)}, {translateState(item.state, language)}{' '}
                        {item.isDemoSample ? t('(Demo)', '(डेमो)') : ''}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {item.monthlyKwh} {t('kWh/mo', 'यूनिट/माह')} · {formatInr(item.monthlyBillInr)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(item.id);
                      }}
                      aria-label={t('Delete solar estimate', 'सोलर अनुमान हटाएं')}
                      className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 p-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
