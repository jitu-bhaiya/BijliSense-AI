import { calculatePmSuryaGharSubsidyInr, calculateSlabBreakdown } from './tariffSlabs.ts';

export interface SolarCalcInput {
  state: string;
  city: string;
  monthlyKwh: number;
  monthlyBillInr: number;
  rooftopAreaSqft?: number | null;
  roofType?: string | null;
  includePmSuryaGhar?: boolean;
  stateSubsidyInr?: number;
}

export interface SolarMetrics {
  recommendedKw: number;
  costMinInr: number;
  costMaxInr: number;
  centralSubsidyInr: number;
  stateSubsidyInr: number;
  netCostMinInr: number;
  netCostMaxInr: number;
  monthlyGenerationKwh: number;
  monthlySavingMinInr: number;
  monthlySavingMaxInr: number;
  paybackYearsMin: number;
  paybackYearsMax: number;
  netPaybackYearsMin: number;
  netPaybackYearsMax: number;
  co2OffsetKgYear: number;
  treesEquivalent: number;
  assumptions: {
    avgDailyYieldPerKw: number;
    effectiveGridRateInr: number;
    marginalSlabRateInr: number;
    areaPerKwSqft: number;
    costRangePerKwInr: string;
    roofTypeNote: string;
    subsidyNote: string;
    disclaimer: string;
  };
}

// Indicative regional solar yield benchmarks (kWh generated per kW per day)
const STATE_YIELD_BENCHMARKS: Record<string, number> = {
  Rajasthan: 4.8,
  Gujarat: 4.7,
  Maharashtra: 4.4,
  Karnataka: 4.2,
  'Tamil Nadu': 4.4,
  Telangana: 4.4,
  'Andhra Pradesh': 4.4,
  'Madhya Pradesh': 4.5,
  Delhi: 4.1,
  Haryana: 4.2,
  Punjab: 4.1,
  'Uttar Pradesh': 4.1,
  Kerala: 3.9,
  'West Bengal': 3.8,
};

export function calculateIndicativeSolarMetrics(input: SolarCalcInput): SolarMetrics {
  const dailyYield = STATE_YIELD_BENCHMARKS[input.state] ?? 4.1;
  const monthlyKwhPerKw = dailyYield * 30;
  const effectiveRate = input.monthlyKwh > 0 ? input.monthlyBillInr / input.monthlyKwh : 7.5;

  // Target covering ~85-95% of monthly consumption
  let rawKw = (input.monthlyKwh * 0.9) / monthlyKwhPerKw;

  // Cap by rooftop area if provided (~100 sq ft per kW for residential mounting)
  const areaPerKwSqft = 100;
  if (input.rooftopAreaSqft && input.rooftopAreaSqft > 0) {
    const maxAreaKw = input.rooftopAreaSqft / areaPerKwSqft;
    rawKw = Math.min(rawKw, maxAreaKw);
  }

  // Round to nearest 0.5 kW, minimum 1.0 kW, maximum 15.0 kW for household sizing
  const recommendedKw = Math.max(1, Math.min(15, Math.round(rawKw * 2) / 2));

  // Indicative residential benchmark range: ₹55,000 - ₹70,000 per kW (before incentives)
  const costMinInr = Math.round(recommendedKw * 55000);
  const costMaxInr = Math.round(recommendedKw * 70000);

  const includeCentral = input.includePmSuryaGhar !== false;
  const centralSubsidyInr = includeCentral ? calculatePmSuryaGharSubsidyInr(recommendedKw) : 0;
  const stateSubsidyInr = Math.max(0, Math.min(60000, Math.round(input.stateSubsidyInr || 0)));
  const totalSubsidy = centralSubsidyInr + stateSubsidyInr;

  const netCostMinInr = Math.max(15000, costMinInr - totalSubsidy);
  const netCostMaxInr = Math.max(20000, costMaxInr - totalSubsidy);

  const roofFactor =
    input.roofType && input.roofType.toLowerCase().includes('shade')
      ? 0.88
      : input.roofType && input.roofType.toLowerCase().includes('sloped')
        ? 0.95
        : 1.0;

  const monthlyGenerationKwh = Math.round(recommendedKw * monthlyKwhPerKw * roofFactor);
  const offsetKwh = Math.min(input.monthlyKwh, monthlyGenerationKwh);

  // Rooftop solar offsets top progressive tariff slabs first rather than only the flat bill average.
  const preSolarSlab = calculateSlabBreakdown(input.state, input.monthlyKwh);
  const netImportUnits = Math.max(0, input.monthlyKwh - offsetKwh);
  const postSolarSlab = calculateSlabBreakdown(input.state, netImportUnits);
  const slabOffsetSavings = Math.max(0, preSolarSlab.energyChargeInr - postSolarSlab.energyChargeInr);
  const flatAvgSavings = offsetKwh * effectiveRate;
  const estimatedMonthlyValue = Math.max(slabOffsetSavings, flatAvgSavings);

  const monthlySavingMinInr = Math.round(estimatedMonthlyValue * 0.85);
  const monthlySavingMaxInr = Math.round(estimatedMonthlyValue * 1.05);

  const annualSavingMax = Math.max(1200, monthlySavingMaxInr * 12);
  const annualSavingMin = Math.max(1200, monthlySavingMinInr * 12);

  const paybackYearsMin = Number((costMinInr / annualSavingMax).toFixed(1));
  const paybackYearsMax = Number((costMaxInr / annualSavingMin).toFixed(1));
  const netPaybackYearsMin = Number((netCostMinInr / annualSavingMax).toFixed(1));
  const netPaybackYearsMax = Number((netCostMaxInr / annualSavingMin).toFixed(1));

  // CEA India grid emission factor benchmark (~0.82 kg CO2 per kWh)
  const co2OffsetKgYear = Math.round(monthlyGenerationKwh * 12 * 0.82);
  const treesEquivalent = Math.max(1, Math.round(co2OffsetKgYear / 22));

  return {
    recommendedKw,
    costMinInr,
    costMaxInr,
    centralSubsidyInr,
    stateSubsidyInr,
    netCostMinInr,
    netCostMaxInr,
    monthlyGenerationKwh,
    monthlySavingMinInr,
    monthlySavingMaxInr,
    paybackYearsMin,
    paybackYearsMax,
    netPaybackYearsMin,
    netPaybackYearsMax,
    co2OffsetKgYear,
    treesEquivalent,
    assumptions: {
      avgDailyYieldPerKw: dailyYield,
      effectiveGridRateInr: Number(effectiveRate.toFixed(2)),
      marginalSlabRateInr: preSolarSlab.marginalRateInr,
      areaPerKwSqft,
      costRangePerKwInr: '₹55,000 – ₹70,000 per kW (indicative gross residential installation range)',
      roofTypeNote: input.roofType
        ? `Adjusted for ${input.roofType} (${Math.round(roofFactor * 100)}% orientation/shading factor)`
        : 'Standard unshaded flat RCC terrace assumed (100% factor)',
      subsidyNote: includeCentral
        ? `PM Surya Ghar indicative subsidy applied: ₹${centralSubsidyInr.toLocaleString('en-IN')} central${stateSubsidyInr > 0 ? ` + ₹${stateSubsidyInr.toLocaleString('en-IN')} state` : ''} (verify eligibility & vendor registration at pmsuryaghar.gov.in)`
        : 'Subsidy calculation turned off (unsubsidized estimate shown)',
      disclaimer:
        'Indicative estimate using top-slab net-metering offset math. Final subsidy disbursement and net-metering approval are subject to pmsuryaghar.gov.in & local DISCOM inspection.',
    },
  };
}
