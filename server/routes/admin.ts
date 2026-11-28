import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { requireAdmin, requireAuth } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';

const router = Router();
router.use(requireAuth);

const roleUpdateSchema = z.object({
  role: z.enum(['user', 'admin']),
});

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function buildUserFullDataVault(userId: string) {
  const userRow = db
    .prepare(
      `SELECT id, email, phone, full_name, preferred_language, role, is_demo, created_at, updated_at
       FROM users
       WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        email: string | null;
        phone: string | null;
        full_name: string;
        preferred_language: string;
        role: string;
        is_demo: number;
        created_at: string;
        updated_at: string;
      }
    | undefined;

  if (!userRow) {
    return null;
  }

  const profileRow = db
    .prepare(
      `SELECT state, city, electricity_provider, family_members, home_type, rooftop_area_sqft, roof_type, updated_at
       FROM user_profiles
       WHERE user_id = ?`
    )
    .get(userId) as
    | {
        state: string;
        city: string;
        electricity_provider: string | null;
        family_members: number;
        home_type: string;
        rooftop_area_sqft: number | null;
        roof_type: string | null;
        updated_at: string;
      }
    | undefined;

  const bills = db
    .prepare(
      `SELECT id, billing_month, billing_days, units_kwh, bill_amount_inr, state, provider,
              family_members, due_date, meter_number, notes, is_demo_sample, created_at
       FROM electricity_bills
       WHERE user_id = ?
       ORDER BY billing_month DESC, created_at DESC`
    )
    .all(userId) as Array<{
    id: string;
    billing_month: string;
    billing_days: number;
    units_kwh: number;
    bill_amount_inr: number;
    state: string;
    provider: string | null;
    family_members: number;
    due_date: string | null;
    meter_number: string | null;
    notes: string | null;
    is_demo_sample: number;
    created_at: string;
  }>;

  const analysesRaw = db
    .prepare(
      `SELECT id, bill_id, billing_month, billing_days, units_kwh, bill_amount_inr, state, provider,
              family_members, avg_daily_kwh, effective_rate_inr, efficiency_label,
              high_consumption_areas, plain_summary, saving_suggestions, ai_generated, is_demo_sample, created_at
       FROM electricity_analyses
       WHERE user_id = ?
       ORDER BY billing_month DESC, created_at DESC`
    )
    .all(userId) as Array<{
    id: string;
    bill_id: string | null;
    billing_month: string;
    billing_days: number;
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
    ai_generated: number;
    is_demo_sample: number;
    created_at: string;
  }>;

  const appliances = db
    .prepare(
      `SELECT id, analysis_id, name, quantity, daily_hours, wattage, star_rating, estimated_monthly_kwh, created_at
       FROM appliances
       WHERE user_id = ?
       ORDER BY estimated_monthly_kwh DESC`
    )
    .all(userId) as Array<{
    id: string;
    analysis_id: string;
    name: string;
    quantity: number;
    daily_hours: number;
    wattage: number;
    star_rating: number;
    estimated_monthly_kwh: number;
    created_at: string;
  }>;

  const fetchedBills = db
    .prepare(
      `SELECT id, source, state, provider_name, biller_id, consumer_number, masked_mobile,
              consumer_name, bill_number, billing_period, billing_month, units_kwh, bill_amount_inr,
              due_date, bill_status, biller_ref_id, analysis_id, created_at
       FROM fetched_bills
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(userId) as Array<{
    id: string;
    source: string;
    state: string;
    provider_name: string;
    biller_id: string | null;
    consumer_number: string;
    masked_mobile: string;
    consumer_name: string | null;
    bill_number: string | null;
    billing_period: string | null;
    billing_month: string | null;
    units_kwh: number | null;
    bill_amount_inr: number | null;
    due_date: string | null;
    bill_status: string | null;
    biller_ref_id: string | null;
    analysis_id: string | null;
    created_at: string;
  }>;

  const billScans = db
    .prepare(
      `SELECT id, mime_type, state, provider, billing_month, units_kwh, bill_amount_inr,
              due_date, meter_number, consumer_name, confidence_note, created_at
       FROM bill_scan_logs
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(userId) as Array<{
    id: string;
    mime_type: string;
    state: string | null;
    provider: string | null;
    billing_month: string | null;
    units_kwh: number | null;
    bill_amount_inr: number | null;
    due_date: string | null;
    meter_number: string | null;
    consumer_name: string | null;
    confidence_note: string | null;
    created_at: string;
  }>;

  const paymentOrders = db
    .prepare(
      `SELECT id, bill_id, provider_name, consumer_number, billing_month, due_date,
              amount_inr, verification_source, verified_payable_inr, payment_gateway,
              gateway_order_id, preferred_method, status, failure_reason, created_at, updated_at
       FROM payment_orders
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(userId) as Array<{
    id: string;
    bill_id: string | null;
    provider_name: string;
    consumer_number: string;
    billing_month: string;
    due_date: string | null;
    amount_inr: number;
    verification_source: string;
    verified_payable_inr: number | null;
    payment_gateway: string;
    gateway_order_id: string | null;
    preferred_method: string;
    status: string;
    failure_reason: string | null;
    created_at: string;
    updated_at: string;
  }>;

  const paymentTransactions = db
    .prepare(
      `SELECT id, order_id, bill_id, provider_name, amount_inr, payment_method, status,
              provider_payment_id, provider_order_id, signature_verified, verification_channel,
              failure_reason, transacted_at
       FROM payment_transactions
       WHERE user_id = ?
       ORDER BY transacted_at DESC`
    )
    .all(userId) as Array<{
    id: string;
    order_id: string;
    bill_id: string | null;
    provider_name: string;
    amount_inr: number;
    payment_method: string;
    status: string;
    provider_payment_id: string | null;
    provider_order_id: string | null;
    signature_verified: number;
    verification_channel: string;
    failure_reason: string | null;
    transacted_at: string;
  }>;

  const paymentReceipts = db
    .prepare(
      `SELECT id, receipt_number, transaction_id, order_id, bill_id, provider_name,
              consumer_number, billing_month, amount_inr, provider_payment_id, payment_method, paid_at
       FROM payment_receipts
       WHERE user_id = ?
       ORDER BY paid_at DESC`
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

  const solarEstimates = db
    .prepare(
      `SELECT id, state, city, monthly_kwh, monthly_bill_inr, rooftop_area_sqft, roof_type,
              recommended_kw, cost_min_inr, cost_max_inr, monthly_generation_kwh,
              monthly_saving_min_inr, monthly_saving_max_inr, payback_years_min, payback_years_max,
              co2_offset_kg_year, trees_equivalent, ai_guidance, is_demo_sample, created_at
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
    ai_guidance: string;
    is_demo_sample: number;
    created_at: string;
  }>;

  const recommendationsRaw = db
    .prepare(
      `SELECT id, analysis_id, title, category, explanation, estimated_kwh_saving,
              estimated_inr_saving, implementation_steps, assumptions, status, is_demo_sample, created_at
       FROM energy_recommendations
       WHERE user_id = ?
       ORDER BY created_at DESC`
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

  const conversationsRaw = db
    .prepare(
      `SELECT id, title, language, created_at, updated_at
       FROM chat_conversations
       WHERE user_id = ?
       ORDER BY updated_at DESC`
    )
    .all(userId) as Array<{
    id: string;
    title: string;
    language: string;
    created_at: string;
    updated_at: string;
  }>;

  const msgStmt = db.prepare(
    `SELECT id, role, content, language, created_at
     FROM chat_messages
     WHERE conversation_id = ?
     ORDER BY created_at ASC`
  );

  const conversations = conversationsRaw.map((c) => {
    const messages = msgStmt.all(c.id) as Array<{
      id: string;
      role: 'user' | 'assistant';
      content: string;
      language: string;
      created_at: string;
    }>;
    return {
      id: c.id,
      title: c.title,
      language: c.language,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
      messages: messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        language: m.language,
        createdAt: m.created_at,
      })),
    };
  });

  const meterReadings = db
    .prepare(
      `SELECT id, reading_date, opening_reading, current_reading, days_elapsed,
              daily_kwh, projected_monthly_kwh, projected_bill_inr, state, notes, created_at
       FROM meter_readings
       WHERE user_id = ?
       ORDER BY reading_date DESC, created_at DESC`
    )
    .all(userId) as Array<{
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

  const alertConfigRow = db
    .prepare(
      `SELECT daily_kwh_budget, monthly_inr_budget, next_due_date, next_due_amount, reminder_days_before, updated_at
       FROM bill_alerts_config
       WHERE user_id = ?`
    )
    .get(userId) as
    | {
        daily_kwh_budget: number;
        monthly_inr_budget: number;
        next_due_date: string | null;
        next_due_amount: number | null;
        reminder_days_before: number;
        updated_at: string;
      }
    | undefined;

  const reportsRaw = db
    .prepare(
      `SELECT id, title, report_type, summary, created_at
       FROM user_reports
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(userId) as Array<{
    id: string;
    title: string;
    report_type: string;
    summary: string;
    created_at: string;
  }>;

  const creativeLogs = db
    .prepare(
      `SELECT id, activity_type, model, mode, prompt, result_summary, created_at
       FROM creative_activity_logs
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(userId) as Array<{
    id: string;
    activity_type: string;
    model: string;
    mode: string | null;
    prompt: string;
    result_summary: string | null;
    created_at: string;
  }>;

  const electricityComplaints = db
    .prepare(
      `SELECT id, state, discom, consumer_number, category, description,
              draft_language, reference_number, status, official_portal_url, created_at, updated_at
       FROM electricity_complaints
       WHERE user_id = ?
       ORDER BY updated_at DESC`
    )
    .all(userId) as Array<{
    id: string;
    state: string;
    discom: string;
    consumer_number: string;
    category: string;
    description: string;
    draft_language: string;
    reference_number: string | null;
    status: string;
    official_portal_url: string;
    created_at: string;
    updated_at: string;
  }>;

  return {
    user: {
      id: userRow.id,
      fullName: userRow.full_name,
      email: userRow.email || '',
      phone: userRow.phone || null,
      role: userRow.role === 'admin' ? ('admin' as const) : ('user' as const),
      preferredLanguage: userRow.preferred_language === 'hi' ? ('hi' as const) : ('en' as const),
      isDemo: userRow.is_demo === 1,
      createdAt: userRow.created_at,
      updatedAt: userRow.updated_at,
    },
    profile: profileRow
      ? {
          state: profileRow.state,
          city: profileRow.city,
          electricityProvider: profileRow.electricity_provider || '',
          familyMembers: profileRow.family_members,
          homeType: profileRow.home_type,
          rooftopAreaSqft: profileRow.rooftop_area_sqft,
          roofType: profileRow.roof_type || '',
          updatedAt: profileRow.updated_at,
        }
      : null,
    bills: bills.map((b) => ({
      id: b.id,
      billingMonth: b.billing_month,
      billingDays: b.billing_days,
      unitsKwh: b.units_kwh,
      billAmountInr: b.bill_amount_inr,
      state: b.state,
      provider: b.provider || '',
      familyMembers: b.family_members,
      dueDate: b.due_date,
      meterNumber: b.meter_number,
      notes: b.notes || '',
      isDemoSample: b.is_demo_sample === 1,
      createdAt: b.created_at,
    })),
    analyses: analysesRaw.map((a) => ({
      id: a.id,
      billId: a.bill_id,
      billingMonth: a.billing_month,
      billingDays: a.billing_days,
      unitsKwh: a.units_kwh,
      billAmountInr: a.bill_amount_inr,
      state: a.state,
      provider: a.provider || '',
      familyMembers: a.family_members,
      avgDailyKwh: a.avg_daily_kwh,
      effectiveRateInr: a.effective_rate_inr,
      efficiencyLabel: a.efficiency_label,
      highConsumptionAreas: safeJsonParse<Array<{ area: string; estimatedSharePercent: number; reason: string }>>(
        a.high_consumption_areas,
        []
      ),
      plainSummary: a.plain_summary,
      savingSuggestions: safeJsonParse<string[]>(a.saving_suggestions, []),
      isDemoSample: a.is_demo_sample === 1,
      createdAt: a.created_at,
    })),
    appliances: appliances.map((ap) => ({
      id: ap.id,
      analysisId: ap.analysis_id,
      name: ap.name,
      quantity: ap.quantity,
      dailyHours: ap.daily_hours,
      wattage: ap.wattage,
      starRating: ap.star_rating,
      estimatedMonthlyKwh: ap.estimated_monthly_kwh,
      createdAt: ap.created_at,
    })),
    fetchedBills: fetchedBills.map((fb) => ({
      id: fb.id,
      source: fb.source,
      state: fb.state,
      providerName: fb.provider_name,
      billerId: fb.biller_id,
      consumerNumber: fb.consumer_number,
      maskedMobile: fb.masked_mobile,
      consumerName: fb.consumer_name,
      billNumber: fb.bill_number,
      billingPeriod: fb.billing_period,
      billingMonth: fb.billing_month,
      unitsKwh: fb.units_kwh,
      billAmountInr: fb.bill_amount_inr,
      dueDate: fb.due_date,
      billStatus: fb.bill_status,
      analysisId: fb.analysis_id,
      createdAt: fb.created_at,
    })),
    billScans: billScans.map((sc) => ({
      id: sc.id,
      mimeType: sc.mime_type,
      state: sc.state,
      provider: sc.provider,
      billingMonth: sc.billing_month,
      unitsKwh: sc.units_kwh,
      billAmountInr: sc.bill_amount_inr,
      dueDate: sc.due_date,
      meterNumber: sc.meter_number,
      consumerName: sc.consumer_name,
      confidenceNote: sc.confidence_note,
      createdAt: sc.created_at,
    })),
    paymentOrders: paymentOrders.map((po) => ({
      id: po.id,
      billId: po.bill_id,
      providerName: po.provider_name,
      consumerNumber: po.consumer_number,
      billingMonth: po.billing_month,
      dueDate: po.due_date,
      amountInr: po.amount_inr,
      verificationSource: po.verification_source,
      verifiedPayableInr: po.verified_payable_inr,
      paymentGateway: po.payment_gateway,
      gatewayOrderId: po.gateway_order_id,
      preferredMethod: po.preferred_method,
      status: po.status,
      failureReason: po.failure_reason,
      createdAt: po.created_at,
      updatedAt: po.updated_at,
    })),
    paymentTransactions: paymentTransactions.map((pt) => ({
      id: pt.id,
      orderId: pt.order_id,
      billId: pt.bill_id,
      providerName: pt.provider_name,
      amountInr: pt.amount_inr,
      paymentMethod: pt.payment_method,
      status: pt.status,
      providerPaymentId: pt.provider_payment_id,
      signatureVerified: pt.signature_verified === 1,
      verificationChannel: pt.verification_channel,
      failureReason: pt.failure_reason,
      transactedAt: pt.transacted_at,
    })),
    paymentReceipts: paymentReceipts.map((pr) => ({
      id: pr.id,
      receiptNumber: pr.receipt_number,
      transactionId: pr.transaction_id,
      orderId: pr.order_id,
      billId: pr.bill_id,
      providerName: pr.provider_name,
      consumerNumber: pr.consumer_number,
      billingMonth: pr.billing_month,
      amountInr: pr.amount_inr,
      providerPaymentId: pr.provider_payment_id,
      paymentMethod: pr.payment_method,
      paidAt: pr.paid_at,
    })),
    solarEstimates: solarEstimates.map((se) => ({
      id: se.id,
      state: se.state,
      city: se.city,
      monthlyKwh: se.monthly_kwh,
      monthlyBillInr: se.monthly_bill_inr,
      rooftopAreaSqft: se.rooftop_area_sqft,
      roofType: se.roof_type,
      recommendedKw: se.recommended_kw,
      costMinInr: se.cost_min_inr,
      costMaxInr: se.cost_max_inr,
      monthlyGenerationKwh: se.monthly_generation_kwh,
      monthlySavingMinInr: se.monthly_saving_min_inr,
      monthlySavingMaxInr: se.monthly_saving_max_inr,
      paybackYearsMin: se.payback_years_min,
      paybackYearsMax: se.payback_years_max,
      co2OffsetKgYear: se.co2_offset_kg_year,
      treesEquivalent: se.trees_equivalent,
      aiGuidance: se.ai_guidance,
      isDemoSample: se.is_demo_sample === 1,
      createdAt: se.created_at,
    })),
    recommendations: recommendationsRaw.map((rec) => ({
      id: rec.id,
      analysisId: rec.analysis_id,
      title: rec.title,
      category: rec.category,
      explanation: rec.explanation,
      estimatedKwhSaving: rec.estimated_kwh_saving,
      estimatedInrSaving: rec.estimated_inr_saving,
      implementationSteps: safeJsonParse<string[]>(rec.implementation_steps, []),
      assumptions: rec.assumptions,
      status: rec.status,
      isDemoSample: rec.is_demo_sample === 1,
      createdAt: rec.created_at,
    })),
    conversations,
    meterReadings: meterReadings.map((mr) => ({
      id: mr.id,
      readingDate: mr.reading_date,
      openingReading: mr.opening_reading,
      currentReading: mr.current_reading,
      daysElapsed: mr.days_elapsed,
      dailyKwh: mr.daily_kwh,
      projectedMonthlyKwh: mr.projected_monthly_kwh,
      projectedBillInr: mr.projected_bill_inr,
      state: mr.state,
      notes: mr.notes || '',
      createdAt: mr.created_at,
    })),
    alertConfig: alertConfigRow
      ? {
          dailyKwhBudget: alertConfigRow.daily_kwh_budget,
          monthlyInrBudget: alertConfigRow.monthly_inr_budget,
          nextDueDate: alertConfigRow.next_due_date,
          nextDueAmount: alertConfigRow.next_due_amount,
          reminderDaysBefore: alertConfigRow.reminder_days_before,
          updatedAt: alertConfigRow.updated_at,
        }
      : null,
    reports: reportsRaw.map((rp) => ({
      id: rp.id,
      title: rp.title,
      reportType: rp.report_type,
      summary: rp.summary,
      createdAt: rp.created_at,
    })),
    creativeLogs: creativeLogs.map((cl) => ({
      id: cl.id,
      activityType: cl.activity_type,
      model: cl.model,
      mode: cl.mode,
      prompt: cl.prompt,
      resultSummary: cl.result_summary,
      createdAt: cl.created_at,
    })),
    complaints: electricityComplaints.map((c) => ({
      id: c.id,
      state: c.state,
      discom: c.discom,
      consumerNumber: c.consumer_number,
      category: c.category,
      description: c.description,
      draftLanguage: c.draft_language,
      referenceNumber: c.reference_number,
      status: c.status,
      officialPortalUrl: c.official_portal_url,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    })),
  };
}

router.get('/access-status', (req: AuthRequest, res) => {
  res.json({
    configuredViaEnv: true,
    claimedInDb: true,
    isAdmin: req.userRole === 'admin',
  });
});

router.post('/setup-claim', (_req: AuthRequest, _res, next) => {
  next(
    new AppError(
      'Admin access is managed via dedicated administrator login credentials on the sign-in page.',
      403,
      'ADMIN_LOGIN_REQUIRED'
    )
  );
});

router.post('/unlock', (_req: AuthRequest, _res, next) => {
  next(
    new AppError(
      'Please sign in with your administrator ID and password on the login page.',
      403,
      'ADMIN_LOGIN_REQUIRED'
    )
  );
});

router.get('/overview', requireAdmin, (_req: AuthRequest, res) => {
  const userCounts = db
    .prepare(
      `SELECT
         COUNT(*) AS total_users,
         SUM(CASE WHEN is_demo = 0 THEN 1 ELSE 0 END) AS registered_users,
         SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admin_count
       FROM users`
    )
    .get() as { total_users: number; registered_users: number; admin_count: number };

  const billStats = db
    .prepare(
      `SELECT
         COUNT(*) AS total_bills,
         COALESCE(SUM(units_kwh), 0) AS total_kwh,
         COALESCE(SUM(bill_amount_inr), 0) AS total_bill_inr,
         COALESCE(AVG(units_kwh), 0) AS avg_kwh
       FROM electricity_bills`
    )
    .get() as { total_bills: number; total_kwh: number; total_bill_inr: number; avg_kwh: number };

  const solarStats = db
    .prepare(
      `SELECT
         COUNT(*) AS total_estimates,
         COALESCE(SUM(recommended_kw), 0) AS total_recommended_kw
       FROM solar_estimates`
    )
    .get() as { total_estimates: number; total_recommended_kw: number };

  const aiStats = db
    .prepare('SELECT COUNT(*) AS total_conversations FROM chat_conversations')
    .get() as { total_conversations: number };

  const paymentStats = db
    .prepare(
      `SELECT
         COUNT(*) AS total_orders,
         COALESCE(SUM(CASE WHEN status = 'Paid' THEN amount_inr ELSE 0 END), 0) AS paid_inr
       FROM payment_orders`
    )
    .get() as { total_orders: number; paid_inr: number };

  const extraCounts = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM meter_readings) AS meter_readings,
         (SELECT COUNT(*) FROM fetched_bills) AS fetched_bills,
         (SELECT COUNT(*) FROM bill_scan_logs) AS bill_scans,
         (SELECT COUNT(*) FROM creative_activity_logs) AS creative_logs,
         (SELECT COUNT(*) FROM user_reports) AS reports,
         (SELECT COUNT(*) FROM energy_recommendations) AS recommendations,
         (SELECT COUNT(*) FROM electricity_complaints) AS complaints`
    )
    .get() as {
    meter_readings: number;
    fetched_bills: number;
    bill_scans: number;
    creative_logs: number;
    reports: number;
    recommendations: number;
    complaints: number;
  };

  const stateBreakdown = db
    .prepare(
      `SELECT
         state,
         COUNT(*) AS bill_count,
         ROUND(AVG(units_kwh), 1) AS avg_kwh,
         ROUND(SUM(units_kwh), 0) AS total_kwh
       FROM electricity_bills
       GROUP BY state
       ORDER BY bill_count DESC, total_kwh DESC
       LIMIT 8`
    )
    .all() as Array<{ state: string; bill_count: number; avg_kwh: number; total_kwh: number }>;

  const monthlyPlatformTrend = db
    .prepare(
      `SELECT
         billing_month AS month,
         COUNT(*) AS bills_count,
         ROUND(SUM(units_kwh), 0) AS total_kwh,
         ROUND(AVG(units_kwh), 1) AS avg_kwh,
         ROUND(SUM(bill_amount_inr), 0) AS total_inr
       FROM electricity_bills
       GROUP BY billing_month
       ORDER BY billing_month DESC
       LIMIT 12`
    )
    .all() as Array<{
    month: string;
    bills_count: number;
    total_kwh: number;
    avg_kwh: number;
    total_inr: number;
  }>;

  const totalSavedRecords =
    (billStats.total_bills || 0) +
    (solarStats.total_estimates || 0) +
    (aiStats.total_conversations || 0) +
    (paymentStats.total_orders || 0) +
    (extraCounts.meter_readings || 0) +
    (extraCounts.fetched_bills || 0) +
    (extraCounts.bill_scans || 0) +
    (extraCounts.creative_logs || 0) +
    (extraCounts.reports || 0) +
    (extraCounts.recommendations || 0) +
    (extraCounts.complaints || 0);

  res.json({
    metrics: {
      totalHouseholds: userCounts.total_users || 0,
      registeredHouseholds: userCounts.registered_users || 0,
      adminCount: userCounts.admin_count || 0,
      totalBillsAnalyzed: billStats.total_bills || 0,
      totalKwhTracked: Math.round(billStats.total_kwh || 0),
      totalBillVolumeInr: Math.round(billStats.total_bill_inr || 0),
      avgBillUnitsKwh: Math.round(billStats.avg_kwh || 0),
      totalSolarEstimates: solarStats.total_estimates || 0,
      totalSolarKwEvaluated: Number((solarStats.total_recommended_kw || 0).toFixed(1)),
      totalAiConversations: aiStats.total_conversations || 0,
      totalPaymentOrders: paymentStats.total_orders || 0,
      totalPaidVolumeInr: Math.round(paymentStats.paid_inr || 0),
      totalMeterReadings: extraCounts.meter_readings || 0,
      totalFetchedBills: extraCounts.fetched_bills || 0,
      totalBillScans: extraCounts.bill_scans || 0,
      totalCreativeActivities: extraCounts.creative_logs || 0,
      totalReports: extraCounts.reports || 0,
      totalSavedRecords,
    },
    stateBreakdown,
    monthlyTrend: monthlyPlatformTrend.slice().reverse(),
  });
});

router.get('/users', requireAdmin, (_req: AuthRequest, res) => {
  const rows = db
    .prepare(
      `SELECT
         u.id,
         u.full_name,
         u.email,
         u.phone,
         u.role,
         u.preferred_language,
         u.is_demo,
         u.created_at,
         p.state,
         p.city,
         p.electricity_provider,
         p.family_members,
         (SELECT COUNT(*) FROM electricity_bills b WHERE b.user_id = u.id) AS bills_count,
         (SELECT COUNT(*) FROM payment_orders po WHERE po.user_id = u.id) AS payments_count,
         (SELECT COUNT(*) FROM solar_estimates se WHERE se.user_id = u.id) AS solar_count,
         (SELECT COUNT(*) FROM chat_conversations cc WHERE cc.user_id = u.id) AS chats_count,
         (SELECT COUNT(*) FROM meter_readings mr WHERE mr.user_id = u.id) AS meter_count,
         (SELECT COUNT(*) FROM fetched_bills fb WHERE fb.user_id = u.id) AS fetched_count,
         (SELECT COUNT(*) FROM bill_scan_logs bs WHERE bs.user_id = u.id) AS scans_count,
         (SELECT COUNT(*) FROM energy_recommendations er WHERE er.user_id = u.id) AS recs_count,
         (SELECT COUNT(*) FROM user_reports ur WHERE ur.user_id = u.id) AS reports_count,
         (SELECT COUNT(*) FROM creative_activity_logs cl WHERE cl.user_id = u.id) AS creative_count,
         (SELECT COUNT(*) FROM electricity_complaints ec WHERE ec.user_id = u.id) AS complaints_count,
         (SELECT units_kwh FROM electricity_bills b WHERE b.user_id = u.id ORDER BY billing_month DESC, created_at DESC LIMIT 1) AS latest_kwh,
         (SELECT bill_amount_inr FROM electricity_bills b WHERE b.user_id = u.id ORDER BY billing_month DESC, created_at DESC LIMIT 1) AS latest_bill_inr
       FROM users u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       ORDER BY u.created_at DESC`
    )
    .all() as Array<{
    id: string;
    full_name: string;
    email: string | null;
    phone: string | null;
    role: string;
    preferred_language: string;
    is_demo: number;
    created_at: string;
    state: string | null;
    city: string | null;
    electricity_provider: string | null;
    family_members: number | null;
    bills_count: number;
    payments_count: number;
    solar_count: number;
    chats_count: number;
    meter_count: number;
    fetched_count: number;
    scans_count: number;
    recs_count: number;
    reports_count: number;
    creative_count: number;
    complaints_count: number;
    latest_kwh: number | null;
    latest_bill_inr: number | null;
  }>;

  res.json({
    users: rows.map((r) => {
      const totalRecordsCount =
        (r.bills_count || 0) +
        (r.payments_count || 0) +
        (r.solar_count || 0) +
        (r.chats_count || 0) +
        (r.meter_count || 0) +
        (r.fetched_count || 0) +
        (r.scans_count || 0) +
        (r.recs_count || 0) +
        (r.reports_count || 0) +
        (r.creative_count || 0) +
        (r.complaints_count || 0);

      return {
        id: r.id,
        fullName: r.full_name,
        email: r.email || r.phone || '',
        phone: r.phone || null,
        role: r.role === 'admin' ? 'admin' : 'user',
        preferredLanguage: r.preferred_language,
        isDemo: r.is_demo === 1,
        createdAt: r.created_at,
        state: r.state || 'N/A',
        city: r.city || '',
        provider: r.electricity_provider || '',
        familyMembers: r.family_members || 1,
        billsCount: r.bills_count || 0,
        paymentsCount: r.payments_count || 0,
        solarCount: r.solar_count || 0,
        chatsCount: r.chats_count || 0,
        meterReadingsCount: r.meter_count || 0,
        fetchedBillsCount: r.fetched_count || 0,
        billScansCount: r.scans_count || 0,
        recommendationsCount: r.recs_count || 0,
        reportsCount: r.reports_count || 0,
        creativeCount: r.creative_count || 0,
        totalRecordsCount,
        latestKwh: r.latest_kwh,
        latestBillInr: r.latest_bill_inr,
      };
    }),
  });
});

router.get('/users/:id/details', requireAdmin, (req: AuthRequest, res, next) => {
  try {
    const userId = String(req.params.id || '').trim();
    if (!userId || userId.length > 100) {
      throw new AppError('Invalid user identifier.', 400, 'INVALID_USER_ID');
    }

    const vault = buildUserFullDataVault(userId);
    if (!vault) {
      throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
    }

    res.json(vault);
  } catch (err) {
    next(err);
  }
});

router.get('/export', requireAdmin, (_req: AuthRequest, res, next) => {
  try {
    const userIds = db
      .prepare('SELECT id FROM users ORDER BY created_at DESC')
      .all() as Array<{ id: string }>;

    const users = userIds
      .map((row) => buildUserFullDataVault(row.id))
      .filter((item): item is NonNullable<ReturnType<typeof buildUserFullDataVault>> => item !== null);

    res.json({
      exportedAt: new Date().toISOString(),
      platform: 'BijliSense AI',
      totalUsers: users.length,
      users,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id/role', requireAdmin, (req: AuthRequest, res, next) => {
  try {
    const { role } = roleUpdateSchema.parse(req.body);
    const target = db
      .prepare('SELECT id, is_demo, role FROM users WHERE id = ?')
      .get(req.params.id) as { id: string; is_demo: number; role: string } | undefined;

    if (!target) {
      throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
    }
    if (target.is_demo === 1 && role === 'admin') {
      throw new AppError('The shared demo household account cannot be promoted to permanent Admin.', 400, 'DEMO_ROLE_LOCKED');
    }

    db.prepare("UPDATE users SET role = ?, updated_at = datetime('now') WHERE id = ?").run(role, target.id);
    res.json({ id: target.id, role });
  } catch (err) {
    next(err);
  }
});

router.get('/activity', requireAdmin, (_req: AuthRequest, res) => {
  const recentAnalyses = db
    .prepare(
      `SELECT
         a.id,
         a.billing_month,
         a.units_kwh,
         a.bill_amount_inr,
         a.state,
         a.efficiency_label,
         a.is_demo_sample,
         a.created_at,
         u.full_name AS user_name,
         COALESCE(u.email, u.phone, '') AS user_email
       FROM electricity_analyses a
       JOIN users u ON u.id = a.user_id
       ORDER BY a.created_at DESC
       LIMIT 15`
    )
    .all() as Array<{
    id: string;
    billing_month: string;
    units_kwh: number;
    bill_amount_inr: number;
    state: string;
    efficiency_label: string;
    is_demo_sample: number;
    created_at: string;
    user_name: string;
    user_email: string;
  }>;

  const recentSolar = db
    .prepare(
      `SELECT
         s.id,
         s.city,
         s.state,
         s.monthly_kwh,
         s.recommended_kw,
         s.is_demo_sample,
         s.created_at,
         u.full_name AS user_name
       FROM solar_estimates s
       JOIN users u ON u.id = s.user_id
       ORDER BY s.created_at DESC
       LIMIT 10`
    )
    .all() as Array<{
    id: string;
    city: string;
    state: string;
    monthly_kwh: number;
    recommended_kw: number;
    is_demo_sample: number;
    created_at: string;
    user_name: string;
  }>;

  res.json({
    recentAnalyses: recentAnalyses.map((a) => ({
      id: a.id,
      billingMonth: a.billing_month,
      unitsKwh: a.units_kwh,
      billAmountInr: a.bill_amount_inr,
      state: a.state,
      efficiencyLabel: a.efficiency_label,
      isDemoSample: a.is_demo_sample === 1,
      createdAt: a.created_at,
      userName: a.user_name,
      userEmail: a.user_email,
    })),
    recentSolar: recentSolar.map((s) => ({
      id: s.id,
      city: s.city,
      state: s.state,
      monthlyKwh: s.monthly_kwh,
      recommendedKw: s.recommended_kw,
      isDemoSample: s.is_demo_sample === 1,
      createdAt: s.created_at,
      userName: s.user_name,
    })),
  });
});

router.delete('/analyses/:id', requireAdmin, (req: AuthRequest, res) => {
  const existing = db
    .prepare('SELECT id, bill_id FROM electricity_analyses WHERE id = ?')
    .get(req.params.id) as { id: string; bill_id: string | null } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Analysis record not found.' });
    return;
  }

  if (existing.bill_id) {
    db.prepare('DELETE FROM electricity_bills WHERE id = ?').run(existing.bill_id);
  }
  db.prepare('DELETE FROM electricity_analyses WHERE id = ?').run(existing.id);
  res.json({ deleted: true, id: existing.id });
});

export default router;
