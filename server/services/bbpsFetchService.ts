import net from 'node:net';
import { env } from '../config/env.ts';
import { resolveOfficialBiller } from './billerDirectory.ts';
import type { OfficialBillerInfo } from './billerDirectory.ts';

export interface FetchedElectricityBill {
  id?: string;
  source: 'bbps_live' | 'demo_sample';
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

export type BbpsFetchResult =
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

function isSafeExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || host === '169.254.169.254') {
      return false;
    }
    if (net.isIP(host)) {
      if (
        host.startsWith('10.') ||
        host.startsWith('127.') ||
        host.startsWith('169.254.') ||
        host.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
        host === '::1'
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export function isLiveBbpsConfigured(): boolean {
  return Boolean(
    env.bbpsBillerApiUrl &&
      env.bbpsBillerApiKey &&
      isSafeExternalHttpsUrl(env.bbpsBillerApiUrl)
  );
}

export function normalizeIndianMobileNumber(raw: string): string | null {
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return null;
  }
  return `+91${digits}`;
}

export function maskMobileNumber(normalizedMobile: string): string {
  const digits = normalizedMobile.replace(/\D/g, '');
  const last4 = digits.slice(-4) || '****';
  return `+91 ••••••${last4}`;
}

function readOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readOptionalPositiveNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.round(value * 100) / 100;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/[₹,\s]/g, '');
    const num = Number(cleaned);
    if (Number.isFinite(num) && num > 0) {
      return Math.round(num * 100) / 100;
    }
  }
  return null;
}

function normalizeDateString(raw: unknown): string | null {
  const str = readOptionalString(raw);
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const dmy = str.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return str;
}

function extractBillingMonth(billingMonthRaw: unknown, billingPeriodRaw: unknown, dueDate: string | null): string | null {
  const direct = readOptionalString(billingMonthRaw);
  if (direct && /^\d{4}-\d{2}$/.test(direct)) return direct;
  const period = readOptionalString(billingPeriodRaw);
  if (period) {
    const ym = period.match(/\b(20\d{2})[-/](0[1-9]|1[0-2])\b/);
    if (ym) return `${ym[1]}-${ym[2]}`;
  }
  if (dueDate && /^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return dueDate.slice(0, 7);
  }
  return null;
}

function mapAuthorizedProviderBillPayload(
  payload: Record<string, unknown>,
  meta: {
    state: string;
    providerName: string;
    consumerNumber: string;
    maskedMobile: string;
    billerInfo: OfficialBillerInfo;
  }
): FetchedElectricityBill {
  const billNode =
    payload.bill && typeof payload.bill === 'object' && !Array.isArray(payload.bill)
      ? (payload.bill as Record<string, unknown>)
      : payload;

  const dueDate = normalizeDateString(billNode.dueDate ?? billNode.due_date ?? billNode.billDueDate);
  const billingPeriod = readOptionalString(
    billNode.billingPeriod ?? billNode.billing_period ?? billNode.billPeriod
  );
  const billingMonth = extractBillingMonth(
    billNode.billingMonth ?? billNode.billing_month,
    billingPeriod,
    dueDate
  );

  // Strictly map only values actually returned by the authorized provider. Never invent missing fields.
  return {
    source: 'bbps_live',
    isDemoSample: false,
    state: meta.state,
    providerName: meta.providerName,
    billerId: meta.billerInfo.bbpsBillerId,
    officialPortalUrl: meta.billerInfo.officialPortalUrl,
    consumerNumber: readOptionalString(billNode.consumerNumber ?? billNode.consumer_number) || meta.consumerNumber,
    maskedMobile: meta.maskedMobile,
    consumerName: readOptionalString(
      billNode.consumerName ?? billNode.consumer_name ?? billNode.customerName
    ),
    billNumber: readOptionalString(billNode.billNumber ?? billNode.bill_number),
    billingPeriod,
    billingMonth,
    unitsKwh: readOptionalPositiveNumber(
      billNode.unitsKwh ?? billNode.units_kwh ?? billNode.unitsConsumed ?? billNode.units_consumed
    ),
    billAmountInr: readOptionalPositiveNumber(
      billNode.billAmountInr ??
        billNode.bill_amount_inr ??
        billNode.payableAmountInr ??
        billNode.billAmount ??
        billNode.amount
    ),
    dueDate,
    billStatus: readOptionalString(billNode.billStatus ?? billNode.bill_status ?? billNode.status),
    billerRefId: readOptionalString(billNode.billerRefId ?? billNode.biller_ref_id ?? billNode.referenceId),
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchElectricityBillFromProvider(params: {
  state: string;
  providerName: string;
  consumerNumber: string;
  normalizedMobile: string;
}): Promise<BbpsFetchResult> {
  const billerInfo = resolveOfficialBiller(params.providerName, params.state);
  const maskedMobile = maskMobileNumber(params.normalizedMobile);

  if (!isLiveBbpsConfigured()) {
    return {
      mode: 'unconfigured',
      liveConfigured: false,
      billerInfo,
      message:
        'Live BBPS / electricity-biller API credentials are not configured on this server. You can preview the clearly labelled Demo Mode sample bill, upload a bill PDF/image, or enter bill details manually.',
    };
  }

  let resp: Response;
  try {
    resp = await fetch(env.bbpsBillerApiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.bbpsBillerApiKey}`,
      },
      body: JSON.stringify({
        action: 'fetch_bill',
        billerId: billerInfo.bbpsBillerId,
        state: params.state,
        providerName: params.providerName,
        consumerNumber: params.consumerNumber,
        mobileNumber: params.normalizedMobile,
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new Error(
      'Unable to connect to the authorized BBPS biller service right now. Please retry shortly or upload your bill PDF/image.'
    );
  }

  const rawBody = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    const providerMessage =
      readOptionalString(rawBody.message) ||
      readOptionalString(rawBody.error) ||
      `Authorized biller API returned HTTP ${resp.status}. Please verify your consumer number and provider.`;
    throw new Error(providerMessage);
  }

  if (rawBody.requiresOtp === true || rawBody.otpRequired === true || rawBody.status === 'OTP_REQUIRED') {
    const otpSessionId = readOptionalString(rawBody.otpSessionId ?? rawBody.sessionId ?? rawBody.referenceId);
    if (!otpSessionId) {
      throw new Error('Provider requested OTP verification but did not return an OTP session reference.');
    }
    return {
      mode: 'otp_required',
      liveConfigured: true,
      billerInfo,
      otpSessionId,
      maskedMobile,
      message:
        readOptionalString(rawBody.message) ||
        `Your electricity provider requires OTP verification on ${maskedMobile}. Enter the OTP sent by the provider to fetch your bill.`,
    };
  }

  const bill = mapAuthorizedProviderBillPayload(rawBody, {
    state: params.state,
    providerName: params.providerName,
    consumerNumber: params.consumerNumber,
    maskedMobile,
    billerInfo,
  });

  if (bill.billAmountInr === null && bill.unitsKwh === null && !bill.billNumber) {
    throw new Error(
      'The provider did not return an active bill for this consumer number. Please verify the number or check your DISCOM portal.'
    );
  }

  return {
    mode: 'fetched',
    liveConfigured: true,
    billerInfo,
    bill,
    message: `Bill fetched from authorized BBPS provider (${billerInfo.name}). Review all fields below before running AI analysis.`,
  };
}

export async function verifyProviderOtpAndFetchBill(params: {
  otpSessionId: string;
  otp: string;
  state: string;
  providerName: string;
  consumerNumber: string;
  normalizedMobile: string;
}): Promise<BbpsFetchResult> {
  const billerInfo = resolveOfficialBiller(params.providerName, params.state);
  const maskedMobile = maskMobileNumber(params.normalizedMobile);

  if (!isLiveBbpsConfigured()) {
    throw new Error('Live BBPS provider is not configured on this server. Provider OTP verification cannot be simulated.');
  }

  const verifyUrl =
    env.bbpsOtpVerifyUrl && isSafeExternalHttpsUrl(env.bbpsOtpVerifyUrl)
      ? env.bbpsOtpVerifyUrl
      : env.bbpsBillerApiUrl;

  let resp: Response;
  try {
    resp = await fetch(verifyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.bbpsBillerApiKey}`,
      },
      body: JSON.stringify({
        action: 'verify_otp',
        otpSessionId: params.otpSessionId,
        otp: params.otp,
        billerId: billerInfo.bbpsBillerId,
        state: params.state,
        providerName: params.providerName,
        consumerNumber: params.consumerNumber,
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new Error('Could not reach the authorized provider to verify OTP. Please try again.');
  }

  const rawBody = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    const providerMessage =
      readOptionalString(rawBody.message) ||
      readOptionalString(rawBody.error) ||
      'Provider OTP verification failed. Please check the OTP and try again.';
    throw new Error(providerMessage);
  }

  const bill = mapAuthorizedProviderBillPayload(rawBody, {
    state: params.state,
    providerName: params.providerName,
    consumerNumber: params.consumerNumber,
    maskedMobile,
    billerInfo,
  });

  return {
    mode: 'fetched',
    liveConfigured: true,
    billerInfo,
    bill,
    message: `Provider OTP verified and bill fetched from ${billerInfo.name}.`,
  };
}

export function buildClearlyLabelledDemoSampleBill(params: {
  state: string;
  providerName: string;
  consumerNumber: string;
  normalizedMobile: string;
}): BbpsFetchResult {
  const billerInfo = resolveOfficialBiller(params.providerName, params.state);
  const maskedMobile = maskMobileNumber(params.normalizedMobile);
  const now = new Date();
  const billingMonth = now.toISOString().slice(0, 7);
  const dueDate = new Date(now.getTime() + 9 * 86400000).toISOString().slice(0, 10);
  const periodEnd = new Date(now.getTime() - 2 * 86400000);
  const periodStart = new Date(periodEnd.getTime() - 30 * 86400000);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  // Clearly labelled illustrative demo sample bill when live BBPS credentials are not configured.
  // Never marked Paid, never claims to be an official live utility response.
  const bill: FetchedElectricityBill = {
    source: 'demo_sample',
    isDemoSample: true,
    state: params.state,
    providerName: params.providerName,
    billerId: billerInfo.bbpsBillerId,
    officialPortalUrl: billerInfo.officialPortalUrl,
    consumerNumber: params.consumerNumber,
    maskedMobile,
    consumerName: null, // Intentionally null to demonstrate honest handling when provider omits consumer name
    billNumber: `DEMO-${billingMonth.replace('-', '')}-4082`,
    billingPeriod: `${fmt(periodStart)} – ${fmt(periodEnd)} (30 days)`,
    billingMonth,
    unitsKwh: 386,
    billAmountInr: 3140,
    dueDate,
    billStatus: 'Unpaid (Demo Sample)',
    billerRefId: null,
    fetchedAt: now.toISOString(),
  };

  return {
    mode: 'fetched',
    liveConfigured: false,
    billerInfo,
    bill,
    message:
      'Demo Mode active: Showing a clearly labelled sample electricity bill because live BBPS credentials are not configured on the server.',
  };
}
