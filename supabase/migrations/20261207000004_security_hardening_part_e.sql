-- Part E: Security, Data Isolation, RLS Completeness, and RPC Hardening
-- Additive migration preserving applied migration history and existing RPC signatures.

-- 1. Harden helper security functions with safe search_path and active-user verification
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
    WHERE pa.user_id = auth.uid()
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
  WHERE id = auth.uid()
    AND is_active = TRUE;
$$;

-- 2. Enable RLS on ALL remaining public-schema tables
ALTER TABLE platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicine_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE request_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE simulation_scenarios ENABLE ROW LEVEL SECURITY;

-- 3. Strict RLS policies for newly protected tables
CREATE POLICY "Platform admins visible only to self or central admin" ON platform_admins
  FOR SELECT USING (user_id = auth.uid() OR is_central_admin());

CREATE POLICY "Chat sessions scoped to owner or central admin" ON chat_sessions
  FOR ALL
  USING (user_id = auth.uid() OR is_central_admin())
  WITH CHECK (
    user_id = auth.uid()
    AND (
      (mode = 'hospital' AND hospital_id = current_user_hospital_id())
      OR (mode = 'admin' AND is_central_admin())
    )
  );

CREATE POLICY "Chat messages scoped to owning session or central admin" ON chat_messages
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM chat_sessions cs
      WHERE cs.id = chat_messages.session_id
        AND (cs.user_id = auth.uid() OR is_central_admin())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM chat_sessions cs
      WHERE cs.id = chat_messages.session_id
        AND (cs.user_id = auth.uid() OR is_central_admin())
    )
  );

CREATE POLICY "Medicine requests isolated to owning facility or central admin" ON medicine_requests
  FOR ALL
  USING (hospital_id = current_user_hospital_id() OR is_central_admin())
  WITH CHECK (hospital_id = current_user_hospital_id() OR is_central_admin());

CREATE POLICY "Request items isolated to owning facility or central admin" ON request_items
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM medicine_requests mr
      WHERE mr.id = request_items.request_id
        AND (mr.hospital_id = current_user_hospital_id() OR is_central_admin())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM medicine_requests mr
      WHERE mr.id = request_items.request_id
        AND (mr.hospital_id = current_user_hospital_id() OR is_central_admin())
    )
  );

CREATE POLICY "Procurement recommendations isolated to owning facility or central admin" ON procurement_recommendations
  FOR ALL
  USING (hospital_id = current_user_hospital_id() OR is_central_admin())
  WITH CHECK (hospital_id = current_user_hospital_id() OR is_central_admin());

CREATE POLICY "Simulation scenarios isolated to creator facility or central admin" ON simulation_scenarios
  FOR ALL
  USING (hospital_id = current_user_hospital_id() OR is_central_admin())
  WITH CHECK (hospital_id = current_user_hospital_id() OR is_central_admin());

-- 4. Prevent self-privilege escalation on profiles & tighten audit_logs INSERT scope
DROP POLICY IF EXISTS "Profiles self update without privilege escalation" ON profiles;
CREATE POLICY "Profiles self update without privilege escalation" ON profiles
  FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM profiles p WHERE p.id = auth.uid())
    AND hospital_id IS NOT DISTINCT FROM (SELECT p.hospital_id FROM profiles p WHERE p.id = auth.uid())
    AND is_active = (SELECT p.is_active FROM profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "Audit logs insertable by authenticated users" ON audit_logs;
CREATE POLICY "Audit logs insertable within caller facility scope" ON audit_logs
  FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND (user_id IS NULL OR user_id = auth.uid())
    AND (hospital_id = current_user_hospital_id() OR is_central_admin())
  );

-- 4b. Secure hospital_alert_preferences with granular RLS (no unrestricted FOR ALL)
ALTER TABLE hospital_alert_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Alert prefs readable by owning hospital or admin" ON hospital_alert_preferences;
CREATE POLICY "Alert prefs readable by owning hospital or admin"
  ON hospital_alert_preferences
  FOR SELECT
  TO authenticated
  USING (hospital_id = current_user_hospital_id() OR is_central_admin());

DROP POLICY IF EXISTS "Alert prefs insertable by authorized hospital staff" ON hospital_alert_preferences;
CREATE POLICY "Alert prefs insertable by authorized hospital staff"
  ON hospital_alert_preferences
  FOR INSERT
  TO authenticated
  WITH CHECK (
    hospital_id = current_user_hospital_id()
    AND EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.is_active = TRUE
        AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
    )
  );

DROP POLICY IF EXISTS "Alert prefs updatable by authorized hospital staff" ON hospital_alert_preferences;
CREATE POLICY "Alert prefs updatable by authorized hospital staff"
  ON hospital_alert_preferences
  FOR UPDATE
  TO authenticated
  USING (
    hospital_id = current_user_hospital_id()
    AND EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.is_active = TRUE
        AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
    )
  )
  WITH CHECK (
    hospital_id = current_user_hospital_id()
    AND EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.is_active = TRUE
        AND p.role IN ('hospital_admin', 'pharmacist', 'inventory_manager')
    )
  );

DROP POLICY IF EXISTS "Alert prefs deletable by hospital admin" ON hospital_alert_preferences;
CREATE POLICY "Alert prefs deletable by hospital admin"
  ON hospital_alert_preferences
  FOR DELETE
  TO authenticated
  USING (
    hospital_id = current_user_hospital_id()
    AND EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.is_active = TRUE
        AND p.role = 'hospital_admin'
    )
  );

-- 4c. Tighten medicines, notifications, and notification_recipients policies from migration 0003
DROP POLICY IF EXISTS "Medicines readable by authenticated" ON medicines;
CREATE POLICY "Medicines readable by active authenticated users"
  ON medicines
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_active = TRUE)
    OR is_central_admin()
  );

DROP POLICY IF EXISTS "Medicines insertable by authenticated" ON medicines;
DROP POLICY IF EXISTS "Medicines insertable by authorized pharmacy or admin" ON medicines;
CREATE POLICY "Medicines insertable only by central admin"
  ON medicines
  FOR INSERT
  TO authenticated
  WITH CHECK (is_central_admin());

DROP POLICY IF EXISTS "Medicines updatable by authenticated" ON medicines;
DROP POLICY IF EXISTS "Medicines updatable by authorized pharmacy or admin" ON medicines;
CREATE POLICY "Medicines updatable only by central admin"
  ON medicines
  FOR UPDATE
  TO authenticated
  USING (is_central_admin())
  WITH CHECK (is_central_admin());

DROP POLICY IF EXISTS "Notifications readable by authenticated" ON notifications;
DROP POLICY IF EXISTS "Notifications readable by scoped recipients or admin" ON notifications;
CREATE POLICY "Notifications readable by scoped recipients or admin"
  ON notifications
  FOR SELECT
  TO authenticated
  USING (
    is_central_admin()
    OR (
      EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_active = TRUE)
      AND (
        created_by = auth.uid()
        OR EXISTS (
          SELECT 1 FROM notification_recipients nr
          WHERE nr.notification_id = notifications.id
            AND (
              nr.hospital_id = current_user_hospital_id()
              OR nr.user_id = auth.uid()
              OR nr.hospital_id IS NULL
            )
        )
      )
    )
  );

DROP POLICY IF EXISTS "Notifications insertable by authenticated" ON notifications;
DROP POLICY IF EXISTS "Notifications insertable by active authenticated actor" ON notifications;
CREATE POLICY "Notifications insertable by active authenticated actor"
  ON notifications
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      created_by = auth.uid()
      AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_active = TRUE)
    )
  );

DROP POLICY IF EXISTS "Notification recipients scoped to hospital, user, or admin" ON notification_recipients;
DROP POLICY IF EXISTS "Notification recipients readable by scoped hospital, user, or admin" ON notification_recipients;
CREATE POLICY "Notification recipients readable by scoped hospital, user, or admin"
  ON notification_recipients
  FOR SELECT
  TO authenticated
  USING (
    is_central_admin()
    OR (
      (
        hospital_id = current_user_hospital_id()
        OR user_id = auth.uid()
        OR hospital_id IS NULL
      )
      AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_active = TRUE)
    )
  );

DROP POLICY IF EXISTS "Notification recipients insertable for own hospital or by admin" ON notification_recipients;
CREATE POLICY "Notification recipients insertable for own hospital or by admin"
  ON notification_recipients
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND hospital_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_active = TRUE)
      AND (
        user_id IS NULL
        OR EXISTS (
          SELECT 1 FROM profiles target_p
          WHERE target_p.id = notification_recipients.user_id
            AND target_p.hospital_id = current_user_hospital_id()
            AND target_p.is_active = TRUE
        )
      )
    )
  );

DROP POLICY IF EXISTS "Notification recipients updatable for own hospital or user only" ON notification_recipients;
CREATE POLICY "Notification recipients updatable for own hospital or user only"
  ON notification_recipients
  FOR UPDATE
  TO authenticated
  USING (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND hospital_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_active = TRUE)
      AND (user_id IS NULL OR user_id = auth.uid())
    )
  )
  WITH CHECK (
    is_central_admin()
    OR (
      hospital_id = current_user_hospital_id()
      AND hospital_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_active = TRUE)
      AND (
        user_id IS NULL
        OR EXISTS (
          SELECT 1 FROM profiles target_p
          WHERE target_p.id = notification_recipients.user_id
            AND target_p.hospital_id = current_user_hospital_id()
            AND target_p.is_active = TRUE
        )
      )
    )
  );

DROP POLICY IF EXISTS "Notification recipients deletable only by central admin" ON notification_recipients;
CREATE POLICY "Notification recipients deletable only by central admin"
  ON notification_recipients
  FOR DELETE
  TO authenticated
  USING (is_central_admin());

-- 5. Harden all SECURITY DEFINER RPCs with safe search_path & restrict PUBLIC execution
ALTER FUNCTION is_central_admin() SET search_path = public, pg_temp;
ALTER FUNCTION current_user_hospital_id() SET search_path = public, pg_temp;
ALTER FUNCTION rpc_reserve_transfer_stock(UUID, UUID, INTEGER, TEXT) SET search_path = public, pg_temp;
ALTER FUNCTION rpc_dispatch_transfer(UUID, TEXT) SET search_path = public, pg_temp;
ALTER FUNCTION rpc_receive_transfer(UUID, TEXT) SET search_path = public, pg_temp;
ALTER FUNCTION rpc_admin_approve_transfer(UUID, TEXT) SET search_path = public, pg_temp;
ALTER FUNCTION rpc_admin_reject_transfer(UUID, TEXT) SET search_path = public, pg_temp;
ALTER FUNCTION rpc_source_reject_transfer(UUID, TEXT) SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION rpc_reserve_transfer_stock(UUID, UUID, INTEGER, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION rpc_dispatch_transfer(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION rpc_receive_transfer(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION rpc_admin_approve_transfer(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION rpc_admin_reject_transfer(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION rpc_source_reject_transfer(UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION rpc_reserve_transfer_stock(UUID, UUID, INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_dispatch_transfer(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_receive_transfer(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_admin_approve_transfer(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_admin_reject_transfer(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_source_reject_transfer(UUID, TEXT) TO authenticated;

-- 6. Ensure medicine_batches recall columns exist before network availability RPC
ALTER TABLE medicine_batches
  ADD COLUMN IF NOT EXISTS recall_status TEXT NOT NULL DEFAULT 'none';
ALTER TABLE medicine_batches
  ADD COLUMN IF NOT EXISTS recall_reason TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_medicine_batches_recall_status'
      AND conrelid = 'medicine_batches'::regclass
  ) THEN
    ALTER TABLE medicine_batches
      ADD CONSTRAINT chk_medicine_batches_recall_status
      CHECK (recall_status IN ('none', 'under_investigation', 'recalled', 'resolved'));
  END IF;
END $$;

-- 7. Minimum-privilege Network-Shared Medicine Availability RPC
-- Exposes ONLY eligible surplus quantity and earliest valid expiry for active facilities
-- without exposing private unit_cost, supplier_id, internal movements, or staff data.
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
  WHERE auth.uid() IS NOT NULL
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

REVOKE ALL ON FUNCTION rpc_get_network_medicine_availability(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rpc_get_network_medicine_availability(UUID) TO authenticated;
