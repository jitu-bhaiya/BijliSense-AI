import { calculatePmSuryaGharSubsidyInr, calculateSlabBreakdown } from './tariffSlabs.ts';

export type SolarConnectionType = 'residential' | 'commercial' | 'rwa_group_housing';
export type ExistingSolarStatus = 'none' | 'existing_grid_tied' | 'existing_off_grid';

export interface SolarSubsidyInput {
  state: string;
  city: string;
  monthlyBillInr: number;
  monthlyKwh: number;
  rooftopAreaSqft: number;
  existingSolarStatus: ExistingSolarStatus;
  connectionType: SolarConnectionType;
}

export interface SolarYearlyComparisonPoint {
  year: string;
  yearHi: string;
  yearNum: number;
  cumulativeWithoutSolarInr: number;
  cumulativeWithSolarInr: number;
  annualSavingInr: number;
}

export interface SolarCostBreakdownItem {
  label: string;
  labelHi: string;
  amountInr: number;
  fill: string;
}

export interface SolarSubsidyResult {
  inputs: SolarSubsidyInput;
  recommendedKw: number;
  areaCappedKw: number;
  wasAreaLimited: boolean;
  estimatedPanelsCount: number;
  requiredAreaSqft: number;
  grossCostMinInr: number;
  grossCostMaxInr: number;
  grossCostMidInr: number;
  centralSubsidyInr: number;
  stateSubsidyInr: number;
  totalSubsidyInr: number;
  netCostMinInr: number;
  netCostMaxInr: number;
  netCostMidInr: number;
  subsidyEligibilityStatus: 'eligible' | 'conditional' | 'ineligible';
  subsidyEligibilityHeadline: string;
  subsidyEligibilityHeadlineHi: string;
  subsidyEligibilityReason: string;
  subsidyEligibilityReasonHi: string;
  stateSubsidyNote: string;
  stateSubsidyNoteHi: string;
  monthlyGenerationKwh: number;
  annualGenerationKwh: number;
  beforeMonthlyBillInr: number;
  afterMonthlyBillMinInr: number;
  afterMonthlyBillMaxInr: number;
  monthlySavingMinInr: number;
  monthlySavingMaxInr: number;
  annualSavingMinInr: number;
  annualSavingMaxInr: number;
  grossPaybackYearsMin: number;
  grossPaybackYearsMax: number;
  netPaybackYearsMin: number;
  netPaybackYearsMax: number;
  co2OffsetKgYear: number;
  treesEquivalent: number;
  costBreakdownChart: SolarCostBreakdownItem[];
  yearlyComparison: SolarYearlyComparisonPoint[];
  assumptions: {
    dailyYieldPerKw: number;
    effectiveTariffInr: number;
    areaPerKwSqft: number;
    costPerKwRange: string;
    costPerKwRangeHi: string;
    annualTariffEscalationPercent: number;
    panelDegradationPercent: number;
  };
  officialPortalUrl: string;
  disclaimer: string;
  disclaimerHi: string;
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
  Bihar: 4.0,
  Odisha: 4.1,
  Chhattisgarh: 4.3,
  Jharkhand: 4.1,
  Goa: 4.3,
  Kerala: 3.9,
  'West Bengal': 3.8,
  Assam: 3.6,
  Uttarakhand: 4.1,
  'Himachal Pradesh': 4.1,
  'Jammu & Kashmir': 4.0,
  Chandigarh: 4.1,
};

/**
 * Deterministic backend calculation engine for rooftop solar sizing,
 * subsidy eligibility, cost breakdown, savings, payback, and 10-year comparison.
 * Strictly separates residential/RWA subsidy rules from commercial connections (₹0 residential subsidy).
 */
export function calculateDetailedSolarSubsidy(input: SolarSubsidyInput): SolarSubsidyResult {
  const dailyYield = STATE_YIELD_BENCHMARKS[input.state] ?? 4.1;
  const monthlyKwhPerKw = dailyYield * 30;
  const areaPerKwSqft = 100;

  const monthlyKwh = Math.max(10, Number(input.monthlyKwh));
  const monthlyBillInr = Math.max(50, Number(input.monthlyBillInr));
  const rooftopAreaSqft = Math.max(50, Number(input.rooftopAreaSqft));

  const effectiveTariffInr = monthlyBillInr / monthlyKwh;

  // Target offsetting ~90% of monthly consumption
  const demandKw = (monthlyKwh * 0.9) / monthlyKwhPerKw;
  const areaCappedKw = Math.max(0.5, Number((rooftopAreaSqft / areaPerKwSqft).toFixed(1)));
  const wasAreaLimited = demandKw > areaCappedKw;

  const maxAllowedKw = input.connectionType === 'commercial' ? 50 : input.connectionType === 'rwa_group_housing' ? 50 : 15;
  const rawKw = Math.min(demandKw, areaCappedKw, maxAllowedKw);
  const recommendedKw = Math.max(1, Math.round(rawKw * 2) / 2);

  // Typical 540–550 Wp panels => ~2 panels per kW
  const estimatedPanelsCount = Math.max(2, Math.ceil((recommendedKw * 1000) / 540));
  const requiredAreaSqft = Math.round(recommendedKw * areaPerKwSqft);

  // Gross cost benchmark per kW (commercial scales slightly lower per kW above 10 kW)
  const costMinPerKw = input.connectionType === 'commercial' && recommendedKw >= 10 ? 48000 : 55000;
  const costMaxPerKw = input.connectionType === 'commercial' && recommendedKw >= 10 ? 60000 : 70000;

  const grossCostMinInr = Math.round(recommendedKw * costMinPerKw);
  const grossCostMaxInr = Math.round(recommendedKw * costMaxPerKw);
  const grossCostMidInr = Math.round((grossCostMinInr + grossCostMaxInr) / 2);

  // Strict government subsidy eligibility rules — never apply residential subsidy to commercial connections
  let centralSubsidyInr = 0;
  let stateSubsidyInr = 0;
  let subsidyEligibilityStatus: 'eligible' | 'conditional' | 'ineligible' = 'ineligible';
  let subsidyEligibilityHeadline = '';
  let subsidyEligibilityHeadlineHi = '';
  let subsidyEligibilityReason = '';
  let subsidyEligibilityReasonHi = '';
  let stateSubsidyNote =
    'No separate automatic state cash top-up assumed for this state. Verify any active state utility incentive on your state nodal agency portal.';
  let stateSubsidyNoteHi =
    'इस राज्य के लिए अलग स्वचालित राज्य नकद सब्सिडी नहीं जोड़ी गई है। किसी सक्रिय राज्य प्रोत्साहन के लिए अपने राज्य नोडल एजेंसी पोर्टल पर जांच करें।';

  if (input.connectionType === 'commercial') {
    centralSubsidyInr = 0;
    stateSubsidyInr = 0;
    subsidyEligibilityStatus = 'ineligible';
    subsidyEligibilityHeadline = 'Not Eligible for PM Surya Ghar Residential Subsidy (₹0 Applied)';
    subsidyEligibilityHeadlineHi = 'पीएम सूर्य घर आवासीय सब्सिडी के लिए पात्र नहीं (₹0 लागू)';
    subsidyEligibilityReason =
      'Commercial electricity connections do NOT qualify for PM Surya Ghar residential central subsidies or domestic state bill subsidies. Commercial establishments typically evaluate net-metering savings and business tax depreciation (consult your CA & local DISCOM).';
    subsidyEligibilityReasonHi =
      'व्यावसायिक (कमर्शियल) बिजली कनेक्शन पीएम सूर्य घर आवासीय केंद्रीय सब्सिडी या घरेलू राज्य सब्सिडी के पात्र नहीं होते। व्यावसायिक उपभोक्ता नेट-मीटरिंग बचत और कर लाभ का मूल्यांकन कर सकते हैं।';
    stateSubsidyNote = 'Residential state rooftop subsidies do not apply to commercial connections.';
    stateSubsidyNoteHi = 'घरेलू राज्य रूफटॉप सब्सिडी व्यावसायिक कनेक्शनों पर लागू नहीं होती।';
  } else if (input.existingSolarStatus === 'existing_grid_tied') {
    centralSubsidyInr = 0;
    stateSubsidyInr = 0;
    subsidyEligibilityStatus = 'conditional';
    subsidyEligibilityHeadline = 'Existing Grid-Tied Solar Detected — ₹0 New Subsidy Assumed';
    subsidyEligibilityHeadlineHi = 'पहले से ग्रिड-कनेक्टेड सोलर मौजूद — ₹0 नई सब्सिडी मानी गई';
    subsidyEligibilityReason =
      'PM Surya Ghar central subsidy is generally restricted to residential households that have NOT previously availed central rooftop solar subsidy. Because you already have a grid-tied system, ₹0 subsidy is conservatively applied here; check pmsuryaghar.gov.in if you never claimed prior subsidy.';
    subsidyEligibilityReasonHi =
      'पीएम सूर्य घर केंद्रीय सब्सिडी सामान्यतः उन्हीं घरों के लिए है जिन्होंने पहले केंद्रीय रूफटॉप सोलर सब्सिडी नहीं ली है। पहले से ग्रिड-कनेक्टेड सिस्टम होने के कारण यहाँ सावधानीवश ₹0 सब्सिडी मानी गई है; यदि पहले सब्सिडी नहीं ली है तो आधिकारिक पोर्टल पर जांचें।';
    stateSubsidyNote = 'State top-up subsidy is not assumed for existing grid-tied installations.';
    stateSubsidyNoteHi = 'मौजूदा ग्रिड-कनेक्टेड प्लांट के लिए राज्य अतिरिक्त सब्सिडी नहीं जोड़ी गई है।';
  } else if (input.connectionType === 'rwa_group_housing') {
    // RWA common facility subsidy under PM Surya Ghar: ₹18,000/kW (capped at 500 kW overall / 10 kW per house)
    centralSubsidyInr = Math.round(recommendedKw * 18000);
    stateSubsidyInr = 0;
    subsidyEligibilityStatus = 'conditional';
    subsidyEligibilityHeadline = `Conditional RWA / Group Housing Subsidy Benchmark (₹${centralSubsidyInr.toLocaleString('en-IN')})`;
    subsidyEligibilityHeadlineHi = `सशर्त आरडब्ल्यूए / ग्रुप हाउसिंग सब्सिडी अनुमान (₹${centralSubsidyInr.toLocaleString('en-IN')})`;
    subsidyEligibilityReason =
      'Resident Welfare Associations (RWAs) / Group Housing Societies may receive ₹18,000/kW under PM Surya Ghar for common facilities (including EV charging), subject to society registration, 10 kW per-house / 500 kW aggregate ceilings, and DISCOM approval.';
    subsidyEligibilityReasonHi =
      'आरडब्ल्यूए और ग्रुप हाउसिंग सोसाइटी को सामान्य सुविधाओं (ईवी चार्जिंग सहित) के लिए पीएम सूर्य घर के तहत ₹18,000 प्रति किलोवाट तक सब्सिडी मिल सकती है, जो सोसाइटी पंजीकरण, निर्धारित सीमा और बिजली विभाग की स्वीकृति के अधीन है।';
    stateSubsidyNote = 'Verify any state-specific RWA incentives directly with your State Nodal Agency.';
    stateSubsidyNoteHi = 'राज्य-विशेष आरडब्ल्यूए प्रोत्साहन के लिए अपनी राज्य नोडल एजेंसी से पुष्टि करें।';
  } else {
    // Residential household
    centralSubsidyInr = calculatePmSuryaGharSubsidyInr(recommendedKw);

    if (input.existingSolarStatus === 'existing_off_grid') {
      subsidyEligibilityStatus = 'conditional';
      subsidyEligibilityHeadline = `Potentially Eligible for Central Subsidy (Up to ₹${centralSubsidyInr.toLocaleString('en-IN')})`;
      subsidyEligibilityHeadlineHi = `केंद्रीय सब्सिडी के लिए संभावित पात्र (अधिकतम ₹${centralSubsidyInr.toLocaleString('en-IN')})`;
      subsidyEligibilityReason =
        'You indicated an existing off-grid solar setup. PM Surya Ghar central subsidy (₹30,000 for 1 kW, ₹60,000 for 2 kW, ₹78,000 for ≥3 kW) applies only to NEW grid-connected DCR rooftop solar installations where no central subsidy was previously availed.';
      subsidyEligibilityReasonHi =
        'आपने मौजूदा ऑफ-ग्रिड सोलर चुना है। पीएम सूर्य घर केंद्रीय सब्सिडी (1 किलोवाट पर ₹30,000, 2 किलोवाट पर ₹60,000 और 3 किलोवाट या अधिक पर ₹78,000) केवल नए ग्रिड-कनेक्टेड सोलर प्लांट पर लागू होती है, बशर्ते पहले कोई केंद्रीय सब्सिडी न ली गई हो।';
    } else {
      subsidyEligibilityStatus = 'eligible';
      subsidyEligibilityHeadline = `Indicatively Eligible for PM Surya Ghar Central Subsidy (₹${centralSubsidyInr.toLocaleString('en-IN')})`;
      subsidyEligibilityHeadlineHi = `पीएम सूर्य घर केंद्रीय सब्सिडी के लिए सांकेतिक रूप से पात्र (₹${centralSubsidyInr.toLocaleString('en-IN')})`;
      subsidyEligibilityReason =
        'Matches primary PM Surya Ghar residential criteria (₹30,000/kW up to 2 kW + ₹18,000 for 3rd kW, capped at ₹78,000). Final DBT subsidy disbursement requires portal registration, empanelled vendor, DCR panels, and DISCOM net-meter commissioning.';
      subsidyEligibilityReasonHi =
        'पीएम सूर्य घर की प्राथमिक घरेलू शर्तें पूरी होती हैं (2 किलोवाट तक ₹30,000/किलोवाट + तीसरे किलोवाट पर ₹18,000, अधिकतम ₹78,000)। अंतिम सब्सिडी के लिए पोर्टल पंजीकरण, अधिकृत वेंडर और नेट-मीटर कमीशनिंग आवश्यक है।';
    }

    // Verified state top-up benchmark (Uttar Pradesh UPNEDA residential top-up)
    if (input.state === 'Uttar Pradesh' && input.existingSolarStatus === 'none') {
      stateSubsidyInr = Math.min(30000, Math.round(recommendedKw * 15000));
      stateSubsidyNote = `Indicative UP State (UPNEDA) residential top-up of ₹${stateSubsidyInr.toLocaleString('en-IN')} (₹15,000/kW capped at ₹30,000) included — subject to UPNEDA portal approval and state fund availability.`;
      stateSubsidyNoteHi = `उत्तर प्रदेश राज्य (यूपीनेडा) की ₹${stateSubsidyInr.toLocaleString('en-IN')} की सांकेतिक अतिरिक्त सब्सिडी (₹15,000/किलोवाट, अधिकतम ₹30,000) शामिल की गई है — यह यूपीनेडा पोर्टल स्वीकृति और बजट उपलब्धता के अधीन है।`;
    }
  }

  const totalSubsidyInr = centralSubsidyInr + stateSubsidyInr;
  const netCostMinInr = Math.max(15000, grossCostMinInr - totalSubsidyInr);
  const netCostMaxInr = Math.max(20000, grossCostMaxInr - totalSubsidyInr);
  const netCostMidInr = Math.round((netCostMinInr + netCostMaxInr) / 2);

  // Generation & bill offset math
  const monthlyGenerationKwh = Math.round(recommendedKw * monthlyKwhPerKw);
  const annualGenerationKwh = monthlyGenerationKwh * 12;
  const offsetKwh = Math.min(monthlyKwh, monthlyGenerationKwh);

  let estimatedMonthlySavingBase = offsetKwh * effectiveTariffInr;
  if (input.connectionType === 'residential') {
    const preSolarSlab = calculateSlabBreakdown(input.state, monthlyKwh);
    const postSolarSlab = calculateSlabBreakdown(input.state, Math.max(0, monthlyKwh - offsetKwh));
    const slabOffsetSavings = Math.max(0, preSolarSlab.energyChargeInr - postSolarSlab.energyChargeInr);
    // Keep conservative bound between user's real effective tariff and state slab offset, never exceeding 92% of current bill (fixed charges remain)
    estimatedMonthlySavingBase = Math.min(
      monthlyBillInr * 0.92,
      Math.max(slabOffsetSavings, offsetKwh * effectiveTariffInr * 0.95)
    );
  } else {
    // Commercial / RWA: use user's actual effective tariff capped at 88% of monthly bill (demand/fixed charges remain)
    estimatedMonthlySavingBase = Math.min(monthlyBillInr * 0.88, offsetKwh * effectiveTariffInr);
  }

  const monthlySavingMinInr = Math.max(100, Math.round(estimatedMonthlySavingBase * 0.88));
  const monthlySavingMaxInr = Math.max(monthlySavingMinInr + 100, Math.round(estimatedMonthlySavingBase * 1.02));
  const annualSavingMinInr = monthlySavingMinInr * 12;
  const annualSavingMaxInr = monthlySavingMaxInr * 12;

  const afterMonthlyBillMinInr = Math.max(0, Math.round(monthlyBillInr - monthlySavingMaxInr));
  const afterMonthlyBillMaxInr = Math.max(afterMonthlyBillMinInr, Math.round(monthlyBillInr - monthlySavingMinInr));

  const grossPaybackYearsMin = Number((grossCostMinInr / Math.max(1200, annualSavingMaxInr)).toFixed(1));
  const grossPaybackYearsMax = Number((grossCostMaxInr / Math.max(1200, annualSavingMinInr)).toFixed(1));
  const netPaybackYearsMin = Number((netCostMinInr / Math.max(1200, annualSavingMaxInr)).toFixed(1));
  const netPaybackYearsMax = Number((netCostMaxInr / Math.max(1200, annualSavingMinInr)).toFixed(1));

  // CEA India grid emission factor (~0.82 kg CO2 per kWh)
  const co2OffsetKgYear = Math.round(annualGenerationKwh * 0.82);
  const treesEquivalent = Math.max(1, Math.round(co2OffsetKgYear / 22));

  // Cost Breakdown Chart series
  const costBreakdownChart: SolarCostBreakdownItem[] = [
    { label: 'Gross Cost (Est.)', labelHi: 'अनुमानित कुल लागत', amountInr: grossCostMidInr, fill: '#64748b' },
    { label: 'Central Subsidy', labelHi: 'केंद्रीय सब्सिडी', amountInr: centralSubsidyInr, fill: '#10b981' },
    ...(stateSubsidyInr > 0
      ? [{ label: 'State Subsidy', labelHi: 'राज्य सब्सिडी', amountInr: stateSubsidyInr, fill: '#06b6d4' }]
      : []),
    { label: 'Net Cost After Subsidy', labelHi: 'सब्सिडी के बाद लागत', amountInr: netCostMidInr, fill: '#0f766e' },
  ];

  // 10-Year Cumulative Electricity Cost Comparison (Without Solar vs With Solar)
  const annualTariffEscalationPercent = 4;
  const panelDegradationPercent = 0.6;
  const baseAnnualBill = monthlyBillInr * 12;
  const baseAnnualSavingMid = Math.round((annualSavingMinInr + annualSavingMaxInr) / 2);

  let cumulativeWithout = 0;
  let cumulativeWith = netCostMidInr; // upfront net capital cost at Year 0
  const yearlyComparison: SolarYearlyComparisonPoint[] = [];

  for (let yr = 1; yr <= 10; yr++) {
    const tariffFactor = Math.pow(1 + annualTariffEscalationPercent / 100, yr - 1);
    const generationFactor = Math.pow(1 - panelDegradationPercent / 100, yr - 1);
    const yearBillWithout = Math.round(baseAnnualBill * tariffFactor);
    const yearSaving = Math.min(Math.round(yearBillWithout * 0.92), Math.round(baseAnnualSavingMid * tariffFactor * generationFactor));
    const yearBillWith = Math.max(0, yearBillWithout - yearSaving);

    cumulativeWithout += yearBillWithout;
    cumulativeWith += yearBillWith;

    yearlyComparison.push({
      year: `Yr ${yr}`,
      yearHi: `वर्ष ${yr}`,
      yearNum: yr,
      cumulativeWithoutSolarInr: cumulativeWithout,
      cumulativeWithSolarInr: cumulativeWith,
      annualSavingInr: yearSaving,
    });
  }

  return {
    inputs: {
      ...input,
      monthlyBillInr,
      monthlyKwh,
      rooftopAreaSqft,
    },
    recommendedKw,
    areaCappedKw,
    wasAreaLimited,
    estimatedPanelsCount,
    requiredAreaSqft,
    grossCostMinInr,
    grossCostMaxInr,
    grossCostMidInr,
    centralSubsidyInr,
    stateSubsidyInr,
    totalSubsidyInr,
    netCostMinInr,
    netCostMaxInr,
    netCostMidInr,
    subsidyEligibilityStatus,
    subsidyEligibilityHeadline,
    subsidyEligibilityHeadlineHi,
    subsidyEligibilityReason,
    subsidyEligibilityReasonHi,
    stateSubsidyNote,
    stateSubsidyNoteHi,
    monthlyGenerationKwh,
    annualGenerationKwh,
    beforeMonthlyBillInr: Math.round(monthlyBillInr),
    afterMonthlyBillMinInr,
    afterMonthlyBillMaxInr,
    monthlySavingMinInr,
    monthlySavingMaxInr,
    annualSavingMinInr,
    annualSavingMaxInr,
    grossPaybackYearsMin,
    grossPaybackYearsMax,
    netPaybackYearsMin,
    netPaybackYearsMax,
    co2OffsetKgYear,
    treesEquivalent,
    costBreakdownChart,
    yearlyComparison,
    assumptions: {
      dailyYieldPerKw: dailyYield,
      effectiveTariffInr: Number(effectiveTariffInr.toFixed(2)),
      areaPerKwSqft,
      costPerKwRange: `₹${costMinPerKw.toLocaleString('en-IN')} – ₹${costMaxPerKw.toLocaleString('en-IN')} / kW`,
      costPerKwRangeHi: `₹${costMinPerKw.toLocaleString('en-IN')} – ₹${costMaxPerKw.toLocaleString('en-IN')} / किलोवाट`,
      annualTariffEscalationPercent,
      panelDegradationPercent,
    },
    officialPortalUrl: 'https://pmsuryaghar.gov.in/',
    disclaimer:
      'All capacity, cost, subsidy, savings, and payback figures are indicative estimates only. Final subsidy eligibility, installation pricing, net-metering approval, and actual electricity savings depend on official government/DISCOM approvals, site shading survey, local tariff orders, empanelled vendor quotations, and your real electricity consumption.',
    disclaimerHi:
      'क्षमता, लागत, सब्सिडी, बचत और पेबैक के सभी आंकड़े केवल सांकेतिक अनुमान हैं। अंतिम सब्सिडी पात्रता, इंस्टॉलेशन कीमत, नेट-मीटरिंग स्वीकृति और वास्तविक बिजली बचत आधिकारिक सरकारी व बिजली विभाग की मंजूरी, छत के सर्वेक्षण, स्थानीय टैरिफ दरों, अधिकृत वेंडर के कोटेशन और आपकी वास्तविक खपत पर निर्भर करती है।',
  };
}
