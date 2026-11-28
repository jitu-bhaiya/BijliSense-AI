import crypto from 'node:crypto';
import { db } from './index.ts';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export const DEMO_USER_EMAIL = 'demo@bijlisense.in';
export const PRIMARY_ADMIN_USER_ID = 'admin-primary';
const DEFAULT_ADMIN_IDENTIFIER = 'Admin';
const DEFAULT_ADMIN_SCRYPT_HASH =
  '46af7a1ab54d96c703981a2a55609388:b4e9881f3f4f078d05febc2b90e3b27ac8f13efc98a4919ed4be23ee330c4a921584fdbdcf200ad4af3e5663b5924a789fc80b8d81147f1d63c6d659b8541892';

export function ensurePrimaryAdminSeeded(overrideId?: string, overridePassword?: string): { id: string; email: string } {
  const adminIdentifier = (overrideId || DEFAULT_ADMIN_IDENTIFIER).trim();
  const passwordHash =
    overridePassword && overridePassword.trim().length > 0
      ? hashPassword(overridePassword.trim())
      : DEFAULT_ADMIN_SCRYPT_HASH;

  const existing = db
    .prepare(
      `SELECT id, email FROM users
       WHERE id = ? OR lower(email) = lower(?) OR lower(email) = 'admin@bijlisense.local'
       LIMIT 1`
    )
    .get(PRIMARY_ADMIN_USER_ID, adminIdentifier) as { id: string; email: string | null } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE users
       SET email = ?, password_hash = ?, role = 'admin', updated_at = datetime('now')
       WHERE id = ?`
    ).run(adminIdentifier, passwordHash, existing.id);

    db.prepare(`
      INSERT OR IGNORE INTO user_profiles (id, user_id, state, city, electricity_provider, family_members)
      VALUES (?, ?, 'Delhi', 'New Delhi', 'Admin Console', 1)
    `).run(crypto.randomUUID(), existing.id);

    return { id: existing.id, email: adminIdentifier };
  }

  db.prepare(`
    INSERT INTO users (id, email, phone, password_hash, full_name, preferred_language, role, is_demo)
    VALUES (?, ?, NULL, ?, 'System Administrator', 'en', 'admin', 0)
  `).run(PRIMARY_ADMIN_USER_ID, adminIdentifier, passwordHash);

  db.prepare(`
    INSERT OR IGNORE INTO user_profiles (id, user_id, state, city, electricity_provider, family_members)
    VALUES (?, ?, 'Delhi', 'New Delhi', 'Admin Console', 1)
  `).run(crypto.randomUUID(), PRIMARY_ADMIN_USER_ID);

  return { id: PRIMARY_ADMIN_USER_ID, email: adminIdentifier };
}

export function ensureDemoHouseholdSeeded(): string {
  const existing = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(DEMO_USER_EMAIL) as { id: string } | undefined;

  if (existing) {
    return existing.id;
  }

  const userId = 'demo-household-bengaluru';
  const profileId = 'profile-demo-bengaluru';
  // Demo user logs in via POST /api/auth/demo (no shared hardcoded credential login needed)
  const internalSeedSecret = hashPassword(crypto.randomBytes(24).toString('hex'));

  db.prepare(`
    INSERT INTO users (id, email, password_hash, full_name, preferred_language, is_demo)
    VALUES (?, ?, ?, ?, ?, 1)
  `).run(userId, DEMO_USER_EMAIL, internalSeedSecret, 'Priya Nair (Demo Household)', 'en');

  db.prepare(`
    INSERT INTO user_profiles (id, user_id, state, city, electricity_provider, family_members, home_type, rooftop_area_sqft, roof_type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    profileId,
    userId,
    'Karnataka',
    'Bengaluru',
    'BESCOM',
    4,
    '3BHK Independent Floor',
    480,
    'Flat RCC Concrete'
  );

  const sampleMonths = [
    { month: '2026-06', kwh: 385, inr: 2890, efficiency: 'Moderate Usage' },
    { month: '2026-07', kwh: 360, inr: 2680, efficiency: 'Good Efficiency' },
    { month: '2026-08', kwh: 398, inr: 3010, efficiency: 'Moderate Usage' },
    { month: '2026-09', kwh: 430, inr: 3320, efficiency: 'Elevated Usage' },
    { month: '2026-10', kwh: 468, inr: 3650, efficiency: 'High Usage Alert' },
    { month: '2026-11', kwh: 424, inr: 3260, efficiency: 'Moderate Usage' },
  ];

  let latestAnalysisId = '';

  sampleMonths.forEach((item, idx) => {
    const billId = `demo-bill-${idx + 1}`;
    const analysisId = `demo-analysis-${idx + 1}`;
    latestAnalysisId = analysisId;

    const avgDaily = Number((item.kwh / 30).toFixed(2));
    const effectiveRate = Number((item.inr / item.kwh).toFixed(2));

    db.prepare(`
      INSERT INTO electricity_bills (id, user_id, billing_month, units_kwh, bill_amount_inr, state, provider, family_members, notes, is_demo_sample)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      billId,
      userId,
      item.month,
      item.kwh,
      item.inr,
      'Karnataka',
      'BESCOM',
      4,
      'Illustrative sample household bill for demonstration',
    );

    const highAreas = JSON.stringify([
      {
        area: 'Split Air Conditioner (Master Bedroom)',
        estimatedSharePercent: 38,
        reason: '6–7 hours nightly operation at 21°C increases compressor runtime.'
      },
      {
        area: 'Storage Water Heater (Geyser)',
        estimatedSharePercent: 21,
        reason: 'Morning & evening heating cycles with standby thermal loss.'
      },
      {
        area: 'Always-On Refrigerator & Standby Electronics',
        estimatedSharePercent: 18,
        reason: 'Older 3-star fridge plus Wi-Fi router, set-top box, and chargers left on.'
      }
    ]);

    const suggestions = JSON.stringify([
      'Raise AC thermostat from 21°C to 24°C and pair with a ceiling fan.',
      'Turn off the geyser 10 minutes after heating rather than leaving it on auto-cut all morning.',
      'Use smart power strips for entertainment & work-from-home desk standby loads.'
    ]);

    db.prepare(`
      INSERT INTO electricity_analyses (
        id, user_id, bill_id, billing_month, units_kwh, bill_amount_inr, state, provider,
        family_members, avg_daily_kwh, effective_rate_inr, efficiency_label,
        high_consumption_areas, plain_summary, saving_suggestions, ai_generated, is_demo_sample
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)
    `).run(
      analysisId,
      userId,
      billId,
      item.month,
      item.kwh,
      item.inr,
      'Karnataka',
      'BESCOM',
      4,
      avgDaily,
      effectiveRate,
      item.efficiency,
      highAreas,
      `In ${item.month}, your household consumed ${item.kwh} kWh (${avgDaily} kWh/day) for ₹${item.inr}, working out to an effective average of ₹${effectiveRate}/kWh based on the bill amount entered. Cooling and water heating likely account for over half of this monthly load.`,
      suggestions
    );
  });

  const demoAppliances = [
    { name: '1.5 Ton Split AC', qty: 1, hours: 6, watts: 1500, stars: 3, kwh: 162 },
    { name: 'Double-Door Refrigerator', qty: 1, hours: 24, watts: 180, stars: 3, kwh: 65 },
    { name: '25L Storage Geyser', qty: 2, hours: 1.2, watts: 2000, stars: 4, kwh: 96 },
    { name: 'Ceiling Fans', qty: 4, hours: 10, watts: 70, stars: 3, kwh: 84 },
    { name: 'LED Lights & Wi-Fi/TV', qty: 8, hours: 6, watts: 15, stars: 5, kwh: 17 },
  ];

  demoAppliances.forEach((ap, idx) => {
    db.prepare(`
      INSERT INTO appliances (id, user_id, analysis_id, name, quantity, daily_hours, wattage, star_rating, estimated_monthly_kwh)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(`demo-app-${idx + 1}`, userId, latestAnalysisId, ap.name, ap.qty, ap.hours, ap.watts, ap.stars, ap.kwh);
  });

  const demoRecs = [
    {
      id: 'demo-rec-1',
      title: 'Set AC to 24°C–25°C with Ceiling Fan Circulation',
      category: 'Cooling',
      explanation: 'Every 1°C increase in AC thermostat setting reduces compressor energy draw by roughly 5–6% in humid and warm Indian summers.',
      kwh: 34,
      inr: 260,
      steps: JSON.stringify([
        'Set bedroom AC default to 24°C and enable Sleep Mode after midnight.',
        'Run the ceiling fan on speed 2–3 to circulate cool air evenly.',
        'Clean indoor mesh filters every 2 weeks to maintain airflow efficiency.'
      ]),
      assumptions: 'Assumes 6 hours/day AC use over 30 days at an indicative effective rate of ₹7.69/kWh from your latest sample bill.'
    },
    {
      id: 'demo-rec-2',
      title: 'Eliminate Geyser Standby Re-heating Cycles',
      category: 'Water Heating',
      explanation: 'Leaving a storage geyser switched on causes repeated thermostat re-heating cycles throughout the day even when hot water is not needed.',
      kwh: 22,
      inr: 170,
      steps: JSON.stringify([
        'Switch the geyser ON 15 minutes before bathing and switch OFF immediately afterward.',
        'Set internal water thermostat to 50°C–55°C instead of 70°C.'
      ]),
      assumptions: 'Estimated from 25L 2kW geyser usage reduced by ~0.35 hours/day of standby re-heating.'
    },
    {
      id: 'demo-rec-3',
      title: 'Switch Off Vampire Standby Loads at Night',
      category: 'Standby Power',
      explanation: 'Set-top boxes, microwave clocks, desktop monitors, and chargers continuously draw 15–35W when left on wall power overnight.',
      kwh: 14,
      inr: 108,
      steps: JSON.stringify([
        'Plug TV, soundbar, and set-top box into one switchable surge strip.',
        'Turn off work-desk power strip after office hours.'
      ]),
      assumptions: 'Assumes ~20W combined standby load switched off for 16 hours/day.'
    },
  ];

  demoRecs.forEach((rec) => {
    db.prepare(`
      INSERT INTO energy_recommendations (
        id, user_id, analysis_id, title, category, explanation,
        estimated_kwh_saving, estimated_inr_saving, implementation_steps, assumptions, status, is_demo_sample
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 1)
    `).run(rec.id, userId, latestAnalysisId, rec.title, rec.category, rec.explanation, rec.kwh, rec.inr, rec.steps, rec.assumptions);
  });

  db.prepare(`
    INSERT INTO solar_estimates (
      id, user_id, state, city, monthly_kwh, monthly_bill_inr, rooftop_area_sqft, roof_type,
      recommended_kw, cost_min_inr, cost_max_inr, monthly_generation_kwh,
      monthly_saving_min_inr, monthly_saving_max_inr, payback_years_min, payback_years_max,
      co2_offset_kg_year, trees_equivalent, assumptions_json, ai_guidance, is_demo_sample
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    'demo-solar-1',
    userId,
    'Karnataka',
    'Bengaluru',
    424,
    3260,
    480,
    'Flat RCC Concrete',
    3.0,
    165000,
    210000,
    360,
    2200,
    2750,
    5.0,
    6.8,
    3542,
    161,
    JSON.stringify({
      avgDailyYieldPerKw: 4.0,
      effectiveGridRateInr: 7.69,
      areaPerKwSqft: 100,
      costRangePerKwInr: '₹55,000 – ₹70,000 (indicative residential benchmark before any applicable incentives)',
      disclaimer: 'Indicative estimate only. Not an official quotation, guaranteed savings figure, or statutory subsidy calculation.'
    }),
    'With ~424 kWh monthly consumption and 480 sq ft of flat RCC terrace space in Bengaluru, an indicative 3 kW on-grid rooftop solar system fits comfortably within ~300 sq ft and could generate roughly 340–380 kWh per month under unshaded conditions. Actual net-metering rules and tariffs should be verified with BESCOM and a certified MNRE-empaneled installer.'
  );

  db.prepare(`
    INSERT INTO chat_conversations (id, user_id, title, language)
    VALUES (?, ?, ?, ?)
  `).run('demo-conv-1', userId, 'October Bill Spike & AC Tips', 'en');

  db.prepare(`
    INSERT INTO chat_messages (id, conversation_id, role, content, language)
    VALUES (?, ?, 'user', ?, 'en')
  `).run('demo-msg-1', 'demo-conv-1', 'Why did my electricity units jump from 385 kWh to 468 kWh in October?');

  db.prepare(`
    INSERT INTO chat_messages (id, conversation_id, role, content, language)
    VALUES (?, ?, 'assistant', ?, 'en')
  `).run(
    'demo-msg-2',
    'demo-conv-1',
    'Based on your sample bill history, your usage rose by 83 kWh in October (from 385 kWh in June and 430 kWh in September to 468 kWh). In a 4-person home with a 1.5 Ton Split AC and two 25L geysers, three common drivers are:\n\n1. **Higher AC Cooling Hours**: Post-monsoon humidity often pushes AC runtime up by 1–1.5 hours daily (~45–55 kWh/month).\n2. **Geyser Heating**: Cooler October mornings increase geyser runtime.\n3. **Higher Effective Slab Rate**: Crossing higher consumption slabs raises your average cost per unit.\n\n**Quick Check**: Try setting your AC to 24°C with a ceiling fan and turning off the geyser immediately after use—these two habits alone can typically save 45–60 kWh per month.'
  );

  db.prepare(`
    INSERT INTO user_reports (id, user_id, title, report_type, summary, payload_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    'demo-report-1',
    userId,
    'Monthly Household Energy Audit — Nov 2026 (Demo)',
    'comprehensive',
    '424 kWh monthly consumption (₹3,260) · Estimated ₹538/mo savings potential · 3 kW indicative solar match.',
    JSON.stringify({
      billingMonth: '2026-11',
      unitsKwh: 424,
      billAmountInr: 3260,
      avgDailyKwh: 14.13,
      estimatedMonthlySavingsInr: 538,
      solarRecommendedKw: 3.0,
      isDemoSample: true
    })
  );

  return userId;
}
