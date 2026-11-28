import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Lightbulb,
  RefreshCw,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { recommendationsApi } from '../services/api.ts';
import type { EnergyRecommendation } from '../types/index.ts';
import { formatInr } from '../utils/indianStates.ts';

export default function RecommendationsPage() {
  const { t } = useLanguage();
  const [items, setItems] = useState<EnergyRecommendation[]>([]);
  const [filter, setFilter] = useState<'all' | 'active' | 'implemented'>('all');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRecommendations = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await recommendationsApi.list();
      setItems(res.recommendations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load recommendations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecommendations();
  }, []);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      await recommendationsApi.generate();
      await loadRecommendations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate recommendations.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleStatus = async (item: EnergyRecommendation) => {
    const nextStatus = item.status === 'implemented' ? 'active' : 'implemented';
    try {
      await recommendationsApi.updateStatus(item.id, nextStatus);
      setItems((prev) =>
        prev.map((r) => (r.id === item.id ? { ...r, status: nextStatus } : r))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update recommendation status.');
    }
  };

  const filtered = items.filter((item) => {
    if (filter === 'all') return item.status !== 'dismissed';
    return item.status === filter;
  });

  const totalActiveInr = items
    .filter((i) => i.status === 'active')
    .reduce((acc, i) => acc + i.estimatedInrSaving, 0);
  const totalActiveKwh = items
    .filter((i) => i.status === 'active')
    .reduce((acc, i) => acc + i.estimatedKwhSaving, 0);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {t('Personalized Energy-Saving Recommendations', 'व्यक्तिगत बिजली बचत सुझाव')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {t('Active indicative potential:', 'सक्रिय अनुमानित बचत क्षमता:')}{' '}
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatInr(totalActiveInr)}/{t('month', 'माह')} (~{totalActiveKwh} {t('kWh', 'यूनिट')})
            </span>{' '}
            {t('based on your household’s saved consumption data.', 'आपके घर के सेव किए गए बिजली आंकड़ों के आधार पर।')}
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
          <span>
            {generating
              ? t('Generating AI tips...', 'एआई से सुझाव बन रहे हैं...')
              : t('Refresh AI Recommendations', 'नए एआई सुझाव पाएं')}
          </span>
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-3.5 text-sm text-red-800 dark:text-red-300">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Segmented Filter */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg w-fit">
        {(
          [
            { id: 'all', en: 'All', hi: 'सभी' },
            { id: 'active', en: 'Active', hi: 'सक्रिय' },
            { id: 'implemented', en: 'Implemented', hi: 'लागू किए गए' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              filter === tab.id
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t(tab.en, tab.hi)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-52 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          <Lightbulb className="h-8 w-8 text-teal-600 dark:text-teal-400 mx-auto" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {t('No recommendations in this view yet', 'इस श्रेणी में अभी कोई सुझाव नहीं है')}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {t(
              'Click “Refresh AI Recommendations” to generate tailored saving actions using your household profile and electricity bills.',
              'अपने घर की प्रोफ़ाइल और बिजली बिलों के आधार पर नए बचत सुझाव पाने के लिए “नए एआई सुझाव पाएं” दबाएं।'
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((rec) => (
            <div
              key={rec.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {rec.category} {rec.isDemoSample ? t('· Demo Sample', '· डेमो सैंपल') : ''}
                  </span>
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {t('Est.', 'अनुमानित')} {formatInr(rec.estimatedInrSaving)}/{t('mo', 'माह')} · {rec.estimatedKwhSaving} {t('kWh', 'यूनिट')}
                  </span>
                </div>

                <h3 className="font-display text-base font-semibold text-[#0B1F3A] dark:text-white">{rec.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{rec.explanation}</p>

                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {t('Practical Steps', 'व्यावहारिक कदम')}
                  </p>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    {rec.implementationSteps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <strong>{t('Assumptions:', 'अनुमान आधार:')}</strong> {rec.assumptions}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleToggleStatus(rec)}
                className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                  rec.status === 'implemented'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {rec.status === 'implemented'
                  ? t('Implemented (Click to Reopen)', 'लागू किया गया (दोबारा खोलने के लिए क्लिक करें)')
                  : t('Mark as Implemented', 'लागू किया गया के रूप में चिह्नित करें')}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
