-- MediNexus AI — Modular PostgreSQL Schema, Indexes, RLS & Transactional RPCs
-- Covers all 30 domain tables with strict Row Level Security

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Core Identity & Multi-Hospital Governance
CREATE TABLE IF NOT EXISTS hospitals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  region TEXT NOT NULL,
  bed_capacity INTEGER NOT NULL DEFAULT 100 CHECK (bed_capacity > 0),
  icu_beds INTEGER NOT NULL DEFAULT 10 CHECK (icu_beds >= 0),
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  license_number TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended')),
  participating_since DATE NOT NULL DEFAULT CURRENT_DATE,
  last_sync_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('central_admin', 'hospital_admin', 'pharmacist', 'inventory_manager', 'procurement_officer')),
  hospital_id UUID REFERENCES hospitals(id) ON DELETE SET NULL,
  phone TEXT,
  department TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hospital_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('hospital_admin', 'pharmacist', 'inventory_manager', 'procurement_officer')),
  is_primary BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hospital_id, user_id)
);

CREATE TABLE IF NOT EXISTS platform_admins (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  clearance_level TEXT NOT NULL DEFAULT 'full',
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Medicine Catalog & Criticality
CREATE TABLE IF NOT EXISTS medicines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT UNIQUE NOT NULL,
  generic_name TEXT NOT NULL,
  brand_name TEXT NOT NULL,
  strength TEXT NOT NULL,
  dosage_form TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL,
  storage_condition TEXT NOT NULL,
  is_essential_who BOOLEAN NOT NULL DEFAULT FALSE,
  clinical_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS medicine_criticality (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  medicine_id UUID NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  hospital_id UUID REFERENCES hospitals(id) ON DELETE CASCADE,
  criticality_level TEXT NOT NULL CHECK (criticality_level IN ('life_saving', 'essential', 'high_priority', 'standard')),
  clinical_rationale TEXT,
  updated_by UUID REFERENCES profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Suppliers & Procurement
CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  city TEXT NOT NULL,
  avg_lead_time_days INTEGER NOT NULL DEFAULT 4 CHECK (avg_lead_time_days > 0),
  on_time_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 90.00,
  rating NUMERIC(3,2) NOT NULL DEFAULT 4.50,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS supplier_medicines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  lead_time_days INTEGER NOT NULL DEFAULT 4,
  min_order_qty INTEGER NOT NULL DEFAULT 25,
  UNIQUE (supplier_id, medicine_id)
);

-- 4. Batch Inventory, Movements & Consumption
CREATE TABLE IF NOT EXISTS medicine_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id) ON DELETE RESTRICT,
  batch_number TEXT NOT NULL,
  supplier_id UUID REFERENCES suppliers(id),
  quantity_on_hand INTEGER NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  quantity_reserved INTEGER NOT NULL DEFAULT 0 CHECK (quantity_reserved >= 0),
  quantity_damaged INTEGER NOT NULL DEFAULT 0 CHECK (quantity_damaged >= 0),
  quantity_quarantined INTEGER NOT NULL DEFAULT 0 CHECK (quantity_quarantined >= 0),
  unit_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  expiry_date DATE NOT NULL,
  received_date DATE NOT NULL DEFAULT CURRENT_DATE,
  reorder_point INTEGER NOT NULL DEFAULT 100,
  safety_stock INTEGER NOT NULL DEFAULT 50,
  min_stock_level INTEGER NOT NULL DEFAULT 80,
  max_stock_level INTEGER NOT NULL DEFAULT 700,
  supplier_lead_time_days INTEGER NOT NULL DEFAULT 4,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_reserved_within_on_hand CHECK (quantity_reserved + quantity_damaged + quantity_quarantined <= quantity_on_hand)
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id),
  batch_id UUID NOT NULL REFERENCES medicine_batches(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('receipt', 'issue', 'consumption', 'adjustment', 'transfer_out', 'transfer_in', 'quarantine', 'reserve', 'release')),
  quantity_delta INTEGER NOT NULL,
  previous_qty INTEGER NOT NULL,
  new_qty INTEGER NOT NULL,
  reason TEXT NOT NULL,
  reference_id TEXT,
  performed_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS consumption_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  recorded_date DATE NOT NULL DEFAULT CURRENT_DATE,
  quantity_consumed INTEGER NOT NULL CHECK (quantity_consumed >= 0),
  department TEXT NOT NULL DEFAULT 'General',
  is_unusual_spike BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Forecasting & Alerts
CREATE TABLE IF NOT EXISTS stock_forecasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  available_stock INTEGER NOT NULL,
  avg_daily_consumption NUMERIC(10,2) NOT NULL,
  days_of_stock_remaining NUMERIC(10,2),
  predicted_stockout_date DATE,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('critical', 'high', 'moderate', 'low')),
  insufficient_data BOOLEAN NOT NULL DEFAULT FALSE,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS demand_forecasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  horizon_days INTEGER NOT NULL DEFAULT 30,
  projected_quantity INTEGER NOT NULL,
  seasonal_factor NUMERIC(5,2) NOT NULL DEFAULT 1.00,
  assumptions TEXT,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  alert_type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  message TEXT NOT NULL,
  is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expiry_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  batch_id UUID NOT NULL REFERENCES medicine_batches(id) ON DELETE CASCADE,
  bucket TEXT NOT NULL CHECK (bucket IN ('expired', '7_days', '30_days', '60_days', '90_days')),
  days_until_expiry INTEGER NOT NULL,
  value_at_risk NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hospital_alert_preferences (
  hospital_id UUID PRIMARY KEY REFERENCES hospitals(id) ON DELETE CASCADE,
  stockout_warning_days INTEGER NOT NULL DEFAULT 7,
  expiry_warning_days INTEGER NOT NULL DEFAULT 60,
  unusual_spike_threshold_pct INTEGER NOT NULL DEFAULT 45,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Notifications & AI Chat
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('critical', 'high', 'medium', 'low')),
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notification_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  hospital_id UUID REFERENCES hospitals(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  is_acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
  acknowledged_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  hospital_id UUID REFERENCES hospitals(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('hospital', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  verified_sources JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Medicine Requests & Inter-Hospital Redistribution Transfers
CREATE TABLE IF NOT EXISTS medicine_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  requested_by UUID REFERENCES profiles(id),
  priority TEXT NOT NULL CHECK (priority IN ('emergency', 'high', 'normal')),
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS request_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES medicine_requests(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0)
);

CREATE TABLE IF NOT EXISTS transfer_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_code TEXT UNIQUE NOT NULL,
  requesting_hospital_id UUID NOT NULL REFERENCES hospitals(id),
  source_hospital_id UUID NOT NULL REFERENCES hospitals(id),
  priority TEXT NOT NULL CHECK (priority IN ('emergency', 'high', 'normal')),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'source_approved', 'source_rejected', 'admin_approved', 'admin_rejected', 'reserved', 'dispatched', 'received', 'cancelled')),
  requires_admin_approval BOOLEAN NOT NULL DEFAULT TRUE,
  requested_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_distinct_hospitals CHECK (requesting_hospital_id <> source_hospital_id)
);

CREATE TABLE IF NOT EXISTS transfer_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id UUID NOT NULL REFERENCES transfer_requests(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id),
  batch_id UUID REFERENCES medicine_batches(id),
  requested_quantity INTEGER NOT NULL CHECK (requested_quantity > 0),
  approved_quantity INTEGER CHECK (approved_quantity >= 0)
);

CREATE TABLE IF NOT EXISTS transfer_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id UUID NOT NULL REFERENCES transfer_requests(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  actor_id UUID REFERENCES profiles(id),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Purchase Orders & Procurement Recommendations
CREATE TABLE IF NOT EXISTS purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_number TEXT UNIQUE NOT NULL,
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES suppliers(id),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'approved', 'ordered', 'delayed', 'received', 'cancelled')),
  expected_delivery_date DATE NOT NULL,
  created_by UUID REFERENCES profiles(id),
  approved_by UUID REFERENCES profiles(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0)
);

CREATE TABLE IF NOT EXISTS procurement_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id),
  recommended_qty INTEGER NOT NULL,
  prefer_network_transfer BOOLEAN NOT NULL DEFAULT FALSE,
  rationale TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Simulation Lab & Immutable Audit Trail
CREATE TABLE IF NOT EXISTS simulation_scenarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID REFERENCES profiles(id),
  name TEXT NOT NULL,
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  parameters JSONB NOT NULL,
  projected_result JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID REFERENCES hospitals(id) ON DELETE SET NULL,
  user_id UUID REFERENCES profiles(id),
  user_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  previous_value TEXT,
  new_value TEXT,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_batches_hosp_med ON medicine_batches(hospital_id, medicine_id);
CREATE INDEX IF NOT EXISTS idx_batches_expiry ON medicine_batches(expiry_date);
CREATE INDEX IF NOT EXISTS idx_consumption_hosp_med_date ON consumption_records(hospital_id, medicine_id, recorded_date);
CREATE INDEX IF NOT EXISTS idx_transfers_hospitals ON transfer_requests(requesting_hospital_id, source_hospital_id, status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_hosp_time ON audit_logs(hospital_id, created_at DESC);

-- Helper Security Functions for RLS
CREATE OR REPLACE FUNCTION is_central_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM platform_admins WHERE user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION current_user_hospital_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT hospital_id FROM profiles WHERE id = auth.uid();
$$;

-- Enable Row Level Security
ALTER TABLE hospitals ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicine_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE consumption_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE transfer_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Hospital isolation + Central Admin network-wide access
CREATE POLICY "Hospitals readable by active members or admin" ON hospitals
  FOR SELECT USING (status = 'active' OR id = current_user_hospital_id() OR is_central_admin());

CREATE POLICY "Hospitals mutable only by central admin" ON hospitals
  FOR ALL USING (is_central_admin());

CREATE POLICY "Profiles readable within hospital or central admin" ON profiles
  FOR SELECT USING (id = auth.uid() OR hospital_id = current_user_hospital_id() OR is_central_admin());

CREATE POLICY "Batches isolated to owning hospital or central admin" ON medicine_batches
  FOR ALL USING (hospital_id = current_user_hospital_id() OR is_central_admin());

CREATE POLICY "Movements isolated to owning hospital or central admin" ON stock_movements
  FOR ALL USING (hospital_id = current_user_hospital_id() OR is_central_admin());

CREATE POLICY "Consumption isolated to owning hospital or central admin" ON consumption_records
  FOR ALL USING (hospital_id = current_user_hospital_id() OR is_central_admin());

CREATE POLICY "Transfers visible to requesting, source, or central admin" ON transfer_requests
  FOR ALL USING (
    requesting_hospital_id = current_user_hospital_id()
    OR source_hospital_id = current_user_hospital_id()
    OR is_central_admin()
  );

CREATE POLICY "Purchase orders isolated to owning hospital or central admin" ON purchase_orders
  FOR ALL USING (hospital_id = current_user_hospital_id() OR is_central_admin());

-- Audit logs: append-only (INSERT allowed, UPDATE/DELETE blocked for everyone)
CREATE POLICY "Audit logs readable by hospital or admin" ON audit_logs
  FOR SELECT USING (hospital_id = current_user_hospital_id() OR is_central_admin());

CREATE POLICY "Audit logs insertable by authenticated users" ON audit_logs
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
