import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { chatWithEnergyAssistant } from '../services/geminiService.ts';

const router = Router();
router.use(requireAuth);

const chatSchema = z.object({
  conversationId: z.string().trim().optional(),
  message: z.string().trim().min(1).max(2000),
  language: z.enum(['en', 'hi', 'ta', 'mr', 'kn', 'bn']).default('en'),
  modelTier: z
    .enum(['gemini-4-hydrogen', 'gemini-4-carbon', 'gemini-4-neon', 'gemini-3.1-flash-lite'])
    .optional(),
  enableSearch: z.boolean().optional(),
  enableMaps: z.boolean().optional(),
  location: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .nullable()
    .optional(),
});

router.post('/chat', async (req: AuthRequest, res, next) => {
  try {
    const userId = req.userId!;
    const { conversationId, message, language, modelTier, enableSearch, enableMaps, location } =
      chatSchema.parse(req.body);

    let convId = conversationId;
    if (convId) {
      const existing = db
        .prepare('SELECT id FROM chat_conversations WHERE id = ? AND user_id = ?')
        .get(convId, userId);
      if (!existing) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
    } else {
      convId = crypto.randomUUID();
      const title = message.length > 48 ? `${message.slice(0, 48).trim()}...` : message;
      db.prepare(`
        INSERT INTO chat_conversations (id, user_id, title, language)
        VALUES (?, ?, ?, ?)
      `).run(convId, userId, title, language);
    }

    const priorMessages = db
      .prepare(
        `SELECT role, content
         FROM chat_messages
         WHERE conversation_id = ?
         ORDER BY created_at ASC`
      )
      .all(convId) as Array<{ role: 'user' | 'assistant'; content: string }>;

    const userRow = db
      .prepare('SELECT full_name FROM users WHERE id = ?')
      .get(userId) as { full_name: string };

    const profileRow = db
      .prepare('SELECT state, city, electricity_provider, family_members FROM user_profiles WHERE user_id = ?')
      .get(userId) as
      | { state: string; city: string; electricity_provider: string | null; family_members: number }
      | undefined;

    const latestBill = db
      .prepare(
        'SELECT billing_month, units_kwh, bill_amount_inr FROM electricity_bills WHERE user_id = ? ORDER BY billing_month DESC, created_at DESC LIMIT 1'
      )
      .get(userId) as { billing_month: string; units_kwh: number; bill_amount_inr: number } | undefined;

    const latestSolar = db
      .prepare(
        'SELECT recommended_kw, monthly_generation_kwh FROM solar_estimates WHERE user_id = ? ORDER BY created_at DESC LIMIT 1'
      )
      .get(userId) as { recommended_kw: number; monthly_generation_kwh: number } | undefined;

    const appliancesRows = db
      .prepare(
        `SELECT name, quantity, estimated_monthly_kwh
         FROM appliances
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 6`
      )
      .all(userId) as Array<{ name: string; quantity: number; estimated_monthly_kwh: number }>;

    const appliancesSummary = appliancesRows
      .map((a) => `${a.quantity}x ${a.name} (~${a.estimated_monthly_kwh} kWh/mo)`)
      .join(', ');

    const { reply, citations, modelUsed } = await chatWithEnergyAssistant({
      history: priorMessages,
      userMessage: message,
      language,
      modelTier,
      enableSearch,
      enableMaps,
      location,
      userContext: {
        fullName: userRow.full_name,
        state: profileRow?.state || 'India',
        city: profileRow?.city || '',
        provider: profileRow?.electricity_provider,
        familyMembers: profileRow?.family_members || 4,
        latestBill: latestBill || null,
        latestSolar: latestSolar || null,
        appliancesSummary,
      },
    });

    const userMsgId = crypto.randomUUID();
    const assistantMsgId = crypto.randomUUID();

    db.prepare(`
      INSERT INTO chat_messages (id, conversation_id, role, content, language)
      VALUES (?, ?, 'user', ?, ?)
    `).run(userMsgId, convId, message, language);

    db.prepare(`
      INSERT INTO chat_messages (id, conversation_id, role, content, language, citations_json)
      VALUES (?, ?, 'assistant', ?, ?, ?)
    `).run(assistantMsgId, convId, reply, language, citations.length > 0 ? JSON.stringify(citations) : null);

    db.prepare("UPDATE chat_conversations SET language = ?, updated_at = datetime('now') WHERE id = ?").run(
      language,
      convId
    );

    res.json({
      conversationId: convId,
      modelUsed,
      userMessage: { id: userMsgId, role: 'user', content: message, language, createdAt: new Date().toISOString() },
      assistantMessage: {
        id: assistantMsgId,
        role: 'assistant',
        content: reply,
        language,
        citations,
        modelUsed,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/conversations', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const rows = db
    .prepare(
      `SELECT c.id, c.title, c.language, c.created_at, c.updated_at,
              (SELECT COUNT(*) FROM chat_messages m WHERE m.conversation_id = c.id) AS message_count
       FROM chat_conversations c
       WHERE c.user_id = ?
       ORDER BY c.updated_at DESC`
    )
    .all(userId);

  res.json({ conversations: rows });
});

router.get('/conversations/:id', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const conv = db
    .prepare('SELECT id, title, language, created_at, updated_at FROM chat_conversations WHERE id = ? AND user_id = ?')
    .get(req.params.id, userId);

  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }

  const rows = db
    .prepare(
      'SELECT id, role, content, language, citations_json, created_at AS createdAt FROM chat_messages WHERE conversation_id = ? ORDER BY created_at ASC'
    )
    .all(req.params.id) as Array<{
      id: string;
      role: 'user' | 'assistant';
      content: string;
      language: string;
      citations_json: string | null;
      createdAt: string;
    }>;

  const messages = rows.map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    language: m.language,
    citations: m.citations_json ? JSON.parse(m.citations_json) : undefined,
    createdAt: m.createdAt,
  }));

  res.json({ conversation: conv, messages });
});

router.delete('/conversations/:id', (req: AuthRequest, res) => {
  const userId = req.userId!;
  const existing = db
    .prepare('SELECT id FROM chat_conversations WHERE id = ? AND user_id = ?')
    .get(req.params.id, userId);

  if (!existing) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }

  db.prepare('DELETE FROM chat_conversations WHERE id = ? AND user_id = ?').run(req.params.id, userId);
  res.json({ deleted: true, id: req.params.id });
});

export default router;
