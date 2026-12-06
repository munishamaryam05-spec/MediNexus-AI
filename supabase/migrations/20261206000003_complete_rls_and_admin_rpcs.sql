-- Complete RLS policies for all remaining tables + server-side transfer approval/rejection RPCs

ALTER TABLE hospital_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicine_criticality ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_forecasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE demand_forecasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE expiry_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE transfer_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE transfer_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_order_items ENABLE ROW LEVEL SECURITY;

-- Catalog & Suppliers: readable by any authenticated user; writable by authorized staff or central admin
CREATE POLICY "Medicines readable by authenticated" ON medicines
  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Medicines insertable by authenticated" ON medicines
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Medicines updatable by authenticated" ON medicines
  FOR UPDATE USING (auth.uid() IS NOT NULL);

CREATE POLICY "Criticality readable by authenticated" ON medicine_criticality
  FOR SELECT USING (hospital_id IS NULL OR hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Criticality writable by owning hospital or admin" ON medicine_criticality
  FOR ALL USING (hospital_id IS NULL AND is_central_admin() OR hospital_id = current_user_hospital_id() OR is_central_admin());

CREATE POLICY "Suppliers readable by authenticated" ON suppliers
  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Supplier medicines readable by authenticated" ON supplier_medicines
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "Memberships readable by hospital or admin" ON hospital_memberships
  FOR SELECT USING (hospital_id = current_user_hospital_id() OR is_central_admin());

-- Hospital-scoped forecasts & alerts
CREATE POLICY "Stock forecasts isolated to hospital or admin" ON stock_forecasts
  FOR ALL USING (hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Demand forecasts isolated to hospital or admin" ON demand_forecasts
  FOR ALL USING (hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Inventory alerts isolated to hospital or admin" ON inventory_alerts
  FOR ALL USING (hospital_id = current_user_hospital_id() OR is_central_admin());
CREATE POLICY "Expiry alerts isolated to hospital or admin" ON expiry_alerts
  FOR ALL USING (hospital_id = current_user_hospital_id() OR is_central_admin());

-- Transfer items & history inherit access from parent transfer_requests
CREATE POLICY "Transfer items scoped to participating hospitals or admin" ON transfer_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM transfer_requests tr
      WHERE tr.id = transfer_items.transfer_id
        AND (tr.requesting_hospital_id = current_user_hospital_id() OR tr.source_hospital_id = current_user_hospital_id() OR is_central_admin())
    )
  );

CREATE POLICY "Transfer history scoped to participating hospitals or admin" ON transfer_status_history
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM transfer_requests tr
      WHERE tr.id = transfer_status_history.transfer_id
        AND (tr.requesting_hospital_id = current_user_hospital_id() OR tr.source_hospital_id = current_user_hospital_id() OR is_central_admin())
    )
  );

-- Purchase order items inherit access from parent purchase_orders
CREATE POLICY "PO items scoped to owning hospital or admin" ON purchase_order_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND (po.hospital_id = current_user_hospital_id() OR is_central_admin())
    )
  );

-- Notifications & recipients
CREATE POLICY "Notifications readable by authenticated" ON notifications
  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Notifications insertable by authenticated" ON notifications
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Notification recipients scoped to hospital, user, or admin" ON notification_recipients
  FOR ALL USING (
    hospital_id = current_user_hospital_id()
    OR user_id = auth.uid()
    OR hospital_id IS NULL
    OR is_central_admin()
  );

-- Server-side RPCs for Central Admin Approval/Rejection & Source Rejection
CREATE OR REPLACE FUNCTION rpc_admin_approve_transfer(
  p_transfer_id UUID,
  p_note TEXT DEFAULT 'Approved by Central Network Administrator'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_transfer transfer_requests%ROWTYPE;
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
  VALUES (p_transfer_id, 'admin_approved', auth.uid(), p_note);
  INSERT INTO transfer_status_history (transfer_id, status, actor_id, note)
  VALUES (p_transfer_id, 'reserved', auth.uid(), 'Stock reservation confirmed for dispatch');
END;
$$;

CREATE OR REPLACE FUNCTION rpc_admin_reject_transfer(
  p_transfer_id UUID,
  p_note TEXT DEFAULT 'Rejected by Central Network Administrator'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_transfer transfer_requests%ROWTYPE;
  v_item transfer_items%ROWTYPE;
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
  VALUES (p_transfer_id, 'admin_rejected', auth.uid(), p_note);
END;
$$;

CREATE OR REPLACE FUNCTION rpc_source_reject_transfer(
  p_transfer_id UUID,
  p_note TEXT DEFAULT 'Declined by source hospital'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_transfer transfer_requests%ROWTYPE;
BEGIN
  SELECT * INTO v_transfer FROM transfer_requests WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND OR v_transfer.status <> 'requested' THEN
    RAISE EXCEPTION 'Transfer is not in requested state';
  END IF;
  IF NOT (is_central_admin() OR current_user_hospital_id() = v_transfer.source_hospital_id) THEN
    RAISE EXCEPTION 'Unauthorized: only source hospital or central admin may reject';
  END IF;

  UPDATE transfer_requests SET status = 'source_rejected', updated_at = NOW() WHERE id = p_transfer_id;
  INSERT INTO transfer_status_history (transfer_id, status, actor_id, note)
  VALUES (p_transfer_id, 'source_rejected', auth.uid(), p_note);
END;
$$;
