export interface TariffSlab {
  upToUnits: number | null; // null means infinity (last slab)
  ratePerUnit: number;
  label: string;
}

export interface StateTariffSchedule {
  state: string;
  discomNote: string;
  fixedChargeInr: number;
  freeUnitLimit: number | null;
  freeUnitSchemeNote?: string;
  slabs: TariffSlab[];
}

export interface SlabLineItem {
  label: string;
  unitsInSlab: number;
  ratePerUnit: number;
  amountInr: number;
}

export interface SlabCalculationResult {
  state: string;
  discomNote: string;
  unitsKwh: number;
  energyChargeInr: number;
  fixedChargeInr: number;
  estimatedTotalInr: number;
  marginalRateInr: number;
  freeUnitLimit: number | null;
  freeUnitSchemeNote?: string;
  nextThresholdUnits: number | null;
  unitsToNextThreshold: number | null;
  alertLevel: 'ok' | 'warning' | 'crossed';
  alertMessage: string;
  breakdown: SlabLineItem[];
}

export const STATE_TARIFF_SCHEDULES: Record<string, StateTariffSchedule> = {
  Delhi: {
    state: 'Delhi',
    discomNote: 'BSES / Tata Power-DDL indicative domestic tariff',
    fixedChargeInr: 125,
    freeUnitLimit: 200,
    freeUnitSchemeNote: 'Up to 200 units/month eligible for 100% subsidy; 201–400 units gets 50% subsidy (capped)',
    slabs: [
      { upToUnits: 200, ratePerUnit: 0, label: '0 – 200 units (Subsidized Free Slab)' },
      { upToUnits: 400, ratePerUnit: 4.5, label: '201 – 400 units' },
      { upToUnits: 800, ratePerUnit: 6.5, label: '401 – 800 units' },
      { upToUnits: 1200, ratePerUnit: 7.0, label: '801 – 1200 units' },
      { upToUnits: null, ratePerUnit: 8.0, label: 'Above 1200 units' },
    ],
  },
  Punjab: {
    state: 'Punjab',
    discomNote: 'PSPCL indicative domestic tariff',
    fixedChargeInr: 110,
    freeUnitLimit: 300,
    freeUnitSchemeNote: 'Up to 300 units/month free under domestic subsidy scheme (600 units/bi-monthly)',
    slabs: [
      { upToUnits: 300, ratePerUnit: 0, label: '0 – 300 units (Free Domestic Slab)' },
      { upToUnits: 500, ratePerUnit: 6.75, label: '301 – 500 units' },
      { upToUnits: null, ratePerUnit: 7.5, label: 'Above 500 units' },
    ],
  },
  Karnataka: {
    state: 'Karnataka',
    discomNote: 'BESCOM / MESCOM indicative domestic tariff',
    fixedChargeInr: 145,
    freeUnitLimit: 200,
    freeUnitSchemeNote: 'Gruha Jyothi covers up to 200 units (subject to historical average entitlement)',
    slabs: [
      { upToUnits: 100, ratePerUnit: 4.75, label: '0 – 100 units' },
      { upToUnits: 200, ratePerUnit: 6.2, label: '101 – 200 units (Gruha Jyothi ceiling)' },
      { upToUnits: null, ratePerUnit: 7.45, label: 'Above 200 units' },
    ],
  },
  Maharashtra: {
    state: 'Maharashtra',
    discomNote: 'MSEDCL indicative residential tariff',
    fixedChargeInr: 130,
    freeUnitLimit: null,
    slabs: [
      { upToUnits: 100, ratePerUnit: 4.71, label: '0 – 100 units' },
      { upToUnits: 300, ratePerUnit: 10.29, label: '101 – 300 units' },
      { upToUnits: 500, ratePerUnit: 14.55, label: '301 – 500 units' },
      { upToUnits: null, ratePerUnit: 16.64, label: 'Above 500 units' },
    ],
  },
  'Uttar Pradesh': {
    state: 'Uttar Pradesh',
    discomNote: 'UPPCL Urban domestic indicative tariff',
    fixedChargeInr: 110,
    freeUnitLimit: null,
    slabs: [
      { upToUnits: 100, ratePerUnit: 5.5, label: '0 – 100 units' },
      { upToUnits: 150, ratePerUnit: 5.5, label: '101 – 150 units' },
      { upToUnits: 300, ratePerUnit: 6.0, label: '151 – 300 units' },
      { upToUnits: null, ratePerUnit: 6.5, label: 'Above 300 units' },
    ],
  },
  'Tamil Nadu': {
    state: 'Tamil Nadu',
    discomNote: 'TANGEDCO indicative monthly equivalent domestic tariff',
    fixedChargeInr: 60,
    freeUnitLimit: 50,
    freeUnitSchemeNote: 'First 50 units/month (100 units bi-monthly) free for domestic consumers',
    slabs: [
      { upToUnits: 50, ratePerUnit: 0, label: '0 – 50 units (Free Base Slab)' },
      { upToUnits: 200, ratePerUnit: 4.5, label: '51 – 200 units' },
      { upToUnits: 400, ratePerUnit: 6.5, label: '201 – 400 units' },
      { upToUnits: null, ratePerUnit: 8.5, label: 'Above 400 units' },
    ],
  },
  Gujarat: {
    state: 'Gujarat',
    discomNote: 'DGVCL / MGVCL / PGVCL / UGVCL indicative tariff',
    fixedChargeInr: 75,
    freeUnitLimit: null,
    slabs: [
      { upToUnits: 50, ratePerUnit: 3.05, label: '0 – 50 units' },
      { upToUnits: 100, ratePerUnit: 3.5, label: '51 – 100 units' },
      { upToUnits: 250, ratePerUnit: 4.15, label: '101 – 250 units' },
      { upToUnits: null, ratePerUnit: 5.2, label: 'Above 250 units' },
    ],
  },
  Rajasthan: {
    state: 'Rajasthan',
    discomNote: 'JVVNL / AVVNL / JDVVNL indicative tariff',
    fixedChargeInr: 120,
    freeUnitLimit: 100,
    freeUnitSchemeNote: 'First 100 units/month subsidized under Mukhyamantri Nishulk Bijli Yojana',
    slabs: [
      { upToUnits: 100, ratePerUnit: 0, label: '0 – 100 units (Free Subsidy Slab)' },
      { upToUnits: 150, ratePerUnit: 6.5, label: '101 – 150 units' },
      { upToUnits: 300, ratePerUnit: 7.35, label: '151 – 300 units' },
      { upToUnits: null, ratePerUnit: 7.95, label: 'Above 300 units' },
    ],
  },
  Haryana: {
    state: 'Haryana',
    discomNote: 'DHBVN / UHBVN indicative domestic tariff',
    fixedChargeInr: 115,
    freeUnitLimit: null,
    slabs: [
      { upToUnits: 150, ratePerUnit: 4.5, label: '0 – 150 units' },
      { upToUnits: 250, ratePerUnit: 5.25, label: '151 – 250 units' },
      { upToUnits: 500, ratePerUnit: 6.3, label: '251 – 500 units' },
      { upToUnits: null, ratePerUnit: 7.1, label: 'Above 500 units' },
    ],
  },
  'West Bengal': {
    state: 'West Bengal',
    discomNote: 'WBSEDCL / CESC indicative domestic tariff',
    fixedChargeInr: 95,
    freeUnitLimit: null,
    slabs: [
      { upToUnits: 100, ratePerUnit: 5.3, label: '0 – 100 units' },
      { upToUnits: 300, ratePerUnit: 6.95, label: '101 – 300 units' },
      { upToUnits: 500, ratePerUnit: 8.1, label: '301 – 500 units' },
      { upToUnits: null, ratePerUnit: 9.0, label: 'Above 500 units' },
    ],
  },
  Telangana: {
    state: 'Telangana',
    discomNote: 'TGSPDCL / TGNPDCL indicative domestic tariff',
    fixedChargeInr: 80,
    freeUnitLimit: 200,
    freeUnitSchemeNote: 'Gruha Jyothi scheme provides up to 200 free units for eligible households',
    slabs: [
      { upToUnits: 100, ratePerUnit: 3.4, label: '0 – 100 units' },
      { upToUnits: 200, ratePerUnit: 5.1, label: '101 – 200 units (Free limit for eligible)' },
      { upToUnits: 300, ratePerUnit: 7.7, label: '201 – 300 units' },
      { upToUnits: null, ratePerUnit: 9.5, label: 'Above 300 units' },
    ],
  },
  Kerala: {
    state: 'Kerala',
    discomNote: 'KSEB indicative monthly equivalent domestic tariff',
    fixedChargeInr: 90,
    freeUnitLimit: null,
    slabs: [
      { upToUnits: 100, ratePerUnit: 3.7, label: '0 – 100 units' },
      { upToUnits: 200, ratePerUnit: 5.7, label: '101 – 200 units' },
      { upToUnits: 300, ratePerUnit: 7.6, label: '201 – 300 units' },
      { upToUnits: null, ratePerUnit: 8.8, label: 'Above 300 units' },
    ],
  },
};

const DEFAULT_SCHEDULE: StateTariffSchedule = {
  state: 'National Indicative',
  discomNote: 'Typical Indian domestic progressive tariff benchmark',
  fixedChargeInr: 100,
  freeUnitLimit: null,
  slabs: [
    { upToUnits: 100, ratePerUnit: 4.5, label: '0 – 100 units' },
    { upToUnits: 300, ratePerUnit: 6.75, label: '101 – 300 units' },
    { upToUnits: 500, ratePerUnit: 8.2, label: '301 – 500 units' },
    { upToUnits: null, ratePerUnit: 9.2, label: 'Above 500 units' },
  ],
};

export function getScheduleForState(state: string): StateTariffSchedule {
  return STATE_TARIFF_SCHEDULES[state] ?? { ...DEFAULT_SCHEDULE, state: state || 'India' };
}

export function calculateSlabBreakdown(state: string, unitsKwh: number): SlabCalculationResult {
  const schedule = getScheduleForState(state);
  const units = Math.max(0, Number(unitsKwh) || 0);

  let remaining = units;
  let prevCap = 0;
  let energyChargeInr = 0;
  let marginalRateInr = schedule.slabs[0]?.ratePerUnit ?? 6.5;
  let nextThresholdUnits: number | null = null;
  const breakdown: SlabLineItem[] = [];

  for (const slab of schedule.slabs) {
    if (remaining <= 0) {
      if (nextThresholdUnits === null && slab.upToUnits !== null) {
        nextThresholdUnits = slab.upToUnits;
      }
      break;
    }

    const slabSpan = slab.upToUnits === null ? remaining : Math.max(0, slab.upToUnits - prevCap);
    const unitsInSlab = Math.min(remaining, slabSpan);
    const amountInr = Number((unitsInSlab * slab.ratePerUnit).toFixed(2));

    breakdown.push({
      label: slab.label,
      unitsInSlab: Number(unitsInSlab.toFixed(1)),
      ratePerUnit: slab.ratePerUnit,
      amountInr,
    });

    energyChargeInr += amountInr;
    marginalRateInr = slab.ratePerUnit;
    remaining -= unitsInSlab;

    if (slab.upToUnits !== null) {
      prevCap = slab.upToUnits;
      if (units <= slab.upToUnits) {
        nextThresholdUnits = slab.upToUnits;
        break;
      }
    }
  }

  const fixedChargeInr = units > 0 ? schedule.fixedChargeInr : 0;
  const estimatedTotalInr = Math.round(energyChargeInr + fixedChargeInr);
  const unitsToNextThreshold =
    nextThresholdUnits !== null ? Math.max(0, Math.round(nextThresholdUnits - units)) : null;

  let alertLevel: 'ok' | 'warning' | 'crossed' = 'ok';
  let alertMessage = `You are within the ${schedule.state} ${
    nextThresholdUnits ? `0–${nextThresholdUnits} kWh` : 'top'
  } slab (₹${marginalRateInr}/kWh marginal rate).`;

  if (schedule.freeUnitLimit !== null) {
    if (units > schedule.freeUnitLimit) {
      alertLevel = 'crossed';
      alertMessage = `Free-unit limit crossed (${units} > ${schedule.freeUnitLimit} kWh in ${schedule.state}). Extra units are billed at ₹${marginalRateInr}/kWh.`;
    } else if (schedule.freeUnitLimit - units <= 35) {
      alertLevel = 'warning';
      alertMessage = `Alert: Only ${Math.round(schedule.freeUnitLimit - units)} kWh left before crossing ${schedule.state}'s ${schedule.freeUnitLimit}-unit free/subsidized slab!`;
    } else {
      alertLevel = 'ok';
      alertMessage = `Safe inside ${schedule.state}'s ${schedule.freeUnitLimit}-unit subsidized slab (${Math.round(schedule.freeUnitLimit - units)} kWh buffer left).`;
    }
  } else if (unitsToNextThreshold !== null && unitsToNextThreshold <= 30 && units > 0) {
    alertLevel = 'warning';
    alertMessage = `Only ${unitsToNextThreshold} kWh away from the next tariff slab above ${nextThresholdUnits} kWh in ${schedule.state}.`;
  } else if (units > 300) {
    alertLevel = 'crossed';
    alertMessage = `Higher tariff slab active (₹${marginalRateInr}/kWh) for consumption above 300 units in ${schedule.state}.`;
  }

  return {
    state: schedule.state,
    discomNote: schedule.discomNote,
    unitsKwh: units,
    energyChargeInr: Math.round(energyChargeInr),
    fixedChargeInr,
    estimatedTotalInr,
    marginalRateInr,
    freeUnitLimit: schedule.freeUnitLimit,
    freeUnitSchemeNote: schedule.freeUnitSchemeNote,
    nextThresholdUnits,
    unitsToNextThreshold,
    alertLevel,
    alertMessage,
    breakdown,
  };
}

/**
 * PM Surya Ghar: Muft Bijli Yojana Central Subsidy Formula (Residential):
 * - ₹30,000 per kW up to 2 kW
 * - ₹18,000 for additional capacity up to 3 kW
 * - Total central subsidy capped at ₹78,000 for 3 kW and above
 */
export function calculatePmSuryaGharSubsidyInr(systemKw: number): number {
  const kw = Math.max(0, Number(systemKw) || 0);
  if (kw <= 0) return 0;
  if (kw <= 2) {
    return Math.round(kw * 30000);
  }
  if (kw <= 3) {
    return Math.round(60000 + (kw - 2) * 18000);
  }
  return 78000;
}
