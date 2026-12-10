import { SupabaseClient } from '@supabase/supabase-js';
import {
  AppNotification,
  AuditLog,
  ClinicalCriticality,
  ConsumptionRecord,
  Hospital,
  Medicine,
  MedicineBatch,
  MedicineRequestRecord,
  NetworkMedicineSource,
  PaymentTransaction,
  Profile,
  PurchaseOrder,
  StockMovement,
  Supplier,
  SupplierMedicine,
  TransferRequest,
  UserRole,
} from '@/types';

export interface SupabaseSnapshot {
  hospitals: Hospital[];
  medicines: Medicine[];
  batches: MedicineBatch[];
  movements: StockMovement[];
  consumptionRecords: ConsumptionRecord[];
  suppliers: Supplier[];
  supplierMedicines: SupplierMedicine[];
  purchaseOrders: PurchaseOrder[];
  medicineRequests: MedicineRequestRecord[];
  transfers: TransferRequest[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  profiles: Profile[];
  paymentTransactions: PaymentTransaction[];
}

function assertOk<T>(res: { data: T | null; error: { message: string } | null }, context: string): T {
  if (res.error) {
    throw new Error(`[Supabase:${context}] ${res.error.message}`);
  }
  return res.data as T;
}

export async function fetchAllSupabaseData(client: SupabaseClient): Promise<SupabaseSnapshot> {
  const [
    hospitalsRes,
    medicinesRes,
    critRes,
    batchesRes,
    movementsRes,
    consumptionRes,
    suppliersRes,
    supMedRes,
    poRes,
    poItemsRes,
    trRes,
    trItemsRes,
    trHistRes,
    notifRes,
    notifRecipRes,
    auditRes,
    profilesRes,
    medReqRes,
    reqItemsRes,
    onboardingAppsRes,
  ] = await Promise.all([
    client.from('hospitals').select('*').order('name'),
    client.from('medicines').select('*').order('generic_name'),
    client.from('medicine_criticality').select('*'),
    client.from('medicine_batches').select('*').order('expiry_date'),
    client.from('stock_movements').select('*').order('created_at', { ascending: false }).limit(200),
    client.from('consumption_records').select('*').order('recorded_date', { ascending: true }).limit(1000),
    client.from('suppliers').select('*').order('name'),
    client.from('supplier_medicines').select('*'),
    client.from('purchase_orders').select('*').order('created_at', { ascending: false }),
    client.from('purchase_order_items').select('*'),
    client.from('transfer_requests').select('*').order('created_at', { ascending: false }),
    client.from('transfer_items').select('*'),
    client.from('transfer_status_history').select('*').order('created_at', { ascending: true }),
    client.from('notifications').select('*').order('created_at', { ascending: false }).limit(100),
    client.from('notification_recipients').select('*'),
    client.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200),
    client.from('profiles').select('*'),
    client.from('medicine_requests').select('*').order('created_at', { ascending: false }),
    client.from('request_items').select('*'),
    client.from('hospital_onboarding_applications').select('*').order('created_at', { ascending: false }),
  ]);

  const rawOnboardingApps =
    !onboardingAppsRes.error && Array.isArray(onboardingAppsRes.data)
      ? (onboardingAppsRes.data as Array<Record<string, unknown>>)
      : [];
  const appByHospitalId = new Map<string, Record<string, unknown>>();
  const appByCode = new Map<string, Record<string, unknown>>();
  for (const app of rawOnboardingApps) {
    if (app.approved_hospital_id) {
      appByHospitalId.set(String(app.approved_hospital_id), app);
    }
    if (app.facility_code) {
      appByCode.set(String(app.facility_code), app);
    }
  }

  const rawHospitals = assertOk(hospitalsRes, 'hospitals') as Array<Record<string, unknown>>;
  const hospitals: Hospital[] = rawHospitals.map((h) => {
    const app = appByHospitalId.get(String(h.id)) ?? appByCode.get(String(h.code));
    const notesStr = h.notes ? String(h.notes) : '';
    const clinicMatch = notesStr.match(/^CLINIC \(([^)]+)\)(?: \| Address: ([^|]+))?(?: \| Primary Contact: (.+))?$/);
    const hospMatch = notesStr.match(/^HOSPITAL \(([^)]+)\)(?: \| Address: ([^|]+))?(?: \| Primary Contact: (.+))?$/);
    const isClinic = app?.facility_type === 'clinic' || Boolean(clinicMatch);
    const parsedMatch = clinicMatch ?? hospMatch;
    const appStatus = app?.status ? (String(app.status) as Hospital['application_status']) : undefined;
    const invitedAt = app?.invited_at ? String(app.invited_at) : null;
    const invitedAdminUserId = app?.invited_admin_user_id ? String(app.invited_admin_user_id) : null;
    const invitationStatus: Hospital['invitation_status'] = !app
      ? undefined
      : invitedAt || invitedAdminUserId
        ? 'sent'
        : appStatus === 'rejected'
          ? 'not_applicable'
          : appStatus === 'approved'
            ? 'failed'
            : 'pending';
    const mappedStatus = (appStatus === 'rejected' && h.status === 'suspended' ? 'rejected' : h.status) as Hospital['status'];

    return {
      ...(h as unknown as Hospital),
      status: mappedStatus,
      facility_type: isClinic ? 'clinic' : 'hospital',
      ...(app?.id ? { application_id: String(app.id) } : {}),
      ...(appStatus ? { application_status: appStatus } : {}),
      ...(invitationStatus ? { invitation_status: invitationStatus } : {}),
      invited_admin_user_id: invitedAdminUserId,
      invited_at: invitedAt,
      ...(isClinic && (app?.facility_category || clinicMatch?.[1])
        ? { clinic_category: String(app?.facility_category || clinicMatch?.[1]).trim() }
        : {}),
      ...(app?.address || parsedMatch?.[2] ? { address: String(app?.address || parsedMatch?.[2]).trim() } : {}),
      ...(app?.contact_person_name || parsedMatch?.[3]
        ? { admin_name: String(app?.contact_person_name || parsedMatch?.[3]).trim() }
        : {}),
      ...(app?.review_notes ? { status_remarks: String(app.review_notes) } : {}),
      admin_email: h.contact_email ? String(h.contact_email) : undefined,
      has_pharmacy: true,
      shared_inventory_enabled: true,
      transfer_participation_enabled: true,
    };
  });
  const rawMeds = assertOk(medicinesRes, 'medicines') as Array<Record<string, unknown>>;
  const rawCrits = assertOk(critRes, 'medicine_criticality') as Array<Record<string, unknown>>;
  const batches = assertOk(batchesRes, 'medicine_batches') as MedicineBatch[];
  const rawMovements = assertOk(movementsRes, 'stock_movements') as Array<Record<string, unknown>>;
  const rawCons = assertOk(consumptionRes, 'consumption_records') as Array<Record<string, unknown>>;
  const suppliers = assertOk(suppliersRes, 'suppliers') as Supplier[];
  const supplierMedicines = assertOk(supMedRes, 'supplier_medicines') as SupplierMedicine[];
  const rawPos = assertOk(poRes, 'purchase_orders') as Array<Record<string, unknown>>;
  const rawPoItems = assertOk(poItemsRes, 'purchase_order_items') as Array<Record<string, unknown>>;
  const rawTransfers = assertOk(trRes, 'transfer_requests') as Array<Record<string, unknown>>;
  const rawTrItems = assertOk(trItemsRes, 'transfer_items') as Array<Record<string, unknown>>;
  const rawTrHist = assertOk(trHistRes, 'transfer_status_history') as Array<Record<string, unknown>>;
  const rawNotifs = assertOk(notifRes, 'notifications') as Array<Record<string, unknown>>;
  const rawNotifRecips = assertOk(notifRecipRes, 'notification_recipients') as Array<Record<string, unknown>>;
  const rawAudits = assertOk(auditRes, 'audit_logs') as Array<Record<string, unknown>>;
  const profiles = assertOk(profilesRes, 'profiles') as Profile[];
  const rawMedReqs = !medReqRes.error && Array.isArray(medReqRes.data) ? (medReqRes.data as Array<Record<string, unknown>>) : [];
  const rawReqItems = !reqItemsRes.error && Array.isArray(reqItemsRes.data) ? (reqItemsRes.data as Array<Record<string, unknown>>) : [];

  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const batchMap = new Map(batches.map((b) => [b.id, b]));
  const critMap = new Map<string, ClinicalCriticality>();
  for (const c of rawCrits) {
    critMap.set(String(c.medicine_id), (c.criticality_level as ClinicalCriticality) ?? 'essential');
  }

  const medicines: Medicine[] = rawMeds.map((m) => ({
    id: String(m.id),
    sku: String(m.sku),
    generic_name: String(m.generic_name),
    brand_name: String(m.brand_name),
    strength: String(m.strength),
    dosage_form: String(m.dosage_form),
    category: String(m.category),
    unit: String(m.unit),
    storage_condition: String(m.storage_condition),
    is_essential_who: Boolean(m.is_essential_who),
    clinical_criticality: critMap.get(String(m.id)) ?? 'essential',
    clinical_notes: m.clinical_notes ? String(m.clinical_notes) : undefined,
  }));

  const movements: StockMovement[] = rawMovements.map((m) => {
    const actor = m.performed_by ? profileMap.get(String(m.performed_by)) : undefined;
    return {
      id: String(m.id),
      hospital_id: String(m.hospital_id),
      medicine_id: String(m.medicine_id),
      batch_id: String(m.batch_id),
      movement_type: m.movement_type as StockMovement['movement_type'],
      quantity_delta: Number(m.quantity_delta),
      previous_qty: Number(m.previous_qty),
      new_qty: Number(m.new_qty),
      reason: String(m.reason),
      reference_id: m.reference_id ? String(m.reference_id) : undefined,
      performed_by: m.performed_by ? String(m.performed_by) : '',
      performed_by_name: actor?.full_name ?? 'System',
      created_at: String(m.created_at),
    };
  });

  const consumptionRecords: ConsumptionRecord[] = rawCons.map((c) => ({
    id: String(c.id),
    hospital_id: String(c.hospital_id),
    medicine_id: String(c.medicine_id),
    date: String(c.recorded_date),
    quantity_consumed: Number(c.quantity_consumed),
    department: String(c.department),
    is_unusual_spike: Boolean(c.is_unusual_spike),
  }));

  const purchaseOrders: PurchaseOrder[] = rawPos.map((po) => {
    const item = rawPoItems.find((i) => i.purchase_order_id === po.id);
    const qty = Number(item?.quantity ?? 0);
    const unitPrice = Number(item?.unit_price ?? 0);
    return {
      id: String(po.id),
      po_number: String(po.po_number),
      hospital_id: String(po.hospital_id),
      supplier_id: String(po.supplier_id),
      medicine_id: item ? String(item.medicine_id) : '',
      quantity: qty,
      unit_price: unitPrice,
      total_amount: qty * unitPrice,
      status: po.status as PurchaseOrder['status'],
      payment_status: (po.payment_status as PurchaseOrder['payment_status']) ?? 'unpaid',
      expected_delivery_date: String(po.expected_delivery_date),
      created_by: po.created_by ? profileMap.get(String(po.created_by))?.full_name ?? String(po.created_by) : 'System',
      approved_by: po.approved_by ? profileMap.get(String(po.approved_by))?.full_name ?? String(po.approved_by) : undefined,
      created_at: String(po.created_at),
      notes: po.notes ? String(po.notes) : undefined,
    };
  });

  const transfers: TransferRequest[] = rawTransfers.map((tr) => {
    const item = rawTrItems.find((i) => i.transfer_id === tr.id);
    const batch = item?.batch_id ? batchMap.get(String(item.batch_id)) : undefined;
    const hist = rawTrHist
      .filter((h) => h.transfer_id === tr.id)
      .map((h) => {
        const actor = h.actor_id ? profileMap.get(String(h.actor_id)) : undefined;
        return {
          status: h.status as TransferRequest['status'],
          actor_name: actor?.full_name ?? 'MediNexus System',
          actor_role: (actor?.role ?? 'central_admin') as UserRole,
          timestamp: String(h.created_at),
          note: String(h.note ?? ''),
        };
      });

    return {
      id: String(tr.id),
      request_code: String(tr.request_code),
      requesting_hospital_id: String(tr.requesting_hospital_id),
      source_hospital_id: String(tr.source_hospital_id),
      medicine_id: item ? String(item.medicine_id) : '',
      batch_id: item?.batch_id ? String(item.batch_id) : undefined,
      batch_number: batch?.batch_number,
      batch_expiry: batch?.expiry_date,
      requested_quantity: Number(item?.requested_quantity ?? 0),
      approved_quantity: item?.approved_quantity != null ? Number(item.approved_quantity) : undefined,
      priority: tr.priority as TransferRequest['priority'],
      reason: String(tr.reason),
      status: tr.status as TransferRequest['status'],
      requires_admin_approval: Boolean(tr.requires_admin_approval),
      requested_by: tr.requested_by ? profileMap.get(String(tr.requested_by))?.full_name ?? String(tr.requested_by) : 'User',
      created_at: String(tr.created_at),
      updated_at: String(tr.updated_at),
      history: hist,
    };
  });

  const notifications: AppNotification[] = rawNotifs.map((n) => {
    const recip = rawNotifRecips.find((r) => r.notification_id === n.id);
    return {
      id: String(n.id),
      title: String(n.title),
      message: String(n.message),
      category: n.category as AppNotification['category'],
      priority: n.priority as AppNotification['priority'],
      target_hospital_id: recip?.hospital_id ? String(recip.hospital_id) : null,
      is_read: Boolean(recip?.is_read),
      is_acknowledged: Boolean(recip?.is_acknowledged),
      acknowledged_at: recip?.acknowledged_at ? String(recip.acknowledged_at) : undefined,
      created_by: n.created_by ? profileMap.get(String(n.created_by))?.full_name ?? 'System' : 'System',
      created_at: String(n.created_at),
    };
  });

  const auditLogs: AuditLog[] = rawAudits.map((a) => {
    const actor = a.user_id ? profileMap.get(String(a.user_id)) : undefined;
    return {
      id: String(a.id),
      hospital_id: a.hospital_id ? String(a.hospital_id) : null,
      user_id: a.user_id ? String(a.user_id) : '',
      user_name: actor?.full_name ?? 'System',
      user_role: a.user_role as UserRole,
      action: String(a.action),
      entity_type: String(a.entity_type),
      entity_id: String(a.entity_id),
      previous_value: String(a.previous_value ?? ''),
      new_value: String(a.new_value ?? ''),
      reason: String(a.reason),
      created_at: String(a.created_at),
    };
  });

  // Fetch payment_transactions if migration 0005 has been applied (non-fatal if pending)
  const payRes = await client
    .from('payment_transactions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  const paymentTransactions: PaymentTransaction[] =
    !payRes.error && Array.isArray(payRes.data) ? (payRes.data as PaymentTransaction[]) : [];

  const medicineRequests: MedicineRequestRecord[] = rawMedReqs.map((mr) => ({
    id: String(mr.id),
    hospital_id: String(mr.hospital_id),
    requested_by: mr.requested_by ? profileMap.get(String(mr.requested_by))?.full_name ?? String(mr.requested_by) : 'User',
    priority: (mr.priority as MedicineRequestRecord['priority']) ?? 'medium',
    status: (mr.status as MedicineRequestRecord['status']) ?? 'open',
    items: rawReqItems
      .filter((ri) => ri.request_id === mr.id)
      .map((ri) => ({
        id: String(ri.id),
        request_id: String(ri.request_id),
        medicine_id: String(ri.medicine_id),
        quantity: Number(ri.quantity),
      })),
    created_at: String(mr.created_at),
  }));

  return {
    hospitals,
    medicines,
    batches,
    movements,
    consumptionRecords,
    suppliers,
    supplierMedicines,
    purchaseOrders,
    medicineRequests,
    transfers,
    notifications,
    auditLogs,
    profiles,
    paymentTransactions,
  };
}

export async function sbInsertAuditLog(
  client: SupabaseClient,
  entry: {
    hospital_id: string | null;
    user_id: string;
    user_role: UserRole;
    action: string;
    entity_type: string;
    entity_id: string;
    previous_value: string;
    new_value: string;
    reason: string;
  }
): Promise<void> {
  assertOk(await client.from('audit_logs').insert(entry), 'audit_logs.insert');
}

export async function sbCreateTransferRequest(
  client: SupabaseClient,
  params: {
    request_code: string;
    requesting_hospital_id: string;
    source_hospital_id: string;
    medicine_id: string;
    batch_id?: string;
    requested_quantity: number;
    priority: 'emergency' | 'high' | 'normal';
    reason: string;
    requires_admin_approval: boolean;
    requested_by: string;
  }
): Promise<string> {
  const tr = assertOk(
    await client
      .from('transfer_requests')
      .insert({
        request_code: params.request_code,
        requesting_hospital_id: params.requesting_hospital_id,
        source_hospital_id: params.source_hospital_id,
        priority: params.priority,
        reason: params.reason,
        status: 'requested',
        requires_admin_approval: params.requires_admin_approval,
        requested_by: params.requested_by,
      })
      .select('id')
      .single(),
    'transfer_requests.insert'
  ) as { id: string };

  assertOk(
    await client.from('transfer_items').insert({
      transfer_id: tr.id,
      medicine_id: params.medicine_id,
      batch_id: params.batch_id ?? null,
      requested_quantity: params.requested_quantity,
    }),
    'transfer_items.insert'
  );

  assertOk(
    await client.from('transfer_status_history').insert({
      transfer_id: tr.id,
      status: 'requested',
      actor_id: params.requested_by,
      note: params.reason,
    }),
    'transfer_status_history.insert'
  );

  return tr.id;
}

export async function sbRpcReserveTransfer(
  client: SupabaseClient,
  transferId: string,
  batchId: string,
  approvedQty: number,
  note: string
): Promise<void> {
  assertOk(
    await client.rpc('rpc_reserve_transfer_stock', {
      p_transfer_id: transferId,
      p_batch_id: batchId,
      p_approved_qty: approvedQty,
      p_note: note,
    }),
    'rpc_reserve_transfer_stock'
  );
}

export async function sbRpcSourceRejectTransfer(
  client: SupabaseClient,
  transferId: string,
  note: string
): Promise<void> {
  assertOk(
    await client.rpc('rpc_source_reject_transfer', {
      p_transfer_id: transferId,
      p_note: note,
    }),
    'rpc_source_reject_transfer'
  );
}

export async function sbRpcAdminApproveTransfer(
  client: SupabaseClient,
  transferId: string,
  note: string
): Promise<void> {
  assertOk(
    await client.rpc('rpc_admin_approve_transfer', {
      p_transfer_id: transferId,
      p_note: note,
    }),
    'rpc_admin_approve_transfer'
  );
}

export async function sbRpcAdminRejectTransfer(
  client: SupabaseClient,
  transferId: string,
  note: string
): Promise<void> {
  assertOk(
    await client.rpc('rpc_admin_reject_transfer', {
      p_transfer_id: transferId,
      p_note: note,
    }),
    'rpc_admin_reject_transfer'
  );
}

export async function sbRpcDispatchTransfer(
  client: SupabaseClient,
  transferId: string,
  note: string
): Promise<void> {
  assertOk(
    await client.rpc('rpc_dispatch_transfer', {
      p_transfer_id: transferId,
      p_note: note,
    }),
    'rpc_dispatch_transfer'
  );
}

export async function sbRpcReceiveTransfer(
  client: SupabaseClient,
  transferId: string,
  note: string
): Promise<void> {
  assertOk(
    await client.rpc('rpc_receive_transfer', {
      p_transfer_id: transferId,
      p_note: note,
    }),
    'rpc_receive_transfer'
  );
}

export async function sbGetNetworkMedicineAvailability(
  client: SupabaseClient,
  medicineId: string
): Promise<NetworkMedicineSource[]> {
  if (!medicineId) return [];
  const rows = assertOk(
    await client.rpc('rpc_get_network_medicine_availability', {
      p_medicine_id: medicineId,
    }),
    'rpc_get_network_medicine_availability'
  ) as Array<{
    hospital_id: string;
    hospital_name: string;
    hospital_city: string;
    medicine_id: string;
    available_qty: number | string;
    earliest_valid_expiry: string | null;
  }>;

  return (rows ?? [])
    .filter((r) => Number(r.available_qty) > 0)
    .map((r) => {
      const safeQty = Math.max(0, Number(r.available_qty));
      return {
        hospital_id: String(r.hospital_id),
        hospital_name: String(r.hospital_name),
        hospital_city: String(r.hospital_city),
        medicine_id: String(r.medicine_id),
        total_on_hand: safeQty,
        reserved_stock: 0,
        safety_stock: 0,
        available_stock: safeQty,
        avg_daily_consumption: 0,
        days_of_stock_remaining: null,
        max_safe_transferable_qty: safeQty,
        earliest_valid_expiry: r.earliest_valid_expiry ? String(r.earliest_valid_expiry) : null,
        batches: [],
      };
    })
    .sort((a, b) => b.max_safe_transferable_qty - a.max_safe_transferable_qty);
}
