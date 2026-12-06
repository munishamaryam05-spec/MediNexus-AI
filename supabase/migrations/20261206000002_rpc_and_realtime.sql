-- Transactional RPCs for atomic inventory reservation, dispatch, and receipt
-- Plus Supabase Realtime publication setup

CREATE OR REPLACE FUNCTION rpc_reserve_transfer_stock(
  p_transfer_id UUID,
  p_batch_id UUID,
  p_approved_qty INTEGER,
  p_note TEXT DEFAULT 'Approved and reserved'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_batch medicine_batches%ROWTYPE;
  v_transfer transfer_requests%ROWTYPE;
  v_available INTEGER;
  v_next_status TEXT;
BEGIN
  SELECT * INTO v_transfer FROM transfer_requests WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transfer request not found';
  END IF;
  IF NOT (is_central_admin() OR current_user_hospital_id() = v_transfer.source_hospital_id) THEN
    RAISE EXCEPTION 'Unauthorized: only source hospital or central admin may reserve transfer stock';
  END IF;
  IF v_transfer.status <> 'requested' THEN
    RAISE EXCEPTION 'Transfer is not in requested state';
  END IF;

  SELECT * INTO v_batch FROM medicine_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND OR v_batch.hospital_id <> v_transfer.source_hospital_id THEN
    RAISE EXCEPTION 'Source batch not found for source hospital';
  END IF;
  IF v_batch.expiry_date < CURRENT_DATE THEN
    RAISE EXCEPTION 'Cannot reserve expired batch';
  END IF;

  v_available := v_batch.quantity_on_hand - v_batch.quantity_reserved - v_batch.quantity_damaged - v_batch.quantity_quarantined;
  IF p_approved_qty <= 0 OR p_approved_qty > v_available THEN
    RAISE EXCEPTION 'Insufficient available stock (% available)', v_available;
  END IF;
  IF (v_available - p_approved_qty) < v_batch.safety_stock THEN
    RAISE EXCEPTION 'Transfer would breach source hospital safety stock (%)', v_batch.safety_stock;
  END IF;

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
  VALUES (p_transfer_id, v_next_status, auth.uid(), p_note);
END;
$$;

CREATE OR REPLACE FUNCTION rpc_dispatch_transfer(
  p_transfer_id UUID,
  p_note TEXT DEFAULT 'Dispatched from source hospital'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_transfer transfer_requests%ROWTYPE;
  v_item transfer_items%ROWTYPE;
  v_batch medicine_batches%ROWTYPE;
  v_qty INTEGER;
BEGIN
  SELECT * INTO v_transfer FROM transfer_requests WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND OR v_transfer.status NOT IN ('reserved', 'admin_approved') THEN
    RAISE EXCEPTION 'Transfer is not ready for dispatch';
  END IF;
  IF NOT (is_central_admin() OR current_user_hospital_id() = v_transfer.source_hospital_id) THEN
    RAISE EXCEPTION 'Unauthorized: only source hospital or central admin may dispatch transfer';
  END IF;

  SELECT * INTO v_item FROM transfer_items WHERE transfer_id = p_transfer_id LIMIT 1;
  v_qty := COALESCE(v_item.approved_quantity, v_item.requested_quantity);

  SELECT * INTO v_batch FROM medicine_batches WHERE id = v_item.batch_id FOR UPDATE;
  IF v_batch.quantity_on_hand < v_qty OR v_batch.quantity_reserved < v_qty THEN
    RAISE EXCEPTION 'Batch reservation state invalid for dispatch';
  END IF;

  UPDATE medicine_batches
  SET quantity_on_hand = quantity_on_hand - v_qty,
      quantity_reserved = quantity_reserved - v_qty,
      last_updated_at = NOW()
  WHERE id = v_batch.id;

  INSERT INTO stock_movements (hospital_id, medicine_id, batch_id, movement_type, quantity_delta, previous_qty, new_qty, reason, reference_id, performed_by)
  VALUES (v_transfer.source_hospital_id, v_item.medicine_id, v_batch.id, 'transfer_out', -v_qty, v_batch.quantity_on_hand, v_batch.quantity_on_hand - v_qty, p_note, v_transfer.request_code, auth.uid());

  UPDATE transfer_requests SET status = 'dispatched', updated_at = NOW() WHERE id = p_transfer_id;
  INSERT INTO transfer_status_history (transfer_id, status, actor_id, note) VALUES (p_transfer_id, 'dispatched', auth.uid(), p_note);
END;
$$;

CREATE OR REPLACE FUNCTION rpc_receive_transfer(
  p_transfer_id UUID,
  p_note TEXT DEFAULT 'Received and reconciled'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_transfer transfer_requests%ROWTYPE;
  v_item transfer_items%ROWTYPE;
  v_src_batch medicine_batches%ROWTYPE;
  v_dest_batch_id UUID;
  v_qty INTEGER;
BEGIN
  SELECT * INTO v_transfer FROM transfer_requests WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND OR v_transfer.status <> 'dispatched' THEN
    RAISE EXCEPTION 'Transfer must be dispatched before receipt';
  END IF;
  IF NOT (is_central_admin() OR current_user_hospital_id() = v_transfer.requesting_hospital_id) THEN
    RAISE EXCEPTION 'Unauthorized: only requesting hospital or central admin may confirm receipt';
  END IF;

  SELECT * INTO v_item FROM transfer_items WHERE transfer_id = p_transfer_id LIMIT 1;
  v_qty := COALESCE(v_item.approved_quantity, v_item.requested_quantity);
  SELECT * INTO v_src_batch FROM medicine_batches WHERE id = v_item.batch_id;

  INSERT INTO medicine_batches (
    hospital_id, medicine_id, batch_number, supplier_id,
    quantity_on_hand, unit_cost, expiry_date, received_date
  ) VALUES (
    v_transfer.requesting_hospital_id, v_item.medicine_id, v_src_batch.batch_number, v_src_batch.supplier_id,
    v_qty, v_src_batch.unit_cost, v_src_batch.expiry_date, CURRENT_DATE
  ) RETURNING id INTO v_dest_batch_id;

  INSERT INTO stock_movements (hospital_id, medicine_id, batch_id, movement_type, quantity_delta, previous_qty, new_qty, reason, reference_id, performed_by)
  VALUES (v_transfer.requesting_hospital_id, v_item.medicine_id, v_dest_batch_id, 'transfer_in', v_qty, 0, v_qty, p_note, v_transfer.request_code, auth.uid());

  UPDATE transfer_requests SET status = 'received', updated_at = NOW() WHERE id = p_transfer_id;
  INSERT INTO transfer_status_history (transfer_id, status, actor_id, note) VALUES (p_transfer_id, 'received', auth.uid(), p_note);
END;
$$;

-- Enable Realtime on operational tables
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE medicine_batches;
    ALTER PUBLICATION supabase_realtime ADD TABLE transfer_requests;
    ALTER PUBLICATION supabase_realtime ADD TABLE notification_recipients;
    ALTER PUBLICATION supabase_realtime ADD TABLE inventory_alerts;
  END IF;
END $$;
