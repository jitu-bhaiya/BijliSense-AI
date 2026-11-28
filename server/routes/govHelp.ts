import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import {
  evaluateGovernmentSchemes,
  getOfficialGrievanceChannel,
} from '../services/govSchemesData.ts';
import type { ConnectionType, ConsumerCategory } from '../services/govSchemesData.ts';
import { calculateDetailedSolarSubsidy } from '../services/solarSubsidyEngine.ts';
import { assistElectricityComplaintWithGemini } from '../services/geminiService.ts';

const router = Router();
router.use(requireAuth);

const schemesQuerySchema = z.object({
  state: z.string().trim().min(2).max(80),
  discom: z.string().trim().max(120).optional(),
  consumerCategory: z.enum(['domestic', 'agricultural', 'commercial', 'rural_bpl']).default('domestic'),
  connectionType: z.enum(['all', 'residential', 'commercial', 'agricultural', 'rwa_group_housing']).default('residential'),
  monthlyKwh: z.coerce.number().min(0).max(100000).optional(),
  monthlyBillInr: z.coerce.number().min(0).max(2000000).optional(),
  search: z.string().trim().max(120).optional(),
});

const solarSubsidySchema = z.object({
  state: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  monthlyBillInr: z.coerce.number().min(50).max(2000000),
  monthlyKwh: z.coerce.number().min(10).max(100000),
  rooftopAreaSqft: z.coerce.number().min(50).max(100000),
  existingSolarStatus: z.enum(['none', 'existing_grid_tied', 'existing_off_grid']),
  connectionType: z.enum(['residential', 'commercial', 'rwa_group_housing']),
});

const COMPLAINT_CATEGORIES = [
  'Incorrect or Unusually High Bill',
  'Faulty Electricity Meter',
  'Unexpected Electricity Charges',
  'Power Outages',
  'Voltage Fluctuations',
  'Delayed Electricity Connection',
  'Pending Electricity Complaint',
] as const;

const complaintAssistSchema = z.object({
  state: z.string().trim().min(2).max(80),
  discom: z.string().trim().min(2).max(120),
  consumerNumber: z.string().trim().min(3).max(60),
  category: z.enum(COMPLAINT_CATEGORIES),
  description: z.string().trim().min(10).max(2000),
  language: z.enum(['en', 'hi']).default('en'),
  attachmentSummary: z.string().trim().max(600).optional().nullable(),
});

const complaintSaveSchema = z.object({
  state: z.string().trim().min(2).max(80),
  discom: z.string().trim().min(2).max(120),
  consumerNumber: z.string().trim().min(3).max(60),
  category: z.enum(COMPLAINT_CATEGORIES),
  description: z.string().trim().min(5).max(2000),
  attachmentNote: z.string().trim().max(600).optional().nullable(),
  draftLanguage: z.enum(['en', 'hi']).default('en'),
  aiExplanation: z.string().trim().min(1).max(4000),
  aiDraftSubject: z.string().trim().min(1).max(300),
  aiDraftBody: z.string().trim().min(1).max(8000),
  escalationSteps: z
    .array(
      z.object({
        stage: z.string(),
        authority: z.string(),
        whenToEscalate: z.string(),
        action: z.string(),
      })
    )
    .default([]),
  officialPortalUrl: z.string().url().max(300),
  officialHelpline: z.string().trim().min(2).max(60),
  referenceNumber: z.string().trim().max(80).optional().nullable(),
  status: z
    .enum(['Draft', 'Submitted by User', 'In Progress', 'Escalated to CGRF', 'Resolved'])
    .default('Draft'),
  userNotes: z.string().trim().max(1000).optional().nullable(),
});

const complaintUpdateSchema = z.object({
  status: z.enum(['Draft', 'Submitted by User', 'In Progress', 'Escalated to CGRF', 'Resolved']).optional(),
  referenceNumber: z.string().trim().max(80).optional().nullable(),
  userNotes: z.string().trim().max(1000).optional().nullable(),
});

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// 1. Government Benefit Finder
router.get('/schemes', (req: AuthRequest, res, next) => {
  try {
    const parsed = schemesQuerySchema.parse(req.query);
    const schemes = evaluateGovernmentSchemes({
      state: parsed.state,
      discom: parsed.discom,
      consumerCategory: parsed.consumerCategory as ConsumerCategory,
      connectionType: parsed.connectionType as ConnectionType,
      monthlyKwh: parsed.monthlyKwh,
      monthlyBillInr: parsed.monthlyBillInr,
      search: parsed.search,
    });

    const summary = {
      total: schemes.length,
      confirmed: schemes.filter((s) => s.eligibilityStatus === 'confirmed').length,
      potential: schemes.filter((s) => s.eligibilityStatus === 'potential').length,
      ineligible: schemes.filter((s) => s.eligibilityStatus === 'ineligible').length,
    };

    res.json({
      query: parsed,
      summary,
      schemes,
      verificationNote:
        'Scheme details are compiled from verified Indian central and state government portals. Live government portal APIs are not connected — always confirm latest circulars and apply directly on the linked official portal.',
      verificationNoteHi:
        'योजनाओं का विवरण भारत सरकार और राज्य सरकार के सत्यापित आधिकारिक पोर्टलों से संकलित किया गया है। लाइव सरकारी पोर्टल से सीधा जुड़ाव नहीं है — कृपया नवीनतम आदेशों की पुष्टि करें और सीधे दिए गए आधिकारिक पोर्टल पर आवेदन करें।',
    });
  } catch (err) {
    next(err);
  }
});

// 2. Solar Subsidy Calculator (Deterministic Backend Engine)
router.post('/solar-subsidy/calculate', (req: AuthRequest, res, next) => {
  try {
    const parsed = solarSubsidySchema.parse(req.body);
    const result = calculateDetailedSolarSubsidy(parsed);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// 3a. Electricity Complaint Assistant — AI Analysis & Draft
router.post('/complaints/assist', async (req: AuthRequest, res, next) => {
  try {
    const parsed = complaintAssistSchema.parse(req.body);
    const channel = getOfficialGrievanceChannel(parsed.state, parsed.discom);

    const aiResult = await assistElectricityComplaintWithGemini({
      state: parsed.state,
      discom: parsed.discom,
      consumerNumber: parsed.consumerNumber,
      category: parsed.category,
      description: parsed.description,
      language: parsed.language,
      attachmentSummary: parsed.attachmentSummary,
      officialPortalUrl: channel.officialPortalUrl,
    });

    res.json({
      officiallySubmitted: false,
      submissionNotice:
        'This draft has NOT been automatically submitted to your DISCOM. Please submit it through the official DISCOM portal or 1912 helpline below, then save your official docket/reference number in BijliSense AI to track progress.',
      submissionNoticeHi:
        'यह शिकायत ड्राफ्ट अभी आपकी बिजली कंपनी को स्वतः नहीं भेजा गया है। कृपया इसे नीचे दिए गए आधिकारिक पोर्टल या 1912 हेल्पलाइन के माध्यम से दर्ज करें, और फिर स्थिति ट्रैक करने के लिए अपना आधिकारिक डॉकेट/रेफरेंस नंबर यहाँ सहेजें।',
      channel,
      aiResult,
    });
  } catch (err) {
    next(err);
  }
});

// 3b. Electricity Complaint History — List user's own saved complaints
router.get('/complaints', (req: AuthRequest, res, next) => {
  try {
    const rows = db
      .prepare(
        `SELECT id, state, discom, consumer_number, category, description, attachment_note,
                draft_language, ai_explanation, ai_draft_subject, ai_draft_body,
                escalation_steps_json, official_portal_url, official_helpline,
                reference_number, status, user_notes, created_at, updated_at
         FROM electricity_complaints
         WHERE user_id = ?
         ORDER BY updated_at DESC, created_at DESC`
      )
      .all(req.userId!) as Array<{
      id: string;
      state: string;
      discom: string;
      consumer_number: string;
      category: string;
      description: string;
      attachment_note: string | null;
      draft_language: 'en' | 'hi';
      ai_explanation: string;
      ai_draft_subject: string;
      ai_draft_body: string;
      escalation_steps_json: string;
      official_portal_url: string;
      official_helpline: string;
      reference_number: string | null;
      status: string;
      user_notes: string | null;
      created_at: string;
      updated_at: string;
    }>;

    res.json({
      complaints: rows.map((r) => ({
        id: r.id,
        state: r.state,
        discom: r.discom,
        consumerNumber: r.consumer_number,
        category: r.category,
        description: r.description,
        attachmentNote: r.attachment_note,
        draftLanguage: r.draft_language,
        aiExplanation: r.ai_explanation,
        aiDraftSubject: r.ai_draft_subject,
        aiDraftBody: r.ai_draft_body,
        escalationSteps: safeParseJson<
          Array<{ stage: string; authority: string; whenToEscalate: string; action: string }>
        >(r.escalation_steps_json, []),
        officialPortalUrl: r.official_portal_url,
        officialHelpline: r.official_helpline,
        referenceNumber: r.reference_number,
        status: r.status,
        userNotes: r.user_notes,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// 3c. Save complaint details & user-supplied reference number
router.post('/complaints', (req: AuthRequest, res, next) => {
  try {
    const parsed = complaintSaveSchema.parse(req.body);
    const id = crypto.randomUUID();

    db.prepare(
      `INSERT INTO electricity_complaints (
         id, user_id, state, discom, consumer_number, category, description, attachment_note,
         draft_language, ai_explanation, ai_draft_subject, ai_draft_body, escalation_steps_json,
         official_portal_url, official_helpline, reference_number, status, user_notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.userId!,
      parsed.state,
      parsed.discom,
      parsed.consumerNumber,
      parsed.category,
      parsed.description,
      parsed.attachmentNote || null,
      parsed.draftLanguage,
      parsed.aiExplanation,
      parsed.aiDraftSubject,
      parsed.aiDraftBody,
      JSON.stringify(parsed.escalationSteps),
      parsed.officialPortalUrl,
      parsed.officialHelpline,
      parsed.referenceNumber || null,
      parsed.status,
      parsed.userNotes || null
    );

    res.status(201).json({
      id,
      ...parsed,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// 3d. Manually update complaint status / reference number / notes (strict user_id ownership check)
router.patch('/complaints/:id', (req: AuthRequest, res, next) => {
  try {
    const complaintId = String(req.params.id || '').trim();
    const parsed = complaintUpdateSchema.parse(req.body);

    const existing = db
      .prepare('SELECT id, status, reference_number, user_notes FROM electricity_complaints WHERE id = ? AND user_id = ?')
      .get(complaintId, req.userId!) as
      | { id: string; status: string; reference_number: string | null; user_notes: string | null }
      | undefined;

    if (!existing) {
      throw new AppError('Complaint record not found.', 404, 'COMPLAINT_NOT_FOUND');
    }

    const nextStatus = parsed.status ?? existing.status;
    const nextRef =
      parsed.referenceNumber !== undefined ? parsed.referenceNumber || null : existing.reference_number;
    const nextNotes =
      parsed.userNotes !== undefined ? parsed.userNotes || null : existing.user_notes;

    db.prepare(
      `UPDATE electricity_complaints
       SET status = ?, reference_number = ?, user_notes = ?, updated_at = datetime('now')
       WHERE id = ? AND user_id = ?`
    ).run(nextStatus, nextRef, nextNotes, complaintId, req.userId!);

    res.json({
      id: complaintId,
      status: nextStatus,
      referenceNumber: nextRef,
      userNotes: nextNotes,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// 3e. Delete user's saved complaint (strict user_id ownership check)
router.delete('/complaints/:id', (req: AuthRequest, res, next) => {
  try {
    const complaintId = String(req.params.id || '').trim();
    const result = db
      .prepare('DELETE FROM electricity_complaints WHERE id = ? AND user_id = ?')
      .run(complaintId, req.userId!);

    if (!result.changes) {
      throw new AppError('Complaint record not found.', 404, 'COMPLAINT_NOT_FOUND');
    }
    res.json({ deleted: true, id: complaintId });
  } catch (err) {
    next(err);
  }
});

export default router;
