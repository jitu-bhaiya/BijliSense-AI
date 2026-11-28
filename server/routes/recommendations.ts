import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { generateRecommendationsWithGemini } from '../services/geminiService.ts';

const router = Router();
router.use(requireAuth);

const statusSchema = z.object({
  status: z.enum(['active', 'implemented', 'dismissed']),
});

router.get('/', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const rows = db
    .prepare(
      `SELECT id, analysis_id, title, category, explanation, estimated_kwh_saving,
              estimated_inr_saving, implementation_steps, assumptions, status, is_demo_sample, created_at
       FROM energy_recommendations
       WHERE user_id = ?
       ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'implemented' THEN 1 ELSE 2 END, estimated_inr_saving DESC`
    )
    .all(userId) as Array<{
      id: string;
      analysis_id: string | null;
      title: string;
      category: string;
      explanation: string;
      estimated_kwh_saving: number;
      estimated_inr_saving: number;
      implementation_steps: string;
      assumptions: string;
      status: string;
      is_demo_sample: number;
      created_at: string;
    }>;

  const recommendations = rows.map((r) => ({
    id: r.id,
    analysisId: r.analysis_id,
    title: r.title,
    category: r.category,
    explanation: r.explanation,
    estimatedKwhSaving: r.estimated_kwh_saving,
    estimatedInrSaving: r.estimated_inr_saving,
    implementationSteps: JSON.parse(r.implementation_steps) as string[],
    assumptions: r.assumptions,
    status: r.status,
    isDemoSample: r.is_demo_sample === 1,
    createdAt: r.created_at,
  }));

  res.json({ recommendations });
});

router.post('/generate', async (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;

    const profile = db
      .prepare('SELECT state, city, family_members FROM user_profiles WHERE user_id = ?')
      .get(userId) as { state: string; city: string; family_members: number } | undefined;

    const latestBill = db
      .prepare(
        'SELECT id, billing_month, units_kwh, bill_amount_inr FROM electricity_bills WHERE user_id = ? ORDER BY billing_month DESC, created_at DESC LIMIT 1'
      )
      .get(userId) as { id: string; billing_month: string; units_kwh: number; bill_amount_inr: number } | undefined;

    const latestAnalysis = db
      .prepare('SELECT id FROM electricity_analyses WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(userId) as { id: string } | undefined;

    const appliances = latestAnalysis
      ? (db
          .prepare('SELECT name, quantity, daily_hours, estimated_monthly_kwh FROM appliances WHERE analysis_id = ? AND user_id = ?')
          .all(latestAnalysis.id, userId) as Array<{
            name: string;
            quantity: number;
            daily_hours: number;
            estimated_monthly_kwh: number;
          }>)
      : [];

    const generated = await generateRecommendationsWithGemini({
      state: profile?.state || 'India',
      city: profile?.city || '',
      familyMembers: profile?.family_members || 4,
      latestBill: latestBill || null,
      appliances,
    });

    // Replace previous active AI recommendations so the user sees a crisp refreshed set
    db.prepare("DELETE FROM energy_recommendations WHERE user_id = ? AND status = 'active'").run(userId);

    const saved = generated.map((item) => {
      const id = crypto.randomUUID();
      db.prepare(`
        INSERT INTO energy_recommendations (
          id, user_id, analysis_id, title, category, explanation,
          estimated_kwh_saving, estimated_inr_saving, implementation_steps, assumptions, status, is_demo_sample
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0)
      `).run(
        id,
        userId,
        latestAnalysis?.id || null,
        item.title,
        item.category,
        item.explanation,
        Math.round(item.estimatedKwhSaving),
        Math.round(item.estimatedInrSaving),
        JSON.stringify(item.implementationSteps),
        item.assumptions
      );

      return {
        id,
        analysisId: latestAnalysis?.id || null,
        title: item.title,
        category: item.category,
        explanation: item.explanation,
        estimatedKwhSaving: Math.round(item.estimatedKwhSaving),
        estimatedInrSaving: Math.round(item.estimatedInrSaving),
        implementationSteps: item.implementationSteps,
        assumptions: item.assumptions,
        status: 'active',
        isDemoSample: false,
        createdAt: new Date().toISOString(),
      };
    });

    res.status(201).json({ recommendations: saved });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;
    const { status } = statusSchema.parse(req.body);

    const existing = db
      .prepare('SELECT id FROM energy_recommendations WHERE id = ? AND user_id = ?')
      .get(req.params.id, userId);

    if (!existing) {
      res.status(404).json({ error: 'Recommendation not found.' });
      return;
    }

    db.prepare('UPDATE energy_recommendations SET status = ? WHERE id = ? AND user_id = ?').run(
      status,
      req.params.id,
      userId
    );
    res.json({ id: req.params.id, status });
  } catch (err) {
    next(err);
  }
});

export default router;
