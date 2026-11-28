import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'bijlisense.sqlite');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE,
    phone TEXT UNIQUE,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    preferred_language TEXT NOT NULL DEFAULT 'en',
    role TEXT NOT NULL DEFAULT 'user',
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS otp_challenges (
    id TEXT PRIMARY KEY,
    channel TEXT NOT NULL CHECK (channel IN ('phone', 'email')),
    identifier TEXT NOT NULL,
    purpose TEXT NOT NULL CHECK (purpose IN ('login', 'register')),
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS system_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_profiles (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE,
    state TEXT NOT NULL DEFAULT 'Karnataka',
    city TEXT NOT NULL DEFAULT 'Bengaluru',
    electricity_provider TEXT DEFAULT 'BESCOM',
    family_members INTEGER NOT NULL DEFAULT 4,
    home_type TEXT NOT NULL DEFAULT '3BHK Apartment',
    rooftop_area_sqft REAL,
    roof_type TEXT DEFAULT 'Flat RCC Concrete',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS electricity_bills (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    billing_month TEXT NOT NULL,
    units_kwh REAL NOT NULL,
    bill_amount_inr REAL NOT NULL,
    state TEXT NOT NULL,
    provider TEXT,
    family_members INTEGER NOT NULL DEFAULT 4,
    notes TEXT,
    is_demo_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS electricity_analyses (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    bill_id TEXT,
    billing_month TEXT NOT NULL,
    units_kwh REAL NOT NULL,
    bill_amount_inr REAL NOT NULL,
    state TEXT NOT NULL,
    provider TEXT,
    family_members INTEGER NOT NULL DEFAULT 4,
    avg_daily_kwh REAL NOT NULL,
    effective_rate_inr REAL NOT NULL,
    efficiency_label TEXT NOT NULL,
    high_consumption_areas TEXT NOT NULL,
    plain_summary TEXT NOT NULL,
    saving_suggestions TEXT NOT NULL,
    ai_generated INTEGER NOT NULL DEFAULT 1,
    is_demo_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (bill_id) REFERENCES electricity_bills(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS appliances (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    analysis_id TEXT NOT NULL,
    name TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    daily_hours REAL NOT NULL DEFAULT 4,
    wattage INTEGER NOT NULL DEFAULT 100,
    star_rating INTEGER NOT NULL DEFAULT 3,
    estimated_monthly_kwh REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (analysis_id) REFERENCES electricity_analyses(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS energy_recommendations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    analysis_id TEXT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    explanation TEXT NOT NULL,
    estimated_kwh_saving REAL NOT NULL,
    estimated_inr_saving REAL NOT NULL,
    implementation_steps TEXT NOT NULL,
    assumptions TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    is_demo_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (analysis_id) REFERENCES electricity_analyses(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS solar_estimates (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    state TEXT NOT NULL,
    city TEXT NOT NULL,
    monthly_kwh REAL NOT NULL,
    monthly_bill_inr REAL NOT NULL,
    rooftop_area_sqft REAL,
    roof_type TEXT,
    recommended_kw REAL NOT NULL,
    cost_min_inr REAL NOT NULL,
    cost_max_inr REAL NOT NULL,
    monthly_generation_kwh REAL NOT NULL,
    monthly_saving_min_inr REAL NOT NULL,
    monthly_saving_max_inr REAL NOT NULL,
    payback_years_min REAL NOT NULL,
    payback_years_max REAL NOT NULL,
    co2_offset_kg_year REAL NOT NULL,
    trees_equivalent INTEGER NOT NULL,
    assumptions_json TEXT NOT NULL,
    ai_guidance TEXT NOT NULL,
    is_demo_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS chat_conversations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'en',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'en',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_reports (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    report_type TEXT NOT NULL,
    summary TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS meter_readings (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    reading_date TEXT NOT NULL,
    opening_reading REAL NOT NULL,
    current_reading REAL NOT NULL,
    days_elapsed INTEGER NOT NULL,
    daily_kwh REAL NOT NULL,
    projected_monthly_kwh REAL NOT NULL,
    projected_bill_inr REAL NOT NULL,
    state TEXT NOT NULL,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS bill_alerts_config (
    user_id TEXT PRIMARY KEY,
    daily_kwh_budget REAL NOT NULL DEFAULT 12,
    monthly_inr_budget REAL NOT NULL DEFAULT 3000,
    next_due_date TEXT,
    next_due_amount REAL,
    reminder_days_before INTEGER NOT NULL DEFAULT 3,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS revoked_tokens (
    jti TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payment_orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    bill_id TEXT,
    provider_name TEXT NOT NULL,
    consumer_number TEXT NOT NULL,
    billing_month TEXT NOT NULL,
    due_date TEXT,
    amount_inr REAL NOT NULL,
    amount_paise INTEGER NOT NULL,
    verification_source TEXT NOT NULL DEFAULT 'unverified_manual',
    verified_payable_inr REAL,
    payment_gateway TEXT NOT NULL DEFAULT 'razorpay',
    gateway_order_id TEXT UNIQUE,
    gateway_qr_id TEXT,
    gateway_qr_image_url TEXT,
    gateway_short_url TEXT,
    preferred_method TEXT NOT NULL DEFAULT 'upi_qr',
    idempotency_key TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Processing', 'Paid', 'Failed', 'Expired')),
    expires_at TEXT,
    failure_reason TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, idempotency_key),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (bill_id) REFERENCES electricity_bills(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS payment_transactions (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    bill_id TEXT,
    provider_name TEXT NOT NULL,
    amount_inr REAL NOT NULL,
    payment_method TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Pending', 'Processing', 'Paid', 'Failed', 'Expired')),
    provider_payment_id TEXT UNIQUE,
    provider_order_id TEXT,
    signature_verified INTEGER NOT NULL DEFAULT 0,
    verification_channel TEXT NOT NULL,
    failure_reason TEXT,
    transacted_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (order_id) REFERENCES payment_orders(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (bill_id) REFERENCES electricity_bills(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS payment_receipts (
    id TEXT PRIMARY KEY,
    receipt_number TEXT UNIQUE NOT NULL,
    transaction_id TEXT NOT NULL UNIQUE,
    order_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    bill_id TEXT,
    provider_name TEXT NOT NULL,
    consumer_number TEXT NOT NULL,
    billing_month TEXT NOT NULL,
    amount_inr REAL NOT NULL,
    provider_payment_id TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    paid_at TEXT NOT NULL,
    receipt_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (transaction_id) REFERENCES payment_transactions(id) ON DELETE CASCADE,
    FOREIGN KEY (order_id) REFERENCES payment_orders(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (bill_id) REFERENCES electricity_bills(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS fetched_bills (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('bbps_live', 'demo_sample')),
    state TEXT NOT NULL,
    provider_name TEXT NOT NULL,
    biller_id TEXT,
    consumer_number TEXT NOT NULL,
    masked_mobile TEXT NOT NULL,
    consumer_name TEXT,
    bill_number TEXT,
    billing_period TEXT,
    billing_month TEXT,
    units_kwh REAL,
    bill_amount_inr REAL,
    due_date TEXT,
    bill_status TEXT,
    biller_ref_id TEXT,
    analysis_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS bill_scan_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    state TEXT,
    provider TEXT,
    billing_month TEXT,
    units_kwh REAL,
    bill_amount_inr REAL,
    due_date TEXT,
    meter_number TEXT,
    consumer_name TEXT,
    confidence_note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS creative_activity_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    activity_type TEXT NOT NULL CHECK (activity_type IN ('image', 'video', 'music', 'transcribe')),
    model TEXT NOT NULL,
    mode TEXT,
    prompt TEXT NOT NULL,
    result_summary TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS electricity_complaints (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    state TEXT NOT NULL,
    discom TEXT NOT NULL,
    consumer_number TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    attachment_note TEXT,
    draft_language TEXT NOT NULL DEFAULT 'en' CHECK (draft_language IN ('en', 'hi')),
    ai_explanation TEXT NOT NULL,
    ai_draft_subject TEXT NOT NULL,
    ai_draft_body TEXT NOT NULL,
    escalation_steps_json TEXT NOT NULL,
    official_portal_url TEXT NOT NULL,
    official_helpline TEXT NOT NULL,
    reference_number TEXT,
    status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Submitted by User', 'In Progress', 'Escalated to CGRF', 'Resolved')),
    user_notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_otp_identifier ON otp_challenges(channel, identifier, created_at);
  CREATE INDEX IF NOT EXISTS idx_bills_user_month ON electricity_bills(user_id, billing_month);
  CREATE INDEX IF NOT EXISTS idx_analyses_user_created ON electricity_analyses(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_recs_user_status ON energy_recommendations(user_id, status);
  CREATE INDEX IF NOT EXISTS idx_solar_user_created ON solar_estimates(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_conv_user_updated ON chat_conversations(user_id, updated_at);
  CREATE INDEX IF NOT EXISTS idx_msg_conv_created ON chat_messages(conversation_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_reports_user_created ON user_reports(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_meter_user_created ON meter_readings(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_revoked_exp ON revoked_tokens(expires_at);
  CREATE INDEX IF NOT EXISTS idx_pay_orders_user_status ON payment_orders(user_id, status, created_at);
  CREATE INDEX IF NOT EXISTS idx_pay_orders_bill ON payment_orders(user_id, bill_id);
  CREATE INDEX IF NOT EXISTS idx_pay_tx_user_date ON payment_transactions(user_id, transacted_at);
  CREATE INDEX IF NOT EXISTS idx_pay_rcpt_user_date ON payment_receipts(user_id, paid_at);
  CREATE INDEX IF NOT EXISTS idx_fetched_bills_user_created ON fetched_bills(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_bill_scans_user_created ON bill_scan_logs(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_creative_logs_user_created ON creative_activity_logs(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_complaints_user_updated ON electricity_complaints(user_id, updated_at);
`);

const billCols = db.prepare('PRAGMA table_info(electricity_bills)').all() as Array<{ name: string }>;
if (!billCols.some((c) => c.name === 'due_date')) {
  db.exec('ALTER TABLE electricity_bills ADD COLUMN due_date TEXT;');
}
if (!billCols.some((c) => c.name === 'meter_number')) {
  db.exec('ALTER TABLE electricity_bills ADD COLUMN meter_number TEXT;');
}
if (!billCols.some((c) => c.name === 'billing_days')) {
  db.exec('ALTER TABLE electricity_bills ADD COLUMN billing_days INTEGER NOT NULL DEFAULT 30;');
}

const analysisCols = db.prepare('PRAGMA table_info(electricity_analyses)').all() as Array<{ name: string }>;
if (!analysisCols.some((c) => c.name === 'billing_days')) {
  db.exec('ALTER TABLE electricity_analyses ADD COLUMN billing_days INTEGER NOT NULL DEFAULT 30;');
}

const msgCols = db.prepare('PRAGMA table_info(chat_messages)').all() as Array<{ name: string }>;
if (!msgCols.some((c) => c.name === 'citations_json')) {
  db.exec('ALTER TABLE chat_messages ADD COLUMN citations_json TEXT;');
}

const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string; notnull: number }>;
const hasRole = userCols.some((c) => c.name === 'role');
const hasPhone = userCols.some((c) => c.name === 'phone');
const emailCol = userCols.find((c) => c.name === 'email');

if (!hasRole) {
  db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';");
}

if (emailCol?.notnull === 1 || !hasPhone) {
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN;');
  try {
    db.exec(`
      CREATE TABLE users_v2 (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE,
        phone TEXT UNIQUE,
        password_hash TEXT NOT NULL,
        full_name TEXT NOT NULL,
        preferred_language TEXT NOT NULL DEFAULT 'en',
        role TEXT NOT NULL DEFAULT 'user',
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO users_v2 (id, email, phone, password_hash, full_name, preferred_language, role, is_demo, created_at, updated_at)
      SELECT id, email, ${hasPhone ? 'phone' : 'NULL'}, password_hash, full_name, preferred_language, COALESCE(role, 'user'), is_demo, created_at, updated_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_v2 RENAME TO users;
    `);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

