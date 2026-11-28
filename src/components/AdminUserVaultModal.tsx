import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Cloud,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Gauge,
  MessageSquare,
  Sparkles,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import {
  auth,
  fetchCloudUserVaultForAdmin,
  listAllCloudUsersForAdmin,
  signInWithGooglePopup,
  type AdminCloudUserVault,
} from '../lib/firebase.ts';
import { adminApi } from '../services/api.ts';
import type { AdminUserFullData } from '../types/index.ts';
import { formatInr } from '../utils/indianStates.ts';
import { translateCity, translatePaymentStatus, translateState } from '../utils/i18nHelpers.ts';

type VaultTab =
  | 'profile'
  | 'bills'
  | 'payments'
  | 'solar'
  | 'ai'
  | 'tools'
  | 'cloud';

interface AdminUserVaultModalProps {
  userId: string;
  initialName?: string;
  onClose: () => void;
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTimestamp(ts: { toDate?: () => Date } | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return ts.toDate().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminUserVaultModal({
  userId,
  initialName,
  onClose,
}: AdminUserVaultModalProps) {
  const { language, t } = useLanguage();
  const [data, setData] = useState<AdminUserFullData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<VaultTab>('profile');
  const [expandedConvId, setExpandedConvId] = useState<string | null>(null);

  const [cloudVault, setCloudVault] = useState<AdminCloudUserVault | null>(null);
  const [cloudStatus, setCloudStatus] = useState<'idle' | 'loading' | 'loaded' | 'unauthenticated' | 'not_found' | 'error'>('idle');
  const [cloudError, setCloudError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    adminApi
      .userDetails(userId)
      .then((vault) => {
        if (!active) return;
        setData(vault);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : t('Failed to load user records.', 'उपयोगकर्ता डेटा लोड करने में विफल।'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId, t]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const loadCloudRecords = async (email: string) => {
    if (!auth.currentUser) {
      setCloudStatus('unauthenticated');
      return;
    }
    setCloudStatus('loading');
    setCloudError(null);
    try {
      const allCloudUsers = await listAllCloudUsersForAdmin();
      const targetEmail = email.trim().toLowerCase();
      const matched = allCloudUsers.find((cu) => cu.email?.trim().toLowerCase() === targetEmail);
      if (!matched) {
        setCloudVault(null);
        setCloudStatus('not_found');
        return;
      }
      const vault = await fetchCloudUserVaultForAdmin(matched.uid);
      setCloudVault(vault);
      setCloudStatus(vault ? 'loaded' : 'not_found');
    } catch (err) {
      setCloudError(
        err instanceof Error
          ? err.message
          : t('Could not read Firebase Cloud records.', 'फ़ायरबेस क्लाउड रिकॉर्ड पढ़ने में समस्या।')
      );
      setCloudStatus('error');
    }
  };

  useEffect(() => {
    if (activeTab === 'cloud' && data && cloudStatus === 'idle') {
      void loadCloudRecords(data.user.email);
    }
  }, [activeTab, data, cloudStatus]);

  const handleConnectGoogleAdmin = async () => {
    try {
      setCloudError(null);
      await signInWithGooglePopup();
      if (data) {
        await loadCloudRecords(data.user.email);
      }
    } catch (err) {
      setCloudError(
        err instanceof Error
          ? err.message
          : t('Google sign-in was cancelled or failed.', 'गूगल साइन-इन रद्द या विफल हुआ।')
      );
    }
  };

  const handleDownloadUserJson = () => {
    if (!data) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      platform: 'BijliSense AI',
      ...data,
      firebaseCloudRecords: cloudVault || null,
    };
    const slug = (data.user.fullName || 'user').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(
      `bijlisense-user-${slug}-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleDownloadUserCsv = () => {
    if (!data) return;
    const headers = [
      'Record Type',
      'Date / Billing Month',
      'State',
      'Provider',
      'Units (kWh)',
      'Amount (INR)',
      'Status / Label',
      'Details',
    ];
    const rows: string[][] = [];

    for (const b of data.bills) {
      rows.push([
        'Electricity Bill',
        b.billingMonth,
        b.state,
        b.provider,
        String(b.unitsKwh),
        String(b.billAmountInr),
        b.isDemoSample ? 'Demo Sample' : 'Logged',
        b.notes || (b.meterNumber ? `Meter: ${b.meterNumber}` : ''),
      ]);
    }
    for (const po of data.paymentOrders) {
      rows.push([
        'Payment Order',
        po.billingMonth,
        data.profile?.state || '',
        po.providerName,
        '',
        String(po.amountInr),
        po.status,
        `Consumer: ${po.consumerNumber} | Method: ${po.preferredMethod}`,
      ]);
    }
    for (const se of data.solarEstimates) {
      rows.push([
        'Solar Estimate',
        se.createdAt.slice(0, 10),
        se.state,
        se.city,
        String(se.monthlyKwh),
        String(se.monthlyBillInr),
        `${se.recommendedKw} kW`,
        `Est. Saving: INR ${se.monthlySavingMinInr}-${se.monthlySavingMaxInr}/mo`,
      ]);
    }
    for (const mr of data.meterReadings) {
      rows.push([
        'Meter Reading',
        mr.readingDate,
        mr.state,
        '',
        String(mr.projectedMonthlyKwh),
        String(mr.projectedBillInr),
        `${mr.dailyKwh} kWh/day`,
        `Opening ${mr.openingReading} -> Current ${mr.currentReading}`,
      ]);
    }
    for (const cl of data.creativeLogs) {
      rows.push([
        `AI Studio (${cl.activityType})`,
        cl.createdAt.slice(0, 10),
        '',
        cl.model,
        '',
        '',
        cl.mode || '',
        cl.prompt,
      ]);
    }

    const csv = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\n');

    const slug = (data.user.fullName || 'user').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(
      `bijlisense-user-${slug}-records-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const tabs: Array<{ id: VaultTab; label: string; count?: number; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'profile', label: t('Profile', 'प्रोफ़ाइल'), icon: UserIcon },
    {
      id: 'bills',
      label: t('Bills & Scans', 'बिल व स्कैन'),
      count: data ? data.bills.length + data.fetchedBills.length + data.billScans.length : 0,
      icon: FileSpreadsheet,
    },
    {
      id: 'payments',
      label: t('Payments', 'भुगतान'),
      count: data ? data.paymentOrders.length + data.paymentReceipts.length : 0,
      icon: CreditCard,
    },
    {
      id: 'solar',
      label: t('Solar & Tips', 'सोलर व बचत'),
      count: data ? data.solarEstimates.length + data.recommendations.length : 0,
      icon: Sun,
    },
    {
      id: 'ai',
      label: t('AI Chats & Voice', 'एआई चैट व वॉइस'),
      count: data ? data.conversations.length + data.creativeLogs.length : 0,
      icon: MessageSquare,
    },
    {
      id: 'tools',
      label: t('Meter & Reports', 'मीटर व रिपोर्ट'),
      count: data ? data.meterReadings.length + data.reports.length : 0,
      icon: Gauge,
    },
    {
      id: 'cloud',
      label: t('Cloud Sync', 'क्लाउड डेटा'),
      count: cloudVault
        ? cloudVault.energyNotes.length + cloudVault.gameScores.length + cloudVault.mediaCreations.length
        : undefined,
      icon: Cloud,
    },
  ];

  const totalSavedRecords = data
    ? data.bills.length +
      data.analyses.length +
      data.fetchedBills.length +
      data.billScans.length +
      data.paymentOrders.length +
      data.solarEstimates.length +
      data.recommendations.length +
      data.conversations.length +
      data.meterReadings.length +
      data.reports.length +
      data.creativeLogs.length
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={t('User Complete Data Vault', 'उपयोगकर्ता का पूरा डेटा वॉल्ट')}
      onClick={onClose}
    >
      <div
        className="relative h-full w-full max-w-4xl bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/70">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-teal-700 dark:text-teal-400">
              <Activity className="h-3.5 w-3.5" />
              <span>{t('Complete User Data Vault', 'उपयोगकर्ता का संपूर्ण सहेजा गया डेटा')}</span>
            </div>
            <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white truncate mt-0.5">
              {data?.user.fullName || initialName || t('Loading Household...', 'परिवार लोड हो रहा है...')}
            </h3>
            {data && (
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {data.user.email || t('No email', 'ईमेल नहीं')}
                {data.user.phone ? ` · ${data.user.phone}` : ''}
                {` · ${totalSavedRecords} ${t('saved records', 'सहेजे गए रिकॉर्ड')}`}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!data}
              onClick={handleDownloadUserCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t('CSV', 'सीएसवी')}</span>
            </button>
            <button
              type="button"
              disabled={!data}
              onClick={handleDownloadUserJson}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t('Download JSON', 'जेसन डाउनलोड')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Close data vault', 'बंद करें')}
              className="rounded-lg p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-x-auto">
          <div className="flex items-center gap-1 min-w-max py-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-[#0B1F3A] text-white dark:bg-teal-600 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        isActive ? 'text-teal-200 dark:text-teal-100' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      ({tab.count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading && (
            <div className="space-y-4">
              <div className="h-24 rounded-xl bg-slate-100 dark:bg-slate-900 animate-pulse" />
              <div className="h-44 rounded-xl bg-slate-100 dark:bg-slate-900 animate-pulse" />
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-4 flex items-start gap-2.5 text-sm text-red-900 dark:text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!loading && data && activeTab === 'profile' && (
            <div className="space-y-5">
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5">
                  <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('Logged Bills', 'दर्ज बिल')}
                  </p>
                  <p className="font-mono tabular-nums text-xl font-bold text-[#0B1F3A] dark:text-white mt-1">
                    {data.bills.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5">
                  <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('Payment Orders', 'भुगतान ऑर्डर')}
                  </p>
                  <p className="font-mono tabular-nums text-xl font-bold text-[#0B1F3A] dark:text-white mt-1">
                    {data.paymentOrders.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5">
                  <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('Solar Plans', 'सोलर अनुमान')}
                  </p>
                  <p className="font-mono tabular-nums text-xl font-bold text-[#0B1F3A] dark:text-white mt-1">
                    {data.solarEstimates.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5">
                  <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('AI Chats', 'एआई चैट')}
                  </p>
                  <p className="font-mono tabular-nums text-xl font-bold text-[#0B1F3A] dark:text-white mt-1">
                    {data.conversations.length + data.creativeLogs.length}
                  </p>
                </div>
              </div>

              {/* Account Details */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800">
                  <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                    {t('Account & Household Profile', 'खाता और परिवार का विवरण')}
                  </h4>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:gap-px bg-slate-200 dark:bg-slate-800 text-sm">
                  {[
                    [t('User ID', 'यूज़र आईडी'), data.user.id],
                    [t('Full Name', 'पूरा नाम'), data.user.fullName],
                    [t('Email Address', 'ईमेल पता'), data.user.email || '—'],
                    [t('Mobile Number', 'मोबाइल नंबर'), data.user.phone || '—'],
                    [t('Access Role', 'भूमिका'), data.user.role === 'admin' ? t('ADMIN', 'एडमिन') : t('USER', 'उपयोगकर्ता')],
                    [t('Preferred Language', 'पसंदीदा भाषा'), data.user.preferredLanguage === 'hi' ? t('Hindi (HI)', 'हिन्दी') : t('English (EN)', 'अंग्रेज़ी')],
                    [t('State & City', 'राज्य और शहर'), data.profile ? `${translateCity(data.profile.city, language)}, ${translateState(data.profile.state, language)}` : '—'],
                    [t('Electricity Provider (DISCOM)', 'बिजली कंपनी'), data.profile?.electricityProvider || '—'],
                    [t('Family Members', 'परिवार के सदस्य'), data.profile ? String(data.profile.familyMembers) : '—'],
                    [t('Home Type', 'घर का प्रकार'), data.profile?.homeType || '—'],
                    [
                      t('Rooftop Area & Type', 'छत का क्षेत्रफल व प्रकार'),
                      data.profile
                        ? `${data.profile.rooftopAreaSqft ? `${data.profile.rooftopAreaSqft} ${t('sq ft', 'वर्ग फुट')}` : t('Not set', 'सेट नहीं')} · ${data.profile.roofType || t('N/A', 'उपलब्ध नहीं')}`
                        : '—',
                    ],
                    [t('Account Created', 'खाता बना'), formatDateTime(data.user.createdAt)],
                  ].map(([label, val]) => (
                    <div key={label} className="bg-white dark:bg-slate-950 px-4 py-3">
                      <dt className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {label}
                      </dt>
                      <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100 break-all">
                        {val}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Alert & Budget Rules */}
              {data.alertConfig && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                    {t('Saved Budget & Bill Alert Rules', 'सहेजे गए बजट और बिल अलर्ट नियम')}
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">{t('Daily Budget', 'दैनिक बजट')}</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {data.alertConfig.dailyKwhBudget} {t('kWh/day', 'यूनिट/दिन')}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">{t('Monthly Budget', 'मासिक बजट')}</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {formatInr(data.alertConfig.monthlyInrBudget)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">{t('Next Due Date', 'अगली देय तिथि')}</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {data.alertConfig.nextDueDate || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">{t('Due Amount', 'देय राशि')}</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {data.alertConfig.nextDueAmount ? formatInr(data.alertConfig.nextDueAmount) : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {!loading && data && activeTab === 'bills' && (
            <div className="space-y-6">
              {/* Logged Bills & AI Analyses */}
              <div className="space-y-3">
                <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                  {t('Logged Electricity Bills & AI Audits', 'दर्ज बिजली बिल और एआई ऑडिट')} ({data.analyses.length})
                </h4>
                {data.analyses.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center">
                    {t('No electricity bills analyzed by this user yet.', 'इस उपयोगकर्ता ने अभी कोई बिल विश्लेषित नहीं किया है।')}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.analyses.map((a) => (
                      <div
                        key={a.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 bg-white dark:bg-slate-900/40"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-mono tabular-nums text-sm font-bold text-[#0B1F3A] dark:text-white">
                              {a.billingMonth} · {a.unitsKwh} {t('kWh', 'यूनिट')} · {formatInr(a.billAmountInr)}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {a.provider || t('DISCOM N/A', 'कंपनी उपलब्ध नहीं')} · {translateState(a.state, language)} · ₹{a.effectiveRateInr}/{t('kWh', 'यूनिट')} · {a.avgDailyKwh} {t('kWh/day', 'यूनिट/दिन')}
                            </p>
                          </div>
                          <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                            {a.efficiencyLabel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {a.plainSummary}
                        </p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500">
                          {t('Saved on', 'सहेजा गया')}: {formatDateTime(a.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Fetched Bills (BBPS / Provider Lookup) */}
              {data.fetchedBills.length > 0 && (
                <div className="space-y-3">
                  <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                    {t('Fetched Provider Bills', 'सीधे प्राप्त किए गए बिल')} ({data.fetchedBills.length})
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="px-4 py-2.5">{t('Provider & Consumer #', 'कंपनी व कंज्यूमर #')}</th>
                          <th className="px-4 py-2.5">{t('Month / Period', 'अवधि')}</th>
                          <th className="px-4 py-2.5 text-right">{t('Units / Amount', 'यूनिट / राशि')}</th>
                          <th className="px-4 py-2.5">{t('Source', 'स्रोत')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {data.fetchedBills.map((fb) => (
                          <tr key={fb.id}>
                            <td className="px-4 py-2.5">
                              <p className="font-medium text-slate-900 dark:text-slate-100">{fb.providerName}</p>
                              <p className="text-slate-500 font-mono">{fb.consumerNumber}</p>
                            </td>
                            <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                              {fb.billingPeriod || fb.billingMonth || '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                              {fb.unitsKwh !== null ? `${fb.unitsKwh} ${t('kWh', 'यूनिट')}` : '—'} ·{' '}
                              {fb.billAmountInr !== null ? formatInr(fb.billAmountInr) : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-slate-500">
                              {fb.source} · {formatDateTime(fb.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* OCR Bill Scans */}
              {data.billScans.length > 0 && (
                <div className="space-y-3">
                  <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                    {t('Uploaded / Scanned Bill OCR History', 'अपलोड / स्कैन किए गए बिल')} ({data.billScans.length})
                  </h4>
                  <div className="space-y-2">
                    {data.billScans.map((sc) => (
                      <div
                        key={sc.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {sc.provider || t('Detected Bill', 'पहचाना गया बिल')} · {sc.state ? translateState(sc.state, language) : t('N/A', 'उपलब्ध नहीं')}
                            {sc.consumerName ? ` · ${sc.consumerName}` : ''}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {sc.mimeType} · {sc.meterNumber ? `${t('Meter', 'मीटर')} #${sc.meterNumber}` : t('No meter #', 'मीटर नंबर नहीं')} · {formatDateTime(sc.createdAt)}
                          </p>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {sc.unitsKwh !== null ? `${sc.unitsKwh} ${t('kWh', 'यूनिट')}` : '—'} ·{' '}
                            {sc.billAmountInr !== null ? formatInr(sc.billAmountInr) : '—'}
                          </p>
                          <p className="text-slate-500">{sc.billingMonth || sc.dueDate || '—'}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Saved Appliances */}
              {data.appliances.length > 0 && (
                <div className="space-y-3">
                  <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                    {t('Logged Household Appliances', 'दर्ज घरेलू उपकरण')} ({data.appliances.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {data.appliances.map((ap) => (
                      <div
                        key={ap.id}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {ap.name} × {ap.quantity}
                          </p>
                          <p className="text-slate-500">
                            {ap.wattage} {t('W', 'वाट')} · {ap.dailyHours} {t('h/day', 'घंटे/दिन')} · {ap.starRating}★
                          </p>
                        </div>
                        <span className="font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400">
                          {ap.estimatedMonthlyKwh} {t('kWh/mo', 'यूनिट/माह')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {!loading && data && activeTab === 'payments' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                  {t('Bill Payment Orders', 'बिल भुगतान ऑर्डर')} ({data.paymentOrders.length})
                </h4>
                {data.paymentOrders.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center">
                    {t('No payment orders initiated by this user.', 'इस उपयोगकर्ता द्वारा कोई भुगतान ऑर्डर नहीं किया गया है।')}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.paymentOrders.map((po) => (
                      <div
                        key={po.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {po.providerName} · {po.billingMonth}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400 font-mono">
                            {t('Consumer:', 'उपभोक्ता:')} {po.consumerNumber} · {po.preferredMethod} · {po.paymentGateway}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">{formatDateTime(po.createdAt)}</p>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                            {formatInr(po.amountInr)}
                          </p>
                          <p
                            className={`font-sans font-semibold ${
                              po.status === 'Paid'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : po.status === 'Failed'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {translatePaymentStatus(po.status, language)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {data.paymentReceipts.length > 0 && (
                <div className="space-y-3">
                  <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                    {t('Verified Payment Receipts', 'सत्यापित भुगतान रसीदें')} ({data.paymentReceipts.length})
                  </h4>
                  <div className="space-y-2.5">
                    {data.paymentReceipts.map((rc) => (
                      <div
                        key={rc.id}
                        className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-mono font-semibold text-emerald-900 dark:text-emerald-300">
                            {rc.receiptNumber} · {rc.providerName}
                          </p>
                          <p className="text-slate-600 dark:text-slate-400">
                            Ref: {rc.providerPaymentId} · {rc.paymentMethod} · {formatDateTime(rc.paidAt)}
                          </p>
                        </div>
                        <span className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-300">
                          {formatInr(rc.amountInr)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {!loading && data && activeTab === 'solar' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                  {t('Rooftop Solar Estimates', 'रूफटॉप सोलर अनुमान')} ({data.solarEstimates.length})
                </h4>
                {data.solarEstimates.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center">
                    {t('No solar estimates generated yet.', 'अभी कोई सोलर अनुमान नहीं बनाया गया है।')}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.solarEstimates.map((se) => (
                      <div
                        key={se.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                              {se.recommendedKw} {t('kW', 'किलोवाट')} · {translateCity(se.city, language)}, {translateState(se.state, language)}
                            </p>
                            <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              {se.monthlyKwh} {t('kWh/mo', 'यूनिट/माह')} · {t('Bill', 'बिल')} {formatInr(se.monthlyBillInr)} · {t('Gen', 'उत्पादन')} {se.monthlyGenerationKwh} {t('kWh/mo', 'यूनिट/माह')}
                            </p>
                          </div>
                          <div className="text-right font-mono tabular-nums">
                            <p className="font-semibold text-teal-700 dark:text-teal-400">
                              {formatInr(se.monthlySavingMinInr)} – {formatInr(se.monthlySavingMaxInr)}/{t('mo', 'माह')}
                            </p>
                            <p className="text-slate-500">
                              {t('Payback', 'रिकवरी')} {se.paybackYearsMin}–{se.paybackYearsMax} {t('yrs', 'वर्ष')}
                            </p>
                          </div>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{se.aiGuidance}</p>
                        <p className="text-[11px] text-slate-400">{formatDateTime(se.createdAt)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                  {t('Saved Energy Recommendations', 'ऊर्जा बचत सुझाव')} ({data.recommendations.length})
                </h4>
                {data.recommendations.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {t('No recommendations saved yet.', 'अभी कोई सुझाव सहेजा नहीं गया है।')}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.recommendations.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{rec.title}</p>
                          <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400 font-semibold">
                            {formatInr(rec.estimatedInrSaving)}/mo · {rec.status}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">{rec.explanation}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {!loading && data && activeTab === 'ai' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                  {t('AI Energy Assistant Conversations', 'एआई ऊर्जा सहायक वार्तालाप')} ({data.conversations.length})
                </h4>
                {data.conversations.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center">
                    {t('No AI chat conversations saved for this user.', 'इस उपयोगकर्ता के लिए कोई एआई चैट सहेजी नहीं गई है।')}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.conversations.map((conv) => {
                      const isExpanded = expandedConvId === conv.id;
                      return (
                        <div
                          key={conv.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => setExpandedConvId(isExpanded ? null : conv.id)}
                            className="w-full px-4 py-3 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/70 hover:bg-slate-100/70 dark:hover:bg-slate-900 text-left transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#0B1F3A] dark:text-white truncate">
                                {conv.title}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {conv.messages.length} {t('messages', 'संदेश')} · {conv.language.toUpperCase()} · {formatDateTime(conv.updatedAt)}
                              </p>
                            </div>
                            <span className="text-xs font-medium text-teal-700 dark:text-teal-400 shrink-0">
                              {isExpanded ? t('Hide', 'छिपाएं') : t('View Messages', 'संदेश देखें')}
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="p-4 space-y-2.5 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 max-h-80 overflow-y-auto">
                              {conv.messages.map((m) => (
                                <div
                                  key={m.id}
                                  className={`rounded-lg p-3 text-xs leading-relaxed ${
                                    m.role === 'user'
                                      ? 'bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 ml-6'
                                      : 'bg-teal-50/60 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-900/50 text-slate-800 dark:text-slate-200 mr-6'
                                  }`}
                                >
                                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                    {m.role === 'user' ? data.user.fullName : 'BijliSense AI'} · {formatDateTime(m.createdAt)}
                                  </p>
                                  <p className="whitespace-pre-wrap">{m.content}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Creative Studio Activity Logs */}
              <div className="space-y-3">
                <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <span>{t('AI Media Studio & Voice Transcription Logs', 'एआई मीडिया स्टूडियो व वॉइस लॉग्स')} ({data.creativeLogs.length})</span>
                </h4>
                {data.creativeLogs.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {t('No AI Media Studio creations recorded yet.', 'अभी कोई एआई मीडिया स्टूडियो गतिविधि दर्ज नहीं है।')}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.creativeLogs.map((cl) => (
                      <div
                        key={cl.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                            {cl.activityType} · {cl.model}
                          </span>
                          <span className="text-slate-400">{formatDateTime(cl.createdAt)}</span>
                        </div>
                        <p className="text-slate-900 dark:text-slate-100">{cl.prompt}</p>
                        {cl.resultSummary && (
                          <p className="text-slate-500 dark:text-slate-400 line-clamp-2">{cl.resultSummary}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {!loading && data && activeTab === 'tools' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                  {t('Mid-Month Meter Readings', 'महीने के बीच मीटर रीडिंग')} ({data.meterReadings.length})
                </h4>
                {data.meterReadings.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center">
                    {t('No meter readings logged yet.', 'अभी कोई मीटर रीडिंग दर्ज नहीं है।')}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.meterReadings.map((mr) => (
                      <div
                        key={mr.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {mr.readingDate} · {mr.openingReading} → {mr.currentReading} ({mr.daysElapsed} {t('days', 'दिन')})
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {translateState(mr.state, language)}
                            {mr.notes ? ` · ${mr.notes}` : ''}
                          </p>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <p className="font-semibold text-teal-700 dark:text-teal-400">
                            {t('Est.', 'अनुमानित')} {mr.projectedMonthlyKwh} {t('kWh', 'यूनिट')} · {formatInr(mr.projectedBillInr)}
                          </p>
                          <p className="text-slate-500">{mr.dailyKwh} {t('kWh/day', 'यूनिट/दिन')}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <span>{t('Saved Energy Audit Reports', 'सहेजी गई ऊर्जा ऑडिट रिपोर्ट')} ({data.reports.length})</span>
                </h4>
                {data.reports.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {t('No saved reports generated yet.', 'अभी कोई रिपोर्ट सहेजी नहीं गई है।')}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.reports.map((rp) => (
                      <div
                        key={rp.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{rp.title}</p>
                          <span className="text-slate-400">{formatDateTime(rp.createdAt)}</span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">{rp.summary}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {!loading && data && activeTab === 'cloud' && (
            <div className="space-y-5">
              {cloudStatus === 'unauthenticated' && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-6 text-center space-y-3">
                  <Cloud className="h-8 w-8 text-teal-600 dark:text-teal-400 mx-auto" />
                  <h4 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white">
                    {t('Connect Google Admin Session for Cloud Records', 'क्लाउड रिकॉर्ड देखने के लिए गूगल एडमिन कनेक्ट करें')}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                    {t(
                      'All relational user data is already loaded above. Sign in with your Admin Google account to also inspect Firebase Firestore notes, saved map pins, game high scores, and cloud creations.',
                      'सभी मुख्य डेटाबेस रिकॉर्ड ऊपर लोड हैं। फ़ायरबेस क्लाउड नोट्स, मैप बुकमार्क और गेम स्कोर देखने के लिए अपने एडमिन गूगल खाते से साइन इन करें।'
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={handleConnectGoogleAdmin}
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-600 hover:bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors"
                  >
                    <Cloud className="h-4 w-4" />
                    <span>{t('Sign in with Google Admin', 'गूगल एडमिन से साइन इन करें')}</span>
                  </button>
                </div>
              )}

              {cloudStatus === 'loading' && (
                <div className="h-32 rounded-xl bg-slate-100 dark:bg-slate-900 animate-pulse" />
              )}

              {cloudError && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-4 text-xs text-amber-900 dark:text-amber-200">
                  {cloudError}
                </div>
              )}

              {cloudStatus === 'not_found' && (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t(
                    'This user has not synced any Firebase Cloud records (Google Sign-In notes, map pins, or game scores) yet.',
                    'इस उपयोगकर्ता ने अभी कोई फ़ायरबेस क्लाउड रिकॉर्ड सिंक नहीं किया है।'
                  )}
                </div>
              )}

              {cloudStatus === 'loaded' && cloudVault && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-1">
                    <p className="font-semibold text-[#0B1F3A] dark:text-white">
                      Firebase UID: <span className="font-mono">{cloudVault.profile.uid}</span>
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {cloudVault.profile.email} · {cloudVault.profile.city || '—'}, {cloudVault.profile.state || '—'}
                    </p>
                  </div>

                  {/* Cloud Notes & Saved Map Places */}
                  <div className="space-y-2.5">
                    <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                      {t('Cloud Notes & Saved Map Locations', 'क्लाउड नोट्स व सहेजे गए मैप स्थान')} ({cloudVault.energyNotes.length})
                    </h4>
                    {cloudVault.energyNotes.length === 0 ? (
                      <p className="text-xs text-slate-500">{t('No cloud notes saved.', 'कोई क्लाउड नोट नहीं।')}</p>
                    ) : (
                      cloudVault.energyNotes.map((n) => (
                        <div key={n.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-slate-900 dark:text-white">{n.title}</p>
                            <span className="text-teal-700 dark:text-teal-400 font-medium">{n.category}</span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-400">{n.summary}</p>
                          <p className="text-[11px] text-slate-400">{formatTimestamp(n.createdAt)}</p>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Cloud Game Scores */}
                  <div className="space-y-2.5">
                    <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                      {t('BijliGrid Rush Cloud High Scores', 'बिजलीग्रिड गेम स्कोर')} ({cloudVault.gameScores.length})
                    </h4>
                    {cloudVault.gameScores.length === 0 ? (
                      <p className="text-xs text-slate-500">{t('No game scores synced.', 'कोई गेम स्कोर नहीं।')}</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {cloudVault.gameScores.map((gs) => (
                          <div key={gs.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs flex items-center justify-between">
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-white">{gs.playerName}</p>
                              <p className="text-slate-500">
                                {t('Wave', 'वेव')} {gs.waveReached} · {gs.unitsSavedKwh} {t('kWh saved', 'यूनिट बचत')}
                              </p>
                            </div>
                            <span className="font-mono tabular-nums font-bold text-teal-700 dark:text-teal-400">
                              {gs.score.toLocaleString('en-IN')} {t('pts', 'अंक')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Cloud Media Creations */}
                  <div className="space-y-2.5">
                    <h4 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white">
                      {t('Cloud Media Creations', 'क्लाउड मीडिया निर्माण')} ({cloudVault.mediaCreations.length})
                    </h4>
                    {cloudVault.mediaCreations.length === 0 ? (
                      <p className="text-xs text-slate-500">{t('No cloud media logs.', 'कोई क्लाउड मीडिया लॉग नहीं।')}</p>
                    ) : (
                      cloudVault.mediaCreations.map((mc) => (
                        <div key={mc.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold uppercase text-teal-700 dark:text-teal-400">
                              {mc.mediaType} · {mc.model}
                            </span>
                            <span className="text-slate-400">{formatTimestamp(mc.createdAt)}</span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-300">{mc.prompt}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
