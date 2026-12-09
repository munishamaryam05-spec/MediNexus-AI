-- Migration 0006: Post-Migration Security Hardening
-- Additive migration preserving applied migrations 0001-0005.
-- Fixes:
--   1. Active-profile & authorized-role enforcement in rpc_get_network_medicine_availability
--   2. Role + hospital ownership + active-profile enforcement in transfer RPCs + REVOKE from PUBLIC/anon
--   3. Convert all PUBLIC-targeted RLS policies from 0001-0005 to explicit TO authenticated
--   4. Use (SELECT auth.uid()) init-plan optimization to resolve Supabase performance advisor warnings
--   5. Restrict payment_transactions SELECT policy explicitly to TO authenticated

-- =========================================================================
-- 1. Harden Helper Functions with (SELECT auth.uid()) & Restrict PUBLIC/anon
-- =========================================================================

CREATE OR REPLACE FUNCTION is_central_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM platform_admins pa
    JOIN profiles p ON p.id = pa.user_id
    WHERE pa.user_id = (SELECT auth.uid())
      AND p.is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION current_user_hospital_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT hospital_id
  FROM profiles
  WHERE id = (SELECT auth.uid())
    AND is_active = TRUE;
$$;

REVOKE ALL ON FUNCTION is_central_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION is_central_admin() TO authenticated;

REVOKE ALL ON FUNCTION current_user_hospital_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION current_user_hospital_id() TO authenticated;

-- =========================================================================
-- 2. Harden Network Medicine Availability RPC (Active Profile & Role Check)
-- =========================================================================

CREATE OR REPLACE FUNCTION rpc_get_network_medicine_availability(p_medicine_id UUID)
RETURNS TABLE (
  hospital_id UUID,
  hospital_name TEXT,
  hospital_city TEXT,
  medicine_id UUID,
  available_qty BIGINT,
  earliest_valid_expiry DATE
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    h.id AS hospital_id,
    h.name AS hospital_name,
    h.city AS hospital_city,
    b.medicine_id,
    GREATEST(
      0,
      SUM(b.quantity_on_hand - b.quantity_reserved - b.quantity_damaged - b.quantity_quarantined)
      - COALESCE(MAX(b.safety_stock), 0)
    )::BIGINT AS available_qty,
    MIN(b.expiry_date) AS earliest_valid_expiry
  FROM hospitals h
  JOIN medicine_batches b ON b.hospital_id = h.id
  WHERE (
      is_central_admin()
      OR EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'procurement_officer')
      )
    )
    AND h.status = 'active'
    AND h.id IS DISTINCT FROM current_user_hospital_id()
    AND b.medicine_id = p_medicine_id
    AND b.expiry_date >= CURRENT_DATE
    AND COALESCE(b.recall_status, 'none') NOT IN ('recalled', 'under_investigation')
  GROUP BY h.id, h.name, h.city, b.medicine_id
  HAVING GREATEST(
    0,
    SUM(b.quantity_on_hand - b.quantity_reserved - b.quantity_damaged - b.quantity_quarantined)
    - COALESCE(MAX(b.safety_stock), 0)
  ) > 0;
$$;

REVOKE ALL ON FUNCTION rpc_get_network_medicine_availability(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION rpc_get_network_medicine_availability(UUID) TO authenticated;

-- =========================================================================
-- 3. Harden All Six Transfer RPCs with Active Profile & Role Validation
-- =========================================================================

CREATE OR REPLACE FUNCTION rpc_reserve_transfer_stock(
  p_transfer_id UUID,
  p_batch_id UUID,
  p_approved_qty INTEGER,
  p_note TEXT DEFAULT 'Approved and reserved'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_transfer transfer_requests%ROWTYPE;
  v_batch medicine_batches%ROWTYPE;
  v_batch_medicine_id UUID;
  v_batch_hospital_id UUID;
  v_available INTEGER;
  v_next_status TEXT;
  v_actor_id UUID := (SELECT auth.uid());
  v_actor_role TEXT;
  v_actor_active BOOLEAN;
  v_distinct_days INTEGER := 0;
  v_recent_7d_avg NUMERIC := 0;
  v_hist_30d_avg NUMERIC := 0;
  v_seasonal NUMERIC := 1.0;
  v_med_cat TEXT;
  v_base_avg NUMERIC := 0;
  v_avg_daily NUMERIC := 0;
  v_op_buffer INTEGER := 0;
  v_protected_floor INTEGER := 0;
  v_hosp_total_available INTEGER := 0;
BEGIN
  SELECT role, is_active INTO v_actor_role, v_actor_active FROM profiles WHERE id = v_actor_id;
  IF NOT COALESCE(v_actor_active, FALSE) THEN
    RAISE EXCEPTION 'Unauthorized: active profile required';
  END IF;

  -- 1. Lock the transfer request first and validate status & ownership
  SELECT * INTO v_transfer FROM transfer_requests WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transfer request not found';
  END IF;
  IF NOT (
    is_central_admin()
    OR (
      current_user_hospital_id() = v_transfer.source_hospital_id
      AND v_actor_role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
    )
  ) THEN
    RAISE EXCEPTION 'Unauthorized: only authorized source hospital staff or central admin may reserve transfer stock';
  END IF;
  IF v_transfer.status <> 'requested' THEN
    RAISE EXCEPTION 'Transfer is not in requested state';
  END IF;

  -- 2. Read selected batch metadata WITHOUT acquiring a row lock yet
  SELECT medicine_id, hospital_id INTO v_batch_medicine_id, v_batch_hospital_id
  FROM medicine_batches
  WHERE id = p_batch_id;
  IF NOT FOUND OR v_batch_hospital_id <> v_transfer.source_hospital_id THEN
    RAISE EXCEPTION 'Source batch not found for source hospital';
  END IF;

  -- 3. Acquire transaction-level advisory lock for (source_hospital_id, medicine_id) BEFORE locking batch rows
  PERFORM pg_advisory_xact_lock(hashtext(v_transfer.source_hospital_id::text || ':' || v_batch_medicine_id::text));

  -- 4. Lock all medicine_batches for this (source_hospital_id, medicine_id) in deterministic order
  PERFORM 1
  FROM medicine_batches
  WHERE hospital_id = v_transfer.source_hospital_id
    AND medicine_id = v_batch_medicine_id
  ORDER BY id
  FOR UPDATE;

  -- 5. Re-read and validate the selected batch AFTER acquiring locks
  SELECT * INTO v_batch FROM medicine_batches WHERE id = p_batch_id;
  IF NOT FOUND OR v_batch.hospital_id <> v_transfer.source_hospital_id THEN
    RAISE EXCEPTION 'Source batch not found for source hospital';
  END IF;
  IF v_batch.expiry_date < CURRENT_DATE THEN
    RAISE EXCEPTION 'Cannot reserve expired batch';
  END IF;
  IF COALESCE(v_batch.recall_status, 'none') IN ('recalled', 'under_investigation') THEN
    RAISE EXCEPTION 'Cannot reserve recalled or under-investigation batch';
  END IF;

  -- 6. Recalculate available stock and protected floor AFTER locking
  v_available := v_batch.quantity_on_hand - v_batch.quantity_reserved - v_batch.quantity_damaged - v_batch.quantity_quarantined;
  IF p_approved_qty <= 0 OR p_approved_qty > v_available THEN
    RAISE EXCEPTION 'Insufficient available stock (% available)', v_available;
  END IF;

  -- Aggregate consumption_records by recorded_date (handles multiple entries per day safely)
  SELECT COUNT(*) INTO v_distinct_days
  FROM (
    SELECT recorded_date
    FROM consumption_records
    WHERE hospital_id = v_transfer.source_hospital_id AND medicine_id = v_batch_medicine_id
    GROUP BY recorded_date
  ) d;

  IF v_distinct_days < 3 THEN
    v_protected_floor := GREATEST(v_batch.safety_stock, v_batch.min_stock_level);
  ELSE
    SELECT category INTO v_med_cat FROM medicines WHERE id = v_batch_medicine_id;
    v_seasonal := CASE v_med_cat
      WHEN 'Antibiotics' THEN 1.08
      WHEN 'Respiratory' THEN 1.15
      WHEN 'Critical Care' THEN 1.05
      WHEN 'IV Fluids' THEN 1.10
      WHEN 'Emergency' THEN 1.05
      WHEN 'Vaccines' THEN 1.04
      WHEN 'Analgesics' THEN 1.02
      ELSE 1.00
    END;

    SELECT COALESCE(AVG(daily_qty), 0) INTO v_recent_7d_avg
    FROM (
      SELECT recorded_date, SUM(quantity_consumed) AS daily_qty
      FROM consumption_records
      WHERE hospital_id = v_transfer.source_hospital_id AND medicine_id = v_batch_medicine_id
      GROUP BY recorded_date
      ORDER BY recorded_date DESC
      LIMIT 7
    ) r7;

    SELECT COALESCE(AVG(daily_qty), 0) INTO v_hist_30d_avg
    FROM (
      SELECT recorded_date, SUM(quantity_consumed) AS daily_qty
      FROM consumption_records
      WHERE hospital_id = v_transfer.source_hospital_id AND medicine_id = v_batch_medicine_id
      GROUP BY recorded_date
      ORDER BY recorded_date DESC
      LIMIT 30
    ) r30;

    v_base_avg := CASE WHEN v_hist_30d_avg > 0 THEN (v_recent_7d_avg * 0.6 + v_hist_30d_avg * 0.4) ELSE v_recent_7d_avg END;
    v_avg_daily := ROUND((v_base_avg * v_seasonal)::numeric, 2);
    v_op_buffer := CEIL(v_avg_daily * 7);
    v_protected_floor := GREATEST(v_batch.safety_stock, v_op_buffer);
  END IF;

  SELECT COALESCE(SUM(GREATEST(0, quantity_on_hand - quantity_reserved - quantity_damaged - quantity_quarantined)), 0)
  INTO v_hosp_total_available
  FROM medicine_batches
  WHERE hospital_id = v_transfer.source_hospital_id
    AND medicine_id = v_batch_medicine_id
    AND expiry_date >= CURRENT_DATE
    AND COALESCE(recall_status, 'none') NOT IN ('recalled', 'under_investigation');

  IF (v_available - p_approved_qty) < v_batch.safety_stock THEN
    RAISE EXCEPTION 'Transfer would breach source hospital safety stock (%)', v_batch.safety_stock;
  END IF;
  IF (v_hosp_total_available - p_approved_qty) < v_protected_floor THEN
    RAISE EXCEPTION 'Transfer would breach source hospital 7-day operational buffer / safety floor (% required)', v_protected_floor;
  END IF;

  -- 7. Reserve requested quantity
  UPDATE medicine_batches
  SET quantity_reserved = quantity_reserved + p_approved_qty,
      last_updated_at = NOW()
  WHERE id = p_batch_id;

  v_next_status := CASE WHEN v_transfer.requires_admin_approval THEN 'source_approved' ELSE 'reserved' END;

  UPDATE transfer_requests
  SET status = v_next_status,
      updated_at = NOW()
  WHERE id = p_transfer_id;

  UPDATE transfer_items
  SET batch_id = p_batch_id,
      approved_quantity = p_approved_qty
  WHERE transfer_id = p_transfer_id;

  INSERT INTO transfer_status_history (transfer_id, status, actor_id, note)
  VALUES (p_transfer_id, v_next_status, v_actor_id, p_note);
END;
$$;

CREATE OR REPLACE FUNCTION rpc_dispatch_transfer(
  p_transfer_id UUID,
  p_note TEXT DEFAULT 'Dispatched from source hospital'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_transfer transfer_requests%ROWTYPE;
  v_item transfer_items%ROWTYPE;
  v_batch medicine_batches%ROWTYPE;
  v_qty INTEGER;
  v_actor_id UUID := (SELECT auth.uid());
  v_actor_role TEXT;
  v_actor_active BOOLEAN;
BEGIN
  SELECT role, is_active INTO v_actor_role, v_actor_active FROM profiles WHERE id = v_actor_id;
  IF NOT COALESCE(v_actor_active, FALSE) THEN
    RAISE EXCEPTION 'Unauthorized: active profile required';
  END IF;

  SELECT * INTO v_transfer FROM transfer_requests WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND OR v_transfer.status NOT IN ('reserved', 'admin_approved') THEN
    RAISE EXCEPTION 'Transfer is not ready for dispatch';
  END IF;
  IF NOT (
    is_central_admin()
    OR (
      current_user_hospital_id() = v_transfer.source_hospital_id
      AND v_actor_role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
    )
  ) THEN
    RAISE EXCEPTION 'Unauthorized: only authorized source hospital staff or central admin may dispatch transfer';
  END IF;

  SELECT * INTO v_item FROM transfer_items WHERE transfer_id = p_transfer_id LIMIT 1;
  IF NOT FOUND OR v_item.batch_id IS NULL THEN
    RAISE EXCEPTION 'Transfer item or reserved batch not found for dispatch';
  END IF;
  v_qty := COALESCE(v_item.approved_quantity, v_item.requested_quantity);
  IF v_qty <= 0 THEN
    RAISE EXCEPTION 'Invalid dispatch quantity';
  END IF;

  SELECT * INTO v_batch FROM medicine_batches WHERE id = v_item.batch_id FOR UPDATE;
  IF NOT FOUND OR v_batch.hospital_id <> v_transfer.source_hospital_id OR v_batch.medicine_id <> v_item.medicine_id THEN
    RAISE EXCEPTION 'Source batch mismatch or missing for dispatch';
  END IF;
  IF v_batch.expiry_date < CURRENT_DATE THEN
    RAISE EXCEPTION 'Cannot dispatch expired batch';
  END IF;
  IF COALESCE(v_batch.recall_status, 'none') IN ('recalled', 'under_investigation') THEN
    RAISE EXCEPTION 'Cannot dispatch recalled or under-investigation batch';
  END IF;
  IF v_batch.quantity_on_hand < v_qty OR v_batch.quantity_reserved < v_qty THEN
    RAISE EXCEPTION 'Batch reservation state invalid for dispatch';
  END IF;

  UPDATE medicine_batches
  SET quantity_on_hand = quantity_on_hand - v_qty,
      quantity_reserved = quantity_reserved - v_qty,
      last_updated_at = NOW()
  WHERE id = v_batch.id;

  INSERT INTO stock_movements (hospital_id, medicine_id, batch_id, movement_type, quantity_delta, previous_qty, new_qty, reason, reference_id, performed_by)
  VALUES (v_transfer.source_hospital_id, v_item.medicine_id, v_batch.id, 'transfer_out', -v_qty, v_batch.quantity_on_hand, v_batch.quantity_on_hand - v_qty, p_note, v_transfer.request_code, v_actor_id);

  UPDATE transfer_requests SET status = 'dispatched', updated_at = NOW() WHERE id = p_transfer_id;
  INSERT INTO transfer_status_history (transfer_id, status, actor_id, note) VALUES (p_transfer_id, 'dispatched', v_actor_id, p_note);
END;
$$;

CREATE OR REPLACE FUNCTION rpc_receive_transfer(
  p_transfer_id UUID,
  p_note TEXT DEFAULT 'Received and reconciled'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_transfer transfer_requests%ROWTYPE;
  v_item transfer_items%ROWTYPE;
  v_src_batch medicine_batches%ROWTYPE;
  v_dest_batch_id UUID;
  v_qty INTEGER;
  v_actor_id UUID := (SELECT auth.uid());
  v_actor_role TEXT;
  v_actor_active BOOLEAN;
BEGIN
  SELECT role, is_active INTO v_actor_role, v_actor_active FROM profiles WHERE id = v_actor_id;
  IF NOT COALESCE(v_actor_active, FALSE) THEN
    RAISE EXCEPTION 'Unauthorized: active profile required';
  END IF;

  SELECT * INTO v_transfer FROM transfer_requests WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND OR v_transfer.status <> 'dispatched' THEN
    RAISE EXCEPTION 'Transfer must be dispatched before receipt';
  END IF;
  IF NOT (
    is_central_admin()
    OR (
      current_user_hospital_id() = v_transfer.requesting_hospital_id
      AND v_actor_role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
    )
  ) THEN
    RAISE EXCEPTION 'Unauthorized: only authorized requesting hospital staff or central admin may confirm receipt';
  END IF;

  SELECT * INTO v_item FROM transfer_items WHERE transfer_id = p_transfer_id LIMIT 1;
  IF NOT FOUND OR v_item.batch_id IS NULL THEN
    RAISE EXCEPTION 'Transfer item or dispatched batch not found for receipt';
  END IF;
  v_qty := COALESCE(v_item.approved_quantity, v_item.requested_quantity);
  IF v_qty <= 0 THEN
    RAISE EXCEPTION 'Invalid receipt quantity';
  END IF;
  SELECT * INTO v_src_batch FROM medicine_batches WHERE id = v_item.batch_id FOR UPDATE;
  IF NOT FOUND OR v_src_batch.hospital_id <> v_transfer.source_hospital_id OR v_src_batch.medicine_id <> v_item.medicine_id THEN
    RAISE EXCEPTION 'Dispatched source batch mismatch or missing for receipt';
  END IF;
  IF v_src_batch.expiry_date < CURRENT_DATE THEN
    RAISE EXCEPTION 'Cannot receive expired batch as usable stock';
  END IF;
  IF COALESCE(v_src_batch.recall_status, 'none') IN ('recalled', 'under_investigation') THEN
    RAISE EXCEPTION 'Cannot receive recalled or under-investigation batch as usable stock';
  END IF;

  INSERT INTO medicine_batches (
    hospital_id, medicine_id, batch_number, supplier_id,
    quantity_on_hand, unit_cost, expiry_date, received_date
  ) VALUES (
    v_transfer.requesting_hospital_id, v_item.medicine_id, v_src_batch.batch_number, v_src_batch.supplier_id,
    v_qty, v_src_batch.unit_cost, v_src_batch.expiry_date, CURRENT_DATE
  ) RETURNING id INTO v_dest_batch_id;

  INSERT INTO stock_movements (hospital_id, medicine_id, batch_id, movement_type, quantity_delta, previous_qty, new_qty, reason, reference_id, performed_by)
  VALUES (v_transfer.requesting_hospital_id, v_item.medicine_id, v_dest_batch_id, 'transfer_in', v_qty, 0, v_qty, p_note, v_transfer.request_code, v_actor_id);

  UPDATE transfer_requests SET status = 'received', updated_at = NOW() WHERE id = p_transfer_id;
  INSERT INTO transfer_status_history (transfer_id, status, actor_id, note) VALUES (p_transfer_id, 'received', v_actor_id, p_note);
END;
$$;

CREATE OR REPLACE FUNCTION rpc_source_reject_transfer(
  p_transfer_id UUID,
  p_note TEXT DEFAULT 'Declined by source hospital'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_transfer transfer_requests%ROWTYPE;
  v_actor_id UUID := (SELECT auth.uid());
  v_actor_role TEXT;
  v_actor_active BOOLEAN;
BEGIN
  SELECT role, is_active INTO v_actor_role, v_actor_active FROM profiles WHERE id = v_actor_id;
  IF NOT COALESCE(v_actor_active, FALSE) THEN
    RAISE EXCEPTION 'Unauthorized: active profile required';
  END IF;

  SELECT * INTO v_transfer FROM transfer_requests WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND OR v_transfer.status <> 'requested' THEN
    RAISE EXCEPTION 'Transfer is not in requested state';
  END IF;
  IF NOT (
    is_central_admin()
    OR (
      current_user_hospital_id() = v_transfer.source_hospital_id
      AND v_actor_role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
    )
  ) THEN
    RAISE EXCEPTION 'Unauthorized: only authorized source hospital staff or central admin may reject';
  END IF;

  UPDATE transfer_requests SET status = 'source_rejected', updated_at = NOW() WHERE id = p_transfer_id;
  INSERT INTO transfer_status_history (transfer_id, status, actor_id, note)
  VALUES (p_transfer_id, 'source_rejected', v_actor_id, p_note);
END;
$$;

CREATE OR REPLACE FUNCTION rpc_admin_approve_transfer(
  p_transfer_id UUID,
  p_note TEXT DEFAULT 'Approved by Central Network Administrator'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_transfer transfer_requests%ROWTYPE;
  v_actor_id UUID := (SELECT auth.uid());
BEGIN
  IF NOT is_central_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Central Network Administrator privileges required';
  END IF;

  SELECT * INTO v_transfer FROM transfer_requests WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND OR v_transfer.status <> 'source_approved' THEN
    RAISE EXCEPTION 'Transfer must be in source_approved state';
  END IF;

  UPDATE transfer_requests SET status = 'reserved', updated_at = NOW() WHERE id = p_transfer_id;
  INSERT INTO transfer_status_history (transfer_id, status, actor_id, note)
  VALUES (p_transfer_id, 'admin_approved', v_actor_id, p_note);
  INSERT INTO transfer_status_history (transfer_id, status, actor_id, note)
  VALUES (p_transfer_id, 'reserved', v_actor_id, 'Stock reservation confirmed for dispatch');
END;
$$;

CREATE OR REPLACE FUNCTION rpc_admin_reject_transfer(
  p_transfer_id UUID,
  p_note TEXT DEFAULT 'Rejected by Central Network Administrator'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_transfer transfer_requests%ROWTYPE;
  v_item transfer_items%ROWTYPE;
  v_actor_id UUID := (SELECT auth.uid());
BEGIN
  IF NOT is_central_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Central Network Administrator privileges required';
  END IF;

  SELECT * INTO v_transfer FROM transfer_requests WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND OR v_transfer.status <> 'source_approved' THEN
    RAISE EXCEPTION 'Transfer must be in source_approved state';
  END IF;

  SELECT * INTO v_item FROM transfer_items WHERE transfer_id = p_transfer_id LIMIT 1;
  IF FOUND AND v_item.batch_id IS NOT NULL AND COALESCE(v_item.approved_quantity, 0) > 0 THEN
    UPDATE medicine_batches
    SET quantity_reserved = GREATEST(0, quantity_reserved - v_item.approved_quantity),
        last_updated_at = NOW()
    WHERE id = v_item.batch_id;
  END IF;

  UPDATE transfer_requests SET status = 'admin_rejected', updated_at = NOW() WHERE id = p_transfer_id;
  INSERT INTO transfer_status_history (transfer_id, status, actor_id, note)
  VALUES (p_transfer_id, 'admin_rejected', v_actor_id, p_note);
END;
$$;

REVOKE ALL ON FUNCTION rpc_reserve_transfer_stock(UUID, UUID, INTEGER, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION rpc_dispatch_transfer(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION rpc_receive_transfer(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION rpc_source_reject_transfer(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION rpc_admin_approve_transfer(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION rpc_admin_reject_transfer(UUID, TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION rpc_reserve_transfer_stock(UUID, UUID, INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_dispatch_transfer(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_receive_transfer(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_source_reject_transfer(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_admin_approve_transfer(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_admin_reject_transfer(UUID, TEXT) TO authenticated;

-- =========================================================================
-- 4. Convert All PUBLIC-Targeted Policies to Explicit TO authenticated
--    with (SELECT auth.uid()) Init-Plan Optimization
-- =========================================================================

-- Hospitals
DROP POLICY IF EXISTS "Hospitals readable by active members or admin" ON hospitals;
CREATE POLICY "Hospitals readable by active members or admin"
  ON hospitals FOR SELECT TO authenticated
  USING (
    is_central_admin()
    OR (
      EXISTS (SELECT 1 FROM profiles p WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE)
      AND (status = 'active' OR id = current_user_hospital_id())
    )
  );

DROP POLICY IF EXISTS "Hospitals mutable only by central admin" ON hospitals;
CREATE POLICY "Hospitals insertable only by central admin"
  ON hospitals FOR INSERT TO authenticated
  WITH CHECK (is_central_admin());
CREATE POLICY "Hospitals updatable only by central admin"
  ON hospitals FOR UPDATE TO authenticated
  USING (is_central_admin())
  WITH CHECK (is_central_admin());
CREATE POLICY "Hospitals deletable only by central admin"
  ON hospitals FOR DELETE TO authenticated
  USING (is_central_admin());

-- Profiles & Memberships & Platform Admins
DROP POLICY IF EXISTS "Profiles readable within hospital or central admin" ON profiles;
CREATE POLICY "Profiles readable within hospital or central admin"
  ON profiles FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR hospital_id = current_user_hospital_id()
    OR is_central_admin()
  );

DROP POLICY IF EXISTS "Profiles self update without privilege escalation" ON profiles;
CREATE POLICY "Profiles self update without privilege escalation"
  ON profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) AND is_active = TRUE)
  WITH CHECK (
    id = (SELECT auth.uid())
    AND role = (SELECT p.role FROM profiles p WHERE p.id = (SELECT auth.uid()))
    AND hospital_id IS NOT DISTINCT FROM (SELECT p.hospital_id FROM profiles p WHERE p.id = (SELECT auth.uid()))
    AND is_active = (SELECT p.is_active FROM profiles p WHERE p.id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Memberships readable by hospital or admin" ON hospital_memberships;
CREATE POLICY "Memberships readable by hospital or admin"
  ON hospital_memberships FOR SELECT TO authenticated
  USING (hospital_id = current_user_hospital_id() OR is_central_admin());

DROP POLICY IF EXISTS "Platform admins visible only to self or central admin" ON platform_admins;
CREATE POLICY "Platform admins visible only to self or central admin"
  ON platform_admins FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR is_central_admin());

-- Sensitive Hospital Inventory, Movements & Consumption (Role-Based Write Access matching permissions.ts)
DROP POLICY IF EXISTS "Batches isolated to owning hospital or central admin" ON medicine_batches;
CREATE POLICY "Batches readable by owning hospital or central admin"
  ON medicine_batches FOR SELECT TO authenticated
  USING (hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Batches insertable by authorized inventory staff or admin"
  ON medicine_batches FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
      )
    )
  );
CREATE POLICY "Batches updatable by authorized inventory staff or admin"
  ON medicine_batches FOR UPDATE TO authenticated
  USING (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
      )
    )
  )
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
      )
    )
  );
CREATE POLICY "Batches deletable only by central admin"
  ON medicine_batches FOR DELETE TO authenticated
  USING (is_central_admin());

DROP POLICY IF EXISTS "Movements isolated to owning hospital or central admin" ON stock_movements;
CREATE POLICY "Movements readable by owning hospital or central admin"
  ON stock_movements FOR SELECT TO authenticated
  USING (hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Movements append-only by authorized inventory staff or admin"
  ON stock_movements FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND (performed_by IS NULL OR performed_by = (SELECT auth.uid()))
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
      )
    )
  );

DROP POLICY IF EXISTS "Consumption isolated to owning hospital or central admin" ON consumption_records;
CREATE POLICY "Consumption readable by owning hospital or central admin"
  ON consumption_records FOR SELECT TO authenticated
  USING (hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Consumption insertable by authorized pharmacy or inventory staff"
  ON consumption_records FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
      )
    )
  );
CREATE POLICY "Consumption updatable only by central admin"
  ON consumption_records FOR UPDATE TO authenticated
  USING (is_central_admin())
  WITH CHECK (is_central_admin());
CREATE POLICY "Consumption deletable only by central admin"
  ON consumption_records FOR DELETE TO authenticated
  USING (is_central_admin());

-- Criticality, Suppliers & Supplier Medicines
DROP POLICY IF EXISTS "Criticality readable by authenticated" ON medicine_criticality;
CREATE POLICY "Criticality readable by authenticated"
  ON medicine_criticality FOR SELECT TO authenticated
  USING (hospital_id IS NULL OR hospital_id = current_user_hospital_id() OR is_central_admin());

DROP POLICY IF EXISTS "Criticality writable by owning hospital or admin" ON medicine_criticality;
CREATE POLICY "Criticality insertable by authorized clinical/inventory staff or admin"
  ON medicine_criticality FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
      )
    )
  );
CREATE POLICY "Criticality updatable by authorized clinical/inventory staff or admin"
  ON medicine_criticality FOR UPDATE TO authenticated
  USING (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
      )
    )
  )
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
      )
    )
  );
CREATE POLICY "Criticality deletable only by central admin"
  ON medicine_criticality FOR DELETE TO authenticated
  USING (is_central_admin());

DROP POLICY IF EXISTS "Suppliers readable by authenticated" ON suppliers;
CREATE POLICY "Suppliers readable by authenticated"
  ON suppliers FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE)
    OR is_central_admin()
  );

DROP POLICY IF EXISTS "Supplier medicines readable by authenticated" ON supplier_medicines;
CREATE POLICY "Supplier medicines readable by authenticated"
  ON supplier_medicines FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE)
    OR is_central_admin()
  );

-- Forecasts & Alerts (Role-Scoped Granular Policies, no FOR ALL)
DROP POLICY IF EXISTS "Stock forecasts isolated to hospital or admin" ON stock_forecasts;
CREATE POLICY "Stock forecasts readable by owning hospital or admin"
  ON stock_forecasts FOR SELECT TO authenticated
  USING (hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Stock forecasts insertable by authorized hospital roles or admin"
  ON stock_forecasts FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager', 'procurement_officer')
      )
    )
  );
CREATE POLICY "Stock forecasts updatable only by central admin"
  ON stock_forecasts FOR UPDATE TO authenticated
  USING (is_central_admin()) WITH CHECK (is_central_admin());
CREATE POLICY "Stock forecasts deletable only by central admin"
  ON stock_forecasts FOR DELETE TO authenticated
  USING (is_central_admin());

DROP POLICY IF EXISTS "Demand forecasts isolated to hospital or admin" ON demand_forecasts;
CREATE POLICY "Demand forecasts readable by owning hospital or admin"
  ON demand_forecasts FOR SELECT TO authenticated
  USING (hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Demand forecasts insertable by authorized forecasting roles or admin"
  ON demand_forecasts FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'procurement_officer')
      )
    )
  );
CREATE POLICY "Demand forecasts updatable only by central admin"
  ON demand_forecasts FOR UPDATE TO authenticated
  USING (is_central_admin()) WITH CHECK (is_central_admin());
CREATE POLICY "Demand forecasts deletable only by central admin"
  ON demand_forecasts FOR DELETE TO authenticated
  USING (is_central_admin());

DROP POLICY IF EXISTS "Inventory alerts isolated to hospital or admin" ON inventory_alerts;
CREATE POLICY "Inventory alerts readable by owning hospital or admin"
  ON inventory_alerts FOR SELECT TO authenticated
  USING (hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Inventory alerts updatable by authorized hospital staff or admin"
  ON inventory_alerts FOR UPDATE TO authenticated
  USING (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
      )
    )
  )
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
      )
    )
  );
CREATE POLICY "Inventory alerts insertable/deletable only by central admin"
  ON inventory_alerts FOR INSERT TO authenticated
  WITH CHECK (is_central_admin());
CREATE POLICY "Inventory alerts deletable only by central admin"
  ON inventory_alerts FOR DELETE TO authenticated
  USING (is_central_admin());

DROP POLICY IF EXISTS "Expiry alerts isolated to hospital or admin" ON expiry_alerts;
CREATE POLICY "Expiry alerts readable by owning hospital or admin"
  ON expiry_alerts FOR SELECT TO authenticated
  USING (hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Expiry alerts insertable only by central admin"
  ON expiry_alerts FOR INSERT TO authenticated
  WITH CHECK (is_central_admin());
CREATE POLICY "Expiry alerts updatable only by central admin"
  ON expiry_alerts FOR UPDATE TO authenticated
  USING (is_central_admin()) WITH CHECK (is_central_admin());
CREATE POLICY "Expiry alerts deletable only by central admin"
  ON expiry_alerts FOR DELETE TO authenticated
  USING (is_central_admin());

-- Transfers & History (No broad FOR ALL; controlled state transitions via SECURITY DEFINER RPCs)
DROP POLICY IF EXISTS "Transfers visible to requesting, source, or central admin" ON transfer_requests;
CREATE POLICY "Transfers readable by participating hospitals or central admin"
  ON transfer_requests FOR SELECT TO authenticated
  USING (
    requesting_hospital_id = current_user_hospital_id()
    OR source_hospital_id = current_user_hospital_id()
    OR is_central_admin()
  );
CREATE POLICY "Transfers creatable only in requested state by authorized requesting staff"
  ON transfer_requests FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      requesting_hospital_id = current_user_hospital_id()
      AND status = 'requested'
      AND (requested_by IS NULL OR requested_by = (SELECT auth.uid()))
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'procurement_officer')
      )
    )
  );
CREATE POLICY "Transfers updatable only by central admin (use RPCs for workflow transitions)"
  ON transfer_requests FOR UPDATE TO authenticated
  USING (is_central_admin())
  WITH CHECK (is_central_admin());
CREATE POLICY "Transfers deletable only by central admin"
  ON transfer_requests FOR DELETE TO authenticated
  USING (is_central_admin());

DROP POLICY IF EXISTS "Transfer items scoped to participating hospitals or admin" ON transfer_items;
CREATE POLICY "Transfer items readable by participating hospitals or admin"
  ON transfer_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM transfer_requests tr
      WHERE tr.id = transfer_items.transfer_id
        AND (tr.requesting_hospital_id = current_user_hospital_id() OR tr.source_hospital_id = current_user_hospital_id() OR is_central_admin())
    )
  );
CREATE POLICY "Transfer items insertable only on initial requested transfer"
  ON transfer_items FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      approved_quantity IS NULL
      AND EXISTS (
        SELECT 1 FROM transfer_requests tr
        WHERE tr.id = transfer_items.transfer_id
          AND tr.requesting_hospital_id = current_user_hospital_id()
          AND tr.status = 'requested'
      )
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'procurement_officer')
      )
    )
  );
CREATE POLICY "Transfer items updatable only by central admin"
  ON transfer_items FOR UPDATE TO authenticated
  USING (is_central_admin())
  WITH CHECK (is_central_admin());
CREATE POLICY "Transfer items deletable only by central admin"
  ON transfer_items FOR DELETE TO authenticated
  USING (is_central_admin());

DROP POLICY IF EXISTS "Transfer history scoped to participating hospitals or admin" ON transfer_status_history;
CREATE POLICY "Transfer history readable by participating hospitals or admin"
  ON transfer_status_history FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM transfer_requests tr
      WHERE tr.id = transfer_status_history.transfer_id
        AND (tr.requesting_hospital_id = current_user_hospital_id() OR tr.source_hospital_id = current_user_hospital_id() OR is_central_admin())
    )
  );
CREATE POLICY "Transfer history insertable only for initial requested state or admin"
  ON transfer_status_history FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      status = 'requested'
      AND (actor_id IS NULL OR actor_id = (SELECT auth.uid()))
      AND EXISTS (
        SELECT 1 FROM transfer_requests tr
        WHERE tr.id = transfer_status_history.transfer_id
          AND tr.requesting_hospital_id = current_user_hospital_id()
          AND tr.status = 'requested'
      )
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'procurement_officer')
      )
    )
  );

-- Purchase Orders & Items (Role-Scoped: hospital_admin & procurement_officer only)
DROP POLICY IF EXISTS "Purchase orders isolated to owning hospital or central admin" ON purchase_orders;
CREATE POLICY "Purchase orders readable by owning hospital or central admin"
  ON purchase_orders FOR SELECT TO authenticated
  USING (hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Purchase orders insertable by hospital admin or procurement officer"
  ON purchase_orders FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND (created_by IS NULL OR created_by = (SELECT auth.uid()))
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'procurement_officer')
      )
    )
  );
CREATE POLICY "Purchase orders updatable by hospital admin or procurement officer"
  ON purchase_orders FOR UPDATE TO authenticated
  USING (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'procurement_officer')
      )
    )
  )
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'procurement_officer')
      )
    )
  );
CREATE POLICY "Purchase orders deletable only by central admin"
  ON purchase_orders FOR DELETE TO authenticated
  USING (is_central_admin());

DROP POLICY IF EXISTS "PO items scoped to owning hospital or admin" ON purchase_order_items;
CREATE POLICY "PO items readable by owning hospital or admin"
  ON purchase_order_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND (po.hospital_id = current_user_hospital_id() OR is_central_admin())
    )
  );
CREATE POLICY "PO items insertable by hospital admin or procurement officer"
  ON purchase_order_items FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      EXISTS (
        SELECT 1 FROM purchase_orders po
        WHERE po.id = purchase_order_items.purchase_order_id
          AND po.hospital_id = current_user_hospital_id()
      )
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'procurement_officer')
      )
    )
  );
CREATE POLICY "PO items updatable only by central admin"
  ON purchase_order_items FOR UPDATE TO authenticated
  USING (is_central_admin()) WITH CHECK (is_central_admin());
CREATE POLICY "PO items deletable only by central admin"
  ON purchase_order_items FOR DELETE TO authenticated
  USING (is_central_admin());

-- Audit Logs (append-only, TO authenticated)
DROP POLICY IF EXISTS "Audit logs readable by hospital or admin" ON audit_logs;
CREATE POLICY "Audit logs readable by hospital or admin"
  ON audit_logs FOR SELECT TO authenticated
  USING (hospital_id = current_user_hospital_id() OR is_central_admin());

DROP POLICY IF EXISTS "Audit logs insertable within caller facility scope" ON audit_logs;
CREATE POLICY "Audit logs insertable within caller facility scope"
  ON audit_logs FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE)
    AND (user_id IS NULL OR user_id = (SELECT auth.uid()))
    AND (hospital_id = current_user_hospital_id() OR is_central_admin())
  );

-- AI Chat Sessions & Messages
DROP POLICY IF EXISTS "Chat sessions scoped to owner or central admin" ON chat_sessions;
CREATE POLICY "Chat sessions scoped to owner or central admin"
  ON chat_sessions FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) OR is_central_admin())
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (
      (mode = 'hospital' AND hospital_id = current_user_hospital_id())
      OR (mode = 'admin' AND is_central_admin())
    )
  );

DROP POLICY IF EXISTS "Chat messages scoped to owning session or central admin" ON chat_messages;
CREATE POLICY "Chat messages scoped to owning session or central admin"
  ON chat_messages FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM chat_sessions cs
      WHERE cs.id = chat_messages.session_id
        AND (cs.user_id = (SELECT auth.uid()) OR is_central_admin())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM chat_sessions cs
      WHERE cs.id = chat_messages.session_id
        AND (cs.user_id = (SELECT auth.uid()) OR is_central_admin())
    )
  );

-- Requests, Procurement Recommendations & Simulation Scenarios (Role-Scoped Granular Policies)
DROP POLICY IF EXISTS "Medicine requests isolated to owning facility or central admin" ON medicine_requests;
CREATE POLICY "Medicine requests readable by owning facility or central admin"
  ON medicine_requests FOR SELECT TO authenticated
  USING (hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Medicine requests insertable by authorized requesting roles"
  ON medicine_requests FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND (requested_by IS NULL OR requested_by = (SELECT auth.uid()))
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'procurement_officer')
      )
    )
  );
CREATE POLICY "Medicine requests updatable by authorized requesting roles"
  ON medicine_requests FOR UPDATE TO authenticated
  USING (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'procurement_officer')
      )
    )
  )
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'procurement_officer')
      )
    )
  );
CREATE POLICY "Medicine requests deletable only by central admin"
  ON medicine_requests FOR DELETE TO authenticated
  USING (is_central_admin());

DROP POLICY IF EXISTS "Request items isolated to owning facility or central admin" ON request_items;
CREATE POLICY "Request items readable by owning facility or central admin"
  ON request_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM medicine_requests mr
      WHERE mr.id = request_items.request_id
        AND (mr.hospital_id = current_user_hospital_id() OR is_central_admin())
    )
  );
CREATE POLICY "Request items insertable by authorized requesting roles"
  ON request_items FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      EXISTS (
        SELECT 1 FROM medicine_requests mr
        WHERE mr.id = request_items.request_id
          AND mr.hospital_id = current_user_hospital_id()
      )
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'pharmacist', 'procurement_officer')
      )
    )
  );
CREATE POLICY "Request items updatable only by central admin"
  ON request_items FOR UPDATE TO authenticated
  USING (is_central_admin()) WITH CHECK (is_central_admin());
CREATE POLICY "Request items deletable only by central admin"
  ON request_items FOR DELETE TO authenticated
  USING (is_central_admin());

DROP POLICY IF EXISTS "Procurement recommendations isolated to owning facility or central admin" ON procurement_recommendations;
CREATE POLICY "Procurement recommendations readable by owning facility or central admin"
  ON procurement_recommendations FOR SELECT TO authenticated
  USING (hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Procurement recommendations insertable by hospital admin or procurement officer"
  ON procurement_recommendations FOR INSERT TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'procurement_officer')
      )
    )
  );
CREATE POLICY "Procurement recommendations updatable only by central admin"
  ON procurement_recommendations FOR UPDATE TO authenticated
  USING (is_central_admin()) WITH CHECK (is_central_admin());
CREATE POLICY "Procurement recommendations deletable only by central admin"
  ON procurement_recommendations FOR DELETE TO authenticated
  USING (is_central_admin());

-- Simulation Lab is strictly Central Network Administrator only (/admin/simulation)
DROP POLICY IF EXISTS "Simulation scenarios isolated to creator facility or central admin" ON simulation_scenarios;
CREATE POLICY "Simulation scenarios readable only by central admin"
  ON simulation_scenarios FOR SELECT TO authenticated
  USING (is_central_admin());
CREATE POLICY "Simulation scenarios insertable only by central admin"
  ON simulation_scenarios FOR INSERT TO authenticated
  WITH CHECK (is_central_admin());
CREATE POLICY "Simulation scenarios updatable only by central admin"
  ON simulation_scenarios FOR UPDATE TO authenticated
  USING (is_central_admin()) WITH CHECK (is_central_admin());
CREATE POLICY "Simulation scenarios deletable only by central admin"
  ON simulation_scenarios FOR DELETE TO authenticated
  USING (is_central_admin());

-- Payment Transactions: explicitly TO authenticated, SELECT only (no ordinary user writes)
DROP POLICY IF EXISTS "Payment transactions readable by authorized hospital staff or central admin" ON payment_transactions;
CREATE POLICY "Payment transactions readable by authorized hospital staff or central admin"
  ON payment_transactions FOR SELECT TO authenticated
  USING (
    (
      hospital_id = current_user_hospital_id()
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = TRUE
          AND p.role IN ('hospital_admin', 'procurement_officer')
      )
    )
    OR is_central_admin()
  );
