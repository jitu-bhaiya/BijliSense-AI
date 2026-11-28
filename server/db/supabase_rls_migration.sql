-- Reference PostgreSQL / Supabase Migration with Row Level Security (RLS)
-- Apply when deploying BijliSense AI with Supabase PostgreSQL.
-- In the active Express + SQLite runtime, identical user_id ownership checks are enforced server-side.

CREATE TABLE IF NOT EXISTS payment_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bill_id TEXT,
  provider_name TEXT NOT NULL,
  consumer_number TEXT NOT NULL,
  billing_month TEXT NOT NULL,
  due_date DATE,
  amount_inr NUMERIC(12, 2) NOT NULL CHECK (amount_inr > 0),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  verification_source TEXT NOT NULL DEFAULT 'unverified_manual',
  verified_payable_inr NUMERIC(12, 2),
  payment_gateway TEXT NOT NULL DEFAULT 'razorpay',
  gateway_order_id TEXT UNIQUE,
  gateway_qr_id TEXT,
  gateway_qr_image_url TEXT,
  gateway_short_url TEXT,
  preferred_method TEXT NOT NULL DEFAULT 'upi_qr',
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Processing', 'Paid', 'Failed', 'Expired')),
  expires_at TIMESTAMPTZ,
  failure_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES payment_orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bill_id TEXT,
  provider_name TEXT NOT NULL,
  amount_inr NUMERIC(12, 2) NOT NULL,
  payment_method TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Pending', 'Processing', 'Paid', 'Failed', 'Expired')),
  provider_payment_id TEXT UNIQUE,
  provider_order_id TEXT,
  signature_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verification_channel TEXT NOT NULL,
  failure_reason TEXT,
  transacted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number TEXT UNIQUE NOT NULL,
  transaction_id UUID NOT NULL UNIQUE REFERENCES payment_transactions(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES payment_orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bill_id TEXT,
  provider_name TEXT NOT NULL,
  consumer_number TEXT NOT NULL,
  billing_month TEXT NOT NULL,
  amount_inr NUMERIC(12, 2) NOT NULL,
  provider_payment_id TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  paid_at TIMESTAMPTZ NOT NULL,
  receipt_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE payment_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_receipts ENABLE ROW LEVEL SECURITY;

-- Users may only read and create their own payment orders; Paid status transitions happen strictly via service-role webhooks/verification
CREATE POLICY "Users read own payment_orders"
  ON payment_orders FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own payment_orders"
  ON payment_orders FOR INSERT
  WITH CHECK (auth.uid() = user_id AND status = 'Pending');

CREATE POLICY "Users read own payment_transactions"
  ON payment_transactions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users read own payment_receipts"
  ON payment_receipts FOR SELECT
  USING (auth.uid() = user_id);
