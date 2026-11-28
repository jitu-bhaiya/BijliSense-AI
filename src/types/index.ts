export interface UserProfile {
  state: string;
  city: string;
  electricityProvider: string;
  familyMembers: number;
  homeType: string;
  rooftopAreaSqft: number | null;
  roofType: string;
  updatedAt?: string;
}

export interface User {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  role: 'user' | 'admin';
  preferredLanguage: 'en' | 'hi';
  isDemo: boolean;
  createdAt?: string;
  profile: UserProfile | null;
}

export interface OtpRequestResponse {
  challengeId: string;
  channel: 'phone' | 'email';
  maskedTarget: string;
  expiresInSeconds: number;
  deliveryMode: 'preview' | 'sms' | 'email';
  previewOtp?: string;
  isNewUser?: boolean;
  message: string;
}

export interface HighConsumptionArea {
  area: string;
  estimatedSharePercent: number;
  reason: string;
}

export interface ApplianceItem {
  name: string;
  quantity: number;
  dailyHours: number;
  wattage: number;
  starRating: number;
  estimatedMonthlyKwh?: number;
}

export interface DashboardOverview {
  hasRealData: boolean;
  containsDemoData: boolean;
  totalBillsCount: number;
  latestBill: {
    id: string;
    billingMonth: string;
    unitsKwh: number;
    billAmountInr: number;
    avgDailyKwh: number;
    effectiveRateInr: number;
    state: string;
    provider: string | null;
    dueDate?: string | null;
    meterNumber?: string | null;
    isDemoSample: boolean;
  } | null;
  previousBill: {
    billingMonth: string;
    unitsKwh: number;
    billAmountInr: number;
  } | null;
  monthOverMonthKwhChangePct: number | null;
  monthOverMonthBillChangePct: number | null;
  estimatedMonthlySavingsInr: number;
  estimatedMonthlySavingsKwh: number;
  efficiencyLabel: string;
  latestSummary: string | null;
  highConsumptionAreas: HighConsumptionArea[];
  appliances: Array<{
    name: string;
    quantity: number;
    daily_hours: number;
    wattage: number;
    star_rating: number;
    estimated_monthly_kwh: number;
  }>;
  solarOpportunity: {
    recommendedKw: number;
    monthlyGenerationKwh: number;
    monthlySavingMinInr: number;
    monthlySavingMaxInr: number;
    paybackYearsMin: number;
    paybackYearsMax: number;
    isDemoSample: boolean;
  } | null;
}

export interface ConsumptionPoint {
  month: string;
  unitsKwh: number;
  billAmountInr: number;
  avgDailyKwh: number;
  effectiveRateInr: number;
  isDemoSample: boolean;
}

export interface BillComparison {
  hasPreviousBill: boolean;
  previousBillMonth: string | null;
  previousUnitsKwh: number | null;
  previousBillAmountInr: number | null;
  previousEffectiveRateInr: number | null;
  unitsDeltaKwh: number | null;
  billDeltaInr: number | null;
  unitsDeltaPct: number | null;
  billDeltaPct: number | null;
  typicalIndianHomeKwh: number;
  vsTypicalHomePct: number;
}

export interface BillAnalysis {
  id: string;
  billId: string | null;
  billingMonth: string;
  billingDays?: number;
  unitsKwh: number;
  billAmountInr: number;
  state: string;
  provider: string;
  familyMembers: number;
  dueDate?: string | null;
  meterNumber?: string | null;
  avgDailyKwh: number;
  effectiveRateInr: number;
  efficiencyLabel: string;
  highConsumptionAreas: HighConsumptionArea[];
  plainSummary: string;
  savingSuggestions: string[];
  slabBreakdown?: SlabCalculationResult;
  comparison?: BillComparison;
  explanationLanguage?: 'en' | 'hi';
  appliances?: Array<{
    name: string;
    quantity: number;
    daily_hours?: number;
    dailyHours?: number;
    wattage: number;
    star_rating?: number;
    starRating?: number;
    estimated_monthly_kwh?: number;
    estimatedMonthlyKwh?: number;
  }>;
  isDemoSample: boolean;
  createdAt: string;
}

export interface EnergyRecommendation {
  id: string;
  analysisId: string | null;
  title: string;
  category: string;
  explanation: string;
  estimatedKwhSaving: number;
  estimatedInrSaving: number;
  implementationSteps: string[];
  assumptions: string;
  status: 'active' | 'implemented' | 'dismissed';
  isDemoSample: boolean;
  createdAt: string;
}

export interface SolarEstimate {
  id: string;
  state: string;
  city: string;
  monthlyKwh: number;
  monthlyBillInr: number;
  rooftopAreaSqft: number | null;
  roofType: string | null;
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
    marginalSlabRateInr?: number;
    areaPerKwSqft: number;
    costRangePerKwInr: string;
    roofTypeNote: string;
    subsidyNote?: string;
    disclaimer: string;
  };
  aiGuidance: string;
  isDemoSample: boolean;
  createdAt: string;
}

export type AssistantLanguage = 'en' | 'hi' | 'ta' | 'mr' | 'kn' | 'bn';

export type AssistantModelTier =
  | 'gemini-4-hydrogen'
  | 'gemini-4-carbon'
  | 'gemini-4-neon'
  | 'gemini-3.1-flash-lite';

export interface ChatCitation {
  title: string;
  uri: string;
  source?: 'web' | 'maps';
}

export interface ChatConversation {
  id: string;
  title: string;
  language: AssistantLanguage;
  created_at: string;
  updated_at: string;
  message_count?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language: AssistantLanguage;
  citations?: ChatCitation[];
  modelUsed?: string;
  createdAt: string;
}

export interface UserReport {
  id: string;
  title: string;
  reportType: string;
  summary: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface AdminAccessStatus {
  configuredViaEnv: boolean;
  claimedInDb: boolean;
  isAdmin: boolean;
}

export interface AdminUnlockResponse {
  token: string;
  role: 'admin';
  message: string;
}

export interface AdminOverview {
  metrics: {
    totalHouseholds: number;
    registeredHouseholds: number;
    adminCount: number;
    totalBillsAnalyzed: number;
    totalKwhTracked: number;
    totalBillVolumeInr: number;
    avgBillUnitsKwh: number;
    totalSolarEstimates: number;
    totalSolarKwEvaluated: number;
    totalAiConversations: number;
    totalPaymentOrders?: number;
    totalPaidVolumeInr?: number;
    totalMeterReadings?: number;
    totalFetchedBills?: number;
    totalBillScans?: number;
    totalCreativeActivities?: number;
    totalReports?: number;
    totalSavedRecords?: number;
  };
  stateBreakdown: Array<{
    state: string;
    bill_count: number;
    avg_kwh: number;
    total_kwh: number;
  }>;
  monthlyTrend: Array<{
    month: string;
    bills_count: number;
    total_kwh: number;
    avg_kwh: number;
    total_inr: number;
  }>;
}

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: 'user' | 'admin';
  preferredLanguage: 'en' | 'hi';
  isDemo: boolean;
  createdAt: string;
  state: string;
  city: string;
  provider: string;
  familyMembers: number;
  billsCount: number;
  paymentsCount?: number;
  solarCount?: number;
  chatsCount?: number;
  meterReadingsCount?: number;
  fetchedBillsCount?: number;
  billScansCount?: number;
  recommendationsCount?: number;
  reportsCount?: number;
  creativeCount?: number;
  totalRecordsCount?: number;
  latestKwh: number | null;
  latestBillInr: number | null;
}

export interface AdminUserFullData {
  user: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    role: 'user' | 'admin';
    preferredLanguage: 'en' | 'hi';
    isDemo: boolean;
    createdAt: string;
    updatedAt: string;
  };
  profile: UserProfile | null;
  bills: Array<{
    id: string;
    billingMonth: string;
    billingDays: number;
    unitsKwh: number;
    billAmountInr: number;
    state: string;
    provider: string;
    familyMembers: number;
    dueDate: string | null;
    meterNumber: string | null;
    notes: string;
    isDemoSample: boolean;
    createdAt: string;
  }>;
  analyses: Array<{
    id: string;
    billId: string | null;
    billingMonth: string;
    billingDays: number;
    unitsKwh: number;
    billAmountInr: number;
    state: string;
    provider: string;
    familyMembers: number;
    avgDailyKwh: number;
    effectiveRateInr: number;
    efficiencyLabel: string;
    highConsumptionAreas: HighConsumptionArea[];
    plainSummary: string;
    savingSuggestions: string[];
    isDemoSample: boolean;
    createdAt: string;
  }>;
  appliances: Array<{
    id: string;
    analysisId: string;
    name: string;
    quantity: number;
    dailyHours: number;
    wattage: number;
    starRating: number;
    estimatedMonthlyKwh: number;
    createdAt: string;
  }>;
  fetchedBills: Array<{
    id: string;
    source: string;
    state: string;
    providerName: string;
    billerId: string | null;
    consumerNumber: string;
    maskedMobile: string;
    consumerName: string | null;
    billNumber: string | null;
    billingPeriod: string | null;
    billingMonth: string | null;
    unitsKwh: number | null;
    billAmountInr: number | null;
    dueDate: string | null;
    billStatus: string | null;
    analysisId: string | null;
    createdAt: string;
  }>;
  billScans: Array<{
    id: string;
    mimeType: string;
    state: string | null;
    provider: string | null;
    billingMonth: string | null;
    unitsKwh: number | null;
    billAmountInr: number | null;
    dueDate: string | null;
    meterNumber: string | null;
    consumerName: string | null;
    confidenceNote: string | null;
    createdAt: string;
  }>;
  paymentOrders: Array<{
    id: string;
    billId: string | null;
    providerName: string;
    consumerNumber: string;
    billingMonth: string;
    dueDate: string | null;
    amountInr: number;
    verificationSource: string;
    verifiedPayableInr: number | null;
    paymentGateway: string;
    gatewayOrderId: string | null;
    preferredMethod: string;
    status: string;
    failureReason: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  paymentTransactions: Array<{
    id: string;
    orderId: string;
    billId: string | null;
    providerName: string;
    amountInr: number;
    paymentMethod: string;
    status: string;
    providerPaymentId: string | null;
    signatureVerified: boolean;
    verificationChannel: string;
    failureReason: string | null;
    transactedAt: string;
  }>;
  paymentReceipts: Array<{
    id: string;
    receiptNumber: string;
    transactionId: string;
    orderId: string;
    billId: string | null;
    providerName: string;
    consumerNumber: string;
    billingMonth: string;
    amountInr: number;
    providerPaymentId: string;
    paymentMethod: string;
    paidAt: string;
  }>;
  solarEstimates: Array<{
    id: string;
    state: string;
    city: string;
    monthlyKwh: number;
    monthlyBillInr: number;
    rooftopAreaSqft: number | null;
    roofType: string | null;
    recommendedKw: number;
    costMinInr: number;
    costMaxInr: number;
    monthlyGenerationKwh: number;
    monthlySavingMinInr: number;
    monthlySavingMaxInr: number;
    paybackYearsMin: number;
    paybackYearsMax: number;
    co2OffsetKgYear: number;
    treesEquivalent: number;
    aiGuidance: string;
    isDemoSample: boolean;
    createdAt: string;
  }>;
  recommendations: Array<{
    id: string;
    analysisId: string | null;
    title: string;
    category: string;
    explanation: string;
    estimatedKwhSaving: number;
    estimatedInrSaving: number;
    implementationSteps: string[];
    assumptions: string;
    status: string;
    isDemoSample: boolean;
    createdAt: string;
  }>;
  conversations: Array<{
    id: string;
    title: string;
    language: string;
    createdAt: string;
    updatedAt: string;
    messages: Array<{
      id: string;
      role: 'user' | 'assistant';
      content: string;
      language: string;
      createdAt: string;
    }>;
  }>;
  meterReadings: Array<{
    id: string;
    readingDate: string;
    openingReading: number;
    currentReading: number;
    daysElapsed: number;
    dailyKwh: number;
    projectedMonthlyKwh: number;
    projectedBillInr: number;
    state: string;
    notes: string;
    createdAt: string;
  }>;
  alertConfig: (BillAlertsConfig & { updatedAt?: string }) | null;
  reports: Array<{
    id: string;
    title: string;
    reportType: string;
    summary: string;
    createdAt: string;
  }>;
  creativeLogs: Array<{
    id: string;
    activityType: string;
    model: string;
    mode: string | null;
    prompt: string;
    resultSummary: string | null;
    createdAt: string;
  }>;
}

export interface AdminFullExportPayload {
  exportedAt: string;
  platform: string;
  totalUsers: number;
  users: AdminUserFullData[];
}

export interface AdminActivity {
  recentAnalyses: Array<{
    id: string;
    billingMonth: string;
    unitsKwh: number;
    billAmountInr: number;
    state: string;
    efficiencyLabel: string;
    isDemoSample: boolean;
    createdAt: string;
    userName: string;
    userEmail: string;
  }>;
  recentSolar: Array<{
    id: string;
    city: string;
    state: string;
    monthlyKwh: number;
    recommendedKw: number;
    isDemoSample: boolean;
    createdAt: string;
    userName: string;
  }>;
}

export interface BillScanResult {
  unitsKwh: number | null;
  billAmountInr: number | null;
  billingMonth: string | null;
  billingPeriod?: string | null;
  billingDays: number | null;
  fixedChargeInr: number | null;
  dueDate: string | null;
  meterNumber: string | null;
  billNumber?: string | null;
  consumerName?: string | null;
  state: string | null;
  provider: string | null;
  confidenceNote: string;
}

export interface WhatIfResult {
  currentSlab: SlabCalculationResult;
  simulatedSlab: SlabCalculationResult;
  rupeesSavedInr: number;
  pctReduction: number;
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
  breakdown: Array<{
    label: string;
    unitsInSlab: number;
    ratePerUnit: number;
    amountInr: number;
  }>;
}

export interface MeterReadingRecord {
  id: string;
  readingDate: string;
  openingReading: number;
  currentReading: number;
  unitsConsumedSoFar: number;
  daysElapsed: number;
  dailyKwh: number;
  projectedMonthlyKwh: number;
  projectedBillInr: number;
  state: string;
  notes: string;
  slab: SlabCalculationResult;
  createdAt: string;
}

export interface BillAlertsConfig {
  dailyKwhBudget: number;
  monthlyInrBudget: number;
  nextDueDate: string | null;
  nextDueAmount: number | null;
  reminderDaysBefore: number;
}

export interface EnergyAlertItem {
  id: string;
  type: 'due_date' | 'over_usage' | 'slab_threshold';
  severity: 'info' | 'warning' | 'urgent';
  title: string;
  message: string;
}

export interface AlertsResponse {
  config: BillAlertsConfig;
  alerts: EnergyAlertItem[];
  latestMeter: {
    reading_date: string;
    daily_kwh: number;
    projected_monthly_kwh: number;
    projected_bill_inr: number;
    state: string;
  } | null;
}

export type PaymentStatus = 'Pending' | 'Processing' | 'Paid' | 'Failed' | 'Expired';
export type PaymentMethod = 'gpay' | 'phonepe' | 'upi_app' | 'upi_qr' | 'netbanking_card';
export type GatewayMode = 'sandbox' | 'live' | 'unconfigured';

export interface PaymentGatewayCapabilities {
  configured: boolean;
  mode: GatewayMode;
  providerName: 'Razorpay';
  publicKeyId: string | null;
  webhookConfigured: boolean;
  supportedMethods: PaymentMethod[];
}

export interface OfficialBillerInfo {
  code: string;
  name: string;
  state: string;
  bbpsBillerId: string;
  officialPortalUrl: string;
}

export interface BillerVerificationOutcome {
  officialVerificationAvailable: boolean;
  verified: boolean;
  verificationSource: 'biller_api' | 'unverified_manual';
  verifiedPayableInr: number | null;
  verifiedDueDate: string | null;
  billerRefId: string | null;
  billerInfo: OfficialBillerInfo;
  message: string;
}

export interface VerifyBillResponse {
  alreadyPaid: boolean;
  existingReceiptId: string | null;
  existingReceiptNumber: string | null;
  verification: BillerVerificationOutcome;
  gateway: PaymentGatewayCapabilities;
}

export interface PayableBillSummary {
  id: string;
  billingMonth: string;
  unitsKwh: number;
  billAmountInr: number;
  state: string;
  providerName: string;
  consumerNumber: string;
  dueDate: string | null;
  isDemoSample: boolean;
  paymentStatus: PaymentStatus;
  latestOrderId: string | null;
  receiptId: string | null;
  receiptNumber: string | null;
  officialPortalUrl: string;
}

export interface PaymentOrderRecord {
  id: string;
  billId: string | null;
  providerName: string;
  consumerNumber: string;
  billingMonth: string;
  dueDate: string | null;
  amountInr: number;
  amountPaise: number;
  verificationSource: 'biller_api' | 'unverified_manual' | string;
  verifiedPayableInr: number | null;
  paymentGateway: string;
  gatewayOrderId: string | null;
  gatewayQrId: string | null;
  gatewayQrImageUrl: string | null;
  preferredMethod: PaymentMethod | string;
  status: PaymentStatus;
  expiresAt: string | null;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentTransactionRecord {
  id: string;
  order_id: string;
  bill_id: string | null;
  provider_name: string;
  amount_inr: number;
  payment_method: string;
  status: PaymentStatus;
  provider_payment_id: string | null;
  provider_order_id: string | null;
  signature_verified: number;
  verification_channel: string | null;
  failure_reason: string | null;
  transacted_at: string;
}

export interface PaymentReceiptRecord {
  id: string;
  receipt_number: string;
  transaction_id: string;
  order_id: string;
  bill_id: string | null;
  provider_name: string;
  consumer_number: string;
  billing_month: string;
  amount_inr: number;
  provider_payment_id: string;
  payment_method: string;
  paid_at: string;
  receipt_json?: string;
}

export interface CreatePaymentOrderResponse {
  order: PaymentOrderRecord;
  gatewayConfigured: boolean;
  gatewayMode: GatewayMode;
  checkoutConfig: {
    keyId: string | null;
    razorpayOrderId: string;
    amountPaise: number;
    currency: 'INR';
    mode: GatewayMode;
  } | null;
  qrCode: {
    qrId: string | null;
    imageUrl: string;
    expiresAt: string | null;
  } | null;
  billerInfo: OfficialBillerInfo;
  requiredConfig?: string[];
}

export interface PaymentSummaryResponse {
  gateway: PaymentGatewayCapabilities;
  billerVerificationConfigured: boolean;
  bills: PayableBillSummary[];
  orders: PaymentOrderRecord[];
  transactions: PaymentTransactionRecord[];
  receipts: PaymentReceiptRecord[];
}

export interface FetchedElectricityBill {
  id?: string;
  source: 'bbps_live' | 'demo_sample' | 'uploaded_bill' | 'manual_entry';
  isDemoSample: boolean;
  state: string;
  providerName: string;
  billerId: string;
  officialPortalUrl: string;
  consumerNumber: string;
  maskedMobile: string;
  consumerName: string | null;
  billNumber: string | null;
  billingPeriod: string | null;
  billingMonth: string | null;
  unitsKwh: number | null;
  billAmountInr: number | null;
  dueDate: string | null;
  billStatus: string | null;
  billerRefId: string | null;
  fetchedAt: string;
}

export type BbpsFetchResponse =
  | {
      mode: 'unconfigured';
      liveConfigured: false;
      billerInfo: OfficialBillerInfo;
      message: string;
    }
  | {
      mode: 'otp_required';
      liveConfigured: true;
      billerInfo: OfficialBillerInfo;
      otpSessionId: string;
      maskedMobile: string;
      message: string;
    }
  | {
      mode: 'fetched';
      liveConfigured: boolean;
      billerInfo: OfficialBillerInfo;
      bill: FetchedElectricityBill;
      message: string;
    };

export interface FetchedBillAnalysisResponse {
  analysisId: string | null;
  billId: string | null;
  isDemoSample: boolean;
  language: 'en' | 'hi';
  metrics: {
    billingMonth: string;
    unitsKwh: number;
    billAmountInr: number;
    avgDailyKwh: number;
    effectiveRateInr: number;
  };
  previousBill: {
    billingMonth: string;
    unitsKwh: number;
    billAmountInr: number;
    unitsDeltaKwh: number;
    billDeltaInr: number;
    unitsDeltaPct: number | null;
    billDeltaPct: number | null;
  } | null;
  slabBreakdown: SlabCalculationResult;
  indicativeSolar: {
    recommendedKw: number;
    monthlyGenerationKwh: number;
    monthlySavingMinInr: number;
    monthlySavingMaxInr: number;
    centralSubsidyInr: number;
    disclaimer: string;
  };
  ai: {
    efficiencyLabel: string;
    consumptionSummary: string;
    previousBillComparison: string | null;
    possibleIncreaseReasons: Array<{
      factor: string;
      explanation: string;
    }>;
    savingSuggestions: string[];
    indicativeSolarGuidance: string;
  };
}

// --- Government Benefits & Electricity Assistance ---

export type ConsumerCategory = 'domestic' | 'agricultural' | 'commercial' | 'rural_bpl';
export type BenefitConnectionType = 'residential' | 'commercial' | 'agricultural' | 'rwa_group_housing';
export type EligibilityStatus = 'confirmed' | 'potential' | 'ineligible';

export interface EvaluatedGovScheme {
  id: string;
  name: string;
  nameHi: string;
  level: 'central' | 'state';
  states: string[];
  applicableCategories: ConsumerCategory[];
  applicableConnections: BenefitConnectionType[];
  summary: string;
  summaryHi: string;
  benefits: string[];
  benefitsHi: string[];
  eligibilityCriteria: string[];
  requiredDocuments: string[];
  requiredDocumentsHi?: string[];
  applicationSteps: string[];
  applicationStepsHi?: string[];
  officialPortalUrl: string;
  officialSourceName: string;
  officialSourceNameHi?: string;
  lastVerifiedDate: string;
  maxFreeUnitsMonthly?: number | null;
  tags: string[];
  eligibilityStatus: EligibilityStatus;
  eligibilityReason: string;
  eligibilityReasonHi: string;
  estimatedBenefitText: string | null;
  estimatedBenefitTextHi?: string | null;
  estimatedAnnualBenefitInr: number | null;
}

export interface GovSchemesResponse {
  query: {
    state: string;
    discom?: string;
    consumerCategory: ConsumerCategory;
    connectionType: BenefitConnectionType;
    monthlyKwh?: number;
    monthlyBillInr?: number;
    search?: string;
  };
  summary: {
    total: number;
    confirmed: number;
    potential: number;
    ineligible: number;
  };
  schemes: EvaluatedGovScheme[];
  verificationNote: string;
  verificationNoteHi?: string;
}

export type SolarSubsidyConnectionType = 'residential' | 'commercial' | 'rwa_group_housing';
export type ExistingSolarStatus = 'none' | 'existing_grid_tied' | 'existing_off_grid';

export interface SolarSubsidyInputPayload {
  state: string;
  city: string;
  monthlyBillInr: number;
  monthlyKwh: number;
  rooftopAreaSqft: number;
  existingSolarStatus: ExistingSolarStatus;
  connectionType: SolarSubsidyConnectionType;
}

export interface SolarSubsidyCalculationResponse {
  inputs: SolarSubsidyInputPayload;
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
  subsidyEligibilityHeadlineHi?: string;
  subsidyEligibilityReason: string;
  subsidyEligibilityReasonHi?: string;
  stateSubsidyNote: string;
  stateSubsidyNoteHi?: string;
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
  costBreakdownChart: Array<{
    label: string;
    labelHi?: string;
    amountInr: number;
    fill: string;
  }>;
  yearlyComparison: Array<{
    year: string;
    yearHi?: string;
    yearNum: number;
    cumulativeWithoutSolarInr: number;
    cumulativeWithSolarInr: number;
    annualSavingInr: number;
  }>;
  assumptions: {
    dailyYieldPerKw: number;
    effectiveTariffInr: number;
    areaPerKwSqft: number;
    costPerKwRange: string;
    costPerKwRangeHi?: string;
    annualTariffEscalationPercent: number;
    panelDegradationPercent: number;
  };
  officialPortalUrl: string;
  disclaimer: string;
  disclaimerHi?: string;
}

export type ElectricityComplaintCategory =
  | 'Incorrect or Unusually High Bill'
  | 'Faulty Electricity Meter'
  | 'Unexpected Electricity Charges'
  | 'Power Outages'
  | 'Voltage Fluctuations'
  | 'Delayed Electricity Connection'
  | 'Pending Electricity Complaint';

export type ComplaintStatus =
  | 'Draft'
  | 'Submitted by User'
  | 'In Progress'
  | 'Escalated to CGRF'
  | 'Resolved';

export interface ComplaintEscalationStep {
  stage: string;
  authority: string;
  whenToEscalate: string;
  action: string;
}

export interface OfficialGrievanceChannel {
  discomName: string;
  state: string;
  nationalHelpline: string;
  discomHelpline?: string | null;
  consumerHelpline?: string;
  nationalHelplineNote: string;
  nationalHelplineNoteHi?: string;
  officialPortalUrl: string;
  nationalGrievancePortalUrl: string;
  cgrfNote: string;
  cgrfNoteHi?: string;
  ombudsmanNote: string;
  ombudsmanNoteHi?: string;
  isLiveApiIntegrated: false;
  lastVerifiedDate: string;
}

export interface ComplaintAssistResponse {
  officiallySubmitted: false;
  submissionNotice: string;
  submissionNoticeHi?: string;
  channel: OfficialGrievanceChannel;
  aiResult: {
    problemExplanation: string;
    checksBeforeFiling: string[];
    formalComplaintSubject: string;
    formalComplaintDraft: string;
    escalationSteps: ComplaintEscalationStep[];
  };
}

export interface SavedElectricityComplaint {
  id: string;
  state: string;
  discom: string;
  consumerNumber: string;
  category: ElectricityComplaintCategory;
  description: string;
  attachmentNote: string | null;
  draftLanguage: 'en' | 'hi';
  aiExplanation: string;
  aiDraftSubject: string;
  aiDraftBody: string;
  escalationSteps: ComplaintEscalationStep[];
  officialPortalUrl: string;
  officialHelpline: string;
  referenceNumber: string | null;
  status: ComplaintStatus;
  userNotes: string | null;
  createdAt: string;
  updatedAt: string;
}



