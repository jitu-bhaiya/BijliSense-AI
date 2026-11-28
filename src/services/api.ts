import type {
  AdminActivity,
  AdminAccessStatus,
  AdminFullExportPayload,
  AdminOverview,
  AdminUnlockResponse,
  AdminUser,
  AdminUserFullData,
  AlertsResponse,
  ApplianceItem,
  AssistantLanguage,
  AssistantModelTier,
  BbpsFetchResponse,
  BillAnalysis,
  BillAlertsConfig,
  BillScanResult,
  ChatConversation,
  ChatMessage,
  ConsumptionPoint,
  CreatePaymentOrderResponse,
  DashboardOverview,
  EnergyRecommendation,
  FetchedBillAnalysisResponse,
  MeterReadingRecord,
  OtpRequestResponse,
  PaymentMethod,
  PaymentOrderRecord,
  PaymentReceiptRecord,
  PaymentSummaryResponse,
  PaymentTransactionRecord,
  SlabCalculationResult,
  SolarEstimate,
  BenefitConnectionType,
  ComplaintAssistResponse,
  ComplaintEscalationStep,
  ComplaintStatus,
  ConsumerCategory,
  ElectricityComplaintCategory,
  GovSchemesResponse,
  SavedElectricityComplaint,
  SolarSubsidyCalculationResponse,
  SolarSubsidyInputPayload,
  User,
  UserReport,
  VerifyBillResponse,
  WhatIfResult,
} from '../types/index.ts';

let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export const authApi = {
  requestOtp: (payload: { channel: 'phone' | 'email'; identifier: string; purpose: 'login' | 'register' }) =>
    apiRequest<OtpRequestResponse>('/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  otpLogin: (payload: {
    challengeId: string;
    otp: string;
    fullName?: string;
    preferredLanguage?: 'en' | 'hi';
  }) =>
    apiRequest<{ token: string; user: User; isNewAccount?: boolean }>('/api/auth/otp/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  otpRegister: (payload: {
    challengeId: string;
    otp: string;
    fullName: string;
    state: string;
    city: string;
    electricityProvider?: string;
    familyMembers: number;
    preferredLanguage: 'en' | 'hi';
  }) =>
    apiRequest<{ token: string; user: User }>('/api/auth/otp/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    state: string;
    city: string;
    electricityProvider?: string;
    familyMembers: number;
    preferredLanguage: 'en' | 'hi';
  }) => apiRequest<{ token: string; user: User }>('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),

  login: (payload: { identifier: string; password: string }) =>
    apiRequest<{ token: string; user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),

  demo: () => apiRequest<{ token: string; user: User }>('/api/auth/demo', { method: 'POST' }),

  firebaseLogin: (payload: { idToken: string; preferredLanguage?: 'en' | 'hi' }) =>
    apiRequest<{ token: string; user: User; firebaseUid: string }>('/api/auth/firebase-login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => apiRequest<{ message: string }>('/api/auth/logout', { method: 'POST' }),

  forgotPassword: (email: string) =>
    apiRequest<{ message: string; previewResetToken?: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (payload: { token: string; newPassword: string }) =>
    apiRequest<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => apiRequest<{ user: User }>('/api/auth/me'),

  updateProfile: (payload: {
    fullName: string;
    preferredLanguage: 'en' | 'hi';
    state: string;
    city: string;
    electricityProvider: string;
    familyMembers: number;
    homeType: string;
    rooftopAreaSqft: number | null;
    roofType: string;
  }) => apiRequest<{ user: User }>('/api/auth/profile', { method: 'PUT', body: JSON.stringify(payload) }),
};

export const dashboardApi = {
  overview: () => apiRequest<DashboardOverview>('/api/dashboard/overview'),
  consumption: (months = 6) => apiRequest<{ series: ConsumptionPoint[] }>(`/api/dashboard/consumption?months=${months}`),
};

export const electricityApi = {
  scan: (payload: { base64Data: string; mimeType: string }) =>
    apiRequest<{ extracted: BillScanResult }>('/api/electricity/scan', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  analyze: (payload: {
    billingMonth: string;
    billingDays?: number;
    unitsKwh: number;
    billAmountInr: number;
    state: string;
    provider?: string;
    familyMembers: number;
    dueDate?: string;
    meterNumber?: string;
    notes?: string;
    explanationLanguage?: 'en' | 'hi';
    appliances?: ApplianceItem[];
  }) => apiRequest<{ analysis: BillAnalysis }>('/api/electricity/analyze', { method: 'POST', body: JSON.stringify(payload) }),

  history: () => apiRequest<{ analyses: BillAnalysis[] }>('/api/electricity/history'),

  getOne: (id: string) => apiRequest<{ analysis: BillAnalysis }>(`/api/electricity/${id}`),

  remove: (id: string) => apiRequest<{ deleted: boolean; id: string }>(`/api/electricity/${id}`, { method: 'DELETE' }),
};

export const aiApi = {
  chat: (payload: {
    conversationId?: string;
    message: string;
    language: AssistantLanguage;
    modelTier?: AssistantModelTier;
    enableSearch?: boolean;
    enableMaps?: boolean;
    location?: { latitude: number; longitude: number } | null;
  }) =>
    apiRequest<{
      conversationId: string;
      modelUsed?: string;
      userMessage: ChatMessage;
      assistantMessage: ChatMessage;
    }>('/api/ai/chat', { method: 'POST', body: JSON.stringify(payload) }),

  conversations: () => apiRequest<{ conversations: ChatConversation[] }>('/api/ai/conversations'),

  getConversation: (id: string) =>
    apiRequest<{ conversation: ChatConversation; messages: ChatMessage[] }>(`/api/ai/conversations/${id}`),

  deleteConversation: (id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(`/api/ai/conversations/${id}`, { method: 'DELETE' }),
};

export const creativeApi = {
  generateOrEditImage: (payload: {
    prompt: string;
    inputImageBase64?: string;
    inputImageMimeType?: string;
    aspectRatio?: '1:1' | '16:9' | '9:16' | '4:3' | '3:4';
  }) =>
    apiRequest<{
      model: string;
      mode: 'generate' | 'edit';
      imageBase64: string;
      mimeType: string;
      caption: string;
    }>('/api/creative/image', { method: 'POST', body: JSON.stringify(payload) }),

  generateVideo: (payload: {
    prompt: string;
    inputImageBase64?: string;
    inputImageMimeType?: string;
    aspectRatio?: '16:9' | '9:16';
  }) =>
    apiRequest<{
      model: string;
      mode: 'text_to_video' | 'image_to_video';
      aspectRatio: '16:9' | '9:16';
      videoBase64: string;
      mimeType: string;
    }>('/api/creative/video', { method: 'POST', body: JSON.stringify(payload) }),

  generateMusic: (payload: {
    prompt: string;
    mode: 'clip' | 'pro';
    inputImageBase64?: string;
    inputImageMimeType?: string;
  }) =>
    apiRequest<{
      model: string;
      mode: 'clip' | 'pro';
      audioBase64: string;
      mimeType: string;
      lyrics: string;
    }>('/api/creative/music', { method: 'POST', body: JSON.stringify(payload) }),

  transcribeAudio: (payload: { audioBase64: string; mimeType: string; languageHint?: string }) =>
    apiRequest<{
      model: string;
      transcript: string;
    }>('/api/creative/transcribe', { method: 'POST', body: JSON.stringify(payload) }),
};

export const configApi = {
  getMapsKey: () => apiRequest<{ mapsApiKey: string }>('/api/config/maps-key'),
};

export const recommendationsApi = {
  list: () => apiRequest<{ recommendations: EnergyRecommendation[] }>('/api/recommendations'),
  generate: () => apiRequest<{ recommendations: EnergyRecommendation[] }>('/api/recommendations/generate', { method: 'POST' }),
  updateStatus: (id: string, status: 'active' | 'implemented' | 'dismissed') =>
    apiRequest<{ id: string; status: string }>(`/api/recommendations/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};

export const solarApi = {
  estimate: (payload: {
    state: string;
    city: string;
    monthlyKwh: number;
    monthlyBillInr: number;
    rooftopAreaSqft?: number | null;
    roofType?: string;
    includePmSuryaGhar?: boolean;
    stateSubsidyInr?: number;
  }) => apiRequest<{ estimate: SolarEstimate }>('/api/solar/estimate', { method: 'POST', body: JSON.stringify(payload) }),

  history: () => apiRequest<{ estimates: SolarEstimate[] }>('/api/solar/history'),

  remove: (id: string) => apiRequest<{ deleted: boolean; id: string }>(`/api/solar/${id}`, { method: 'DELETE' }),
};

export const reportsApi = {
  list: () => apiRequest<{ reports: UserReport[] }>('/api/reports'),
  create: (payload: { title: string; reportType: 'bill_audit' | 'solar_summary' | 'comprehensive' }) =>
    apiRequest<{ report: UserReport }>('/api/reports', { method: 'POST', body: JSON.stringify(payload) }),
  remove: (id: string) => apiRequest<{ deleted: boolean; id: string }>(`/api/reports/${id}`, { method: 'DELETE' }),
};

export const toolsApi = {
  slabPreview: (state: string, unitsKwh: number) =>
    apiRequest<{ slab: SlabCalculationResult }>('/api/tools/slab-preview', {
      method: 'POST',
      body: JSON.stringify({ state, unitsKwh }),
    }),

  whatIf: (state: string, currentUnits: number, reductionKwh: number) =>
    apiRequest<WhatIfResult>('/api/tools/what-if', {
      method: 'POST',
      body: JSON.stringify({ state, currentUnits, reductionKwh }),
    }),

  getMeterReadings: () => apiRequest<{ readings: MeterReadingRecord[] }>('/api/tools/meter-readings'),

  addMeterReading: (payload: {
    readingDate: string;
    openingReading: number;
    currentReading: number;
    daysElapsed: number;
    state: string;
    notes?: string;
  }) =>
    apiRequest<{ reading: MeterReadingRecord }>('/api/tools/meter-readings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteMeterReading: (id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(`/api/tools/meter-readings/${id}`, {
      method: 'DELETE',
    }),

  getAlerts: () => apiRequest<AlertsResponse>('/api/tools/alerts'),

  updateAlerts: (payload: BillAlertsConfig) =>
    apiRequest<{ config: BillAlertsConfig }>('/api/tools/alerts', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};

export const adminApi = {
  accessStatus: () => apiRequest<AdminAccessStatus>('/api/admin/access-status'),

  setupClaim: (passcode: string) =>
    apiRequest<AdminUnlockResponse>('/api/admin/setup-claim', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  unlock: (passcode: string) =>
    apiRequest<AdminUnlockResponse>('/api/admin/unlock', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  overview: () => apiRequest<AdminOverview>('/api/admin/overview'),

  users: () => apiRequest<{ users: AdminUser[] }>('/api/admin/users'),

  userDetails: (id: string) => apiRequest<AdminUserFullData>(`/api/admin/users/${encodeURIComponent(id)}/details`),

  exportAll: () => apiRequest<AdminFullExportPayload>('/api/admin/export'),

  updateUserRole: (id: string, role: 'user' | 'admin') =>
    apiRequest<{ id: string; role: 'user' | 'admin' }>(`/api/admin/users/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),

  activity: () => apiRequest<AdminActivity>('/api/admin/activity'),

  deleteAnalysis: (id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(`/api/admin/analyses/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const paymentsApi = {
  summary: () => apiRequest<PaymentSummaryResponse>('/api/payments/summary'),

  verifyBill: (payload: {
    billId?: string;
    providerName: string;
    consumerNumber: string;
    billingMonth: string;
    dueDate?: string;
    amountInr: number;
    state?: string;
    saveCorrections?: boolean;
  }) =>
    apiRequest<VerifyBillResponse>('/api/payments/verify-bill', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createOrder: (payload: {
    billId?: string;
    providerName: string;
    consumerNumber: string;
    billingMonth: string;
    dueDate?: string;
    amountInr: number;
    state?: string;
    preferredMethod: PaymentMethod;
    verificationSource: 'biller_api' | 'unverified_manual';
    verifiedPayableInr?: number | null;
    idempotencyKey: string;
  }) =>
    apiRequest<CreatePaymentOrderResponse>('/api/payments/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyPayment: (payload: {
    orderId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) =>
    apiRequest<{
      verified: boolean;
      order: PaymentOrderRecord;
      receipt?: PaymentReceiptRecord | null;
      message?: string;
      error?: string;
    }>('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  syncOrderStatus: (orderId: string) =>
    apiRequest<{
      order: PaymentOrderRecord;
      receipt: PaymentReceiptRecord | null;
      message?: string;
    }>(`/api/payments/orders/${orderId}/sync-status`, { method: 'POST' }),

  history: () =>
    apiRequest<{
      orders: PaymentOrderRecord[];
      transactions: PaymentTransactionRecord[];
      receipts: PaymentReceiptRecord[];
    }>('/api/payments/history'),

  getReceipt: (id: string) => apiRequest<{ receipt: PaymentReceiptRecord }>(`/api/payments/receipts/${id}`),
};

export const billFetchApi = {
  status: () => apiRequest<{ liveBbpsConfigured: boolean }>('/api/bill-fetch/status'),

  fetch: (payload: {
    state: string;
    providerName: string;
    consumerNumber: string;
    mobileNumber: string;
    useDemoSample?: boolean;
  }) =>
    apiRequest<BbpsFetchResponse>('/api/bill-fetch/fetch', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyOtp: (payload: {
    otpSessionId: string;
    otp: string;
    state: string;
    providerName: string;
    consumerNumber: string;
    mobileNumber: string;
  }) =>
    apiRequest<BbpsFetchResponse>('/api/bill-fetch/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  analyze: (payload: {
    fetchedBillId?: string | null;
    state: string;
    providerName: string;
    consumerNumber?: string;
    billNumber?: string | null;
    billingPeriod?: string | null;
    billingMonth?: string | null;
    unitsKwh: number;
    billAmountInr: number;
    dueDate?: string | null;
    billStatus?: string | null;
    isDemoSample?: boolean;
    language: 'en' | 'hi';
  }) =>
    apiRequest<FetchedBillAnalysisResponse>('/api/bill-fetch/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const govHelpApi = {
  getSchemes: (params: {
    state: string;
    discom?: string;
    consumerCategory: ConsumerCategory;
    connectionType: 'all' | BenefitConnectionType;
    monthlyKwh?: number;
    monthlyBillInr?: number;
    search?: string;
  }) => {
    const qs = new URLSearchParams();
    qs.set('state', params.state);
    if (params.discom) qs.set('discom', params.discom);
    qs.set('consumerCategory', params.consumerCategory);
    qs.set('connectionType', params.connectionType);
    if (params.monthlyKwh && params.monthlyKwh > 0) qs.set('monthlyKwh', String(params.monthlyKwh));
    if (params.monthlyBillInr && params.monthlyBillInr > 0) qs.set('monthlyBillInr', String(params.monthlyBillInr));
    if (params.search && params.search.trim()) qs.set('search', params.search.trim());
    return apiRequest<GovSchemesResponse>(`/api/gov-help/schemes?${qs.toString()}`);
  },

  calculateSolarSubsidy: (payload: SolarSubsidyInputPayload) =>
    apiRequest<SolarSubsidyCalculationResponse>('/api/gov-help/solar-subsidy/calculate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  assistComplaint: (payload: {
    state: string;
    discom: string;
    consumerNumber: string;
    category: ElectricityComplaintCategory;
    description: string;
    language: 'en' | 'hi';
    attachmentSummary?: string | null;
  }) =>
    apiRequest<ComplaintAssistResponse>('/api/gov-help/complaints/assist', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listComplaints: () => apiRequest<{ complaints: SavedElectricityComplaint[] }>('/api/gov-help/complaints'),

  saveComplaint: (payload: {
    state: string;
    discom: string;
    consumerNumber: string;
    category: ElectricityComplaintCategory;
    description: string;
    attachmentNote?: string | null;
    draftLanguage: 'en' | 'hi';
    aiExplanation: string;
    aiDraftSubject: string;
    aiDraftBody: string;
    escalationSteps: ComplaintEscalationStep[];
    officialPortalUrl: string;
    officialHelpline: string;
    referenceNumber?: string | null;
    status?: ComplaintStatus;
    userNotes?: string | null;
  }) =>
    apiRequest<SavedElectricityComplaint>('/api/gov-help/complaints', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateComplaint: (
    id: string,
    payload: {
      status?: ComplaintStatus;
      referenceNumber?: string | null;
      userNotes?: string | null;
    }
  ) =>
    apiRequest<{
      id: string;
      status: ComplaintStatus;
      referenceNumber: string | null;
      userNotes: string | null;
      updatedAt: string;
    }>(`/api/gov-help/complaints/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteComplaint: (id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(`/api/gov-help/complaints/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};



