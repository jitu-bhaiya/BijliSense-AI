import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { calculateIndicativeSolarMetrics } from '../services/energyMath.ts';
import { generateSolarGuidanceWithGemini } from '../services/geminiService.ts';
import { calculatePmSuryaGharSubsidyInr } from '../services/tariffSlabs.ts';

const router = Router();
router.use(requireAuth);

const solarSchema = z.object({
  state: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  monthlyKwh: z.coerce.number().positive().max(20000),
  monthlyBillInr: z.coerce.number().positive().max(500000),
  rooftopAreaSqft: z.coerce.number().min(50).max(50000).nullable().optional(),
  roofType: z.string().trim().max(80).optional().default('Flat RCC Concrete'),
  includePmSuryaGhar: z.boolean().optional().default(true),
  stateSubsidyInr: z.coerce.number().min(0).max(60000).optional().default(0),
});

router.post('/estimate', async (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;
    const data = solarSchema.parse(req.body);

    const metrics = calculateIndicativeSolarMetrics({
      state: data.state,
      city: data.city,
      monthlyKwh: data.monthlyKwh,
      monthlyBillInr: data.monthlyBillInr,
      rooftopAreaSqft: data.rooftopAreaSqft ?? null,
      roofType: data.roofType,
      includePmSuryaGhar: data.includePmSuryaGhar,
      stateSubsidyInr: data.stateSubsidyInr,
    });

    const aiGuidance = await generateSolarGuidanceWithGemini({
      state: data.state,
      city: data.city,
      monthlyKwh: data.monthlyKwh,
      monthlyBillInr: data.monthlyBillInr,
      rooftopAreaSqft: data.rooftopAreaSqft ?? null,
      roofType: data.roofType,
      recommendedKw: metrics.recommendedKw,
      monthlyGenerationKwh: metrics.monthlyGenerationKwh,
      paybackYearsMin: metrics.netPaybackYearsMin,
      paybackYearsMax: metrics.netPaybackYearsMax,
    });

    const id = crypto.randomUUID();
    const assumptionsPayload = {
      ...metrics.assumptions,
      centralSubsidyInr: metrics.centralSubsidyInr,
      stateSubsidyInr: metrics.stateSubsidyInr,
      netCostMinInr: metrics.netCostMinInr,
      netCostMaxInr: metrics.netCostMaxInr,
      netPaybackYearsMin: metrics.netPaybackYearsMin,
      netPaybackYearsMax: metrics.netPaybackYearsMax,
    };

    db.prepare(`
      INSERT INTO solar_estimates (
        id, user_id, state, city, monthly_kwh, monthly_bill_inr, rooftop_area_sqft, roof_type,
        recommended_kw, cost_min_inr, cost_max_inr, monthly_generation_kwh,
        monthly_saving_min_inr, monthly_saving_max_inr, payback_years_min, payback_years_max,
        co2_offset_kg_year, trees_equivalent, assumptions_json, ai_guidance, is_demo_sample
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      id,
      userId,
      data.state,
      data.city,
      data.monthlyKwh,
      data.monthlyBillInr,
      data.rooftopAreaSqft ?? null,
      data.roofType || 'Flat RCC Concrete',
      metrics.recommendedKw,
      metrics.costMinInr,
      metrics.costMaxInr,
      metrics.monthlyGenerationKwh,
      metrics.monthlySavingMinInr,
      metrics.monthlySavingMaxInr,
      metrics.paybackYearsMin,
      metrics.paybackYearsMax,
      metrics.co2OffsetKgYear,
      metrics.treesEquivalent,
      JSON.stringify(assumptionsPayload),
      aiGuidance
    );

    res.status(201).json({
      estimate: {
        id,
        state: data.state,
        city: data.city,
        monthlyKwh: data.monthlyKwh,
        monthlyBillInr: data.monthlyBillInr,
        rooftopAreaSqft: data.rooftopAreaSqft ?? null,
        roofType: data.roofType,
        ...metrics,
        aiGuidance,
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
      `SELECT id, state, city, monthly_kwh, monthly_bill_inr, rooftop_area_sqft, roof_type,
              recommended_kw, cost_min_inr, cost_max_inr, monthly_generation_kwh,
              monthly_saving_min_inr, monthly_saving_max_inr, payback_years_min, payback_years_max,
              co2_offset_kg_year, trees_equivalent, assumptions_json, ai_guidance, is_demo_sample, created_at
       FROM solar_estimates
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(userId) as Array<{
      id: string;
      state: string;
      city: string;
      monthly_kwh: number;
      monthly_bill_inr: number;
      rooftop_area_sqft: number | null;
      roof_type: string | null;
      recommended_kw: number;
      cost_min_inr: number;
      cost_max_inr: number;
      monthly_generation_kwh: number;
      monthly_saving_min_inr: number;
      monthly_saving_max_inr: number;
      payback_years_min: number;
      payback_years_max: number;
      co2_offset_kg_year: number;
      trees_equivalent: number;
      assumptions_json: string;
      ai_guidance: string;
      is_demo_sample: number;
      created_at: string;
    }>;

  const estimates = rows.map((r) => {
    const parsedAssumptions = JSON.parse(r.assumptions_json) as Record<string, unknown>;
    const centralSubsidyInr =
      typeof parsedAssumptions.centralSubsidyInr === 'number'
        ? parsedAssumptions.centralSubsidyInr
        : calculatePmSuryaGharSubsidyInr(r.recommended_kw);
    const stateSubsidyInr =
      typeof parsedAssumptions.stateSubsidyInr === 'number' ? parsedAssumptions.stateSubsidyInr : 0;
    const totalSub = centralSubsidyInr + stateSubsidyInr;
    const netCostMinInr =
      typeof parsedAssumptions.netCostMinInr === 'number'
        ? parsedAssumptions.netCostMinInr
        : Math.max(15000, r.cost_min_inr - totalSub);
    const netCostMaxInr =
      typeof parsedAssumptions.netCostMaxInr === 'number'
        ? parsedAssumptions.netCostMaxInr
        : Math.max(20000, r.cost_max_inr - totalSub);
    const annualMax = Math.max(1200, r.monthly_saving_max_inr * 12);
    const annualMin = Math.max(1200, r.monthly_saving_min_inr * 12);
    const netPaybackYearsMin =
      typeof parsedAssumptions.netPaybackYearsMin === 'number'
        ? parsedAssumptions.netPaybackYearsMin
        : Number((netCostMinInr / annualMax).toFixed(1));
    const netPaybackYearsMax =
      typeof parsedAssumptions.netPaybackYearsMax === 'number'
        ? parsedAssumptions.netPaybackYearsMax
        : Number((netCostMaxInr / annualMin).toFixed(1));

    return {
      id: r.id,
      state: r.state,
      city: r.city,
      monthlyKwh: r.monthly_kwh,
      monthlyBillInr: r.monthly_bill_inr,
      rooftopAreaSqft: r.rooftop_area_sqft,
      roofType: r.roof_type,
      recommendedKw: r.recommended_kw,
      costMinInr: r.cost_min_inr,
      costMaxInr: r.cost_max_inr,
      centralSubsidyInr,
      stateSubsidyInr,
      netCostMinInr,
      netCostMaxInr,
      monthlyGenerationKwh: r.monthly_generation_kwh,
      monthlySavingMinInr: r.monthly_saving_min_inr,
      monthlySavingMaxInr: r.monthly_saving_max_inr,
      paybackYearsMin: r.payback_years_min,
      paybackYearsMax: r.payback_years_max,
      netPaybackYearsMin,
      netPaybackYearsMax,
      co2OffsetKgYear: r.co2_offset_kg_year,
      treesEquivalent: r.trees_equivalent,
      assumptions: parsedAssumptions,
      aiGuidance: r.ai_guidance,
      isDemoSample: r.is_demo_sample === 1,
      createdAt: r.created_at,
    };
  });

  res.json({ estimates });
});

router.delete('/:id', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const existing = db
    .prepare('SELECT id FROM solar_estimates WHERE id = ? AND user_id = ?')
    .get(req.params.id, userId);

  if (!existing) {
    res.status(404).json({ error: 'Solar estimate not found.' });
    return;
  }

  db.prepare('DELETE FROM solar_estimates WHERE id = ? AND user_id = ?').run(req.params.id, userId);
  res.json({ deleted: true, id: req.params.id });
});

export default router;
