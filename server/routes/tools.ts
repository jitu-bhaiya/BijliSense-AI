import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { calculateSlabBreakdown } from '../services/tariffSlabs.ts';

const router = Router();
router.use(requireAuth);

const slabPreviewSchema = z.object({
  state: z.string().trim().min(2).max(80),
  unitsKwh: z.coerce.number().min(0).max(50000),
});

const meterReadingSchema = z.object({
  readingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  openingReading: z.coerce.number().min(0).max(999999),
  currentReading: z.coerce.number().min(0).max(999999),
  daysElapsed: z.coerce.number().int().min(1).max(60),
  state: z.string().trim().min(2).max(80),
  notes: z.string().trim().max(300).optional().default(''),
});

const alertsConfigSchema = z.object({
  dailyKwhBudget: z.coerce.number().min(1).max(200),
  monthlyInrBudget: z.coerce.number().min(100).max(100000),
  nextDueDate: z.string().trim().max(20).nullable().optional(),
  nextDueAmount: z.coerce.number().min(0).max(500000).nullable().optional(),
  reminderDaysBefore: z.coerce.number().int().min(1).max(15).default(3),
});

const whatIfSchema = z.object({
  state: z.string().trim().min(2).max(80),
  currentUnits: z.coerce.number().min(1).max(50000),
  reductionKwh: z.coerce.number().min(0).max(50000),
});

router.post('/slab-preview', (req: AuthRequest, res, next) => {
  try {
    const data = slabPreviewSchema.parse(req.body);
    const result = calculateSlabBreakdown(data.state, data.unitsKwh);
    res.json({ slab: result });
  } catch (err) {
    next(err);
  }
});

router.post('/what-if', (req: AuthRequest, res, next) => {
  try {
    const data = whatIfSchema.parse(req.body);
    const currentSlab = calculateSlabBreakdown(data.state, data.currentUnits);
    const simulatedUnits = Math.max(0, Math.round(data.currentUnits - data.reductionKwh));
    const simulatedSlab = calculateSlabBreakdown(data.state, simulatedUnits);
    const rupeesSavedInr = Math.max(0, currentSlab.estimatedTotalInr - simulatedSlab.estimatedTotalInr);
    const pctReduction =
      currentSlab.estimatedTotalInr > 0
        ? Math.round((rupeesSavedInr / currentSlab.estimatedTotalInr) * 100)
        : 0;

    res.json({
      currentSlab,
      simulatedSlab,
      rupeesSavedInr,
      pctReduction,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/meter-readings', (req: AuthRequest, res) => {
  const rows = db
    .prepare(
      `SELECT id, reading_date, opening_reading, current_reading, days_elapsed, daily_kwh,
              projected_monthly_kwh, projected_bill_inr, state, notes, created_at
       FROM meter_readings
       WHERE user_id = ?
       ORDER BY reading_date DESC, created_at DESC
       LIMIT 20`
    )
    .all(req.userId!) as Array<{
      id: string;
      reading_date: string;
      opening_reading: number;
      current_reading: number;
      days_elapsed: number;
      daily_kwh: number;
      projected_monthly_kwh: number;
      projected_bill_inr: number;
      state: string;
      notes: string | null;
      created_at: string;
    }>;

  res.json({
    readings: rows.map((r) => ({
      id: r.id,
      readingDate: r.reading_date,
      openingReading: r.opening_reading,
      currentReading: r.current_reading,
      unitsConsumedSoFar: Number((r.current_reading - r.opening_reading).toFixed(1)),
      daysElapsed: r.days_elapsed,
      dailyKwh: r.daily_kwh,
      projectedMonthlyKwh: r.projected_monthly_kwh,
      projectedBillInr: r.projected_bill_inr,
      state: r.state,
      notes: r.notes || '',
      slab: calculateSlabBreakdown(r.state, r.projected_monthly_kwh),
      createdAt: r.created_at,
    })),
  });
});

router.post('/meter-readings', (req: AuthRequest, res, next) => {
  try {
    const data = meterReadingSchema.parse(req.body);
    if (data.currentReading < data.openingReading) {
      throw new AppError('Current meter reading must be greater than or equal to opening reading.', 400, 'INVALID_READING');
    }

    const unitsConsumedSoFar = Number((data.currentReading - data.openingReading).toFixed(1));
    const dailyKwh = Number((unitsConsumedSoFar / data.daysElapsed).toFixed(2));
    const projectedMonthlyKwh = Math.round(dailyKwh * 30);
    const slab = calculateSlabBreakdown(data.state, projectedMonthlyKwh);
    const id = crypto.randomUUID();

    db.prepare(`
      INSERT INTO meter_readings (
        id, user_id, reading_date, opening_reading, current_reading, days_elapsed,
        daily_kwh, projected_monthly_kwh, projected_bill_inr, state, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      req.userId!,
      data.readingDate,
      data.openingReading,
      data.currentReading,
      data.daysElapsed,
      dailyKwh,
      projectedMonthlyKwh,
      slab.estimatedTotalInr,
      data.state,
      data.notes || ''
    );

    res.status(201).json({
      reading: {
        id,
        readingDate: data.readingDate,
        openingReading: data.openingReading,
        currentReading: data.currentReading,
        unitsConsumedSoFar,
        daysElapsed: data.daysElapsed,
        dailyKwh,
        projectedMonthlyKwh,
        projectedBillInr: slab.estimatedTotalInr,
        state: data.state,
        notes: data.notes || '',
        slab,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/meter-readings/:id', (req: AuthRequest, res) => {
  const result = db
    .prepare('DELETE FROM meter_readings WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.userId!);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Meter reading not found.' });
    return;
  }
  res.json({ deleted: true, id: req.params.id });
});

router.get('/alerts', (req: AuthRequest, res) => {
  const userId = req.userId!;

  const configRow = db
    .prepare(
      `SELECT daily_kwh_budget, monthly_inr_budget, next_due_date, next_due_amount, reminder_days_before
       FROM bill_alerts_config WHERE user_id = ?`
    )
    .get(userId) as
    | {
        daily_kwh_budget: number;
        monthly_inr_budget: number;
        next_due_date: string | null;
        next_due_amount: number | null;
        reminder_days_before: number;
      }
    | undefined;

  const profileRow = db
    .prepare('SELECT state FROM user_profiles WHERE user_id = ?')
    .get(userId) as { state: string } | undefined;

  const latestBill = db
    .prepare(
      `SELECT billing_month, units_kwh, bill_amount_inr, state, due_date
       FROM electricity_bills WHERE user_id = ?
       ORDER BY billing_month DESC, created_at DESC LIMIT 1`
    )
    .get(userId) as
    | {
        billing_month: string;
        units_kwh: number;
        bill_amount_inr: number;
        state: string;
        due_date: string | null;
      }
    | undefined;

  const latestMeter = db
    .prepare(
      `SELECT reading_date, daily_kwh, projected_monthly_kwh, projected_bill_inr, state
       FROM meter_readings WHERE user_id = ?
       ORDER BY reading_date DESC, created_at DESC LIMIT 1`
    )
    .get(userId) as
    | {
        reading_date: string;
        daily_kwh: number;
        projected_monthly_kwh: number;
        projected_bill_inr: number;
        state: string;
      }
    | undefined;

  const config = {
    dailyKwhBudget: configRow?.daily_kwh_budget ?? 12,
    monthlyInrBudget: configRow?.monthly_inr_budget ?? 3000,
    nextDueDate: configRow?.next_due_date ?? latestBill?.due_date ?? null,
    nextDueAmount: configRow?.next_due_amount ?? (latestBill ? latestBill.bill_amount_inr : null),
    reminderDaysBefore: configRow?.reminder_days_before ?? 3,
  };

  const alerts: Array<{
    id: string;
    type: 'due_date' | 'over_usage' | 'slab_threshold';
    severity: 'info' | 'warning' | 'urgent';
    title: string;
    message: string;
  }> = [];

  if (config.nextDueDate) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(`${config.nextDueDate}T00:00:00`);
    const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    const amtText = config.nextDueAmount ? ` (₹${Math.round(config.nextDueAmount).toLocaleString('en-IN')})` : '';

    if (diffDays < 0) {
      alerts.push({
        id: 'due-overdue',
        type: 'due_date',
        severity: 'urgent',
        title: `Electricity Bill Overdue by ${Math.abs(diffDays)} day(s)`,
        message: `Your payment due date was ${config.nextDueDate}${amtText}. Pay promptly to avoid DISCOM late surcharge.`,
      });
    } else if (diffDays <= config.reminderDaysBefore) {
      alerts.push({
        id: 'due-soon',
        type: 'due_date',
        severity: 'warning',
        title: diffDays === 0 ? 'Electricity Bill Due Today' : `Electricity Bill Due in ${diffDays} day(s)`,
        message: `Due date: ${config.nextDueDate}${amtText}.`,
      });
    } else {
      alerts.push({
        id: 'due-upcoming',
        type: 'due_date',
        severity: 'info',
        title: `Upcoming Bill Due on ${config.nextDueDate}`,
        message: `${diffDays} days left before due date${amtText}.`,
      });
    }
  }

  const activeDailyKwh = latestMeter?.daily_kwh ?? (latestBill ? Number((latestBill.units_kwh / 30).toFixed(2)) : 0);
  if (activeDailyKwh > config.dailyKwhBudget) {
    alerts.push({
      id: 'over-usage',
      type: 'over_usage',
      severity: 'urgent',
      title: `Daily Usage Above Budget (${activeDailyKwh} vs ${config.dailyKwhBudget} kWh/day)`,
      message: latestMeter
        ? `Mid-month meter burn rate (${latestMeter.daily_kwh} kWh/day) projects ${latestMeter.projected_monthly_kwh} kWh (~₹${latestMeter.projected_bill_inr.toLocaleString('en-IN')}) this month.`
        : `Your latest monthly average (${activeDailyKwh} kWh/day) exceeds your ${config.dailyKwhBudget} kWh/day target.`,
    });
  }

  const activeState = latestMeter?.state || latestBill?.state || profileRow?.state || 'Karnataka';
  const activeUnits = latestMeter?.projected_monthly_kwh ?? latestBill?.units_kwh ?? 0;
  if (activeUnits > 0) {
    const slab = calculateSlabBreakdown(activeState, activeUnits);
    if (slab.alertLevel !== 'ok') {
      alerts.push({
        id: 'slab-threshold',
        type: 'slab_threshold',
        severity: slab.alertLevel === 'crossed' ? 'urgent' : 'warning',
        title: `${activeState} Tariff Slab Alert`,
        message: slab.alertMessage,
      });
    }
  }

  res.json({ config, alerts, latestMeter: latestMeter || null });
});

router.put('/alerts', (req: AuthRequest, res, next) => {
  try {
    const data = alertsConfigSchema.parse(req.body);
    const cleanDue = data.nextDueDate && /^\d{4}-\d{2}-\d{2}$/.test(data.nextDueDate) ? data.nextDueDate : null;

    db.prepare(`
      INSERT INTO bill_alerts_config (
        user_id, daily_kwh_budget, monthly_inr_budget, next_due_date, next_due_amount, reminder_days_before, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET
        daily_kwh_budget = excluded.daily_kwh_budget,
        monthly_inr_budget = excluded.monthly_inr_budget,
        next_due_date = excluded.next_due_date,
        next_due_amount = excluded.next_due_amount,
        reminder_days_before = excluded.reminder_days_before,
        updated_at = datetime('now')
    `).run(
      req.userId!,
      data.dailyKwhBudget,
      data.monthlyInrBudget,
      cleanDue,
      data.nextDueAmount ?? null,
      data.reminderDaysBefore
    );

    res.json({
      config: {
        dailyKwhBudget: data.dailyKwhBudget,
        monthlyInrBudget: data.monthlyInrBudget,
        nextDueDate: cleanDue,
        nextDueAmount: data.nextDueAmount ?? null,
        reminderDaysBefore: data.reminderDaysBefore,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
