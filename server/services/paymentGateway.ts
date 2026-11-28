import crypto from 'node:crypto';
import { env } from '../config/env.ts';
import { AppError } from '../middleware/errorHandler.ts';

export type GatewayMode = 'sandbox' | 'live' | 'unconfigured';

export interface GatewayCapabilities {
  configured: boolean;
  mode: GatewayMode;
  providerName: 'Razorpay';
  publicKeyId: string | null;
  webhookConfigured: boolean;
  supportedMethods: Array<'gpay' | 'phonepe' | 'upi_app' | 'upi_qr' | 'netbanking_card'>;
}

export function getGatewayCapabilities(): GatewayCapabilities {
  const keyId = env.razorpayKeyId;
  const keySecret = env.razorpayKeySecret;
  const configured = Boolean(keyId && keySecret);
  const mode: GatewayMode = !configured
    ? 'unconfigured'
    : keyId.startsWith('rzp_live_')
      ? 'live'
      : 'sandbox';

  return {
    configured,
    mode,
    providerName: 'Razorpay',
    publicKeyId: configured ? keyId : null,
    webhookConfigured: Boolean(env.razorpayWebhookSecret),
    supportedMethods: ['gpay', 'phonepe', 'upi_app', 'upi_qr', 'netbanking_card'],
  };
}

function getRazorpayAuthHeader(): string {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    throw new AppError(
      'Payment gateway credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server.',
      503,
      'PAYMENT_GATEWAY_NOT_CONFIGURED'
    );
  }
  const encoded = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
  return `Basic ${encoded}`;
}

async function razorpayRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const auth = getRazorpayAuthHeader();
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: auth,
      ...(init?.headers || {}),
    },
    signal: AbortSignal.timeout(12000),
  });

  const text = await res.text();
  let json: unknown = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = {};
  }

  if (!res.ok) {
    const errDesc =
      (json as { error?: { description?: string } })?.error?.description ||
      `Razorpay API returned HTTP ${res.status}`;
    throw new AppError(errDesc, res.status >= 500 ? 502 : 400, 'RAZORPAY_API_ERROR');
  }

  return json as T;
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  receiptRef: string;
  notes: Record<string, string>;
}): Promise<{ id: string; amount: number; currency: string; status: string }> {
  return razorpayRequest('/orders', {
    method: 'POST',
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: 'INR',
      receipt: params.receiptRef.slice(0, 40),
      notes: params.notes,
    }),
  });
}

export async function createRazorpayUpiQr(params: {
  name: string;
  description: string;
  amountPaise: number;
  closeByUnix: number;
  notes: Record<string, string>;
}): Promise<{ id: string; image_url: string; close_by: number; status: string }> {
  return razorpayRequest('/payments/qr_codes', {
    method: 'POST',
    body: JSON.stringify({
      type: 'upi_qr',
      name: params.name.slice(0, 80),
      usage: 'single_use',
      fixed_amount: true,
      payment_amount: params.amountPaise,
      description: params.description.slice(0, 200),
      close_by: params.closeByUnix,
      notes: params.notes,
    }),
  });
}

export async function fetchRazorpayPayment(paymentId: string): Promise<{
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: string;
  method: string;
  vpa?: string;
  error_description?: string | null;
  created_at: number;
}> {
  return razorpayRequest(`/payments/${encodeURIComponent(paymentId)}`, { method: 'GET' });
}

export async function fetchRazorpayOrderPayments(gatewayOrderId: string): Promise<{
  items: Array<{
    id: string;
    order_id: string;
    amount: number;
    status: string;
    method: string;
    error_description?: string | null;
  }>;
}> {
  return razorpayRequest(`/orders/${encodeURIComponent(gatewayOrderId)}/payments`, { method: 'GET' });
}

export async function fetchRazorpayQrPayments(qrId: string): Promise<{
  items: Array<{
    id: string;
    amount: number;
    status: string;
    method: string;
    error_description?: string | null;
  }>;
}> {
  return razorpayRequest(`/payments/qr_codes/${encodeURIComponent(qrId)}/payments`, { method: 'GET' });
}

export function verifyRazorpayCheckoutSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  if (!env.razorpayKeySecret) return false;
  const expected = crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(params.razorpaySignature.trim(), 'utf8');
  return expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function verifyRazorpayWebhookSignature(rawBody: Buffer, signatureHeader: string): boolean {
  if (!env.razorpayWebhookSecret || !signatureHeader) return false;
  const expected = crypto
    .createHmac('sha256', env.razorpayWebhookSecret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  return expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
}
