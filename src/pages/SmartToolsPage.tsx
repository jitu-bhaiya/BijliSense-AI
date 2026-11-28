import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BatteryCharging,
  Calculator,
  Gauge,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { toolsApi } from '../services/api.ts';
import type { MeterReadingRecord } from '../types/index.ts';
import { INDIAN_STATES, formatInr } from '../utils/indianStates.ts';
import { translateState } from '../utils/i18nHelpers.ts';

type ToolTab = 'meter' | 'upgrade' | 'splitter' | 'ev';

const fieldCls =
  'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600';

const UPGRADE_PRESETS = [
  {
    id: 'ac',
    label: '1.5 Ton AC (Old 1-Star/Fixed vs 5-Star Inverter)',
    labelHi: '1.5 टन एसी (पुराना 1-स्टार बनाम 5-स्टार इन्वर्टर)',
    oldWatts: 1850,
    newWatts: 1050,
    defaultHours: 6,
    defaultCostDiff: 14000,
    daysPerYear: 210,
  },
  {
    id: 'fridge',
    label: 'Refrigerator 250L (Old 2-Star vs 5-Star Inverter)',
    labelHi: 'रेफ्रिजरेटर 250 लीटर (पुराना 2-स्टार बनाम 5-स्टार इन्वर्टर)',
    oldWatts: 190,
    newWatts: 105,
    defaultHours: 24,
    defaultCostDiff: 8500,
    daysPerYear: 365,
  },
  {
    id: 'fan',
    label: 'Ceiling Fan (75W Conventional vs 28W BLDC)',
    labelHi: 'छत का पंखा (75 वॉट सामान्य बनाम 28 वॉट बीएलडीसी)',
    oldWatts: 75,
    newWatts: 28,
    defaultHours: 12,
    defaultCostDiff: 2200,
    daysPerYear: 300,
  },
  {
    id: 'geyser',
    label: 'Water Heater / Geyser (3000W vs 2000W 5-Star)',
    labelHi: 'वॉटर हीटर / गीज़र (3000 वॉट बनाम 2000 वॉट 5-स्टार)',
    oldWatts: 3000,
    newWatts: 2000,
    defaultHours: 1.5,
    defaultCostDiff: 4500,
    daysPerYear: 150,
  },
];

const EV_PRESETS = [
  { id: '2w', label: 'Electric 2-Wheeler Scooter', labelHi: 'इलेक्ट्रिक 2-व्हीलर स्कूटर', batteryKwh: 3.5, rangeKm: 105 },
  { id: 'compact', label: 'Compact EV Car (e.g., Tiago/Punch EV)', labelHi: 'कॉम्पैक्ट इलेक्ट्रिक कार (जैसे टियागो/पंच ईवी)', batteryKwh: 30, rangeKm: 240 },
  { id: 'suv', label: 'SUV EV (e.g., Nexon/ZS EV)', labelHi: 'एसयूवी इलेक्ट्रिक कार (जैसे नेक्सॉन/ज़ेडएस ईवी)', batteryKwh: 45, rangeKm: 340 },
];

interface TenantMeterRow {
  id: string;
  label: string;
  prevReading: string;
  currReading: string;
}

export default function SmartToolsPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<ToolTab>('meter');

  // 1. Mid-Month Meter Predictor state
  const [readingDate, setReadingDate] = useState(new Date().toISOString().slice(0, 10));
  const [openingReading, setOpeningReading] = useState('14200');
  const [currentReading, setCurrentReading] = useState('14395');
  const [daysElapsed, setDaysElapsed] = useState('15');
  const [meterState, setMeterState] = useState(user?.profile?.state || 'Karnataka');
  const [meterNotes, setMeterNotes] = useState('');
  const [meterHistory, setMeterHistory] = useState<MeterReadingRecord[]>([]);
  const [meterLoading, setMeterLoading] = useState(true);
  const [meterSaving, setMeterSaving] = useState(false);
  const [meterError, setMeterError] = useState<string | null>(null);

  // 2. Appliance Upgrade ROI state
  const [presetId, setPresetId] = useState('ac');
  const [oldWatts, setOldWatts] = useState('1850');
  const [newWatts, setNewWatts] = useState('1050');
  const [dailyHours, setDailyHours] = useState('6');
  const [daysPerYear, setDaysPerYear] = useState('210');
  const [upgradeCost, setUpgradeCost] = useState('14000');
  const [tariffRate, setTariffRate] = useState('7.5');

  // 3. Tenant / Sub-Meter Splitter state
  const [mainBillInr, setMainBillInr] = useState('4800');
  const [mainTotalUnits, setMainTotalUnits] = useState('620');
  const [fixedChargeInr, setFixedChargeInr] = useState('450');
  const [splitFixedEqually, setSplitFixedEqually] = useState(false);
  const [tenants, setTenants] = useState<TenantMeterRow[]>([
    { id: 't1', label: 'Tenant 1 (1st Floor)', prevReading: '2100', currReading: '2265' },
    { id: 't2', label: 'Tenant 2 (2nd Floor)', prevReading: '1450', currReading: '1590' },
  ]);

  // 4. EV Home Charging Estimator state
  const [evPresetId, setEvPresetId] = useState('2w');
  const [batteryKwh, setBatteryKwh] = useState('3.5');
  const [rangeKm, setRangeKm] = useState('105');
  const [dailyKm, setDailyKm] = useState('32');
  const [chargerEfficiency, setChargerEfficiency] = useState('88');
  const [homeRateInr, setHomeRateInr] = useState('7.5');
  const [petrolPriceInr, setPetrolPriceInr] = useState('102');
  const [petrolMileageKmL, setPetrolMileageKmL] = useState('45');

  useEffect(() => {
    let mounted = true;
    toolsApi
      .getMeterReadings()
      .then((res) => {
        if (mounted) setMeterHistory(res.readings);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setMeterLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleAddMeterReading = async (e: React.FormEvent) => {
    e.preventDefault();
    setMeterError(null);
    const open = Number(openingReading);
    const curr = Number(currentReading);
    const days = Number(daysElapsed);

    if (Number.isNaN(open) || Number.isNaN(curr) || curr < open) {
      setMeterError(
        t(
          'Current meter reading must be greater than or equal to opening reading.',
          'वर्तमान मीटर रीडिंग शुरुआती रीडिंग से अधिक या बराबर होनी चाहिए।'
        )
      );
      return;
    }
    if (!days || days < 1 || days > 60) {
      setMeterError(t('Days elapsed must be between 1 and 60.', 'बीते हुए दिन 1 से 60 के बीच होने चाहिए।'));
      return;
    }

    setMeterSaving(true);
    try {
      const res = await toolsApi.addMeterReading({
        readingDate,
        openingReading: open,
        currentReading: curr,
        daysElapsed: days,
        state: meterState,
        notes: meterNotes,
      });
      setMeterHistory((prev) => [res.reading, ...prev]);
      setMeterNotes('');
    } catch (err) {
      setMeterError(
        err instanceof Error ? err.message : t('Unable to save meter reading.', 'मीटर रीडिंग सेव करने में असमर्थ।')
      );
    } finally {
      setMeterSaving(false);
    }
  };

  const handleDeleteMeterReading = async (id: string) => {
    try {
      await toolsApi.deleteMeterReading(id);
      setMeterHistory((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setMeterError(
        err instanceof Error ? err.message : t('Unable to delete meter reading.', 'मीटर रीडिंग हटाने में असमर्थ।')
      );
    }
  };

  // Upgrade ROI live math
  const wattDiff = Math.max(0, (Number(oldWatts) || 0) - (Number(newWatts) || 0));
  const annualKwhSaved = Math.round(
    (wattDiff / 1000) * (Number(dailyHours) || 0) * Math.max(1, Number(daysPerYear) || 300)
  );
  const monthlyKwhSaved = Math.round(annualKwhSaved / 12);
  const annualInrSaved = Math.round(annualKwhSaved * (Number(tariffRate) || 7.5));
  const monthlyInrSaved = Math.round(annualInrSaved / 12);
  const paybackMonths =
    monthlyInrSaved > 0 ? Math.round(((Number(upgradeCost) || 0) / monthlyInrSaved) * 10) / 10 : 0;
  const fiveYearNetGain = annualInrSaved * 5 - (Number(upgradeCost) || 0);

  // Tenant Splitter live math
  const totalBillNum = Math.max(0, Number(mainBillInr) || 0);
  const totalUnitsNum = Math.max(1, Number(mainTotalUnits) || 1);
  const fixedNum = Math.min(totalBillNum, Math.max(0, Number(fixedChargeInr) || 0));
  const energyBillPool = Math.max(0, totalBillNum - fixedNum);
  const perUnitEnergyRate = energyBillPool / totalUnitsNum;

  const tenantComputed = tenants.map((t) => {
    const units = Math.max(0, (Number(t.currReading) || 0) - (Number(t.prevReading) || 0));
    return { ...t, units };
  });
  const totalTenantUnits = tenantComputed.reduce((sum, t) => sum + t.units, 0);
  const commonUnits = Math.max(0, totalUnitsNum - totalTenantUnits);
  const occupantCount = tenantComputed.length + 1; // tenants + main owner household

  const tenantShares = tenantComputed.map((t) => {
    const energyCost = t.units * perUnitEnergyRate;
    const fixedShare = splitFixedEqually
      ? fixedNum / occupantCount
      : (t.units / totalUnitsNum) * fixedNum;
    return {
      ...t,
      energyCost: Math.round(energyCost),
      fixedShare: Math.round(fixedShare),
      totalPayable: Math.round(energyCost + fixedShare),
    };
  });
  const tenantsTotalInr = tenantShares.reduce((s, t) => s + t.totalPayable, 0);
  const ownerRemainderInr = Math.max(0, Math.round(totalBillNum - tenantsTotalInr));

  // EV Charging live math
  const effDecimal = Math.min(1, Math.max(0.5, (Number(chargerEfficiency) || 88) / 100));
  const evRange = Math.max(10, Number(rangeKm) || 100);
  const evBattery = Math.max(1, Number(batteryKwh) || 3.5);
  const monthlyKm = Math.max(0, (Number(dailyKm) || 0) * 30);
  const kwhPerKmWall = evBattery / evRange / effDecimal;
  const monthlyEvKwh = Math.round(monthlyKm * kwhPerKmWall * 10) / 10;
  const monthlyEvCostInr = Math.round(monthlyEvKwh * (Number(homeRateInr) || 7.5));
  const monthlyPetrolLitres = monthlyKm / Math.max(5, Number(petrolMileageKmL) || 40);
  const monthlyPetrolCostInr = Math.round(monthlyPetrolLitres * (Number(petrolPriceInr) || 102));
  const monthlyEvSavingsInr = monthlyPetrolCostInr - monthlyEvCostInr;

  const latestReading = meterHistory[0] || null;

  return (
    <div className="space-y-6">
      {/* Tool Selector Tabs */}
      <div className="flex flex-wrap gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2">
        {[
          { id: 'meter' as const, label: t('Mid-Month Meter Predictor', 'महीने के बीच मीटर अनुमानक'), icon: Gauge },
          { id: 'upgrade' as const, label: t('3-Star vs 5-Star ROI', '3-स्टार बनाम 5-स्टार बचत अवधि'), icon: Calculator },
          { id: 'splitter' as const, label: t('Tenant / Sub-Meter Splitter', 'किरायेदार / सब-मीटर बंटवारा'), icon: Users },
          { id: 'ev' as const, label: t('EV Home Charging Cost', 'ईवी होम चार्जिंग खर्च'), icon: BatteryCharging },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#0B1F3A] dark:bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Mid-Month Meter Predictor */}
      {activeTab === 'meter' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddMeterReading}
            className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t('Mid-Month Meter Reading Tracker', 'माह के मध्य मीटर रीडिंग ट्रैकर')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(
                  'Enter your meter kWh reading mid-cycle to predict your month-end bill before it arrives.',
                  'बिल आने से पहले माह के अंत का अनुमान लगाने के लिए बीच की मीटर यूनिट रीडिंग दर्ज करें।'
                )}
              </p>
            </div>

            {meterError && (
              <div className="flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-3 text-xs text-red-800 dark:text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{meterError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="m-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Reading Date', 'रीडिंग की तारीख')}
                </label>
                <input
                  id="m-date"
                  type="date"
                  required
                  value={readingDate}
                  onChange={(e) => setReadingDate(e.target.value)}
                  className={fieldCls}
                />
              </div>
              <div>
                <label htmlFor="m-state" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('State Tariff', 'राज्य टैरिफ')}
                </label>
                <select
                  id="m-state"
                  value={meterState}
                  onChange={(e) => setMeterState(e.target.value)}
                  className={fieldCls}
                >
                  {INDIAN_STATES.map((s) => (
                    <option key={s} value={s}>
                      {translateState(s, language)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="m-open" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Opening kWh', 'शुरुआती यूनिट')}
                </label>
                <input
                  id="m-open"
                  type="number"
                  step="0.1"
                  required
                  value={openingReading}
                  onChange={(e) => setOpeningReading(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="m-curr" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Current kWh', 'वर्तमान यूनिट')}
                </label>
                <input
                  id="m-curr"
                  type="number"
                  step="0.1"
                  required
                  value={currentReading}
                  onChange={(e) => setCurrentReading(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="m-days" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Days Elapsed', 'बीते दिन')}
                </label>
                <input
                  id="m-days"
                  type="number"
                  min={1}
                  max={60}
                  required
                  value={daysElapsed}
                  onChange={(e) => setDaysElapsed(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="m-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('Notes (Optional)', 'नोट्स (वैकल्पिक)')}
              </label>
              <input
                id="m-notes"
                type="text"
                value={meterNotes}
                onChange={(e) => setMeterNotes(e.target.value)}
                placeholder={t('e.g., Checked main digital meter at 8 AM', 'उदा., सुबह 8 बजे मुख्य डिजिटल मीटर देखा')}
                className={fieldCls}
              />
            </div>

            <button
              type="submit"
              disabled={meterSaving}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-lg transition-colors disabled:opacity-60"
            >
              {meterSaving
                ? t('Predicting & Saving...', 'अनुमान लगाया और सेव किया जा रहा है...')
                : t('Save Reading & Predict Month-End Bill', 'रीडिंग सेव करें और माह के बिल का अनुमान देखें')}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-5">
            {latestReading ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {latestReading.readingDate} · {translateState(latestReading.state, language)}
                    </p>
                    <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
                      {t('Latest Month-End Bill Prediction', 'माह के अंत के बिल का ताज़ा अनुमान')}
                    </h3>
                  </div>
                  <span className="text-xs font-mono font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-3 py-1 rounded-md tabular-nums">
                    {latestReading.unitsConsumedSoFar} {t('kWh', 'यूनिट')} · {latestReading.daysElapsed} {t('d', 'दिन')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('Daily Burn Rate', 'दैनिक खपत दर')}</p>
                    <p className="font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {latestReading.dailyKwh} {t('kWh/d', 'यूनिट/दिन')}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('Projected 30-Day Units', 'अनुमानित 30-दिन यूनिट')}</p>
                    <p className="font-mono text-xl font-semibold text-teal-700 dark:text-teal-400 tabular-nums mt-0.5">
                      {latestReading.projectedMonthlyKwh} {t('kWh', 'यूनिट')}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('Predicted Month-End Bill', 'अनुमानित माह के अंत का बिल')}</p>
                    <p className="font-mono text-xl font-semibold text-[#0B1F3A] dark:text-white tabular-nums mt-0.5">
                      {formatInr(latestReading.projectedBillInr)}
                    </p>
                  </div>
                </div>

                {latestReading.slab && (
                  <div
                    className={`rounded-lg border p-3.5 text-xs flex items-start gap-2.5 ${
                      latestReading.slab.alertLevel === 'crossed'
                        ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
                        : latestReading.slab.alertLevel === 'warning'
                          ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{latestReading.slab.alertMessage}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {meterLoading
                  ? t('Loading meter reading history...', 'मीटर रीडिंग इतिहास लोड हो रहा है...')
                  : t(
                      'Log your first mid-month meter reading on the left to project your month-end bill.',
                      'माह के अंत के बिल का अनुमान देखने के लिए बाईं ओर अपनी पहली मीटर रीडिंग दर्ज करें।'
                    )}
              </div>
            )}

            {meterHistory.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {t('Saved Mid-Month Meter Readings', 'सेव की गई मध्य-माह मीटर रीडिंग')}
                </h3>
                <div className="space-y-2">
                  {meterHistory.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                          {r.readingDate} · {r.openingReading} → {r.currentReading} ({r.unitsConsumedSoFar} {t('kWh', 'यूनिट')} / {r.daysElapsed}{' '}
                          {t('d', 'दिन')})
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {t('Burn:', 'खपत:')} {r.dailyKwh} {t('kWh/day', 'यूनिट/दिन')} · {t('Projected:', 'अनुमानित:')}{' '}
                          {r.projectedMonthlyKwh} {t('kWh', 'यूनिट')} ({formatInr(r.projectedBillInr)})
                          {r.notes ? ` · ${r.notes}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteMeterReading(r.id)}
                        aria-label={t('Delete meter reading', 'मीटर रीडिंग हटाएं')}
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
      )}

      {/* TAB 2: 3-Star vs 5-Star Appliance Upgrade ROI */}
      {activeTab === 'upgrade' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t('Appliance Upgrade ROI (3-Star vs 5-Star)', 'उपकरण अपग्रेड बचत (3-स्टार बनाम 5-स्टार)')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(
                  'Calculate exact payback months before upgrading an old AC, Fridge, Fan, or Geyser.',
                  'पुराना एसी, फ्रिज, पंखा या गीज़र बदलने से पहले सटीक वसूली महीनों की गणना करें।'
                )}
              </p>
            </div>

            <div>
              <label htmlFor="up-preset" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('Choose Appliance Comparison Preset', 'उपकरण तुलना प्रीसेट चुनें')}
              </label>
              <select
                id="up-preset"
                value={presetId}
                onChange={(e) => {
                  const found = UPGRADE_PRESETS.find((p) => p.id === e.target.value);
                  setPresetId(e.target.value);
                  if (found) {
                    setOldWatts(String(found.oldWatts));
                    setNewWatts(String(found.newWatts));
                    setDailyHours(String(found.defaultHours));
                    setDaysPerYear(String(found.daysPerYear));
                    setUpgradeCost(String(found.defaultCostDiff));
                  }
                }}
                className={fieldCls}
              >
                {UPGRADE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {language === 'hi' ? p.labelHi : p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="up-old" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Old Appliance Avg Watts', 'पुराने उपकरण के औसत वॉट')}
                </label>
                <input
                  id="up-old"
                  type="number"
                  min={10}
                  value={oldWatts}
                  onChange={(e) => setOldWatts(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="up-new" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('5-Star Inverter Avg Watts', '5-स्टार इन्वर्टर औसत वॉट')}
                </label>
                <input
                  id="up-new"
                  type="number"
                  min={5}
                  value={newWatts}
                  onChange={(e) => setNewWatts(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="up-hrs" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Usage (Hours / day)', 'उपयोग (घंटे / दिन)')}
                </label>
                <input
                  id="up-hrs"
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={24}
                  value={dailyHours}
                  onChange={(e) => setDailyHours(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="up-days" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Active Days / Year', 'उपयोग के दिन / वर्ष')}
                </label>
                <input
                  id="up-days"
                  type="number"
                  min={30}
                  max={365}
                  value={daysPerYear}
                  onChange={(e) => setDaysPerYear(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="up-cost" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Net Upgrade Cost (₹)', 'शुद्ध अपग्रेड खर्च (₹)')}
                </label>
                <input
                  id="up-cost"
                  type="number"
                  min={0}
                  value={upgradeCost}
                  onChange={(e) => setUpgradeCost(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="up-rate" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Electricity Rate (₹/kWh)', 'बिजली दर (₹/यूनिट)')}
                </label>
                <input
                  id="up-rate"
                  type="number"
                  step="0.5"
                  min={1}
                  value={tariffRate}
                  onChange={(e) => setTariffRate(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
              {t('Upgrade Payback & 5-Year Savings Summary', 'अपग्रेड वसूली और 5-वर्षीय बचत सारांश')}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('Power Saved', 'बिजली की बचत')}</p>
                <p className="font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {wattDiff} {t('W', 'वॉट')}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  ~{monthlyKwhSaved} {t('kWh/mo avg', 'यूनिट/माह औसत')}
                </p>
              </div>
              <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                <p className="text-xs text-emerald-800 dark:text-emerald-300">{t('Annual Bill Savings', 'वार्षिक बिल बचत')}</p>
                <p className="font-mono text-xl font-semibold text-emerald-900 dark:text-emerald-200 tabular-nums mt-0.5">
                  {formatInr(annualInrSaved)}
                </p>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  {formatInr(monthlyInrSaved)}/{t('mo avg', 'माह औसत')}
                </p>
              </div>
              <div className="p-4 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800">
                <p className="text-xs text-teal-800 dark:text-teal-300">{t('Payback Period (ROI)', 'वसूली अवधि')}</p>
                <p className="font-mono text-xl font-semibold text-teal-900 dark:text-teal-200 tabular-nums mt-0.5">
                  {paybackMonths > 0 ? `${paybackMonths} ${t('mos', 'माह')}` : '—'}
                </p>
                <p className="text-[11px] text-teal-700 dark:text-teal-400">
                  {paybackMonths > 0 ? `~${(paybackMonths / 12).toFixed(1)} ${t('years', 'वर्ष')}` : t('Enter savings', 'बचत दर्ज करें')}
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-700 dark:text-slate-300">
              <p>
                <strong>
                  {t(
                    `5-Year Net Benefit (after subtracting ${formatInr(Number(upgradeCost) || 0)} upgrade cost):`,
                    `5-वर्षीय शुद्ध लाभ (${formatInr(Number(upgradeCost) || 0)} अपग्रेड लागत घटाकर):`
                  )}
                </strong>{' '}
                <span
                  className={`font-mono font-bold tabular-nums ${
                    fiveYearNetGain >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {formatInr(fiveYearNetGain)}
                </span>
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {t(
                  'Tip: If you sell or exchange your old appliance, enter only the net difference amount in "Net Upgrade Cost" for accurate payback.',
                  'टिप: यदि आप पुराना उपकरण बेचते या एक्सचेंज करते हैं, तो सटीक गणना के लिए "शुद्ध अपग्रेड खर्च" में केवल अंतर राशि दर्ज करें।'
                )}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Tenant / Sub-Meter Bill Splitter */}
      {activeTab === 'splitter' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t('Tenant / Sub-Meter Bill Splitter', 'किरायेदार / सब-मीटर बिल बंटवारा')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(
                  'Fairly split total DISCOM bill, fixed meter charges, and remaining common/owner units.',
                  'कुल बिजली बिल, फिक्स्ड मीटर शुल्क और शेष कॉमन/मकान मालिक की यूनिट का सही बंटवारा करें।'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="sp-bill" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Main Bill Total (₹)', 'कुल मुख्य बिल (₹)')}
                </label>
                <input
                  id="sp-bill"
                  type="number"
                  min={1}
                  value={mainBillInr}
                  onChange={(e) => setMainBillInr(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="sp-units" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Main Total Units (kWh)', 'कुल मुख्य यूनिट')}
                </label>
                <input
                  id="sp-units"
                  type="number"
                  min={1}
                  value={mainTotalUnits}
                  onChange={(e) => setMainTotalUnits(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="sp-fixed" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Fixed / Meter Charges (₹)', 'फिक्स्ड / मीटर शुल्क (₹)')}
                </label>
                <input
                  id="sp-fixed"
                  type="number"
                  min={0}
                  value={fixedChargeInr}
                  onChange={(e) => setFixedChargeInr(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={splitFixedEqually}
                onChange={(e) => setSplitFixedEqually(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700 text-teal-600 focus:ring-teal-600"
              />
              <span>
                {t(
                  `Split fixed meter charges equally among all ${occupantCount} occupants (unchecked = proportional to kWh)`,
                  `फिक्स्ड मीटर शुल्क सभी ${occupantCount} लोगों में बराबर बांटें (बिना टिक = यूनिट के अनुपात में)`
                )}
              </span>
            </label>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('Sub-Meters', 'सब-मीटर')}
                </h3>
                {tenants.length < 6 && (
                  <button
                    type="button"
                    onClick={() =>
                      setTenants((prev) => [
                        ...prev,
                        {
                          id: `t-${Date.now()}`,
                          label: t(`Tenant ${prev.length + 1}`, `किरायेदार ${prev.length + 1}`),
                          prevReading: '0',
                          currReading: '100',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 rounded-lg"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('Add Sub-Meter', 'सब-मीटर जोड़ें')}</span>
                  </button>
                )}
              </div>

              {tenants.map((tenant, idx) => (
                <div
                  key={tenant.id}
                  className="grid grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-xs"
                >
                  <input
                    type="text"
                    value={tenant.label}
                    onChange={(e) =>
                      setTenants((prev) => prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row)))
                    }
                    className="col-span-5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="number"
                    value={tenant.prevReading}
                    onChange={(e) =>
                      setTenants((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, prevReading: e.target.value } : row))
                      )
                    }
                    placeholder={t('Prev', 'पिछली')}
                    aria-label={t('Previous reading', 'पिछली रीडिंग')}
                    className="col-span-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="number"
                    value={tenant.currReading}
                    onChange={(e) =>
                      setTenants((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, currReading: e.target.value } : row))
                      )
                    }
                    placeholder={t('Curr', 'वर्तमान')}
                    aria-label={t('Current reading', 'वर्तमान रीडिंग')}
                    className="col-span-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-slate-900 dark:text-slate-100"
                  />
                  {tenants.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setTenants((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={t('Remove sub-meter', 'सब-मीटर हटाएं')}
                      className="col-span-1 flex justify-center text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
                {t('Fair Split Breakdown', 'उचित बंटवारे का विवरण')}
              </h3>
              <span className="text-xs font-mono text-teal-700 dark:text-teal-400 tabular-nums">
                {t('Effective energy rate:', 'प्रभावी ऊर्जा दर:')} ₹{perUnitEnergyRate.toFixed(2)}/{t('kWh', 'यूनिट')}
              </span>
            </div>

            <div className="space-y-2.5">
              {tenantShares.map((share) => (
                <div
                  key={share.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-sm text-slate-900 dark:text-white">{share.label}</p>
                    <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {share.units} {t('kWh', 'यूनिट')} · {t('Energy', 'बिजली')} {formatInr(share.energyCost)} + {t('Fixed', 'फिक्स्ड')}{' '}
                      {formatInr(share.fixedShare)}
                    </p>
                  </div>
                  <div className="font-mono text-lg font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                    {formatInr(share.totalPayable)}
                  </div>
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0B1F3A]/5 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 text-xs">
                <div>
                  <p className="font-semibold text-sm text-slate-900 dark:text-white">
                    {t('Main Owner / Common Area Share', 'मुख्य मालिक / कॉमन एरिया हिस्सा')}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {t(`Remaining ${commonUnits} kWh + remaining fixed balance`, `शेष ${commonUnits} यूनिट + शेष फिक्स्ड शुल्क`)}
                  </p>
                </div>
                <div className="font-mono text-lg font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                  {formatInr(ownerRemainderInr)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EV Home Charging Cost Estimator */}
      {activeTab === 'ev' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t('EV Home Charging Cost Estimator', 'ईवी होम चार्जिंग खर्च अनुमानक')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(
                  'Estimate monthly home bijli units & ₹ impact vs petrol commuting.',
                  'पेट्रोल की तुलना में मासिक घरेलू बिजली यूनिट और ₹ खर्च का अनुमान लगाएं।'
                )}
              </p>
            </div>

            <div>
              <label htmlFor="ev-preset" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('EV Category Preset', 'ईवी श्रेणी प्रीसेट')}
              </label>
              <select
                id="ev-preset"
                value={evPresetId}
                onChange={(e) => {
                  const found = EV_PRESETS.find((p) => p.id === e.target.value);
                  setEvPresetId(e.target.value);
                  if (found) {
                    setBatteryKwh(String(found.batteryKwh));
                    setRangeKm(String(found.rangeKm));
                    if (found.id === '2w') setPetrolMileageKmL('45');
                    else setPetrolMileageKmL('15');
                  }
                }}
                className={fieldCls}
              >
                {EV_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {language === 'hi' ? p.labelHi : p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ev-bat" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Battery Capacity (kWh)', 'बैटरी क्षमता (यूनिट)')}
                </label>
                <input
                  id="ev-bat"
                  type="number"
                  step="0.5"
                  min={1}
                  value={batteryKwh}
                  onChange={(e) => setBatteryKwh(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="ev-range" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Real Range / Charge (km)', 'असली रेंज / चार्ज (किमी)')}
                </label>
                <input
                  id="ev-range"
                  type="number"
                  min={20}
                  value={rangeKm}
                  onChange={(e) => setRangeKm(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="ev-km" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Daily km', 'दैनिक किमी')}
                </label>
                <input
                  id="ev-km"
                  type="number"
                  min={1}
                  value={dailyKm}
                  onChange={(e) => setDailyKm(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="ev-eff" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Charger Eff. (%)', 'चार्जर दक्षता (%)')}
                </label>
                <input
                  id="ev-eff"
                  type="number"
                  min={60}
                  max={100}
                  value={chargerEfficiency}
                  onChange={(e) => setChargerEfficiency(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="ev-rate" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Rate (₹/kWh)', 'दर (₹/यूनिट)')}
                </label>
                <input
                  id="ev-rate"
                  type="number"
                  step="0.5"
                  min={1}
                  value={homeRateInr}
                  onChange={(e) => setHomeRateInr(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label htmlFor="ev-petrol" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Petrol Price (₹/Litre)', 'पेट्रोल कीमत (₹/लीटर)')}
                </label>
                <input
                  id="ev-petrol"
                  type="number"
                  min={50}
                  value={petrolPriceInr}
                  onChange={(e) => setPetrolPriceInr(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="ev-mileage" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('Petrol Mileage (km/L)', 'पेट्रोल माइलेज (किमी/ली.)')}
                </label>
                <input
                  id="ev-mileage"
                  type="number"
                  min={5}
                  value={petrolMileageKmL}
                  onChange={(e) => setPetrolMileageKmL(e.target.value)}
                  className={`${fieldCls} font-mono tabular-nums`}
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
              {t(`Monthly Home Electricity Impact (${monthlyKm} km/month)`, `मासिक घरेलू बिजली प्रभाव (${monthlyKm} किमी/माह)`)}
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('Units Added', 'बढ़ी हुई यूनिट')}</p>
                <p className="font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  +{monthlyEvKwh} {t('kWh', 'यूनिट')}
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('EV Home Bill', 'ईवी घरेलू बिल')}</p>
                <p className="font-mono text-lg font-semibold text-teal-700 dark:text-teal-400 tabular-nums mt-0.5">
                  {formatInr(monthlyEvCostInr)}/{t('mo', 'माह')}
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('Equivalent Petrol', 'समतुल्य पेट्रोल खर्च')}</p>
                <p className="font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {formatInr(monthlyPetrolCostInr)}/{t('mo', 'माह')}
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                <p className="text-xs text-emerald-800 dark:text-emerald-300">{t('Monthly Fuel Savings', 'मासिक ईंधन बचत')}</p>
                <p className="font-mono text-lg font-semibold text-emerald-900 dark:text-emerald-200 tabular-nums mt-0.5">
                  {formatInr(monthlyEvSavingsInr)}/{t('mo', 'माह')}
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-600 dark:text-slate-400 space-y-1">
              <p className="font-semibold text-slate-800 dark:text-slate-200">{t('Calculation Basis', 'गणना का आधार')}</p>
              <p>
                {t(
                  `Running cost at home: ₹${monthlyKm > 0 ? (monthlyEvCostInr / monthlyKm).toFixed(2) : '0.00'}/km (vs ₹${monthlyKm > 0 ? (monthlyPetrolCostInr / monthlyKm).toFixed(2) : '0.00'}/km petrol)`,
                  `घर पर चलने की लागत: ₹${monthlyKm > 0 ? (monthlyEvCostInr / monthlyKm).toFixed(2) : '0.00'}/किमी (बनाम पेट्रोल ₹${monthlyKm > 0 ? (monthlyPetrolCostInr / monthlyKm).toFixed(2) : '0.00'}/किमी)`
                )}
              </p>
              <p>
                {t(
                  `Note: If adding +${Math.round(monthlyEvKwh)} kWh pushes your household into a higher state tariff slab or crosses a free-unit limit, consider charging via daytime rooftop solar.`,
                  `नोट: यदि +${Math.round(monthlyEvKwh)} यूनिट जोड़ने से आपका घर उच्च टैरिफ स्लैब में जाता है या मुफ्त यूनिट सीमा पार होती है, तो दिन में रूफटॉप सोलर से चार्ज करने पर विचार करें।`
                )}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
