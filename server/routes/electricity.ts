import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { analyzeBillWithGemini, scanBillDocumentWithGemini } from '../services/geminiService.ts';
import type { DeterministicAreaShare } from '../services/geminiService.ts';
import { calculateSlabBreakdown } from '../services/tariffSlabs.ts';

const router = Router();
router.use(requireAuth);

const ALLOWED_SCAN_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const scanSchema = z.object({
  base64Data: z.string().min(32).max(9_000_000),
  mimeType: z.string().trim(),
});

const applianceInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  quantity: z.coerce.number().int().min(1).max(30).default(1),
  dailyHours: z.coerce.number().min(0.1).max(24).default(4),
  wattage: z.coerce.number().int().min(5).max(10000).default(100),
  starRating: z.coerce.number().int().min(1).max(5).default(3),
});

const analyzeSchema = z.object({
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM format'),
  billingDays: z.coerce.number().int().min(10).max(95).optional().default(30),
  unitsKwh: z.coerce.number().positive().max(20000),
  billAmountInr: z.coerce.number().positive().max(500000),
  state: z.string().trim().min(2).max(80),
  provider: z.string().trim().max(80).optional().default(''),
  familyMembers: z.coerce.number().int().min(1).max(20).default(4),
  dueDate: z.string().trim().max(20).optional().default(''),
  meterNumber: z.string().trim().max(60).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  explanationLanguage: z.enum(['en', 'hi']).optional().default('en'),
  appliances: z.array(applianceInputSchema).max(20).optional().default([]),
});

router.post('/scan', async (req: AuthRequest, res, next) => {
  try {
    const data = scanSchema.parse(req.body);
    if (!ALLOWED_SCAN_MIME_TYPES.has(data.mimeType)) {
      throw new AppError(
        'Unsupported file type. Please upload a JPG, PNG, WebP image or PDF bill.',
        400,
        'UNSUPPORTED_FILE_TYPE'
      );
    }

    const rawBase64 = data.base64Data.includes(',')
      ? data.base64Data.split(',')[1] || ''
      : data.base64Data;
    const byteLength = Buffer.byteLength(rawBase64, 'base64');
    if (byteLength > 6 * 1024 * 1024) {
      throw new AppError('Bill file is too large. Please keep uploads under 6 MB.', 400, 'FILE_TOO_LARGE');
    }

    const extracted = await scanBillDocumentWithGemini({
      base64Data: rawBase64,
      mimeType: data.mimeType,
    });

    if (req.userId) {
      try {
        db.prepare(`
          INSERT INTO bill_scan_logs (
            id, user_id, mime_type, state, provider, billing_month, units_kwh,
            bill_amount_inr, due_date, meter_number, consumer_name, confidence_note
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          crypto.randomUUID(),
          req.userId,
          data.mimeType,
          extracted.state ?? null,
          extracted.provider ?? null,
          extracted.billingMonth ?? null,
          extracted.unitsKwh ?? null,
          extracted.billAmountInr ?? null,
          extracted.dueDate ?? null,
          extracted.meterNumber ?? null,
          extracted.consumerName ?? null,
          extracted.confidenceNote ?? null
        );
      } catch (logErr) {
        console.warn('Could not log bill scan metadata:', logErr);
      }
    }

    res.json({ extracted });
  } catch (err) {
    next(err);
  }
});

router.post('/analyze', async (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;
    const data = analyzeSchema.parse(req.body);

    const previousBills = db
      .prepare(
        `SELECT billing_month, units_kwh, bill_amount_inr
         FROM electricity_bills
         WHERE user_id = ?
         ORDER BY billing_month DESC, created_at DESC
         LIMIT 5`
      )
      .all(userId) as Array<{ billing_month: string; units_kwh: number; bill_amount_inr: number }>;

    const days = data.billingDays || 30;
    const computedAppliances = data.appliances.map((ap) => ({
      ...ap,
      estimatedMonthlyKwh: Number(((ap.wattage * ap.quantity * ap.dailyHours * days) / 1000).toFixed(1)),
    }));

    // Deterministic appliance percentage shares computed in code rather than AI guessing
    const deterministicAreas: DeterministicAreaShare[] = [];
    if (computedAppliances.length > 0 && data.unitsKwh > 0) {
      const sorted = [...computedAppliances].sort((a, b) => b.estimatedMonthlyKwh - a.estimatedMonthlyKwh);
      let usedPct = 0;
      let usedKwh = 0;
      const topItems = sorted.slice(0, 3);
      for (const ap of topItems) {
        const rawPct = Math.round((ap.estimatedMonthlyKwh / data.unitsKwh) * 100);
        const pct = Math.max(1, Math.min(100 - usedPct, rawPct));
        usedPct += pct;
        usedKwh += ap.estimatedMonthlyKwh;
        deterministicAreas.push({
          area: ap.quantity > 1 ? `${ap.name} (${ap.quantity}x)` : ap.name,
          estimatedSharePercent: pct,
          calculatedKwh: ap.estimatedMonthlyKwh,
        });
      }
      const remainingPct = Math.max(0, 100 - usedPct);
      const remainingKwh = Math.max(0, Number((data.unitsKwh - usedKwh).toFixed(1)));
      if (remainingPct >= 5) {
        deterministicAreas.push({
          area: 'Other Appliances, Lighting & Standby Load',
          estimatedSharePercent: remainingPct,
          calculatedKwh: remainingKwh,
        });
      }
    }

    const aiResult = await analyzeBillWithGemini({
      billingMonth: data.billingMonth,
      billingDays: days,
      unitsKwh: data.unitsKwh,
      billAmountInr: data.billAmountInr,
      state: data.state,
      provider: data.provider,
      familyMembers: data.familyMembers,
      explanationLanguage: data.explanationLanguage,
      appliances: computedAppliances,
      deterministicAreas,
      previousBills,
    });

    const billId = crypto.randomUUID();
    const analysisId = crypto.randomUUID();
    const avgDailyKwh = Number((data.unitsKwh / days).toFixed(2));
    const effectiveRateInr = Number((data.billAmountInr / data.unitsKwh).toFixed(2));
    const cleanDueDate = /^\d{4}-\d{2}-\d{2}$/.test(data.dueDate) ? data.dueDate : null;
    const cleanMeterNumber = data.meterNumber.trim() || null;

    db.prepare(`
      INSERT INTO electricity_bills (
        id, user_id, billing_month, billing_days, units_kwh, bill_amount_inr, state, provider, family_members, due_date, meter_number, notes, is_demo_sample
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      billId,
      userId,
      data.billingMonth,
      days,
      data.unitsKwh,
      data.billAmountInr,
      data.state,
      data.provider || '',
      data.familyMembers,
      cleanDueDate,
      cleanMeterNumber,
      data.notes || ''
    );

    if (cleanDueDate) {
      db.prepare(`
        INSERT INTO bill_alerts_config (user_id, next_due_date, next_due_amount, updated_at)
        VALUES (?, ?, ?, datetime('now'))
        ON CONFLICT(user_id) DO UPDATE SET
          next_due_date = excluded.next_due_date,
          next_due_amount = excluded.next_due_amount,
          updated_at = datetime('now')
      `).run(userId, cleanDueDate, data.billAmountInr);
    }

    db.prepare(`
      INSERT INTO electricity_analyses (
        id, user_id, bill_id, billing_month, billing_days, units_kwh, bill_amount_inr, state, provider,
        family_members, avg_daily_kwh, effective_rate_inr, efficiency_label,
        high_consumption_areas, plain_summary, saving_suggestions, ai_generated, is_demo_sample
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
    `).run(
      analysisId,
      userId,
      billId,
      data.billingMonth,
      days,
      data.unitsKwh,
      data.billAmountInr,
      data.state,
      data.provider || '',
      data.familyMembers,
      avgDailyKwh,
      effectiveRateInr,
      aiResult.efficiencyLabel,
      JSON.stringify(aiResult.highConsumptionAreas),
      aiResult.plainSummary,
      JSON.stringify(aiResult.savingSuggestions)
    );

    for (const ap of computedAppliances) {
      db.prepare(`
        INSERT INTO appliances (id, user_id, analysis_id, name, quantity, daily_hours, wattage, star_rating, estimated_monthly_kwh)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        crypto.randomUUID(),
        userId,
        analysisId,
        ap.name,
        ap.quantity,
        ap.dailyHours,
        ap.wattage,
        ap.starRating,
        ap.estimatedMonthlyKwh
      );
    }

    const slabBreakdown = calculateSlabBreakdown(data.state, data.unitsKwh);

    const priorRef =
      previousBills.find((b) => b.billing_month !== data.billingMonth) || previousBills[0] || null;
    const typicalIndianHomeKwh = Math.max(150, data.familyMembers * 65);
    const vsTypicalHomePct = Number((((data.unitsKwh - typicalIndianHomeKwh) / typicalIndianHomeKwh) * 100).toFixed(1));
    const comparison = priorRef
      ? {
          hasPreviousBill: true,
          previousBillMonth: priorRef.billing_month,
          previousUnitsKwh: priorRef.units_kwh,
          previousBillAmountInr: priorRef.bill_amount_inr,
          previousEffectiveRateInr:
            priorRef.units_kwh > 0 ? Number((priorRef.bill_amount_inr / priorRef.units_kwh).toFixed(2)) : null,
          unitsDeltaKwh: Number((data.unitsKwh - priorRef.units_kwh).toFixed(1)),
          billDeltaInr: Math.round(data.billAmountInr - priorRef.bill_amount_inr),
          unitsDeltaPct:
            priorRef.units_kwh > 0
              ? Number((((data.unitsKwh - priorRef.units_kwh) / priorRef.units_kwh) * 100).toFixed(1))
              : null,
          billDeltaPct:
            priorRef.bill_amount_inr > 0
              ? Number((((data.billAmountInr - priorRef.bill_amount_inr) / priorRef.bill_amount_inr) * 100).toFixed(1))
              : null,
          typicalIndianHomeKwh,
          vsTypicalHomePct,
        }
      : {
          hasPreviousBill: false,
          previousBillMonth: null,
          previousUnitsKwh: null,
          previousBillAmountInr: null,
          previousEffectiveRateInr: null,
          unitsDeltaKwh: null,
          billDeltaInr: null,
          unitsDeltaPct: null,
          billDeltaPct: null,
          typicalIndianHomeKwh,
          vsTypicalHomePct,
        };

    res.status(201).json({
      analysis: {
        id: analysisId,
        billId,
        billingMonth: data.billingMonth,
        billingDays: days,
        unitsKwh: data.unitsKwh,
        billAmountInr: data.billAmountInr,
        state: data.state,
        provider: data.provider || '',
        familyMembers: data.familyMembers,
        dueDate: cleanDueDate,
        meterNumber: cleanMeterNumber,
        avgDailyKwh,
        effectiveRateInr,
        efficiencyLabel: aiResult.efficiencyLabel,
        highConsumptionAreas: aiResult.highConsumptionAreas,
        plainSummary: aiResult.plainSummary,
        savingSuggestions: aiResult.savingSuggestions,
        appliances: computedAppliances,
        slabBreakdown,
        comparison,
        explanationLanguage: data.explanationLanguage,
        isDemoSample: false,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/history', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const rows = db
    .prepare(
      `SELECT id, bill_id, billing_month, billing_days, units_kwh, bill_amount_inr, state, provider,
              family_members, avg_daily_kwh, effective_rate_inr, efficiency_label,
              high_consumption_areas, plain_summary, saving_suggestions, is_demo_sample, created_at
       FROM electricity_analyses
       WHERE user_id = ?
       ORDER BY billing_month DESC, created_at DESC`
    )
    .all(userId) as Array<{
      id: string;
      bill_id: string | null;
      billing_month: string;
      billing_days: number | null;
      units_kwh: number;
      bill_amount_inr: number;
      state: string;
      provider: string | null;
      family_members: number;
      avg_daily_kwh: number;
      effective_rate_inr: number;
      efficiency_label: string;
      high_consumption_areas: string;
      plain_summary: string;
      saving_suggestions: string;
      is_demo_sample: number;
      created_at: string;
    }>;

  const analyses = rows.map((r) => ({
    id: r.id,
    billId: r.bill_id,
    billingMonth: r.billing_month,
    billingDays: r.billing_days ?? 30,
    unitsKwh: r.units_kwh,
    billAmountInr: r.bill_amount_inr,
    state: r.state,
    provider: r.provider || '',
    familyMembers: r.family_members,
    avgDailyKwh: r.avg_daily_kwh,
    effectiveRateInr: r.effective_rate_inr,
    efficiencyLabel: r.efficiency_label,
    highConsumptionAreas: JSON.parse(r.high_consumption_areas),
    plainSummary: r.plain_summary,
    savingSuggestions: JSON.parse(r.saving_suggestions),
    isDemoSample: r.is_demo_sample === 1,
    createdAt: r.created_at,
  }));

  res.json({ analyses });
});

router.get('/:id', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const row = db
    .prepare(
      `SELECT id, bill_id, billing_month, billing_days, units_kwh, bill_amount_inr, state, provider,
              family_members, avg_daily_kwh, effective_rate_inr, efficiency_label,
              high_consumption_areas, plain_summary, saving_suggestions, is_demo_sample, created_at
       FROM electricity_analyses
       WHERE id = ? AND user_id = ?`
    )
    .get(req.params.id, userId) as
    | {
        id: string;
        bill_id: string | null;
        billing_month: string;
        billing_days: number | null;
        units_kwh: number;
        bill_amount_inr: number;
        state: string;
        provider: string | null;
        family_members: number;
        avg_daily_kwh: number;
        effective_rate_inr: number;
        efficiency_label: string;
        high_consumption_areas: string;
        plain_summary: string;
        saving_suggestions: string;
        is_demo_sample: number;
        created_at: string;
      }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Analysis record not found.' });
    return;
  }

  const appliances = db
    .prepare(
      'SELECT name, quantity, daily_hours, wattage, star_rating, estimated_monthly_kwh FROM appliances WHERE analysis_id = ? AND user_id = ?'
    )
    .all(row.id, userId);

  res.json({
    analysis: {
      id: row.id,
      billId: row.bill_id,
      billingMonth: row.billing_month,
      billingDays: row.billing_days ?? 30,
      unitsKwh: row.units_kwh,
      billAmountInr: row.bill_amount_inr,
      state: row.state,
      provider: row.provider || '',
      familyMembers: row.family_members,
      avgDailyKwh: row.avg_daily_kwh,
      effectiveRateInr: row.effective_rate_inr,
      efficiencyLabel: row.efficiency_label,
      highConsumptionAreas: JSON.parse(row.high_consumption_areas),
      plainSummary: row.plain_summary,
      savingSuggestions: JSON.parse(row.saving_suggestions),
      appliances,
      isDemoSample: row.is_demo_sample === 1,
      createdAt: row.created_at,
    },
  });
});

router.delete('/:id', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const existing = db
    .prepare('SELECT id, bill_id FROM electricity_analyses WHERE id = ? AND user_id = ?')
    .get(req.params.id, userId) as { id: string; bill_id: string | null } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Analysis record not found.' });
    return;
  }

  if (existing.bill_id) {
    db.prepare('DELETE FROM electricity_bills WHERE id = ? AND user_id = ?').run(existing.bill_id, userId);
  }
  db.prepare('DELETE FROM electricity_analyses WHERE id = ? AND user_id = ?').run(existing.id, userId);

  res.json({ deleted: true, id: existing.id });
});

export default router;
