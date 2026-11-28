import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import {
  buildClearlyLabelledDemoSampleBill,
  fetchElectricityBillFromProvider,
  isLiveBbpsConfigured,
  normalizeIndianMobileNumber,
  verifyProviderOtpAndFetchBill,
} from '../services/bbpsFetchService.ts';
import type { FetchedElectricityBill } from '../services/bbpsFetchService.ts';
import { calculateIndicativeSolarMetrics } from '../services/energyMath.ts';
import { analyzeFetchedBillWithGemini } from '../services/geminiService.ts';
import { calculateSlabBreakdown } from '../services/tariffSlabs.ts';

const router = Router();
router.use(requireAuth);

const fetchRequestSchema = z.object({
  state: z.string().trim().min(2, 'Please select your state.').max(80),
  providerName: z.string().trim().min(2, 'Please select or enter your electricity provider.').max(120),
  consumerNumber: z
    .string()
    .trim()
    .min(5, 'Consumer / bill number must be at least 5 characters.')
    .max(35, 'Consumer / bill number is too long.')
    .regex(/^[A-Za-z0-9/_-]+$/, 'Consumer / bill number can only contain letters, numbers, -, _, or /.'),
  mobileNumber: z.string().trim().min(10, 'Please enter a valid 10-digit Indian mobile number.').max(20),
  useDemoSample: z.boolean().optional().default(false),
});

const verifyOtpSchema = z.object({
  otpSessionId: z.string().trim().min(4).max(120),
  otp: z.string().trim().regex(/^\d{4,8}$/, 'Please enter the numeric OTP sent by your electricity provider.'),
  state: z.string().trim().min(2).max(80),
  providerName: z.string().trim().min(2).max(120),
  consumerNumber: z
    .string()
    .trim()
    .min(5)
    .max(35)
    .regex(/^[A-Za-z0-9/_-]+$/),
  mobileNumber: z.string().trim().min(10).max(20),
});

const analyzeFetchedSchema = z.object({
  fetchedBillId: z.string().uuid().optional().nullable(),
  state: z.string().trim().min(2).max(80),
  providerName: z.string().trim().min(2).max(120),
  consumerNumber: z.string().trim().max(40).optional().default(''),
  billNumber: z.string().trim().max(60).optional().nullable(),
  billingPeriod: z.string().trim().max(80).optional().nullable(),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/).optional().nullable(),
  unitsKwh: z.coerce.number().positive('Units consumed must be greater than 0.').max(20000),
  billAmountInr: z.coerce.number().positive('Bill amount must be greater than ₹0.').max(500000),
  dueDate: z.string().trim().max(30).optional().nullable(),
  billStatus: z.string().trim().max(60).optional().nullable(),
  isDemoSample: z.boolean().optional().default(false),
  language: z.enum(['en', 'hi']).optional().default('en'),
});

function persistFetchedBill(userId: string, bill: FetchedElectricityBill): FetchedElectricityBill {
  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO fetched_bills (
      id, user_id, source, state, provider_name, biller_id, consumer_number, masked_mobile,
      consumer_name, bill_number, billing_period, billing_month, units_kwh, bill_amount_inr,
      due_date, bill_status, biller_ref_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    userId,
    bill.source,
    bill.state,
    bill.providerName,
    bill.billerId,
    bill.consumerNumber,
    bill.maskedMobile,
    bill.consumerName,
    bill.billNumber,
    bill.billingPeriod,
    bill.billingMonth,
    bill.unitsKwh,
    bill.billAmountInr,
    bill.dueDate,
    bill.billStatus,
    bill.billerRefId
  );
  return { ...bill, id };
}

router.get('/status', (_req: AuthRequest, res) => {
  res.json({
    liveBbpsConfigured: isLiveBbpsConfigured(),
  });
});

router.post('/fetch', async (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;
    const data = fetchRequestSchema.parse(req.body);

    const normalizedMobile = normalizeIndianMobileNumber(data.mobileNumber);
    if (!normalizedMobile) {
      throw new AppError(
        'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
        400,
        'INVALID_MOBILE'
      );
    }

    if (data.useDemoSample) {
      if (isLiveBbpsConfigured()) {
        throw new AppError(
          'Live BBPS bill fetch is configured. Please fetch directly from your authorized provider.',
          400,
          'LIVE_BBPS_ACTIVE'
        );
      }
      const demoResult = buildClearlyLabelledDemoSampleBill({
        state: data.state,
        providerName: data.providerName,
        consumerNumber: data.consumerNumber,
        normalizedMobile,
      });
      if (demoResult.mode === 'fetched') {
        demoResult.bill = persistFetchedBill(userId, demoResult.bill);
      }
      res.json(demoResult);
      return;
    }

    let result;
    try {
      result = await fetchElectricityBillFromProvider({
        state: data.state,
        providerName: data.providerName,
        consumerNumber: data.consumerNumber,
        normalizedMobile,
      });
    } catch (providerErr) {
      throw new AppError(
        providerErr instanceof Error ? providerErr.message : 'Unable to fetch bill from electricity provider.',
        502,
        'BBPS_FETCH_FAILED'
      );
    }

    if (result.mode === 'fetched') {
      result.bill = persistFetchedBill(userId, result.bill);
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/verify-otp', async (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;
    const data = verifyOtpSchema.parse(req.body);

    const normalizedMobile = normalizeIndianMobileNumber(data.mobileNumber);
    if (!normalizedMobile) {
      throw new AppError('Please enter a valid 10-digit Indian mobile number.', 400, 'INVALID_MOBILE');
    }

    let result;
    try {
      result = await verifyProviderOtpAndFetchBill({
        otpSessionId: data.otpSessionId,
        otp: data.otp,
        state: data.state,
        providerName: data.providerName,
        consumerNumber: data.consumerNumber,
        normalizedMobile,
      });
    } catch (providerErr) {
      throw new AppError(
        providerErr instanceof Error ? providerErr.message : 'Provider OTP verification failed.',
        400,
        'BBPS_OTP_FAILED'
      );
    }

    if (result.mode === 'fetched') {
      result.bill = persistFetchedBill(userId, result.bill);
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/analyze', async (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;
    const data = analyzeFetchedSchema.parse(req.body);

    const profile = db
      .prepare('SELECT city, family_members, rooftop_area_sqft, roof_type FROM user_profiles WHERE user_id = ?')
      .get(userId) as
      | { city: string; family_members: number; rooftop_area_sqft: number | null; roof_type: string | null }
      | undefined;

    const familyMembers = profile?.family_members || 4;
    const city = profile?.city || data.state;
    const billingMonth =
      data.billingMonth && /^\d{4}-\d{2}$/.test(data.billingMonth)
        ? data.billingMonth
        : new Date().toISOString().slice(0, 7);

    // Fetch genuine previous bills for this user only (never fabricated)
    const priorBills = db
      .prepare(
        `SELECT billing_month, units_kwh, bill_amount_inr, is_demo_sample
         FROM electricity_bills
         WHERE user_id = ? AND is_demo_sample = 0
         ORDER BY billing_month DESC, created_at DESC
         LIMIT 5`
      )
      .all(userId) as Array<{
        billing_month: string;
        units_kwh: number;
        bill_amount_inr: number;
        is_demo_sample: number;
      }>;

    const previousBillRow =
      priorBills.find((b) => b.billing_month !== billingMonth) || priorBills[0] || null;

    const previousBill = previousBillRow
      ? {
          billingMonth: previousBillRow.billing_month,
          unitsKwh: previousBillRow.units_kwh,
          billAmountInr: previousBillRow.bill_amount_inr,
          unitsDeltaKwh: Number((data.unitsKwh - previousBillRow.units_kwh).toFixed(1)),
          billDeltaInr: Math.round(data.billAmountInr - previousBillRow.bill_amount_inr),
          unitsDeltaPct:
            previousBillRow.units_kwh > 0
              ? Number((((data.unitsKwh - previousBillRow.units_kwh) / previousBillRow.units_kwh) * 100).toFixed(1))
              : null,
          billDeltaPct:
            previousBillRow.bill_amount_inr > 0
              ? Number(
                  (((data.billAmountInr - previousBillRow.bill_amount_inr) / previousBillRow.bill_amount_inr) * 100).toFixed(
                    1
                  )
                )
              : null,
        }
      : null;

    const slabBreakdown = calculateSlabBreakdown(data.state, data.unitsKwh);
    const solarMetrics = calculateIndicativeSolarMetrics({
      state: data.state,
      city,
      monthlyKwh: data.unitsKwh,
      monthlyBillInr: data.billAmountInr,
      rooftopAreaSqft: profile?.rooftop_area_sqft ?? null,
      roofType: profile?.roof_type ?? null,
      includePmSuryaGhar: true,
    });

    const aiAnalysis = await analyzeFetchedBillWithGemini({
      state: data.state,
      providerName: data.providerName,
      billingPeriod: data.billingPeriod || null,
      billingMonth,
      unitsKwh: data.unitsKwh,
      billAmountInr: data.billAmountInr,
      dueDate: data.dueDate || null,
      billStatus: data.billStatus || null,
      familyMembers,
      language: data.language,
      previousBill: previousBill
        ? {
            billingMonth: previousBill.billingMonth,
            unitsKwh: previousBill.unitsKwh,
            billAmountInr: previousBill.billAmountInr,
          }
        : null,
      indicativeSolar: {
        recommendedKw: solarMetrics.recommendedKw,
        monthlyGenerationKwh: solarMetrics.monthlyGenerationKwh,
        monthlySavingMinInr: solarMetrics.monthlySavingMinInr,
        monthlySavingMaxInr: solarMetrics.monthlySavingMaxInr,
        centralSubsidyInr: solarMetrics.centralSubsidyInr,
      },
    });

    const avgDailyKwh = Number((data.unitsKwh / 30).toFixed(2));
    const effectiveRateInr = Number((data.billAmountInr / data.unitsKwh).toFixed(2));
    const cleanDueDate = data.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(data.dueDate) ? data.dueDate : null;
    const isDemoInt = data.isDemoSample ? 1 : 0;

    // Persist non-demo analyzed bills into user history so future fetches can compare accurately
    let savedAnalysisId: string | null = null;
    let savedBillId: string | null = null;
    if (!data.isDemoSample) {
      savedBillId = crypto.randomUUID();
      savedAnalysisId = crypto.randomUUID();

      db.prepare(`
        INSERT INTO electricity_bills (
          id, user_id, billing_month, billing_days, units_kwh, bill_amount_inr,
          state, provider, family_members, due_date, meter_number, notes, is_demo_sample
        ) VALUES (?, ?, ?, 30, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        savedBillId,
        userId,
        billingMonth,
        data.unitsKwh,
        data.billAmountInr,
        data.state,
        data.providerName,
        familyMembers,
        cleanDueDate,
        data.consumerNumber || null,
        data.billNumber ? `Bill #${data.billNumber}` : 'Fetched via Fetch & Analyze Bill',
        isDemoInt
      );

      db.prepare(`
        INSERT INTO electricity_analyses (
          id, user_id, bill_id, billing_month, billing_days, units_kwh, bill_amount_inr,
          state, provider, family_members, avg_daily_kwh, effective_rate_inr, efficiency_label,
          high_consumption_areas, plain_summary, saving_suggestions, ai_generated, is_demo_sample
        ) VALUES (?, ?, ?, ?, 30, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(
        savedAnalysisId,
        userId,
        savedBillId,
        billingMonth,
        data.unitsKwh,
        data.billAmountInr,
        data.state,
        data.providerName,
        familyMembers,
        avgDailyKwh,
        effectiveRateInr,
        aiAnalysis.efficiencyLabel,
        JSON.stringify(
          aiAnalysis.possibleIncreaseReasons.map((r) => ({
            area: r.factor,
            estimatedSharePercent: 0,
            reason: r.explanation,
          }))
        ),
        aiAnalysis.consumptionSummary,
        JSON.stringify(aiAnalysis.savingSuggestions),
        isDemoInt
      );

      if (data.fetchedBillId) {
        db.prepare('UPDATE fetched_bills SET analysis_id = ? WHERE id = ? AND user_id = ?').run(
          savedAnalysisId,
          data.fetchedBillId,
          userId
        );
      }
    }

    res.json({
      analysisId: savedAnalysisId,
      billId: savedBillId,
      isDemoSample: data.isDemoSample,
      language: data.language,
      metrics: {
        billingMonth,
        unitsKwh: data.unitsKwh,
        billAmountInr: data.billAmountInr,
        avgDailyKwh,
        effectiveRateInr,
      },
      previousBill,
      slabBreakdown,
      indicativeSolar: {
        recommendedKw: solarMetrics.recommendedKw,
        monthlyGenerationKwh: solarMetrics.monthlyGenerationKwh,
        monthlySavingMinInr: solarMetrics.monthlySavingMinInr,
        monthlySavingMaxInr: solarMetrics.monthlySavingMaxInr,
        centralSubsidyInr: solarMetrics.centralSubsidyInr,
        disclaimer: solarMetrics.assumptions.disclaimer,
      },
      ai: aiAnalysis,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
