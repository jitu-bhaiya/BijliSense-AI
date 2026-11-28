import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  Filter,
  Globe,
  Info,
  Landmark,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import {
  CONNECTION_TYPE_OPTIONS,
  STRUCTURED_SCHEME_METADATA,
} from '../data/electricitySchemes.ts';
import { govHelpApi } from '../services/api.ts';
import type {
  BenefitConnectionType,
  ConsumerCategory,
  EligibilityStatus,
  EvaluatedGovScheme,
  GovSchemesResponse,
} from '../types/index.ts';
import { COMMON_PROVIDERS_BY_STATE, INDIAN_STATES } from '../utils/indianStates.ts';
import { translateConnectionType, translateState } from '../utils/i18nHelpers.ts';

export default function BenefitFinderPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();

  const [state, setState] = useState<string>(user?.profile?.state || 'ALL');
  const [discom, setDiscom] = useState<string>(user?.profile?.electricityProvider || '');
  const [consumerCategory, setConsumerCategory] = useState<ConsumerCategory>('domestic');
  const [connectionType, setConnectionType] = useState<'all' | BenefitConnectionType>('residential');
  const [monthlyKwh, setMonthlyKwh] = useState<string>('240');
  const [monthlyBillInr, setMonthlyBillInr] = useState<string>('1850');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [levelFilter, setLevelFilter] = useState<'all' | 'central' | 'state'>('all');
  const [eligibilityFilter, setEligibilityFilter] = useState<'all' | EligibilityStatus>('all');
  const [showEstimatorInputs, setShowEstimatorInputs] = useState<boolean>(false);

  const [data, setData] = useState<GovSchemesResponse | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>('pm-surya-ghar');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const availableDiscoms = state === 'ALL' ? [] : COMMON_PROVIDERS_BY_STATE[state] || [];

  const fetchSchemes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await govHelpApi.getSchemes({
        state,
        discom: state !== 'ALL' && discom ? discom : undefined,
        consumerCategory,
        connectionType,
        monthlyKwh: monthlyKwh ? Number(monthlyKwh) : undefined,
        monthlyBillInr: monthlyBillInr ? Number(monthlyBillInr) : undefined,
      });
      setData(res);
      if (res.schemes.length > 0 && !res.schemes.some((s) => s.id === expandedId)) {
        setExpandedId(res.schemes[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load government schemes.');
    } finally {
      setLoading(false);
    }
  }, [state, discom, consumerCategory, connectionType, monthlyKwh, monthlyBillInr, expandedId]);

  useEffect(() => {
    fetchSchemes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, consumerCategory, connectionType]);

  const handleStateChange = (nextState: string) => {
    setState(nextState);
    if (nextState === 'ALL') {
      setDiscom('');
    } else {
      const providers = COMMON_PROVIDERS_BY_STATE[nextState] || [];
      setDiscom(providers[0] || '');
    }
  };

  const handleConnectionChange = (nextConnection: 'all' | BenefitConnectionType) => {
    setConnectionType(nextConnection);
    if (nextConnection === 'agricultural') {
      setConsumerCategory('agricultural');
    } else if (nextConnection === 'commercial') {
      setConsumerCategory('commercial');
    } else if (nextConnection === 'residential' || nextConnection === 'rwa_group_housing') {
      if (consumerCategory === 'agricultural' || consumerCategory === 'commercial') {
        setConsumerCategory('domestic');
      }
    }
  };

  const handleResetFilters = () => {
    setState('ALL');
    setDiscom('');
    setConnectionType('all');
    setConsumerCategory('domestic');
    setSearchQuery('');
    setLevelFilter('all');
    setEligibilityFilter('all');
  };

  // Instant client-side live search + level & eligibility filters over backend-evaluated schemes
  const filteredSchemes: EvaluatedGovScheme[] = useMemo(() => {
    const rawList = data?.schemes || [];
    const q = searchQuery.trim().toLowerCase();

    return rawList.filter((scheme) => {
      if (levelFilter !== 'all' && scheme.level !== levelFilter) return false;
      if (eligibilityFilter !== 'all' && scheme.eligibilityStatus !== eligibilityFilter) return false;
      if (!q) return true;

      const extra = STRUCTURED_SCHEME_METADATA[scheme.id];
      const haystack = [
        scheme.name,
        scheme.nameHi,
        scheme.summary,
        scheme.summaryHi,
        scheme.officialSourceName,
        ...scheme.benefits,
        ...scheme.benefitsHi,
        ...scheme.eligibilityCriteria,
        ...scheme.tags,
        ...scheme.states,
        ...(extra?.eligibilityMatrix.map((c) => `${c.criterion} ${c.requirement}`) || []),
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [data, searchQuery, levelFilter, eligibilityFilter]);

  const liveCounts = useMemo(() => {
    return {
      total: filteredSchemes.length,
      confirmed: filteredSchemes.filter((s) => s.eligibilityStatus === 'confirmed').length,
      potential: filteredSchemes.filter((s) => s.eligibilityStatus === 'potential').length,
      ineligible: filteredSchemes.filter((s) => s.eligibilityStatus === 'ineligible').length,
    };
  }, [filteredSchemes]);

  const renderEligibilityBadge = (status: EligibilityStatus) => {
    if (status === 'confirmed') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {t('Confirmed Eligibility', 'पुष्ट पात्रता')}
        </span>
      );
    }
    if (status === 'potential') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
          <Clock className="h-3.5 w-3.5" />
          {t('Potential Eligibility', 'संभावित पात्रता')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
        <XCircle className="h-3.5 w-3.5" />
        {t('Not Eligible', 'अपात्र')}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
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
            {t('Government Benefit Finder', 'सरकारी बिजली लाभ व योजना खोजक')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {t(
              'Search verified central and state electricity schemes like PM Surya Ghar and PM-KUSUM with structured eligibility criteria and official portal links.',
              'पीएम सूर्य घर और पीएम-कुसुम जैसी सत्यापित केंद्र व राज्य बिजली योजनाओं को संरचित पात्रता मानदंड और आधिकारिक पोर्टल लिंक के साथ खोजें।'
            )}
          </p>
        </div>

        <Link
          to="/app/gov-help/solar-subsidy"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-teal-500 transition-colors"
        >
          <Landmark className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
          <span>{t('Solar Subsidy Calculator', 'सोलर सब्सिडी कैलकुलेटर')}</span>
        </Link>
      </div>

      {/* Search, State & Connection Type Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        {/* Top Row: Instant Live Search + State Dropdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-6 relative">
            <label htmlFor="scheme-search" className="sr-only">
              {t('Search electricity schemes', 'बिजली योजनाएं खोजें')}
            </label>
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="scheme-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(
                'Search by scheme name, subsidy, state (e.g. PM Surya Ghar, KUSUM, Gruha Jyothi, 200 units)...',
                'योजना का नाम, सब्सिडी या राज्य खोजें (जैसे पीएम सूर्य घर, कुसुम, गृह ज्योति, 200 यूनिट)...'
              )}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="state-filter" className="sr-only">
              {t('Filter by State', 'राज्य के अनुसार फ़िल्टर करें')}
            </label>
            <div className="relative">
              <Globe className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="state-filter"
                value={state}
                onChange={(e) => handleStateChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">{t('All States (Pan-India Directory)', 'सभी राज्य (संपूर्ण भारत)')}</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {translateState(s, language)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="lg:col-span-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEstimatorInputs((prev) => !prev)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                showEstimatorInputs
                  ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-300'
                  : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{t('Usage & DISCOM', 'खपत व बिजली कंपनी')}</span>
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              title={t('Reset all filters', 'सभी फ़िल्टर रीसेट करें')}
              className="inline-flex items-center justify-center p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Connection Type Filter Row */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
            <Filter className="h-3.5 w-3.5" />
            {t('Connection Type:', 'कनेक्शन प्रकार:')}
          </span>
          {CONNECTION_TYPE_OPTIONS.map((opt) => {
            const active = connectionType === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleConnectionChange(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-[#0B1F3A] dark:bg-teal-600 text-white border-transparent'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-teal-500/60'
                }`}
              >
                {language === 'hi' ? opt.labelHi : opt.labelEn}
              </button>
            );
          })}
        </div>

        {/* Collapsible Usage, DISCOM & Category Estimator Panel */}
        {showEstimatorInputs && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchSchemes();
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800 items-end"
          >
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t('DISCOM / Utility', 'बिजली कंपनी')}
              </label>
              {availableDiscoms.length > 0 ? (
                <select
                  value={discom}
                  onChange={(e) => setDiscom(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="">{t('All DISCOMs', 'सभी बिजली कंपनियाँ')}</option>
                  {availableDiscoms.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={discom}
                  onChange={(e) => setDiscom(e.target.value)}
                  placeholder={t('e.g. BESCOM, UPPCL', 'जैसे बेसकॉम, यूपीपीसीएल, महावितरण')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t('Consumer Category', 'उपभोक्ता श्रेणी')}
              </label>
              <select
                value={consumerCategory}
                onChange={(e) => setConsumerCategory(e.target.value as ConsumerCategory)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="domestic">{t('Domestic / Household', 'घरेलू उपभोक्ता')}</option>
                <option value="rural_bpl">{t('Rural / BPL / Antyodaya', 'ग्रामीण / बीपीएल / अंत्योदय')}</option>
                <option value="agricultural">{t('Agricultural / Farmer', 'कृषि / किसान')}</option>
                <option value="commercial">{t('Commercial', 'व्यावसायिक')}</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t('Monthly Units (kWh)', 'मासिक यूनिट')}
              </label>
              <input
                type="number"
                min={0}
                max={100000}
                value={monthlyKwh}
                onChange={(e) => setMonthlyKwh(e.target.value)}
                placeholder="240"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t('Monthly Bill (₹)', 'मासिक बिल (₹)')}
              </label>
              <input
                type="number"
                min={0}
                max={2000000}
                value={monthlyBillInr}
                onChange={(e) => setMonthlyBillInr(e.target.value)}
                placeholder="1850"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-600 text-white disabled:opacity-60 transition-colors"
            >
              {loading ? t('Updating...', 'अपडेट हो रहा है...') : t('Recalculate Benefit', 'लाभ पुनः जांचें')}
            </button>
          </form>
        )}
      </div>

      {/* Results Count + Eligibility / Level Sub-filters */}
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setEligibilityFilter('all')}
              className={`px-3 py-1.5 rounded-lg font-semibold border transition-colors ${
                eligibilityFilter === 'all'
                  ? 'bg-[#0B1F3A] dark:bg-teal-600 text-white border-transparent'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
              }`}
            >
              {t('All Shown', 'सभी')} ({liveCounts.total})
            </button>
            <button
              type="button"
              onClick={() => setEligibilityFilter('confirmed')}
              className={`px-3 py-1.5 rounded-lg font-semibold border transition-colors ${
                eligibilityFilter === 'confirmed'
                  ? 'bg-emerald-700 text-white border-transparent'
                  : 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 border-slate-200 dark:border-slate-800'
              }`}
            >
              {t('Confirmed', 'पुष्ट पात्र')} ({liveCounts.confirmed})
            </button>
            <button
              type="button"
              onClick={() => setEligibilityFilter('potential')}
              className={`px-3 py-1.5 rounded-lg font-semibold border transition-colors ${
                eligibilityFilter === 'potential'
                  ? 'bg-amber-600 text-white border-transparent'
                  : 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 border-slate-200 dark:border-slate-800'
              }`}
            >
              {t('Potential', 'संभावित')} ({liveCounts.potential})
            </button>
            <button
              type="button"
              onClick={() => setEligibilityFilter('ineligible')}
              className={`px-3 py-1.5 rounded-lg font-semibold border transition-colors ${
                eligibilityFilter === 'ineligible'
                  ? 'bg-slate-700 text-white border-transparent'
                  : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800'
              }`}
            >
              {t('Not Eligible', 'अपात्र')} ({liveCounts.ineligible})
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
            {(['all', 'central', 'state'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                  levelFilter === lvl
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {lvl === 'all'
                  ? t('Central & State', 'केंद्र व राज्य')
                  : lvl === 'central'
                    ? t('Central', 'केंद्रीय')
                    : t('State', 'राज्य')}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-4 flex items-start gap-2.5 text-sm text-red-900 dark:text-red-200">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Scheme Cards */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-40 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : filteredSchemes.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {t('No verified electricity schemes match your current filters', 'आपके वर्तमान फ़िल्टर से कोई सत्यापित बिजली योजना मेल नहीं खाती')}
          </p>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {t(
              'Try clearing the search query or switching to "All States" and "All Connection Types".',
              'खोज शब्द हटाएं या "सभी राज्य" और "सभी कनेक्शन प्रकार" चुनें।'
            )}
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#0B1F3A] dark:bg-teal-600 text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('Show All Schemes', 'सभी योजनाएं दिखाएं')}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSchemes.map((scheme) => {
            const isExpanded = expandedId === scheme.id;
            const structured = STRUCTURED_SCHEME_METADATA[scheme.id];
            const title = language === 'hi' ? scheme.nameHi : scheme.name;
            const summary = language === 'hi' ? scheme.summaryHi : scheme.summary;
            const benefits = language === 'hi' ? scheme.benefitsHi : scheme.benefits;
            const reason = language === 'hi' ? scheme.eligibilityReasonHi : scheme.eligibilityReason;
            const highlight = structured
              ? language === 'hi'
                ? structured.benefitHighlightHi
                : structured.benefitHighlight
              : null;

            return (
              <div
                key={scheme.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors hover:border-teal-500/40"
              >
                <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5 flex-1 min-w-0 sm:min-w-[260px]">
                      <div className="flex flex-wrap items-center gap-2">
                        {renderEligibilityBadge(scheme.eligibilityStatus)}
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {scheme.level === 'central'
                            ? t('Central Government · Pan-India', 'केंद्र सरकार · संपूर्ण भारत')
                            : `${scheme.states.map((s) => translateState(s, language)).join(', ')} · ${t('State Scheme', 'राज्य योजना')}`}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
                        {title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {summary}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {scheme.applicableConnections.map((conn) => (
                          <span
                            key={conn}
                            className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                          >
                            {translateConnectionType(conn, language)}
                          </span>
                        ))}
                      </div>
                    </div>

                    {(scheme.estimatedBenefitText || highlight) && scheme.eligibilityStatus !== 'ineligible' && (
                      <div className="rounded-xl border border-teal-200/80 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/40 px-4 py-3 text-left sm:text-right w-full sm:w-auto shrink-0 sm:max-w-xs">
                        <p className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
                          {t('Benefit Estimate', 'अनुमानित लाभ')}
                        </p>
                        <p className="text-xs sm:text-sm font-bold text-teal-950 dark:text-teal-100 mt-0.5 tabular-nums">
                          {language === 'hi'
                            ? scheme.estimatedBenefitTextHi || highlight || scheme.estimatedBenefitText
                            : scheme.estimatedBenefitText || highlight}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Eligibility Assessment Note */}
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 px-3.5 py-2.5 flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <Info className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{reason}</span>
                  </div>

                  {/* Card Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : scheme.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] dark:text-teal-400 hover:underline"
                    >
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      <span>
                        {isExpanded
                          ? t('Hide Structured Eligibility & Application Guide', 'पात्रता तालिका व आवेदन गाइड छिपाएं')
                          : t('View Structured Eligibility Criteria, Documents & Official Links', 'संरचित पात्रता मानदंड, दस्तावेज़ व आधिकारिक लिंक देखें')}
                      </span>
                    </button>

                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t('Verified:', 'सत्यापित:')} {scheme.lastVerifiedDate}
                      </span>
                      <a
                        href={scheme.officialPortalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0B1F3A] dark:bg-teal-600 text-white hover:bg-[#14325B] dark:hover:bg-teal-500 transition-colors"
                      >
                        <span>{t('Apply on Official Portal', 'आधिकारिक पोर्टल पर जाएं')}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </div>

                {/* Expanded Structured Eligibility & Official Links Section */}
                {isExpanded && (
                  <div className="border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-5 sm:p-6 space-y-6 text-xs">
                    {/* Structured Eligibility Criteria Table */}
                    {structured && structured.eligibilityMatrix.length > 0 && (
                      <div className="space-y-2.5">
                        <h4 className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                          <span>{t('Structured Eligibility Criteria', 'संरचित पात्रता मानदंड')}</span>
                        </h4>
                        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                <th className="py-2.5 px-3.5">{t('Criterion', 'मानदंड')}</th>
                                <th className="py-2.5 px-3.5">{t('Requirement', 'आवश्यकता')}</th>
                                <th className="py-2.5 px-3.5">{t('Verification Source', 'सत्यापन स्रोत')}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {structured.eligibilityMatrix.map((row) => (
                                <tr key={row.id}>
                                  <td className="py-2.5 px-3.5 font-semibold text-slate-900 dark:text-slate-100 align-top whitespace-nowrap">
                                    {language === 'hi' ? row.criterionHi : row.criterion}
                                  </td>
                                  <td className="py-2.5 px-3.5 text-slate-700 dark:text-slate-300 leading-relaxed align-top">
                                    {language === 'hi' ? row.requirementHi : row.requirement}
                                  </td>
                                  <td className="py-2.5 px-3.5 font-mono text-[11px] text-slate-600 dark:text-slate-400 align-top whitespace-nowrap">
                                    {language === 'hi' ? row.verificationMethodHi : row.verificationMethod}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Benefits, Documents, Application Steps & Structured Official Links */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      <div className="space-y-4">
                        <div>
                          <h4 className="font-semibold text-slate-900 dark:text-white mb-2">
                            {t('Scheme Benefits', 'योजना के मुख्य लाभ')}
                          </h4>
                          <ul className="space-y-1.5 text-slate-700 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                            {benefits.map((b) => (
                              <li key={b}>{b}</li>
                            ))}
                          </ul>
                        </div>

                        <div>
                          <h4 className="font-semibold text-slate-900 dark:text-white mb-2 flex items-center gap-1.5">
                            <FileText className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                            <span>{t('Required Documents', 'आवश्यक दस्तावेज़')}</span>
                          </h4>
                          <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                            {(language === 'hi' && scheme.requiredDocumentsHi?.length
                              ? scheme.requiredDocumentsHi
                              : scheme.requiredDocuments
                            ).map((doc) => (
                              <li key={doc}>{doc}</li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <div>
                          <h4 className="font-semibold text-slate-900 dark:text-white mb-2.5">
                            {t('Step-by-Step Application Guide', 'चरणबद्ध आवेदन प्रक्रिया')}
                          </h4>
                          <ol className="space-y-2.5">
                            {(language === 'hi' && scheme.applicationStepsHi?.length
                              ? scheme.applicationStepsHi
                              : scheme.applicationSteps
                            ).map((step, idx) => (
                              <li key={step} className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300 leading-relaxed">
                                <span className="h-5 w-5 rounded-md bg-teal-600/15 text-teal-800 dark:text-teal-300 font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                                  {idx + 1}
                                </span>
                                <span>{step}</span>
                              </li>
                            ))}
                          </ol>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {t('Verified Official Links', 'सत्यापित आधिकारिक लिंक')}
                            </p>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {language === 'hi' && scheme.officialSourceNameHi
                                ? scheme.officialSourceNameHi
                                : scheme.officialSourceName}
                            </span>
                          </div>
                          <div className="flex flex-col gap-2">
                            {(structured?.officialLinks || [
                              {
                                label: scheme.officialSourceName,
                                labelHi: scheme.officialSourceNameHi || scheme.officialSourceName,
                                url: scheme.officialPortalUrl,
                                linkType: 'application_portal' as const,
                              },
                            ]).map((link) => (
                              <a
                                key={link.url}
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 px-3 py-2 text-teal-700 dark:text-teal-400 font-semibold hover:border-teal-500 transition-colors"
                              >
                                <span className="truncate">{language === 'hi' ? link.labelHi : link.label}</span>
                                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                              </a>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {data?.verificationNote && (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 px-4 py-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {language === 'hi' && data.verificationNoteHi ? data.verificationNoteHi : data.verificationNote}
        </div>
      )}
    </div>
  );
}
