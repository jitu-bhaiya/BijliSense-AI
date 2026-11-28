import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  RefreshCw,
  Search,
  Shield,
  Sun,
  Trash2,
  Users,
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
import AdminUserVaultModal from '../components/AdminUserVaultModal.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { useTheme } from '../contexts/ThemeContext.tsx';
import { adminApi } from '../services/api.ts';
import type {
  AdminActivity,
  AdminOverview,
  AdminUser,
} from '../types/index.ts';
import { formatInr } from '../utils/indianStates.ts';
import { translateCity, translateState } from '../utils/i18nHelpers.ts';

interface AdminDashboardPageProps {
  section?: 'overview' | 'households' | 'activity';
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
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

export default function AdminDashboardPage({ section = 'overview' }: AdminDashboardPageProps) {
  const { language, t } = useLanguage();
  const { theme } = useTheme();

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [activity, setActivity] = useState<AdminActivity | null>(null);

  const [loading, setLoading] = useState(true);
  const [exportingJson, setExportingJson] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedUserForVault, setSelectedUserForVault] = useState<{ id: string; name: string } | null>(null);

  const isDark = theme === 'dark';
  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    borderRadius: '8px',
    border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    color: isDark ? '#F1F5F9' : '#0F1F3A',
    fontSize: '12px',
  };

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, usr, act] = await Promise.all([
        adminApi.overview(),
        adminApi.users(),
        adminApi.activity(),
      ]);
      setOverview(ov);
      setUsers(usr.users);
      setActivity(act);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t('Failed to load Admin Dashboard.', 'एडमिन डैशबोर्ड लोड करने में विफल।')
      );
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleRoleChange = async (targetUser: AdminUser, newRole: 'user' | 'admin') => {
    if (targetUser.role === newRole) return;
    setError(null);
    setNotice(null);
    setUpdatingRoleId(targetUser.id);
    try {
      const res = await adminApi.updateUserRole(targetUser.id, newRole);
      setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? { ...u, role: res.role } : u)));
      setNotice(
        t(
          `Updated ${targetUser.fullName} role to ${res.role}.`,
          `${targetUser.fullName} की भूमिका ${res.role === 'admin' ? 'एडमिन' : 'उपयोगकर्ता'} कर दी गई।`
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Failed to update role.', 'भूमिका अपडेट करने में विफल।'));
    } finally {
      setUpdatingRoleId(null);
    }
  };

  const handleDeleteAnalysis = async (id: string) => {
    setError(null);
    setNotice(null);
    setDeletingId(id);
    try {
      await adminApi.deleteAnalysis(id);
      setConfirmDeleteId(null);
      setNotice(t('Removed bill analysis record.', 'बिल विश्लेषण रिकॉर्ड हटाया गया।'));
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Failed to remove record.', 'रिकॉर्ड हटाने में विफल।'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportUsersCsv = () => {
    const headers = [
      'User ID',
      'Full Name',
      'Email',
      'Phone',
      'Role',
      'Language',
      'State',
      'City',
      'DISCOM Provider',
      'Family Members',
      'Logged Bills',
      'Payments',
      'Solar Estimates',
      'AI Chats',
      'Meter Readings',
      'Total Saved Records',
      'Latest Usage (kWh)',
      'Latest Bill (INR)',
      'Account Created',
    ];
    const rows = users.map((u) => [
      u.id,
      u.fullName,
      u.email,
      u.phone || '',
      u.role,
      u.preferredLanguage,
      u.state,
      u.city,
      u.provider,
      u.familyMembers,
      u.billsCount,
      u.paymentsCount ?? 0,
      u.solarCount ?? 0,
      u.chatsCount ?? 0,
      u.meterReadingsCount ?? 0,
      u.totalRecordsCount ?? u.billsCount,
      u.latestKwh ?? '',
      u.latestBillInr ?? '',
      u.createdAt,
    ]);
    const csv = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\n');

    triggerDownload(
      `bijlisense-all-users-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
    setNotice(
      t(
        `Exported ${users.length} household accounts to CSV.`,
        `${users.length} परिवारों का डेटा सीएसवी फ़ाइल में डाउनलोड हो गया।`
      )
    );
  };

  const handleExportFullBackupJson = async () => {
    setError(null);
    setNotice(null);
    setExportingJson(true);
    try {
      const payload = await adminApi.exportAll();
      triggerDownload(
        `bijlisense-full-admin-backup-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(payload, null, 2),
        'application/json;charset=utf-8'
      );
      setNotice(
        t(
          `Downloaded complete platform backup (${payload.totalUsers} users with all bills, payments, solar plans, chats & logs).`,
          `पूरा प्लेटफ़ॉर्म बैकअप डाउनलोड हो गया (${payload.totalUsers} उपयोगकर्ताओं का संपूर्ण डेटा)।`
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Failed to export full backup.', 'बैकअप निर्यात करने में विफल।'));
    } finally {
      setExportingJson(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone && u.phone.toLowerCase().includes(q)) ||
        u.state.toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q) ||
        u.provider.toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  if (loading && !overview) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
      </div>
    );
  }

  const metrics = overview?.metrics;
  const showOverview = section === 'overview';
  const showHouseholds = section === 'overview' || section === 'households';
  const showActivity = section === 'overview' || section === 'activity';

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-teal-400 uppercase tracking-wider">
            <Shield className="h-3.5 w-3.5" />
            <span>{t('Platform Administration & User Data Vault', 'प्लेटफ़ॉर्म प्रशासन और उपयोगकर्ता डेटा वॉल्ट')}</span>
          </div>
          <h2 className="font-display text-xl font-bold text-[#0B1F3A] dark:text-white">
            {section === 'households'
              ? t('Household Directory & Saved User Records', 'परिवार निर्देशिका और सहेजा गया डेटा')
              : section === 'activity'
                ? t('Bill Audits & Solar Activity Moderation', 'बिल ऑडिट और सोलर गतिविधि मॉडरेशन')
                : t('Household & Energy Operations Overview', 'परिवार और ऊर्जा संचालन अवलोकन')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t(
              'Inspect every user profile, bill, scan, payment, solar estimate, AI chat, and meter log — or export a full platform backup.',
              'हर उपयोगकर्ता का प्रोफ़ाइल, बिल, स्कैन, भुगतान, सोलर अनुमान, एआई चैट और मीटर लॉग देखें या पूरा बैकअप डाउनलोड करें।'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportUsersCsv}
            disabled={users.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t('Users CSV', 'उपयोगकर्ता सीएसवी')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportFullBackupJson}
            disabled={exportingJson || users.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
          >
            <Database className="h-3.5 w-3.5" />
            <span>
              {exportingJson
                ? t('Preparing Backup...', 'बैकअप तैयार हो रहा है...')
                : t('Export All Data (JSON)', 'सारा डेटा बैकअप (जेसन)')}
            </span>
          </button>

          <button
            type="button"
            onClick={loadAdminData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t('Refresh', 'रिफ्रेश')}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-4 flex items-start gap-2.5 text-sm text-red-900 dark:text-red-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 p-4 flex items-start gap-2.5 text-sm text-teal-900 dark:text-teal-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* Primary KPI Cards */}
      {showOverview && metrics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{t('Total Households', 'कुल परिवार')}</span>
              <Users className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            </div>
            <p className="font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] dark:text-white">
              {metrics.totalHouseholds.toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {metrics.registeredHouseholds} {t('registered', 'पंजीकृत')} · {metrics.adminCount} {t('admin', 'एडमिन')}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{t('Bills & Scans Saved', 'सहेजे गए बिल व स्कैन')}</span>
              <FileSpreadsheet className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            </div>
            <p className="font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] dark:text-white">
              {(metrics.totalBillsAnalyzed + (metrics.totalBillScans || 0) + (metrics.totalFetchedBills || 0)).toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {metrics.totalBillsAnalyzed} {t('bills', 'बिल')} · {formatInr(metrics.totalBillVolumeInr)} {t('volume', 'राशि')}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{t('Total Saved Records', 'कुल सहेजे गए रिकॉर्ड')}</span>
              <Database className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            </div>
            <p className="font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] dark:text-white">
              {(metrics.totalSavedRecords ?? metrics.totalBillsAnalyzed).toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {metrics.totalAiConversations} {t('AI chats', 'एआई चैट')} · {metrics.totalPaymentOrders || 0} {t('payments', 'भुगतान')} · {metrics.totalMeterReadings || 0} {t('meter logs', 'मीटर')}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{t('Solar & Tracked kWh', 'सोलर व कुल यूनिट')}</span>
              <Sun className="h-4 w-4 text-amber-500" />
            </div>
            <p className="font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] dark:text-white">
              {metrics.totalSolarKwEvaluated} {t('kW', 'किलोवाट')}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {metrics.totalSolarEstimates} {t('estimates', 'अनुमान')} · {metrics.totalKwhTracked.toLocaleString('en-IN')} {t('kWh', 'यूनिट')}
            </p>
          </div>
        </div>
      )}

      {/* Charts */}
      {showOverview && overview && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white">
                {t('State-wise Average Electricity Usage', 'राज्य-वार औसत बिजली खपत')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('Average monthly kWh per logged bill across Indian states', 'भारतीय राज्यों में प्रति बिल औसत मासिक यूनिट')}
              </p>
            </div>
            <div className="h-64">
              {overview.stateBreakdown.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                  {t('No state consumption records available yet.', 'अभी राज्य खपत रिकॉर्ड उपलब्ध नहीं हैं।')}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview.stateBreakdown} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="state"
                      tickFormatter={(val) => translateState(String(val), language)}
                      tick={{ fill: tickColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: tickColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="avg_kwh" name={t('Avg kWh', 'औसत यूनिट')} fill="#0D9488" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white">
                {t('Monthly Platform Consumption', 'मासिक प्लेटफ़ॉर्म खपत')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('Aggregate kWh tracked per billing month across households', 'सभी परिवारों में प्रति बिल माह ट्रैक किए गए कुल यूनिट')}
              </p>
            </div>
            <div className="h-64">
              {overview.monthlyTrend.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                  {t('No monthly trend data recorded yet.', 'अभी मासिक डेटा उपलब्ध नहीं है।')}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={overview.monthlyTrend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="adminKwhFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0D9488" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#0D9488" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: tickColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: tickColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Area
                      type="monotone"
                      dataKey="total_kwh"
                      name={t('Total kWh', 'कुल यूनिट')}
                      stroke="#0D9488"
                      strokeWidth={2}
                      fill="url(#adminKwhFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Household Directory */}
      {showHouseholds && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white">
                {t('Household Directory & Saved User Data', 'परिवार निर्देशिका और सहेजा गया डेटा')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {users.length}{' '}
                {t(
                  'total accounts · Click any user to open their complete saved data vault',
                  'कुल खाते · किसी भी उपयोगकर्ता का पूरा सहेजा गया डेटा देखने के लिए क्लिक करें'
                )}
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('Search name, email, phone, city, DISCOM...', 'नाम, ईमेल, फोन, शहर, कंपनी खोजें...')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3">{t('Household', 'परिवार')}</th>
                  <th className="px-5 py-3">{t('Location & DISCOM', 'स्थान और बिजली कंपनी')}</th>
                  <th className="px-5 py-3 text-right">{t('Saved Data & Latest Bill', 'सहेजा गया डेटा व ताज़ा बिल')}</th>
                  <th className="px-5 py-3">{t('Access Role', 'भूमिका')}</th>
                  <th className="px-5 py-3 text-right">{t('Full Data', 'पूरा डेटा')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredUsers.map((u) => (
                  <tr
                    key={u.id}
                    onClick={() => setSelectedUserForVault({ id: u.id, name: u.fullName })}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{u.fullName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {u.email}
                        {u.phone && u.email !== u.phone ? ` · ${u.phone}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                        {u.isDemo ? t('Demo Household', 'डेमो परिवार') : t('Registered', 'पंजीकृत')} · {u.preferredLanguage.toUpperCase()}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300">
                      <p>
                        {u.city
                          ? `${translateCity(u.city, language)}, ${translateState(u.state, language)}`
                          : translateState(u.state, language)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {u.provider || t('Provider not set', 'कंपनी सेट नहीं')} · {u.familyMembers} {t('members', 'सदस्य')}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {u.totalRecordsCount ?? u.billsCount}{' '}
                        <span className="font-sans text-xs font-normal text-slate-500 dark:text-slate-400">
                          {t('records', 'रिकॉर्ड')}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {u.billsCount} {t('bills', 'बिल')}
                        {u.latestKwh !== null ? ` · ${u.latestKwh} ${t('kWh', 'यूनिट')}` : ''}
                        {u.latestBillInr !== null ? ` · ${formatInr(u.latestBillInr)}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 font-sans">
                        {u.paymentsCount || 0} {t('pay', 'भुगतान')} · {u.solarCount || 0} {t('solar', 'सोलर')} · {u.chatsCount || 0} {t('chats', 'चैट')}
                      </p>
                    </td>
                    <td className="px-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                      <select
                        aria-label={t(`Role for ${u.fullName}`, `${u.fullName} की भूमिका`)}
                        value={u.role}
                        disabled={updatingRoleId === u.id || u.isDemo}
                        onChange={(e) => handleRoleChange(u, e.target.value as 'user' | 'admin')}
                        title={
                          u.isDemo
                            ? t('Shared demo household cannot be promoted to permanent Admin', 'साझा डेमो खाते को स्थायी एडमिन नहीं बनाया जा सकता')
                            : t('Switch user access role', 'उपयोगकर्ता भूमिका बदलें')
                        }
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 focus:border-teal-600 focus:outline-none disabled:opacity-50"
                      >
                        <option value="user">{t('User', 'उपयोगकर्ता')}</option>
                        <option value="admin">{t('Admin', 'एडमिन')}</option>
                      </select>
                    </td>
                    <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setSelectedUserForVault({ id: u.id, name: u.fullName })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/50 px-3 py-1.5 text-xs font-semibold text-teal-800 dark:text-teal-300 transition-colors"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{t('View Data', 'डेटा देखें')}</span>
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      {t('No households match your search query.', 'आपकी खोज से कोई परिवार मेल नहीं खाता।')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Recent Activity & Moderation */}
      {showActivity && activity && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white">
                {t('Recent Bill Analyses', 'हाल के बिल विश्लेषण')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('Latest household electricity audits across the platform', 'प्लेटफ़ॉर्म पर नवीनतम घरेलू बिजली ऑडिट')}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-5 py-3">{t('Household', 'परिवार')}</th>
                    <th className="px-5 py-3">{t('Month / State', 'माह / राज्य')}</th>
                    <th className="px-5 py-3 text-right">{t('Usage & Bill', 'खपत और बिल')}</th>
                    <th className="px-5 py-3 text-right">{t('Action', 'कार्रवाई')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {activity.recentAnalyses.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{item.userName}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{item.efficiencyLabel}</p>
                      </td>
                      <td className="px-5 py-3 text-slate-700 dark:text-slate-300">
                        <p className="font-mono tabular-nums">{item.billingMonth}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {translateState(item.state, language)}
                          {item.isDemoSample ? t(' · Demo Sample', ' · डेमो नमूना') : ''}
                        </p>
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {item.unitsKwh} {t('kWh', 'यूनिट')}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{formatInr(item.billAmountInr)}</p>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => handleDeleteAnalysis(item.id)}
                              className="rounded-md bg-red-600 hover:bg-red-700 px-2.5 py-1 text-xs font-semibold text-white transition-colors"
                            >
                              {deletingId === item.id ? t('Removing...', 'हटाया जा रहा है...') : t('Confirm', 'पुष्टि करें')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {t('Cancel', 'रद्द करें')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="inline-flex items-center gap-1 rounded-md p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                            title={t('Delete analysis record', 'विश्लेषण रिकॉर्ड हटाएं')}
                            aria-label={t(`Delete analysis for ${item.userName}`, `${item.userName} का विश्लेषण हटाएं`)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {activity.recentAnalyses.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        {t('No bill analyses logged yet.', 'अभी कोई बिल विश्लेषण दर्ज नहीं है।')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white">
                {t('Recent Solar Estimates', 'हाल के सोलर अनुमान')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('Latest rooftop system sizing calculations', 'नवीनतम रूफटॉप सिस्टम क्षमता गणना')}
              </p>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {activity.recentSolar.map((s) => (
                <div key={s.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {s.userName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {translateCity(s.city, language)}, {translateState(s.state, language)}
                      {s.isDemoSample ? t(' · Demo', ' · डेमो') : ''}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <p className="text-sm font-semibold text-teal-700 dark:text-teal-400">
                      {s.recommendedKw} {t('kW', 'किलोवाट')}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {s.monthlyKwh} {t('kWh/mo', 'यूनिट/माह')}
                    </p>
                  </div>
                </div>
              ))}
              {activity.recentSolar.length === 0 && (
                <div className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t('No solar evaluations logged yet.', 'अभी कोई सोलर मूल्यांकन दर्ज नहीं है।')}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* User Full Data Vault Drawer */}
      {selectedUserForVault && (
        <AdminUserVaultModal
          userId={selectedUserForVault.id}
          initialName={selectedUserForVault.name}
          onClose={() => setSelectedUserForVault(null)}
        />
      )}
    </div>
  );
}
