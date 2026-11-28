import crypto from 'node:crypto';
import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { env } from '../config/env.ts';
import { db } from '../db/index.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { resolveOfficialBiller, verifyElectricityBillWithBiller } from '../services/billerDirectory.ts';
import {
  createRazorpayOrder,
  createRazorpayUpiQr,
  fetchRazorpayOrderPayments,
  fetchRazorpayPayment,
  fetchRazorpayQrPayments,
  getGatewayCapabilities,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from '../services/paymentGateway.ts';

const router = Router();

interface OrderRow {
  id: string;
  user_id: string;
  bill_id: string | null;
  provider_name: string;
  consumer_number: string;
  billing_month: string;
  due_date: string | null;
  amount_inr: number;
  amount_paise: number;
  verification_source: string;
  verified_payable_inr: number | null;
  payment_gateway: string;
  gateway_order_id: string | null;
  gateway_qr_id: string | null;
  gateway_qr_image_url: string | null;
  gateway_short_url: string | null;
  preferred_method: string;
  idempotency_key: string;
  status: 'Pending' | 'Processing' | 'Paid' | 'Failed' | 'Expired';
  expires_at: string | null;
  failure_reason: string | null;
  created_at: string;
  updated_at: string;
}

function expireStaleOrdersForUser(userId: string): void {
  db.prepare(`
    UPDATE payment_orders
    SET status = 'Expired', updated_at = datetime('now')
    WHERE user_id = ?
      AND status IN ('Pending', 'Processing')
      AND expires_at IS NOT NULL
      AND datetime(expires_at) < datetime('now')
  `).run(userId);
}

function formatOrder(row: OrderRow) {
  return {
    id: row.id,
    billId: row.bill_id,
    providerName: row.provider_name,
    consumerNumber: row.consumer_number,
    billingMonth: row.billing_month,
    dueDate: row.due_date,
    amountInr: row.amount_inr,
    amountPaise: row.amount_paise,
    verificationSource: row.verification_source,
    verifiedPayableInr: row.verified_payable_inr,
    paymentGateway: row.payment_gateway,
    gatewayOrderId: row.gateway_order_id,
    gatewayQrId: row.gateway_qr_id,
    gatewayQrImageUrl: row.gateway_qr_image_url,
    preferredMethod: row.preferred_method,
    status: row.status,
    expiresAt: row.expires_at,
    failureReason: row.failure_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function recordVerifiedPaidOutcome(params: {
  order: OrderRow;
  providerPaymentId: string;
  providerOrderId: string | null;
  paymentMethod: string;
  verificationChannel: 'webhook' | 'gateway_fetch' | 'hmac_checkout';
  signatureVerified: boolean;
}): { transactionId: string; receipt: Record<string, unknown> } {
  const existingTx = db
    .prepare('SELECT id FROM payment_transactions WHERE provider_payment_id = ?')
    .get(params.providerPaymentId) as { id: string } | undefined;

  if (existingTx) {
    const existingReceipt = db
      .prepare('SELECT * FROM payment_receipts WHERE transaction_id = ?')
      .get(existingTx.id) as Record<string, unknown> | undefined;
    if (existingReceipt) {
      return { transactionId: existingTx.id, receipt: existingReceipt };
    }
  }

  const paidAt = new Date().toISOString();
  const txId = existingTx?.id || crypto.randomUUID();
  const receiptId = crypto.randomUUID();
  const receiptNumber = `BS-RCPT-${paidAt.slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const receiptPayload = {
    receiptNumber,
    providerName: params.order.provider_name,
    consumerNumber: params.order.consumer_number,
    billingMonth: params.order.billing_month,
    amountInr: params.order.amount_inr,
    providerPaymentId: params.providerPaymentId,
    gatewayOrderId: params.providerOrderId || params.order.gateway_order_id,
    paymentMethod: params.paymentMethod,
    verificationChannel: params.verificationChannel,
    paidAt,
  };

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(`
      UPDATE payment_orders
      SET status = 'Paid', failure_reason = NULL, updated_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `).run(params.order.id, params.order.user_id);

    if (!existingTx) {
      db.prepare(`
        INSERT INTO payment_transactions (
          id, order_id, user_id, bill_id, provider_name, amount_inr, payment_method, status,
          provider_payment_id, provider_order_id, signature_verified, verification_channel, transacted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Paid', ?, ?, ?, ?, ?)
      `).run(
        txId,
        params.order.id,
        params.order.user_id,
        params.order.bill_id,
        params.order.provider_name,
        params.order.amount_inr,
        params.paymentMethod,
        params.providerPaymentId,
        params.providerOrderId || params.order.gateway_order_id,
        params.signatureVerified ? 1 : 0,
        params.verificationChannel,
        paidAt
      );
    }

    const existingReceiptForTx = db
      .prepare('SELECT id, receipt_number, receipt_json FROM payment_receipts WHERE transaction_id = ?')
      .get(txId) as { id: string; receipt_number: string; receipt_json: string } | undefined;

    if (!existingReceiptForTx) {
      db.prepare(`
        INSERT INTO payment_receipts (
          id, receipt_number, transaction_id, order_id, user_id, bill_id,
          provider_name, consumer_number, billing_month, amount_inr,
          provider_payment_id, payment_method, paid_at, receipt_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        receiptId,
        receiptNumber,
        txId,
        params.order.id,
        params.order.user_id,
        params.order.bill_id,
        params.order.provider_name,
        params.order.consumer_number,
        params.order.billing_month,
        params.order.amount_inr,
        params.providerPaymentId,
        params.paymentMethod,
        paidAt,
        JSON.stringify(receiptPayload)
      );
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const savedReceipt = db
    .prepare('SELECT * FROM payment_receipts WHERE transaction_id = ?')
    .get(txId) as Record<string, unknown>;

  return { transactionId: txId, receipt: savedReceipt };
}

function recordFailedOutcome(params: {
  order: OrderRow;
  providerPaymentId?: string | null;
  paymentMethod: string;
  verificationChannel: 'webhook' | 'gateway_fetch' | 'hmac_checkout';
  failureReason: string;
}): void {
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(`
      UPDATE payment_orders
      SET status = 'Failed', failure_reason = ?, updated_at = datetime('now')
      WHERE id = ? AND user_id = ? AND status != 'Paid'
    `).run(params.failureReason, params.order.id, params.order.user_id);

    if (params.providerPaymentId) {
      const existing = db
        .prepare('SELECT id FROM payment_transactions WHERE provider_payment_id = ?')
        .get(params.providerPaymentId);
      if (!existing) {
        db.prepare(`
          INSERT INTO payment_transactions (
            id, order_id, user_id, bill_id, provider_name, amount_inr, payment_method, status,
            provider_payment_id, provider_order_id, signature_verified, verification_channel, failure_reason
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Failed', ?, ?, 1, ?, ?)
        `).run(
          crypto.randomUUID(),
          params.order.id,
          params.order.user_id,
          params.order.bill_id,
          params.order.provider_name,
          params.order.amount_inr,
          params.paymentMethod,
          params.providerPaymentId,
          params.order.gateway_order_id,
          params.verificationChannel,
          params.failureReason
        );
      }
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function paymentsWebhookHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));

    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      res.status(401).json({ error: 'Invalid or unconfigured webhook signature.' });
      return;
    }

    const eventPayload = JSON.parse(rawBody.toString('utf8')) as {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string | null;
            amount?: number;
            status?: string;
            method?: string;
            error_description?: string | null;
          };
        };
        qr_code?: {
          entity?: {
            id?: string;
            status?: string;
          };
        };
      };
    };

    const paymentEntity = eventPayload.payload?.payment?.entity;
    const qrEntity = eventPayload.payload?.qr_code?.entity;

    let order: OrderRow | undefined;
    if (paymentEntity?.order_id) {
      order = db
        .prepare('SELECT * FROM payment_orders WHERE gateway_order_id = ?')
        .get(paymentEntity.order_id) as OrderRow | undefined;
    }
    if (!order && qrEntity?.id) {
      order = db
        .prepare('SELECT * FROM payment_orders WHERE gateway_qr_id = ?')
        .get(qrEntity.id) as OrderRow | undefined;
    }

    if (!order) {
      res.json({ received: true, matched: false });
      return;
    }

    if (
      (eventPayload.event === 'payment.captured' || eventPayload.event === 'qr_code.credited') &&
      paymentEntity?.id &&
      paymentEntity.amount === order.amount_paise
    ) {
      recordVerifiedPaidOutcome({
        order,
        providerPaymentId: paymentEntity.id,
        providerOrderId: paymentEntity.order_id || order.gateway_order_id,
        paymentMethod: paymentEntity.method || order.preferred_method,
        verificationChannel: 'webhook',
        signatureVerified: true,
      });
    } else if (eventPayload.event === 'payment.failed' && paymentEntity?.id) {
      recordFailedOutcome({
        order,
        providerPaymentId: paymentEntity.id,
        paymentMethod: paymentEntity.method || order.preferred_method,
        verificationChannel: 'webhook',
        failureReason: paymentEntity.error_description || 'Payment failed at gateway.',
      });
    } else if (eventPayload.event === 'qr_code.closed' && order.status !== 'Paid') {
      db.prepare(`
        UPDATE payment_orders
        SET status = 'Expired', updated_at = datetime('now')
        WHERE id = ? AND status IN ('Pending', 'Processing')
      `).run(order.id);
    }

    res.json({ received: true, matched: true });
  } catch (err) {
    next(err);
  }
}

router.use(requireAuth);

router.get('/summary', (req: AuthRequest, res) => {
  const userId = req.userId!;
  expireStaleOrdersForUser(userId);

  const bills = db
    .prepare(
      `SELECT id, billing_month, units_kwh, bill_amount_inr, state, provider, due_date, meter_number, is_demo_sample, created_at
       FROM electricity_bills
       WHERE user_id = ?
       ORDER BY billing_month DESC, created_at DESC
       LIMIT 12`
    )
    .all(userId) as Array<{
      id: string;
      billing_month: string;
      units_kwh: number;
      bill_amount_inr: number;
      state: string;
      provider: string | null;
      due_date: string | null;
      meter_number: string | null;
      is_demo_sample: number;
      created_at: string;
    }>;

  const orders = db
    .prepare('SELECT * FROM payment_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 25')
    .all(userId) as unknown as OrderRow[];

  const transactions = db
    .prepare(
      `SELECT id, order_id, bill_id, provider_name, amount_inr, payment_method, status,
              provider_payment_id, provider_order_id, signature_verified, verification_channel, failure_reason, transacted_at
       FROM payment_transactions
       WHERE user_id = ?
       ORDER BY transacted_at DESC
       LIMIT 25`
    )
    .all(userId);

  const receipts = db
    .prepare(
      `SELECT id, receipt_number, transaction_id, order_id, bill_id, provider_name, consumer_number,
              billing_month, amount_inr, provider_payment_id, payment_method, paid_at
       FROM payment_receipts
       WHERE user_id = ?
       ORDER BY paid_at DESC
       LIMIT 25`
    )
    .all(userId) as Array<{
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
    }>;

  const enrichedBills = bills.map((b) => {
    const matchingOrder =
      orders.find((o) => o.bill_id === b.id && o.status === 'Paid') ||
      orders.find((o) => o.bill_id === b.id) ||
      null;
    const matchingReceipt = receipts.find((r) => r.bill_id === b.id) || null;
    const isExpiredByDue =
      !matchingOrder &&
      b.due_date &&
      new Date(`${b.due_date}T23:59:59`).getTime() < Date.now();

    const effectiveStatus: OrderRow['status'] = matchingOrder
      ? matchingOrder.status
      : isExpiredByDue
        ? 'Expired'
        : 'Pending';

    return {
      id: b.id,
      billingMonth: b.billing_month,
      unitsKwh: b.units_kwh,
      billAmountInr: b.bill_amount_inr,
      state: b.state,
      providerName: b.provider || `${b.state} DISCOM`,
      consumerNumber: b.meter_number || '',
      dueDate: b.due_date,
      isDemoSample: b.is_demo_sample === 1,
      paymentStatus: effectiveStatus,
      latestOrderId: matchingOrder?.id || null,
      receiptId: matchingReceipt?.id || null,
      receiptNumber: matchingReceipt?.receipt_number || null,
      officialPortalUrl: resolveOfficialBiller(b.provider || '', b.state).officialPortalUrl,
    };
  });

  res.json({
    gateway: getGatewayCapabilities(),
    billerVerificationConfigured: Boolean(env.bbpsBillerApiUrl && env.bbpsBillerApiKey),
    bills: enrichedBills,
    orders: orders.map(formatOrder),
    transactions,
    receipts,
  });
});

const verifyBillSchema = z.object({
  billId: z.string().trim().optional(),
  providerName: z.string().trim().min(2).max(100),
  consumerNumber: z.string().trim().min(3).max(60),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM format'),
  dueDate: z.string().trim().max(20).optional().default(''),
  amountInr: z.coerce.number().positive().max(500000),
  state: z.string().trim().max(80).optional().default(''),
  saveCorrections: z.boolean().optional().default(true),
});

router.post('/verify-bill', async (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;
    const data = verifyBillSchema.parse(req.body);
    const cleanDue = /^\d{4}-\d{2}-\d{2}$/.test(data.dueDate) ? data.dueDate : null;

    if (data.billId && data.saveCorrections) {
      const ownedBill = db
        .prepare('SELECT id FROM electricity_bills WHERE id = ? AND user_id = ?')
        .get(data.billId, userId);
      if (!ownedBill) {
        throw new AppError('Referenced electricity bill record was not found for this user.', 404, 'BILL_NOT_FOUND');
      }
      db.prepare(`
        UPDATE electricity_bills
        SET provider = ?, meter_number = ?, due_date = COALESCE(?, due_date), bill_amount_inr = ?
        WHERE id = ? AND user_id = ?
      `).run(
        data.providerName,
        data.consumerNumber,
        cleanDue,
        Math.round(data.amountInr),
        data.billId,
        userId
      );
    }

    const paidExisting = db
      .prepare(
        `SELECT o.id, r.id AS receipt_id, r.receipt_number
         FROM payment_orders o
         LEFT JOIN payment_receipts r ON r.order_id = o.id
         WHERE o.user_id = ? AND o.status = 'Paid'
           AND (
             (o.bill_id IS NOT NULL AND o.bill_id = ?)
             OR (LOWER(o.provider_name) = LOWER(?) AND LOWER(o.consumer_number) = LOWER(?) AND o.billing_month = ?)
           )
         LIMIT 1`
      )
      .get(
        userId,
        data.billId || '',
        data.providerName,
        data.consumerNumber,
        data.billingMonth
      ) as { id: string; receipt_id: string | null; receipt_number: string | null } | undefined;

    const billerResult = await verifyElectricityBillWithBiller({
      providerName: data.providerName,
      consumerNumber: data.consumerNumber,
      billingMonth: data.billingMonth,
      enteredAmountInr: data.amountInr,
      state: data.state,
    });

    res.json({
      alreadyPaid: Boolean(paidExisting),
      existingReceiptId: paidExisting?.receipt_id || null,
      existingReceiptNumber: paidExisting?.receipt_number || null,
      verification: billerResult,
      gateway: getGatewayCapabilities(),
    });
  } catch (err) {
    next(err);
  }
});

const createOrderSchema = z.object({
  billId: z.string().trim().optional(),
  providerName: z.string().trim().min(2).max(100),
  consumerNumber: z.string().trim().min(3).max(60),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/),
  dueDate: z.string().trim().max(20).optional().default(''),
  amountInr: z.coerce.number().positive().max(500000),
  state: z.string().trim().max(80).optional().default(''),
  preferredMethod: z.enum(['gpay', 'phonepe', 'upi_app', 'upi_qr', 'netbanking_card']).default('upi_qr'),
  verificationSource: z.enum(['biller_api', 'unverified_manual']).default('unverified_manual'),
  verifiedPayableInr: z.coerce.number().positive().nullable().optional(),
  idempotencyKey: z.string().trim().min(8).max(120),
});

router.post('/orders', async (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;
    const data = createOrderSchema.parse(req.body);
    expireStaleOrdersForUser(userId);

    if (data.billId) {
      const owned = db
        .prepare('SELECT id FROM electricity_bills WHERE id = ? AND user_id = ?')
        .get(data.billId, userId);
      if (!owned) {
        throw new AppError('Bill record not found for this account.', 404, 'BILL_NOT_FOUND');
      }
    }

    // Duplicate payment check
    const alreadyPaid = db
      .prepare(
        `SELECT id FROM payment_orders
         WHERE user_id = ? AND status = 'Paid'
           AND (
             (bill_id IS NOT NULL AND bill_id = ?)
             OR (LOWER(provider_name) = LOWER(?) AND LOWER(consumer_number) = LOWER(?) AND billing_month = ?)
           )
         LIMIT 1`
      )
      .get(
        userId,
        data.billId || '',
        data.providerName,
        data.consumerNumber,
        data.billingMonth
      );

    if (alreadyPaid) {
      throw new AppError(
        'This electricity bill has already been paid. Duplicate payment prevented.',
        409,
        'DUPLICATE_PAYMENT'
      );
    }

    // Idempotency check
    const existingIdempotent = db
      .prepare('SELECT * FROM payment_orders WHERE user_id = ? AND idempotency_key = ?')
      .get(userId, data.idempotencyKey) as OrderRow | undefined;

    if (existingIdempotent && (existingIdempotent.status === 'Pending' || existingIdempotent.status === 'Processing')) {
      const gateway = getGatewayCapabilities();
      const billerInfo = resolveOfficialBiller(data.providerName, data.state);
      res.json({
        order: formatOrder(existingIdempotent),
        gatewayConfigured: gateway.configured,
        gatewayMode: gateway.mode,
        checkoutConfig:
          gateway.configured && existingIdempotent.gateway_order_id
            ? {
                keyId: gateway.publicKeyId,
                razorpayOrderId: existingIdempotent.gateway_order_id,
                amountPaise: existingIdempotent.amount_paise,
                currency: 'INR',
                mode: gateway.mode,
              }
            : null,
        qrCode: existingIdempotent.gateway_qr_image_url
          ? {
              qrId: existingIdempotent.gateway_qr_id,
              imageUrl: existingIdempotent.gateway_qr_image_url,
              expiresAt: existingIdempotent.expires_at,
            }
          : null,
        billerInfo,
      });
      return;
    }

    const payableInr =
      data.verificationSource === 'biller_api' && data.verifiedPayableInr
        ? Math.round(data.verifiedPayableInr)
        : Math.round(data.amountInr);
    const amountPaise = payableInr * 100;
    const orderId = crypto.randomUUID();
    const cleanDue = /^\d{4}-\d{2}-\d{2}$/.test(data.dueDate) ? data.dueDate : null;
    const gateway = getGatewayCapabilities();
    const billerInfo = resolveOfficialBiller(data.providerName, data.state);

    if (!gateway.configured) {
      db.prepare(`
        INSERT INTO payment_orders (
          id, user_id, bill_id, provider_name, consumer_number, billing_month, due_date,
          amount_inr, amount_paise, verification_source, verified_payable_inr,
          payment_gateway, preferred_method, idempotency_key, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'razorpay_unconfigured', ?, ?, 'Pending')
      `).run(
        orderId,
        userId,
        data.billId || null,
        data.providerName,
        data.consumerNumber,
        data.billingMonth,
        cleanDue,
        payableInr,
        amountPaise,
        data.verificationSource,
        data.verifiedPayableInr ?? null,
        data.preferredMethod,
        data.idempotencyKey
      );

      const saved = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(orderId) as unknown as OrderRow;
      res.status(201).json({
        order: formatOrder(saved),
        gatewayConfigured: false,
        gatewayMode: 'unconfigured',
        checkoutConfig: null,
        qrCode: null,
        billerInfo,
        requiredConfig: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'],
      });
      return;
    }

    const receiptRef = `bs_${orderId.slice(0, 12)}`;
    const rzpOrder = await createRazorpayOrder({
      amountPaise,
      receiptRef,
      notes: {
        bijlisenseOrderId: orderId,
        providerName: data.providerName,
        consumerNumber: data.consumerNumber,
        billingMonth: data.billingMonth,
      },
    });

    let qrId: string | null = null;
    let qrImageUrl: string | null = null;
    let expiresAtIso: string | null = null;

    if (data.preferredMethod === 'upi_qr') {
      try {
        const closeByUnix = Math.floor(Date.now() / 1000) + 15 * 60;
        const qr = await createRazorpayUpiQr({
          name: `${data.providerName} Bill`,
          description: `Electricity Bill ${data.billingMonth} · ${data.consumerNumber}`,
          amountPaise,
          closeByUnix,
          notes: {
            bijlisenseOrderId: orderId,
            razorpayOrderId: rzpOrder.id,
            consumerNumber: data.consumerNumber,
          },
        });
        qrId = qr.id;
        qrImageUrl = qr.image_url;
        expiresAtIso = new Date(qr.close_by * 1000).toISOString();
      } catch {
        // Standalone Razorpay QR Codes REST add-on may not be enabled on test accounts;
        // Standard Razorpay Checkout still displays a live UPI QR option natively.
        qrId = null;
        qrImageUrl = null;
        expiresAtIso = null;
      }
    }

    db.prepare(`
      INSERT INTO payment_orders (
        id, user_id, bill_id, provider_name, consumer_number, billing_month, due_date,
        amount_inr, amount_paise, verification_source, verified_payable_inr,
        payment_gateway, gateway_order_id, gateway_qr_id, gateway_qr_image_url,
        preferred_method, idempotency_key, status, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'razorpay', ?, ?, ?, ?, ?, 'Pending', ?)
    `).run(
      orderId,
      userId,
      data.billId || null,
      data.providerName,
      data.consumerNumber,
      data.billingMonth,
      cleanDue,
      payableInr,
      amountPaise,
      data.verificationSource,
      data.verifiedPayableInr ?? null,
      rzpOrder.id,
      qrId,
      qrImageUrl,
      data.preferredMethod,
      data.idempotencyKey,
      expiresAtIso
    );

    const saved = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(orderId) as unknown as OrderRow;

    res.status(201).json({
      order: formatOrder(saved),
      gatewayConfigured: true,
      gatewayMode: gateway.mode,
      checkoutConfig: {
        keyId: gateway.publicKeyId,
        razorpayOrderId: rzpOrder.id,
        amountPaise,
        currency: 'INR',
        mode: gateway.mode,
      },
      qrCode: qrImageUrl
        ? {
            qrId,
            imageUrl: qrImageUrl,
            expiresAt: expiresAtIso,
          }
        : null,
      billerInfo,
    });
  } catch (err) {
    next(err);
  }
});

const verifyPaymentSchema = z.object({
  orderId: z.string().uuid(),
  razorpayOrderId: z.string().trim().min(6),
  razorpayPaymentId: z.string().trim().min(6),
  razorpaySignature: z.string().trim().min(16),
});

router.post('/verify', async (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;
    const data = verifyPaymentSchema.parse(req.body);

    const order = db
      .prepare('SELECT * FROM payment_orders WHERE id = ? AND user_id = ?')
      .get(data.orderId, userId) as OrderRow | undefined;

    if (!order) {
      throw new AppError('Payment order not found.', 404, 'ORDER_NOT_FOUND');
    }

    if (order.status === 'Paid') {
      const receipt = db
        .prepare('SELECT * FROM payment_receipts WHERE order_id = ? AND user_id = ? LIMIT 1')
        .get(order.id, userId);
      res.json({ verified: true, order: formatOrder(order), receipt });
      return;
    }

    if (!order.gateway_order_id || order.gateway_order_id !== data.razorpayOrderId) {
      throw new AppError('Order reference mismatch. Verification rejected.', 400, 'ORDER_MISMATCH');
    }

    if (!verifyRazorpayCheckoutSignature(data)) {
      recordFailedOutcome({
        order,
        providerPaymentId: data.razorpayPaymentId,
        paymentMethod: order.preferred_method,
        verificationChannel: 'hmac_checkout',
        failureReason: 'Payment signature verification failed.',
      });
      throw new AppError('Invalid payment signature. Bill has not been marked as Paid.', 400, 'INVALID_PAYMENT_SIGNATURE');
    }

    // Server-to-server confirmation from Razorpay before marking Paid
    const gatewayPayment = await fetchRazorpayPayment(data.razorpayPaymentId);
    if (
      gatewayPayment.order_id !== order.gateway_order_id ||
      gatewayPayment.amount !== order.amount_paise
    ) {
      throw new AppError('Gateway payment amount or order mismatch.', 400, 'GATEWAY_AMOUNT_MISMATCH');
    }

    if (gatewayPayment.status === 'captured') {
      const outcome = recordVerifiedPaidOutcome({
        order,
        providerPaymentId: gatewayPayment.id,
        providerOrderId: gatewayPayment.order_id,
        paymentMethod: gatewayPayment.method || order.preferred_method,
        verificationChannel: 'hmac_checkout',
        signatureVerified: true,
      });
      const updated = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(order.id) as unknown as OrderRow;
      res.json({ verified: true, order: formatOrder(updated), receipt: outcome.receipt });
      return;
    }

    if (gatewayPayment.status === 'authorized' || gatewayPayment.status === 'created') {
      db.prepare(`
        UPDATE payment_orders
        SET status = 'Processing', updated_at = datetime('now')
        WHERE id = ? AND user_id = ?
      `).run(order.id, userId);
      const updated = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(order.id) as unknown as OrderRow;
      res.json({
        verified: false,
        order: formatOrder(updated),
        message: 'Payment is currently Processing at the gateway. Please sync status shortly.',
      });
      return;
    }

    recordFailedOutcome({
      order,
      providerPaymentId: gatewayPayment.id,
      paymentMethod: gatewayPayment.method || order.preferred_method,
      verificationChannel: 'gateway_fetch',
      failureReason: gatewayPayment.error_description || `Gateway reported status: ${gatewayPayment.status}`,
    });
    const failedOrder = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(order.id) as unknown as OrderRow;
    res.status(400).json({
      verified: false,
      order: formatOrder(failedOrder),
      error: failedOrder.failure_reason || 'Payment failed at gateway.',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/orders/:id/sync-status', async (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;
    expireStaleOrdersForUser(userId);

    const order = db
      .prepare('SELECT * FROM payment_orders WHERE id = ? AND user_id = ?')
      .get(req.params.id, userId) as OrderRow | undefined;

    if (!order) {
      throw new AppError('Payment order not found.', 404, 'ORDER_NOT_FOUND');
    }

    if (order.status === 'Paid') {
      const receipt = db
        .prepare('SELECT * FROM payment_receipts WHERE order_id = ? AND user_id = ? LIMIT 1')
        .get(order.id, userId);
      res.json({ order: formatOrder(order), receipt });
      return;
    }

    const gateway = getGatewayCapabilities();
    if (!gateway.configured || (!order.gateway_order_id && !order.gateway_qr_id)) {
      res.json({
        order: formatOrder(order),
        receipt: null,
        message: 'Gateway credentials are not configured on the server to query live payment status.',
      });
      return;
    }

    const items = order.gateway_qr_id
      ? (await fetchRazorpayQrPayments(order.gateway_qr_id)).items
      : (await fetchRazorpayOrderPayments(order.gateway_order_id!)).items;

    const captured = items.find((p) => p.status === 'captured' && p.amount === order.amount_paise);
    if (captured) {
      const outcome = recordVerifiedPaidOutcome({
        order,
        providerPaymentId: captured.id,
        providerOrderId: order.gateway_order_id,
        paymentMethod: captured.method || order.preferred_method,
        verificationChannel: 'gateway_fetch',
        signatureVerified: true,
      });
      const updated = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(order.id) as unknown as OrderRow;
      res.json({ order: formatOrder(updated), receipt: outcome.receipt });
      return;
    }

    const processing = items.find((p) => p.status === 'authorized' || p.status === 'created');
    if (processing) {
      db.prepare(`
        UPDATE payment_orders SET status = 'Processing', updated_at = datetime('now')
        WHERE id = ? AND user_id = ?
      `).run(order.id, userId);
    } else {
      const failed = items.find((p) => p.status === 'failed');
      if (failed) {
        recordFailedOutcome({
          order,
          providerPaymentId: failed.id,
          paymentMethod: failed.method || order.preferred_method,
          verificationChannel: 'gateway_fetch',
          failureReason: failed.error_description || 'UPI / Gateway payment failed.',
        });
      }
    }

    const updated = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(order.id) as unknown as OrderRow;
    res.json({ order: formatOrder(updated), receipt: null });
  } catch (err) {
    next(err);
  }
});

router.get('/history', (req: AuthRequest, res) => {
  const userId = req.userId!;
  expireStaleOrdersForUser(userId);

  const orders = db
    .prepare('SELECT * FROM payment_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(userId) as unknown as OrderRow[];
  const transactions = db
    .prepare('SELECT * FROM payment_transactions WHERE user_id = ? ORDER BY transacted_at DESC LIMIT 50')
    .all(userId);
  const receipts = db
    .prepare('SELECT * FROM payment_receipts WHERE user_id = ? ORDER BY paid_at DESC LIMIT 50')
    .all(userId);

  res.json({ orders: orders.map(formatOrder), transactions, receipts });
});

router.get('/receipts/:id', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const receipt = db
    .prepare('SELECT * FROM payment_receipts WHERE id = ? AND user_id = ?')
    .get(req.params.id, userId);

  if (!receipt) {
    res.status(404).json({ error: 'Payment receipt not found.' });
    return;
  }

  res.json({ receipt });
});

export default router;
