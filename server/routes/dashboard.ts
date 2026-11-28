import { Router } from 'express';
import { db } from '../db/index.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';

const router = Router();

router.use(requireAuth);

router.get('/overview', (req: AuthRequest, res) => {
  const userId = req.userId!;

  const bills = db
    .prepare(
      `SELECT id, billing_month, units_kwh, bill_amount_inr, state, provider, due_date, meter_number, is_demo_sample, created_at
       FROM electricity_bills
       WHERE user_id = ?
       ORDER BY billing_month DESC, created_at DESC`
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

  const latestBill = bills[0] ?? null;
  const previousBill = bills[1] ?? null;

  const latestAnalysis = db
    .prepare(
      `SELECT id, efficiency_label, avg_daily_kwh, effective_rate_inr, plain_summary, high_consumption_areas, is_demo_sample
       FROM electricity_analyses
       WHERE user_id = ?
       ORDER BY billing_month DESC, created_at DESC
       LIMIT 1`
    )
    .get(userId) as
    | {
        id: string;
        efficiency_label: string;
        avg_daily_kwh: number;
        effective_rate_inr: number;
        plain_summary: string;
        high_consumption_areas: string;
        is_demo_sample: number;
      }
    | undefined;

  const activeRecs = db
    .prepare(
      `SELECT estimated_kwh_saving, estimated_inr_saving, is_demo_sample
       FROM energy_recommendations
       WHERE user_id = ? AND status = 'active'`
    )
    .all(userId) as Array<{ estimated_kwh_saving: number; estimated_inr_saving: number; is_demo_sample: number }>;

  const estMonthlySavingsInr = Math.round(
    activeRecs.reduce((acc, r) => acc + r.estimated_inr_saving, 0)
  );
  const estMonthlySavingsKwh = Math.round(
    activeRecs.reduce((acc, r) => acc + r.estimated_kwh_saving, 0)
  );

  const latestSolar = db
    .prepare(
      `SELECT id, recommended_kw, monthly_generation_kwh, monthly_saving_min_inr, monthly_saving_max_inr, payback_years_min, payback_years_max, is_demo_sample
       FROM solar_estimates
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .get(userId) as
    | {
        id: string;
        recommended_kw: number;
        monthly_generation_kwh: number;
        monthly_saving_min_inr: number;
        monthly_saving_max_inr: number;
        payback_years_min: number;
        payback_years_max: number;
        is_demo_sample: number;
      }
    | undefined;

  const appliances = latestAnalysis
    ? (db
        .prepare(
          `SELECT name, quantity, daily_hours, wattage, star_rating, estimated_monthly_kwh
           FROM appliances
           WHERE user_id = ? AND analysis_id = ?
           ORDER BY estimated_monthly_kwh DESC`
        )
        .all(userId, latestAnalysis.id) as Array<{
          name: string;
          quantity: number;
          daily_hours: number;
          wattage: number;
          star_rating: number;
          estimated_monthly_kwh: number;
        }>)
    : [];

  let monthOverMonthKwhChangePct: number | null = null;
  let monthOverMonthBillChangePct: number | null = null;
  if (latestBill && previousBill && previousBill.units_kwh > 0 && previousBill.bill_amount_inr > 0) {
    monthOverMonthKwhChangePct = Number(
      (((latestBill.units_kwh - previousBill.units_kwh) / previousBill.units_kwh) * 100).toFixed(1)
    );
    monthOverMonthBillChangePct = Number(
      (((latestBill.bill_amount_inr - previousBill.bill_amount_inr) / previousBill.bill_amount_inr) * 100).toFixed(1)
    );
  }

  const containsDemoData = Boolean(
    (latestBill && latestBill.is_demo_sample === 1) ||
      (latestSolar && latestSolar.is_demo_sample === 1) ||
      activeRecs.some((r) => r.is_demo_sample === 1)
  );

  res.json({
    hasRealData: bills.some((b) => b.is_demo_sample === 0),
    containsDemoData,
    totalBillsCount: bills.length,
    latestBill: latestBill
      ? {
          id: latestBill.id,
          billingMonth: latestBill.billing_month,
          unitsKwh: latestBill.units_kwh,
          billAmountInr: latestBill.bill_amount_inr,
          avgDailyKwh: Number((latestBill.units_kwh / 30).toFixed(2)),
          effectiveRateInr: Number((latestBill.bill_amount_inr / Math.max(1, latestBill.units_kwh)).toFixed(2)),
          state: latestBill.state,
          provider: latestBill.provider,
          dueDate: latestBill.due_date,
          meterNumber: latestBill.meter_number,
          isDemoSample: latestBill.is_demo_sample === 1,
        }
      : null,
    previousBill: previousBill
      ? {
          billingMonth: previousBill.billing_month,
          unitsKwh: previousBill.units_kwh,
          billAmountInr: previousBill.bill_amount_inr,
        }
      : null,
    monthOverMonthKwhChangePct,
    monthOverMonthBillChangePct,
    estimatedMonthlySavingsInr: estMonthlySavingsInr,
    estimatedMonthlySavingsKwh: estMonthlySavingsKwh,
    efficiencyLabel: latestAnalysis?.efficiency_label || (latestBill ? 'Calculated' : 'No Data Yet'),
    latestSummary: latestAnalysis?.plain_summary || null,
    highConsumptionAreas: latestAnalysis ? JSON.parse(latestAnalysis.high_consumption_areas) : [],
    appliances,
    solarOpportunity: latestSolar
      ? {
          recommendedKw: latestSolar.recommended_kw,
          monthlyGenerationKwh: latestSolar.monthly_generation_kwh,
          monthlySavingMinInr: latestSolar.monthly_saving_min_inr,
          monthlySavingMaxInr: latestSolar.monthly_saving_max_inr,
          paybackYearsMin: latestSolar.payback_years_min,
          paybackYearsMax: latestSolar.payback_years_max,
          isDemoSample: latestSolar.is_demo_sample === 1,
        }
      : null,
  });
});

router.get('/consumption', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const monthsLimit = Math.min(24, Math.max(1, Number(req.query.months) || 6));

  const rows = db
    .prepare(
      `SELECT billing_month, units_kwh, bill_amount_inr, is_demo_sample
       FROM electricity_bills
       WHERE user_id = ?
       ORDER BY billing_month DESC, created_at DESC
       LIMIT ?`
    )
    .all(userId, monthsLimit) as Array<{
      billing_month: string;
      units_kwh: number;
      bill_amount_inr: number;
      is_demo_sample: number;
    }>;

  const series = rows
    .slice()
    .reverse()
    .map((row) => ({
      month: row.billing_month,
      unitsKwh: row.units_kwh,
      billAmountInr: row.bill_amount_inr,
      avgDailyKwh: Number((row.units_kwh / 30).toFixed(2)),
      effectiveRateInr: Number((row.bill_amount_inr / Math.max(1, row.units_kwh)).toFixed(2)),
      isDemoSample: row.is_demo_sample === 1,
    }));

  res.json({ series });
});

export default router;
