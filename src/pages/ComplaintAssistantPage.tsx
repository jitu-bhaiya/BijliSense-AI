import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileText,
  History,
  PhoneCall,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { electricityApi, govHelpApi } from '../services/api.ts';
import type {
  ComplaintAssistResponse,
  ComplaintStatus,
  ElectricityComplaintCategory,
  SavedElectricityComplaint,
} from '../types/index.ts';
import { COMMON_PROVIDERS_BY_STATE, INDIAN_STATES } from '../utils/indianStates.ts';
import { copyTextToClipboard } from '../utils/clipboard.ts';
import { translateComplaintStatus, translateState } from '../utils/i18nHelpers.ts';
import {
  NATIONAL_POWER_HELPLINES,
  resolveDiscomHelpline,
  sanitizeTelHref,
} from '../data/helplines.ts';

const COMPLAINT_CATEGORIES: Array<{ value: ElectricityComplaintCategory; labelEn: string; labelHi: string }> = [
  {
    value: 'Incorrect or Unusually High Bill',
    labelEn: 'Incorrect or Unusually High Electricity Bill',
    labelHi: 'गलत या असामान्य रूप से अधिक बिजली बिल',
  },
  {
    value: 'Faulty Electricity Meter',
    labelEn: 'Faulty / Fast / Burnt Electricity Meter',
    labelHi: 'खराब / तेज़ चलने वाला / जला हुआ मीटर',
  },
  {
    value: 'Unexpected Electricity Charges',
    labelEn: 'Unexpected Surcharges / Arrears / Penalties',
    labelHi: 'अनपेक्षित शुल्क / बकाया / जुर्माना',
  },
  {
    value: 'Power Outages',
    labelEn: 'Frequent or Prolonged Power Outages',
    labelHi: 'बार-बार या लंबी बिजली कटौती',
  },
  {
    value: 'Voltage Fluctuations',
    labelEn: 'High / Low Voltage Fluctuations',
    labelHi: 'हाई / लो वोल्टेज की समस्या',
  },
  {
    value: 'Delayed Electricity Connection',
    labelEn: 'Delayed New Connection / Load Change',
    labelHi: 'नए कनेक्शन या लोड बदलाव में देरी',
  },
  {
    value: 'Pending Electricity Complaint',
    labelEn: 'Pending / Unresolved Previous Complaint',
    labelHi: 'लंबित या अनसुलझी पुरानी शिकायत',
  },
];

const STATUS_OPTIONS: ComplaintStatus[] = [
  'Draft',
  'Submitted by User',
  'In Progress',
  'Escalated to CGRF',
  'Resolved',
];

function statusStyle(status: ComplaintStatus): string {
  switch (status) {
    case 'Resolved':
      return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'Escalated to CGRF':
      return 'bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800';
    case 'In Progress':
      return 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'Submitted by User':
      return 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800';
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

export default function ComplaintAssistantPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();

  const [activeTab, setActiveTab] = useState<'assistant' | 'history'>('assistant');

  // Form states
  const [state, setState] = useState<string>(user?.profile?.state || 'Karnataka');
  const [discom, setDiscom] = useState<string>(
    user?.profile?.electricityProvider || COMMON_PROVIDERS_BY_STATE[user?.profile?.state || 'Karnataka']?.[0] || ''
  );
  const [consumerNumber, setConsumerNumber] = useState<string>('');
  const [category, setCategory] = useState<ElectricityComplaintCategory>('Incorrect or Unusually High Bill');
  const [description, setDescription] = useState<string>('');
  const [draftLanguage, setDraftLanguage] = useState<'en' | 'hi'>(language);
  const [attachmentSummary, setAttachmentSummary] = useState<string>('');
  const [scanningAttachment, setScanningAttachment] = useState<boolean>(false);

  // Assist result & save states
  const [assistData, setAssistData] = useState<ComplaintAssistResponse | null>(null);
  const [generating, setGenerating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const [referenceNumber, setReferenceNumber] = useState<string>('');
  const [saveStatus, setSaveStatus] = useState<ComplaintStatus>('Draft');
  const [saving, setSaving] = useState<boolean>(false);
  const [savedSuccessMsg, setSavedSuccessMsg] = useState<string | null>(null);

  // Complaint history states
  const [history, setHistory] = useState<SavedElectricityComplaint[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [editingRefs, setEditingRefs] = useState<Record<string, string>>({});
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const availableDiscoms = COMMON_PROVIDERS_BY_STATE[state] || [];
  const activeHelpline = resolveDiscomHelpline(state, discom);
  const [copiedHelpline, setCopiedHelpline] = useState<string | null>(null);

  const handleCopyNumber = async (num: string) => {
    const ok = await copyTextToClipboard(num);
    if (ok) {
      setCopiedHelpline(num);
      window.setTimeout(() => setCopiedHelpline(null), 1800);
    }
  };

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await govHelpApi.listComplaints();
      setHistory(res.complaints);
      const refMap: Record<string, string> = {};
      for (const c of res.complaints) {
        refMap[c.id] = c.referenceNumber || '';
      }
      setEditingRefs(refMap);
    } catch {
      // handled silently on background refresh
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    setDraftLanguage(language);
  }, [language]);

  const handleStateChange = (nextState: string) => {
    setState(nextState);
    const providers = COMMON_PROVIDERS_BY_STATE[nextState] || [];
    setDiscom(providers[0] || '');
  };

  const handleBillAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setError(t('Attachment must be smaller than 6 MB.', 'अटैचमेंट 6 एमबी से छोटा होना चाहिए।'));
      return;
    }

    setScanningAttachment(true);
    setError(null);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Failed to read attached file.'));
        reader.readAsDataURL(file);
      });

      const scanRes = await electricityApi.scan({
        base64Data,
        mimeType: file.type || 'image/jpeg',
      });
      const ext = scanRes.extracted;
      const parts: string[] = [`Attached file: ${file.name}`];
      if (ext.billingMonth) parts.push(`Month: ${ext.billingMonth}`);
      if (ext.unitsKwh) parts.push(`Units: ${ext.unitsKwh} kWh`);
      if (ext.billAmountInr) parts.push(`Amount: ₹${ext.billAmountInr}`);
      if (ext.billNumber) parts.push(`Bill No: ${ext.billNumber}`);
      if (ext.dueDate) parts.push(`Due Date: ${ext.dueDate}`);

      if (ext.meterNumber && !consumerNumber.trim()) {
        setConsumerNumber(ext.meterNumber);
      }
      if (ext.state && INDIAN_STATES.includes(ext.state as (typeof INDIAN_STATES)[number])) {
        setState(ext.state);
      }
      if (ext.provider && !discom.trim()) {
        setDiscom(ext.provider);
      }
      setAttachmentSummary(parts.join(' | '));
    } catch {
      // Fallback to storing filename note if non-bill or unreadable
      setAttachmentSummary(`Attached bill document: ${file.name} (manual verification recommended)`);
    } finally {
      setScanningAttachment(false);
    }
  };

  const handleGenerateAssist = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setError(null);
    setSavedSuccessMsg(null);
    try {
      const res = await govHelpApi.assistComplaint({
        state,
        discom: discom.trim() || `${state} DISCOM`,
        consumerNumber: consumerNumber.trim(),
        category,
        description: description.trim(),
        language: draftLanguage,
        attachmentSummary: attachmentSummary.trim() || null,
      });
      setAssistData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Unable to generate complaint assistance.', 'शिकायत सहायता तैयार नहीं हो सकी।'));
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyDraft = async (text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadDraft = (subject: string, body: string) => {
    const blob = new Blob([`Subject: ${subject}\n\n${body}\n`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DISCOM-Complaint-${consumerNumber || 'draft'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSaveToTracker = async () => {
    if (!assistData) return;
    setSaving(true);
    setError(null);
    try {
      await govHelpApi.saveComplaint({
        state,
        discom: discom.trim() || assistData.channel.discomName,
        consumerNumber: consumerNumber.trim(),
        category,
        description: description.trim(),
        attachmentNote: attachmentSummary.trim() || null,
        draftLanguage,
        aiExplanation: assistData.aiResult.problemExplanation,
        aiDraftSubject: assistData.aiResult.formalComplaintSubject,
        aiDraftBody: assistData.aiResult.formalComplaintDraft,
        escalationSteps: assistData.aiResult.escalationSteps,
        officialPortalUrl: assistData.channel.officialPortalUrl,
        officialHelpline: assistData.channel.nationalHelpline,
        referenceNumber: referenceNumber.trim() || null,
        status: saveStatus,
      });
      setSavedSuccessMsg(
        t(
          'Saved to your personal Complaint Tracker. You can update the official reference number and status anytime.',
          'आपकी शिकायत ट्रैकर में सहेज ली गई है। आप कभी भी आधिकारिक रेफरेंस नंबर और स्थिति अपडेट कर सकते हैं।'
        )
      );
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Failed to save complaint.', 'शिकायत सहेजने में विफल।'));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateSavedComplaint = async (id: string, nextStatus?: ComplaintStatus, saveRef?: boolean) => {
    setUpdatingId(id);
    try {
      await govHelpApi.updateComplaint(id, {
        ...(nextStatus ? { status: nextStatus } : {}),
        ...(saveRef ? { referenceNumber: editingRefs[id]?.trim() || null } : {}),
      });
      await loadHistory();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteComplaint = async (id: string) => {
    setUpdatingId(id);
    try {
      await govHelpApi.deleteComplaint(id);
      setHistory((prev) => prev.filter((item) => item.id !== id));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/app/gov-help"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t('Back to Government Benefits & Help', 'सरकारी लाभ व सहायता केंद्र पर लौटें')}</span>
          </Link>
          <h2 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-white tracking-tight">
            {t('Electricity Complaint Assistant', 'बिजली शिकायत सहायक')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {t(
              'Understand your electricity problem, draft a formal DISCOM complaint in Hindi or English, and track your official docket number.',
              'अपनी बिजली समस्या समझें, हिंदी या अंग्रेज़ी में औपचारिक शिकायत पत्र तैयार करें और आधिकारिक डॉकेट नंबर ट्रैक करें।'
            )}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('assistant')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold transition-colors ${
              activeTab === 'assistant'
                ? 'bg-white dark:bg-slate-800 text-[#0B1F3A] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t('Draft & Resolve Issue', 'शिकायत तैयार करें')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold transition-colors ${
              activeTab === 'history'
                ? 'bg-white dark:bg-slate-800 text-[#0B1F3A] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>
              {t('Complaint History', 'शिकायत इतिहास')} ({history.length})
            </span>
          </button>
        </div>
      </div>

      {/* Instant Verified Helpline Strip — updates dynamically with selected State & DISCOM */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200/80 dark:border-teal-800/70 flex items-center justify-center text-teal-700 dark:text-teal-400 shrink-0">
              <PhoneCall className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                {t(
                  `Verified Electricity Helpline — ${activeHelpline.discomLabel}`,
                  `सत्यापित बिजली हेल्पलाइन — ${activeHelpline.discomLabelHi}`
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {language === 'hi' ? activeHelpline.noteHi : activeHelpline.noteEn}
              </p>
            </div>
          </div>

          <a
            href={activeHelpline.portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
          >
            <span>{t('Official DISCOM Portal', 'आधिकारिक बिजली पोर्टल')}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* Selected DISCOM Primary Helpline */}
          <div className="rounded-xl border border-teal-200/80 dark:border-teal-800/70 bg-teal-50/50 dark:bg-teal-950/30 p-3 flex flex-col justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                {t(
                  `${state} DISCOM Helpline`,
                  `${translateState(state, 'hi')} बिजली विभाग हेल्पलाइन`
                )}
              </p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                <a
                  href={sanitizeTelHref(activeHelpline.primaryNumber)}
                  className="font-mono text-base font-bold text-[#0B1F3A] dark:text-white hover:text-teal-700 dark:hover:text-teal-300"
                >
                  {activeHelpline.primaryNumber}
                </a>
                {activeHelpline.alternateNumbers?.slice(0, 1).map((alt) => (
                  <a
                    key={alt}
                    href={sanitizeTelHref(alt)}
                    className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300"
                  >
                    / {alt}
                  </a>
                ))}
              </div>
              {activeHelpline.whatsappOrSms && (
                <p className="text-[10px] font-mono text-slate-600 dark:text-slate-400 mt-1">
                  {language === 'hi' && activeHelpline.whatsappOrSmsHi
                    ? activeHelpline.whatsappOrSmsHi
                    : activeHelpline.whatsappOrSms}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <a
                href={sanitizeTelHref(activeHelpline.primaryNumber)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-[11px] font-semibold transition-colors"
              >
                <PhoneCall className="h-3 w-3" />
                <span>{t('Call', 'कॉल करें')}</span>
              </a>
              <button
                type="button"
                onClick={() => void handleCopyNumber(activeHelpline.alternateNumbers?.[0] || activeHelpline.primaryNumber)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
              >
                {copiedHelpline === (activeHelpline.alternateNumbers?.[0] || activeHelpline.primaryNumber) ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <ClipboardCopy className="h-3 w-3" />
                )}
                <span>{t('Copy', 'कॉपी')}</span>
              </button>
            </div>
          </div>

          {/* National Helplines: 1912, 15555, 1915 */}
          {NATIONAL_POWER_HELPLINES.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 flex flex-col justify-between gap-2"
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  {language === 'hi' ? item.titleHi : item.titleEn}
                </p>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <a
                    href={sanitizeTelHref(item.number)}
                    className="font-mono text-base font-bold text-[#0B1F3A] dark:text-white hover:text-teal-700 dark:hover:text-teal-400"
                  >
                    {item.number}
                  </a>
                  {item.alternateNumber && (
                    <a
                      href={sanitizeTelHref(item.alternateNumber)}
                      className="font-mono text-[11px] text-slate-500 dark:text-slate-400 hover:text-teal-600"
                    >
                      / {item.alternateNumber}
                    </a>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <a
                  href={sanitizeTelHref(item.number)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B1F3A] dark:bg-slate-800 hover:bg-[#14325B] dark:hover:bg-slate-700 text-white text-[11px] font-semibold transition-colors"
                >
                  <PhoneCall className="h-3 w-3" />
                  <span>{t('Call', 'कॉल')}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyNumber(item.number)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                >
                  {copiedHelpline === item.number ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <ClipboardCopy className="h-3 w-3" />
                  )}
                  <span>{t('Copy', 'कॉपी')}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {activeTab === 'assistant' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Complaint Input Form */}
          <form
            onSubmit={handleGenerateAssist}
            className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
              {t('Describe Your Electricity Issue', 'अपनी बिजली समस्या का विवरण दें')}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('State / UT', 'राज्य')}
                </label>
                <select
                  value={state}
                  onChange={(e) => handleStateChange(e.target.value)}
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
                  {t('Electricity DISCOM', 'बिजली कंपनी')}
                </label>
                {availableDiscoms.length > 0 ? (
                  <select
                    value={discom}
                    onChange={(e) => setDiscom(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {availableDiscoms.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={discom}
                    onChange={(e) => setDiscom(e.target.value)}
                    placeholder={t('e.g. BESCOM, UPPCL, MSEDCL', 'जैसे बेसकॉम, यूपीपीसीएल, महावितरण')}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Consumer / CA / K-Number', 'उपभोक्ता / खाता संख्या')} *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={60}
                  value={consumerNumber}
                  onChange={(e) => setConsumerNumber(e.target.value)}
                  placeholder={t('e.g. 123456789012', 'जैसे 123456789012')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Complaint Draft Language', 'शिकायत पत्र की भाषा')}
                </label>
                <select
                  value={draftLanguage}
                  onChange={(e) => setDraftLanguage(e.target.value as 'en' | 'hi')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="en">{t('English (Formal DISCOM Letter)', 'अंग्रेज़ी (औपचारिक शिकायत पत्र)')}</option>
                  <option value="hi">{t('Hindi (Formal DISCOM Letter)', 'हिन्दी (औपचारिक शिकायत पत्र)')}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Problem Category', 'समस्या की श्रेणी')}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ElectricityComplaintCategory)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              >
                {COMPLAINT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {language === 'hi' ? c.labelHi : c.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Problem Description', 'समस्या का विवरण')} *
              </label>
              <textarea
                required
                minLength={10}
                maxLength={2000}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t(
                  'Example: My bill jumped from ₹2,100 (280 kWh) last month to ₹6,800 (790 kWh) this month even though our appliances and usage did not change. Meter display looks stuck.',
                  'उदाहरण: मेरा बिजली बिल पिछले महीने ₹2,100 था लेकिन इस महीने बिना अतिरिक्त उपयोग के ₹6,800 आ गया है। मीटर रीडिंग की जांच करानी है।'
                )}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 leading-relaxed"
              />
            </div>

            {/* Optional Bill Attachment */}
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Upload className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  <span>{t('Optional Bill Photo / PDF Attachment', 'वैकल्पिक बिल फोटो / पीडीएफ अटैच करें')}</span>
                </label>
                <label className="cursor-pointer text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline">
                  <span>{scanningAttachment ? t('Reading bill...', 'बिल पढ़ा जा रहा है...') : t('Upload File', 'फ़ाइल चुनें')}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleBillAttachment}
                    disabled={scanningAttachment}
                    className="hidden"
                  />
                </label>
              </div>
              {attachmentSummary ? (
                <p className="text-[11px] font-mono text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 rounded-lg px-2.5 py-1.5">
                  {attachmentSummary}
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t(
                    'Optionally upload your bill image/PDF to auto-extract bill number, units, and amount into your complaint draft.',
                    'वैकल्पिक रूप से अपना बिल अपलोड करें ताकि बिल नंबर, यूनिट और राशि शिकायत पत्र में स्वतः जुड़ सकें।'
                  )}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold bg-[#0B1F3A] dark:bg-teal-600 text-white hover:bg-[#14325B] dark:hover:bg-teal-500 disabled:opacity-60 transition-colors"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {generating
                  ? t('Analyzing & Drafting Complaint...', 'समस्या विश्लेषण व शिकायत तैयार हो रही है...')
                  : t('Analyze Issue & Draft Complaint', 'समस्या समझें व शिकायत ड्राफ्ट करें')}
              </span>
            </button>

            {error && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-xs text-red-900 dark:text-red-200 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </form>

          {/* AI Output & Official Channels Panel */}
          <div className="lg:col-span-7 space-y-5">
            {!assistData ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4">
                <div className="mx-auto h-12 w-12 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                  <FileText className="h-6 w-6" />
                </div>
                <div className="space-y-1.5 max-w-md mx-auto">
                  <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
                    {t('Ready to Draft Your Official DISCOM Complaint', 'आपकी औपचारिक बिजली शिकायत तैयार करने के लिए तैयार')}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {t(
                      'Fill in your state, DISCOM, consumer number, and issue on the left. BijliSense AI will explain likely causes, prepare a formal Hindi or English complaint letter, and show the exact official portal and CGRF escalation steps.',
                      'बाईं ओर राज्य, बिजली कंपनी, उपभोक्ता नंबर और समस्या दर्ज करें। बिजलीसेन्स एआई कारण समझाएगा, हिंदी या अंग्रेज़ी में औपचारिक पत्र तैयार करेगा और आधिकारिक पोर्टल व सीजीआरएफ एस्केलेशन गाइड दिखाएगा।'
                    )}
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Honest Non-Submission Disclosure */}
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-950 dark:text-amber-100">
                  <ShieldAlert className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">
                      {t('Important: Not Automatically Submitted to DISCOM', 'महत्वपूर्ण: यह शिकायत अभी बिजली कंपनी को स्वतः नहीं भेजी गई है')}
                    </p>
                    <p className="leading-relaxed opacity-90">
                      {language === 'hi' && assistData.submissionNoticeHi
                        ? assistData.submissionNoticeHi
                        : assistData.submissionNotice}
                    </p>
                  </div>
                </div>

                {/* Official DISCOM Grievance Channel Card */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                        {t('Verified Official Grievance Channel', 'सत्यापित आधिकारिक शिकायत माध्यम')}
                      </p>
                      <h3 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white">
                        {assistData.channel.discomName} ({translateState(assistData.channel.state, language)})
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={sanitizeTelHref(activeHelpline.primaryNumber || assistData.channel.nationalHelpline)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 font-mono text-xs font-bold text-slate-900 dark:text-white hover:border-teal-500"
                      >
                        <PhoneCall className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                        <span>
                          {t('Call:', 'कॉल:')} {activeHelpline.primaryNumber || assistData.channel.nationalHelpline}
                        </span>
                      </a>
                      {activeHelpline.alternateNumbers?.[0] && (
                        <a
                          href={sanitizeTelHref(activeHelpline.alternateNumbers[0])}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-teal-500"
                        >
                          <PhoneCall className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                          <span>{activeHelpline.alternateNumbers[0]}</span>
                        </a>
                      )}
                      <a
                        href={assistData.channel.officialPortalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#0B1F3A] dark:bg-teal-600 text-white hover:bg-[#14325B] dark:hover:bg-teal-500 transition-colors"
                      >
                        <span>{t('Open DISCOM Portal', 'बिजली पोर्टल खोलें')}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {language === 'hi' && assistData.channel.nationalHelplineNoteHi
                      ? assistData.channel.nationalHelplineNoteHi
                      : assistData.channel.nationalHelplineNote}
                  </p>
                </div>

                {/* AI Explanation & Pre-Filing Checks */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                  <div className="space-y-1.5">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {t('Understanding Your Electricity Issue', 'आपकी समस्या का विश्लेषण')}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {assistData.aiResult.problemExplanation}
                    </p>
                  </div>

                  {assistData.aiResult.checksBeforeFiling.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        {t('Recommended Checks & Documents Before Filing', 'शिकायत दर्ज करने से पहले जांच व दस्तावेज़')}
                      </h4>
                      <ul className="space-y-1.5">
                        {assistData.aiResult.checksBeforeFiling.map((chk) => (
                          <li key={chk} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                            <span>{chk}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Formal Complaint Letter Draft */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {t('Formal Complaint Draft', 'औपचारिक शिकायत पत्र ड्राफ्ट')}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t('Subject:', 'विषय:')} {assistData.aiResult.formalComplaintSubject}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyDraft(
                            `Subject: ${assistData.aiResult.formalComplaintSubject}\n\n${assistData.aiResult.formalComplaintDraft}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
                        <span>{copied ? t('Copied', 'कॉपी किया गया') : t('Copy Letter', 'पत्र कॉपी करें')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadDraft(
                            assistData.aiResult.formalComplaintSubject,
                            assistData.aiResult.formalComplaintDraft
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{t('Download .txt', 'डाउनलोड')}</span>
                      </button>
                    </div>
                  </div>

                  <pre className="whitespace-pre-wrap font-sans text-xs sm:text-[13px] leading-relaxed bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-slate-800 dark:text-slate-200 max-h-80 overflow-y-auto">
                    {assistData.aiResult.formalComplaintDraft}
                  </pre>

                  {/* Save to Complaint Tracker Box */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      {t('Save to Personal Complaint Tracker', 'व्यक्तिगत शिकायत ट्रैकर में सहेजें')}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          {t('Official Reference / Docket No. (Optional)', 'आधिकारिक रेफरेंस / डॉकेट नंबर (वैकल्पिक)')}
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={referenceNumber}
                          onChange={(e) => setReferenceNumber(e.target.value)}
                          placeholder={t('Enter after filing on DISCOM portal', 'पोर्टल से मिला नंबर दर्ज करें')}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          {t('Current Status', 'वर्तमान स्थिति')}
                        </label>
                        <select
                          value={saveStatus}
                          onChange={(e) => setSaveStatus(e.target.value as ComplaintStatus)}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {translateComplaintStatus(st, language)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={handleSaveToTracker}
                        disabled={saving}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-600 text-white disabled:opacity-60 transition-colors"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>{saving ? t('Saving...', 'सहेजा जा रहा है...') : t('Save Complaint Record', 'शिकायत सहेजें')}</span>
                      </button>
                    </div>

                    {savedSuccessMsg && (
                      <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
                        <span>{savedSuccessMsg}</span>
                        <button
                          type="button"
                          onClick={() => setActiveTab('history')}
                          className="font-semibold underline shrink-0"
                        >
                          {t('View History', 'इतिहास देखें')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Escalation Roadmap (CGRF & Electricity Ombudsman) */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-3.5">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {t('If Unresolved: Official Escalation Roadmap', 'समाधान न होने पर: आधिकारिक एस्केलेशन चरण')}
                    </h3>
                  </div>

                  <div className="space-y-3">
                    {assistData.aiResult.escalationSteps.map((step, idx) => (
                      <div
                        key={step.stage}
                        className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 text-xs space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#0B1F3A] dark:text-white">
                            {idx + 1}. {step.stage} — {step.authority}
                          </span>
                          <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                            {step.whenToEscalate}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{step.action}</p>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      {language === 'hi' && assistData.channel.cgrfNoteHi
                        ? assistData.channel.cgrfNoteHi
                        : assistData.channel.cgrfNote}
                    </span>
                    <a
                      href={assistData.channel.nationalGrievancePortalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      <span>{t('CPGRAMS (pgportal.gov.in)', 'राष्ट्रीय शिकायत पोर्टल (सीपीग्राम्स)')}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        /* Complaint History & Status Dashboard */
        <div className="space-y-4">
          {loadingHistory ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-28 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : history.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
              <History className="h-8 w-8 mx-auto text-slate-400" />
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t('No Saved Electricity Complaints Yet', 'अभी तक कोई सहेजी गई शिकायत नहीं है')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {t(
                  'Draft a complaint using the assistant, submit it to your official DISCOM portal or 1912 helpline, and save it here to track your docket number and status.',
                  'सहायक से शिकायत ड्राफ्ट करें, आधिकारिक बिजली पोर्टल या 1912 पर दर्ज करें, और डॉकेट नंबर व स्थिति ट्रैक करने के लिए यहाँ सहेजें।'
                )}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('assistant')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#0B1F3A] dark:bg-teal-600 text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{t('Draft First Complaint', 'पहली शिकायत तैयार करें')}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {history.map((item) => {
                const isExpanded = expandedHistoryId === item.id;
                const categoryMeta = COMPLAINT_CATEGORIES.find((c) => c.value === item.category);
                return (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${statusStyle(item.status)}`}>
                            {translateComplaintStatus(item.status, language)}
                          </span>
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {item.discom} · {translateState(item.state, language)}
                          </span>
                          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            #{item.consumerNumber}
                          </span>
                        </div>
                        <h3 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white">
                          {categoryMeta
                            ? language === 'hi'
                              ? categoryMeta.labelHi
                              : categoryMeta.labelEn
                            : item.category}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
                          {item.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <a
                          href={item.officialPortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <span>{t('Portal', 'पोर्टल')}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDeleteComplaint(item.id)}
                          disabled={updatingId === item.id}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 hover:border-red-300 transition-colors"
                          aria-label={t('Delete saved complaint', 'सहेजी गई शिकायत हटाएं')}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Manual Status & Reference Number Update Controls */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 items-end">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          {t('Update Status Manually', 'स्थिति मैनुअल अपडेट करें')}
                        </label>
                        <select
                          value={item.status}
                          disabled={updatingId === item.id}
                          onChange={(e) =>
                            handleUpdateSavedComplaint(item.id, e.target.value as ComplaintStatus, false)
                          }
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {translateComplaintStatus(st, language)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2 flex flex-wrap items-end gap-2">
                        <div className="flex-1 min-w-[180px]">
                          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                            {t('Official DISCOM Reference / Docket Number', 'आधिकारिक बिजली विभाग रेफरेंस / डॉकेट नंबर')}
                          </label>
                          <input
                            type="text"
                            value={editingRefs[item.id] ?? ''}
                            onChange={(e) =>
                              setEditingRefs((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder={t('Add docket number received from DISCOM', 'बिजली विभाग से प्राप्त डॉकेट नंबर दर्ज करें')}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={updatingId === item.id}
                          onClick={() => handleUpdateSavedComplaint(item.id, undefined, true)}
                          className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-600 text-white disabled:opacity-60"
                        >
                          {t('Save Ref No.', 'नंबर सहेजें')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedHistoryId(isExpanded ? null : item.id)}
                          className="px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          {isExpanded ? t('Hide Draft', 'ड्राफ्ट छिपाएं') : t('View Draft', 'ड्राफ्ट देखें')}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {item.aiDraftSubject}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyDraft(`Subject: ${item.aiDraftSubject}\n\n${item.aiDraftBody}`)
                            }
                            className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 font-semibold hover:underline"
                          >
                            <ClipboardCopy className="h-3.5 w-3.5" />
                            <span>{t('Copy Draft', 'कॉपी करें')}</span>
                          </button>
                        </div>
                        <pre className="whitespace-pre-wrap font-sans text-slate-700 dark:text-slate-300 leading-relaxed">
                          {item.aiDraftBody}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
