-- Additive Migration: Razorpay Payment Transactions for Approved Purchase Orders
-- Preserves existing 0001-0004 migrations and enforces hospital-scoped RLS.

ALTER TABLE purchase_orders
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'unpaid'
  CHECK (payment_status IN ('unpaid', 'created', 'pending', 'paid', 'failed', 'refunded'));

CREATE TABLE IF NOT EXISTS payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES suppliers(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  payment_provider TEXT NOT NULL DEFAULT 'razorpay' CHECK (payment_provider = 'razorpay'),
  razorpay_order_id TEXT UNIQUE,
  razorpay_payment_id TEXT UNIQUE,
  payment_status TEXT NOT NULL DEFAULT 'created'
    CHECK (payment_status IN ('created', 'pending', 'paid', 'failed', 'refunded')),
  created_by UUID REFERENCES profiles(id),
  failure_reason TEXT,
  refund_reference TEXT,
  refund_status TEXT NOT NULL DEFAULT 'none'
    CHECK (refund_status IN ('none', 'pending', 'processed', 'failed')),
  webhook_event_ids TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate paid transactions for the same Purchase Order
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_tx_po_paid
  ON payment_transactions (purchase_order_id)
  WHERE payment_status = 'paid';

CREATE INDEX IF NOT EXISTS idx_payment_tx_hospital_po
  ON payment_transactions (hospital_id, purchase_order_id, created_at DESC);

ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;

-- Authorized hospital Procurement Officers / Hospital Admins see only their own hospital's payments;
-- Central Network Administrators have network-wide read-only visibility.
-- Ordinary frontend users have NO INSERT/UPDATE/DELETE policies (mutations happen only via verified Edge Functions).
CREATE POLICY "Payment transactions readable by authorized hospital staff or central admin"
  ON payment_transactions
  FOR SELECT
  USING (
    (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = auth.uid()
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'procurement_officer')
      )
    )
    OR is_central_admin()
  );
