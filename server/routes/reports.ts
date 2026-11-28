import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';

const router = Router();
router.use(requireAuth);

const createReportSchema = z.object({
  title: z.string().trim().min(3).max(150),
  reportType: z.enum(['bill_audit', 'solar_summary', 'comprehensive']).default('comprehensive'),
});

router.get('/', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const rows = db
    .prepare(
      `SELECT id, title, report_type, summary, payload_json, created_at
       FROM user_reports
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(userId) as Array<{
      id: string;
      title: string;
      report_type: string;
      summary: string;
      payload_json: string;
      created_at: string;
    }>;

  const reports = rows.map((r) => ({
    id: r.id,
    title: r.title,
    reportType: r.report_type,
    summary: r.summary,
    payload: JSON.parse(r.payload_json),
    createdAt: r.created_at,
  }));

  res.json({ reports });
});

router.post('/', (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;
    const { title, reportType } = createReportSchema.parse(req.body);

    const latestAnalysis = db
      .prepare(
        `SELECT billing_month, units_kwh, bill_amount_inr, avg_daily_kwh, effective_rate_inr,
                efficiency_label, plain_summary, saving_suggestions, is_demo_sample
         FROM electricity_analyses
         WHERE user_id = ?
         ORDER BY billing_month DESC, created_at DESC
         LIMIT 1`
      )
      .get(userId) as
      | {
          billing_month: string;
          units_kwh: number;
          bill_amount_inr: number;
          avg_daily_kwh: number;
          effective_rate_inr: number;
          efficiency_label: string;
          plain_summary: string;
          saving_suggestions: string;
          is_demo_sample: number;
        }
      | undefined;

    const latestSolar = db
      .prepare(
        `SELECT recommended_kw, cost_min_inr, cost_max_inr, monthly_generation_kwh, payback_years_min, payback_years_max
         FROM solar_estimates
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 1`
      )
      .get(userId) as
      | {
          recommended_kw: number;
          cost_min_inr: number;
          cost_max_inr: number;
          monthly_generation_kwh: number;
          payback_years_min: number;
          payback_years_max: number;
        }
      | undefined;

    const activeRecs = db
      .prepare(
        `SELECT title, estimated_kwh_saving, estimated_inr_saving
         FROM energy_recommendations
         WHERE user_id = ? AND status = 'active'`
      )
      .all(userId) as Array<{ title: string; estimated_kwh_saving: number; estimated_inr_saving: number }>;

    const estSavingsInr = Math.round(activeRecs.reduce((s, r) => s + r.estimated_inr_saving, 0));

    const summaryParts: string[] = [];
    if (latestAnalysis) {
      summaryParts.push(
        `${latestAnalysis.units_kwh} kWh (₹${latestAnalysis.bill_amount_inr}) in ${latestAnalysis.billing_month}`
      );
    }
    if (estSavingsInr > 0) {
      summaryParts.push(`Est. ₹${estSavingsInr}/mo savings opportunity`);
    }
    if (latestSolar) {
      summaryParts.push(`${latestSolar.recommended_kw} kW indicative rooftop solar`);
    }
    const summary = summaryParts.length > 0 ? summaryParts.join(' · ') : 'Household energy snapshot report';

    const payload = {
      generatedAt: new Date().toISOString(),
      billingMonth: latestAnalysis?.billing_month || null,
      unitsKwh: latestAnalysis?.units_kwh || null,
      billAmountInr: latestAnalysis?.bill_amount_inr || null,
      avgDailyKwh: latestAnalysis?.avg_daily_kwh || null,
      effectiveRateInr: latestAnalysis?.effective_rate_inr || null,
      efficiencyLabel: latestAnalysis?.efficiency_label || null,
      plainSummary: latestAnalysis?.plain_summary || null,
      savingSuggestions: latestAnalysis ? JSON.parse(latestAnalysis.saving_suggestions) : [],
      estimatedMonthlySavingsInr: estSavingsInr,
      recommendations: activeRecs,
      solarRecommendedKw: latestSolar?.recommended_kw || null,
      solarMonthlyGenKwh: latestSolar?.monthly_generation_kwh || null,
      solarCostRangeInr: latestSolar ? [latestSolar.cost_min_inr, latestSolar.cost_max_inr] : null,
      isDemoSample: latestAnalysis ? latestAnalysis.is_demo_sample === 1 : false,
    };

    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO user_reports (id, user_id, title, report_type, summary, payload_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, userId, title, reportType, summary, JSON.stringify(payload));

    res.status(201).json({
      report: {
        id,
        title,
        reportType,
        summary,
        payload,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const row = db
    .prepare('SELECT id, title, report_type, summary, payload_json, created_at FROM user_reports WHERE id = ? AND user_id = ?')
    .get(req.params.id, userId) as
    | { id: string; title: string; report_type: string; summary: string; payload_json: string; created_at: string }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  res.json({
    report: {
      id: row.id,
      title: row.title,
      reportType: row.report_type,
      summary: row.summary,
      payload: JSON.parse(row.payload_json),
      createdAt: row.created_at,
    },
  });
});

router.get('/:id/download', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const row = db
    .prepare('SELECT id, title, report_type, summary, payload_json, created_at FROM user_reports WHERE id = ? AND user_id = ?')
    .get(req.params.id, userId) as
    | { id: string; title: string; report_type: string; summary: string; payload_json: string; created_at: string }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  res.setHeader('Content-Disposition', `attachment; filename="bijlisense-report-${row.id.slice(0, 8)}.json"`);
  res.json({
    id: row.id,
    title: row.title,
    reportType: row.report_type,
    summary: row.summary,
    createdAt: row.created_at,
    payload: JSON.parse(row.payload_json),
  });
});

router.delete('/:id', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const existing = db
    .prepare('SELECT id FROM user_reports WHERE id = ? AND user_id = ?')
    .get(req.params.id, userId);

  if (!existing) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  db.prepare('DELETE FROM user_reports WHERE id = ? AND user_id = ?').run(req.params.id, userId);
  res.json({ deleted: true, id: req.params.id });
});

export default router;
