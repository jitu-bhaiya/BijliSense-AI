import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  FilePlus2,
  FileText,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { electricityApi, reportsApi } from '../services/api.ts';
import type { BillAnalysis, UserReport } from '../types/index.ts';
import { formatInr } from '../utils/indianStates.ts';
import { translateState } from '../utils/i18nHelpers.ts';
import { downloadReportAsPdf } from '../utils/pdfReport.ts';

export default function ReportsHistoryPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const [tab, setTab] = useState<'reports' | 'bills'>('reports');
  const [reports, setReports] = useState<UserReport[]>([]);
  const [analyses, setAnalyses] = useState<BillAnalysis[]>([]);
  const [newTitle, setNewTitle] = useState(() =>
    language === 'hi' ? 'मासिक ऊर्जा सारांश रिपोर्ट' : 'Monthly Energy Snapshot Report'
  );
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewAnalysis, setPreviewAnalysis] = useState<BillAnalysis | null>(null);

  useEffect(() => {
    setNewTitle((prev) => {
      if (language === 'hi' && prev === 'Monthly Energy Snapshot Report') {
        return 'मासिक ऊर्जा सारांश रिपोर्ट';
      }
      if (language === 'en' && prev === 'मासिक ऊर्जा सारांश रिपोर्ट') {
        return 'Monthly Energy Snapshot Report';
      }
      return prev;
    });
  }, [language]);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [repRes, billRes] = await Promise.all([
        reportsApi.list(),
        electricityApi.history(),
      ]);
      setReports(repRes.reports);
      setAnalyses(billRes.analyses);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t('Unable to load history.', 'इतिहास लोड करने में असमर्थ।')
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await reportsApi.create({
        title: newTitle.trim(),
        reportType: 'comprehensive',
      });
      setReports((prev) => [res.report, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Failed to create report.', 'रिपोर्ट बनाने में विफल।'));
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteReport = async (id: string) => {
    try {
      await reportsApi.remove(id);
      setReports((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Failed to delete report.', 'रिपोर्ट हटाने में विफल।'));
    }
  };

  const handleDeleteAnalysis = async (id: string) => {
    try {
      await electricityApi.remove(id);
      setAnalyses((prev) => prev.filter((a) => a.id !== id));
      if (previewAnalysis?.id === id) setPreviewAnalysis(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Failed to delete bill record.', 'बिल रिकॉर्ड हटाने में विफल।'));
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-3.5 text-sm text-red-800 dark:text-red-300">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Create Report Bar */}
      <form
        onSubmit={handleCreateReport}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-end gap-4 justify-between"
      >
        <div className="flex-1 min-w-[240px]">
          <label htmlFor="report-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            {t('Save Current Energy Snapshot as Report', 'वर्तमान ऊर्जा सारांश को रिपोर्ट के रूप में सेव करें')}
          </label>
          <input
            id="report-title"
            type="text"
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
        <button
          type="submit"
          disabled={creating}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>{creating ? t('Saving...', 'सेव हो रहा है...') : t('Save Snapshot Report', 'स्नैपशॉट रिपोर्ट सेव करें')}</span>
        </button>
      </form>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('reports')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === 'reports' ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {t('Saved Reports', 'सेव की गई रिपोर्ट्स')} ({reports.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('bills')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === 'bills' ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {t('Bill Analyses', 'बिल विश्लेषण')} ({analyses.length})
        </button>
      </div>

      {loading ? (
        <div className="h-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
      ) : tab === 'reports' ? (
        reports.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
            <FileText className="h-8 w-8 text-slate-400 dark:text-slate-500 mx-auto" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {t('No saved reports yet', 'अभी कोई सेव की गई रिपोर्ट नहीं है')}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t(
                'Use the button above to save your current bill, recommendations, and solar summary into a downloadable PDF report.',
                'अपने वर्तमान बिल, सुझावों और सोलर सारांश को डाउनलोड करने योग्य पीडीएफ रिपोर्ट में सेव करने के लिए ऊपर दिए बटन का उपयोग करें।'
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {reports.map((report) => (
              <div
                key={report.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="capitalize">{report.reportType === 'comprehensive' ? t('Comprehensive', 'संपूर्ण रिपोर्ट') : report.reportType.replace('_', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      {new Date(report.createdAt).toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-IN')}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                    {report.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{report.summary}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadReportAsPdf(report, user?.fullName || t('Household', 'परिवार'))}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 rounded-lg transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t('Download PDF', 'पीडीएफ डाउनलोड करें')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteReport(report.id)}
                    aria-label={t('Delete report', 'रिपोर्ट हटाएं')}
                    className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : analyses.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {t('No bill analyses saved yet.', 'अभी कोई बिल विश्लेषण सेव नहीं है।')}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">{t('Month', 'माह')}</th>
                  <th className="py-3 px-4 font-medium">{t('State / Provider', 'राज्य / कंपनी')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('Units (kWh)', 'बिजली खपत (यूनिट)')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('Bill (₹)', 'बिल (₹)')}</th>
                  <th className="py-3 px-4 font-medium">{t('Assessment', 'मूल्यांकन')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('Actions', 'कार्रवाई')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {analyses.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono text-xs text-slate-900 dark:text-slate-100">
                      {item.billingMonth}{' '}
                      {item.isDemoSample && (
                        <span className="text-amber-700 dark:text-amber-400">{t('(Demo)', '(डेमो)')}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {translateState(item.state, language)} {item.provider ? `· ${item.provider}` : ''}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-slate-900 dark:text-slate-100">
                      {item.unitsKwh}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-slate-900 dark:text-slate-100">
                      {formatInr(item.billAmountInr)}
                    </td>
                    <td className="py-3 px-4 text-xs text-teal-800 dark:text-teal-400 font-medium">
                      {item.efficiencyLabel}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setPreviewAnalysis(item)}
                        className="text-xs font-semibold text-[#0B1F3A] dark:text-teal-400 hover:underline"
                      >
                        {t('View', 'देखें')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAnalysis(item.id)}
                        className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
                      >
                        {t('Delete', 'हटाएं')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Analysis Details Modal */}
      {previewAnalysis && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {previewAnalysis.billingMonth} · {translateState(previewAnalysis.state, language)}
                </p>
                <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
                  {previewAnalysis.unitsKwh} {t('kWh', 'यूनिट')} — {formatInr(previewAnalysis.billAmountInr)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAnalysis(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={t('Close details', 'विवरण बंद करें')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {previewAnalysis.plainSummary}
            </p>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                {t('Saving Suggestions', 'बचत सुझाव')}
              </p>
              <ul className="list-disc list-inside space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {previewAnalysis.savingSuggestions.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
