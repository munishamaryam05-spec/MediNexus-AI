import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { useAuth } from '@/contexts/AuthContext';
import {
  AppNotification,
  AuditLog,
  ClinicalCriticality,
  ConsumptionRecord,
  ExpiryRiskItem,
  Hospital,
  Medicine,
  MedicineBatch,
  MedicineRequestRecord,
  NetworkMedicineSource,
  PaymentTransaction,
  Profile,
  PurchaseOrder,
  StockMovement,
  StockoutPrediction,
  Supplier,
  SupplierMedicine,
  TransferRequest,
  UserRole,
} from '@/types';
import {
  SEED_AUDIT_LOGS,
  SEED_BATCHES,
  SEED_CONSUMPTION,
  SEED_HOSPITALS,
  SEED_MEDICINES,
  SEED_MOVEMENTS,
  SEED_NOTIFICATIONS,
  SEED_PROFILES,
  SEED_PURCHASE_ORDERS,
  SEED_SUPPLIER_MEDICINES,
  SEED_SUPPLIERS,
  SEED_TRANSFERS,
} from '@/data/seedData';
import { DATA_MODE, supabase } from '@/integrations/supabase/client';
import { computeStockoutPrediction } from '@/services/predictionEngine';
import { computeExpiryRisks } from '@/services/expiryEngine';
import { findNetworkMedicineSources } from '@/services/networkSearchEngine';
import {
  fetchAllSupabaseData,
  sbCreateTransferRequest,
  sbGetNetworkMedicineAvailability,
  sbInsertAuditLog,
  sbRpcAdminApproveTransfer,
  sbRpcAdminRejectTransfer,
  sbRpcDispatchTransfer,
  sbRpcReceiveTransfer,
  sbRpcReserveTransfer,
  sbRpcSourceRejectTransfer,
} from '@/services/supabaseDataService';
import { useSupabaseRealtime } from '@/hooks/useSupabaseRealtime';

interface ActorInfo {
  id: string;
  name: string;
  role: UserRole;
  hospitalId: string | null;
}

interface DataContextValue {
  isLive: boolean;
  loading: boolean;
  error: string | null;
  refreshData: () => Promise<void>;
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
  predictions: StockoutPrediction[];
  expiryRisks: ExpiryRiskItem[];

  // Inventory actions
  addMedicine: (med: Omit<Medicine, 'id'>, actor: ActorInfo) => { ok: boolean; medicine?: Medicine; error?: string };
  editMedicine: (id: string, updates: Partial<Medicine>, actor: ActorInfo) => void;
  updateMedicineCriticality: (id: string, criticality: ClinicalCriticality, actor: ActorInfo) => void;
  receiveStock: (
    params: {
      hospitalId: string;
      medicineId: string;
      batchNumber: string;
      supplierId: string;
      quantity: number;
      unitCost: number;
      expiryDate: string;
      mfgDate?: string;
      poReference?: string;
      batchStatus?: 'active' | 'quarantined';
      remarks?: string;
      reason: string;
    },
    actor: ActorInfo
  ) => { ok: boolean; error?: string };
  resetDemoInventory: () => void;
  recordStockIssue: (
    params: { batchId: string; quantity: number; reason: string; isConsumption?: boolean; department?: string },
    actor: ActorInfo
  ) => { ok: boolean; error?: string };
  adjustStock: (
    params: { batchId: string; quantityDelta: number; quarantineDelta?: number; reason: string },
    actor: ActorInfo
  ) => { ok: boolean; error?: string };
  setBatchRecallStatus: (
    batchId: string,
    recallStatus: 'none' | 'under_investigation' | 'recalled' | 'resolved',
    reason: string,
    actor: ActorInfo
  ) => void;

  // Redistribution workflow
  searchNetworkDonors: (medicineId: string, excludingHospitalId: string | null) => Promise<NetworkMedicineSource[]>;
  createTransferRequest: (
    params: {
      requestingHospitalId: string;
      sourceHospitalId: string;
      medicineId: string;
      quantity: number;
      priority: 'emergency' | 'high' | 'normal';
      reason: string;
    },
    actor: ActorInfo
  ) => { ok: boolean; transfer?: TransferRequest; error?: string };
  approveTransferBySource: (transferId: string, approvedQty: number, note: string, actor: ActorInfo) => { ok: boolean; error?: string };
  rejectTransferBySource: (transferId: string, note: string, actor: ActorInfo) => void;
  approveTransferByAdmin: (transferId: string, note: string, actor: ActorInfo) => { ok: boolean; error?: string };
  rejectTransferByAdmin: (transferId: string, note: string, actor: ActorInfo) => void;
  dispatchTransfer: (transferId: string, note: string, actor: ActorInfo) => { ok: boolean; error?: string };
  receiveTransfer: (transferId: string, note: string, actor: ActorInfo) => { ok: boolean; error?: string };

  // Procurement
  createPurchaseOrder: (
    params: { hospitalId: string; supplierId: string; medicineId: string; quantity: number; unitPrice: number; expectedDate: string; notes?: string },
    actor: ActorInfo
  ) => PurchaseOrder;
  approvePurchaseOrder: (poId: string, actor: ActorInfo) => void;
  recordVerifiedDemoPayment: (tx: PaymentTransaction) => void;
  createMedicineRequest: (
    params: { hospitalId: string; medicineId: string; quantity: number; priority: MedicineRequestRecord['priority'] },
    actor: ActorInfo
  ) => { ok: boolean; request?: MedicineRequestRecord; error?: string };
  updateMedicineRequestStatus: (
    requestId: string,
    status: MedicineRequestRecord['status'],
    actor: ActorInfo
  ) => { ok: boolean; error?: string };

  // Hospital & Clinic facility governance (Part D)
  submitHospitalOnboarding: (params: Parameters<DataContextValue['registerHospitalRequest']>[0]) => Promise<{ ok: boolean; hospital?: Hospital; error?: string }>;
  registerHospitalRequest: (params: {
    name: string;
    code: string;
    facility_type?: 'hospital' | 'clinic';
    address?: string;
    city: string;
    state: string;
    country?: string;
    region: string;
    bed_capacity: number;
    icu_beds: number;
    contact_email: string;
    contact_phone: string;
    license_number: string;
    admin_name?: string;
    admin_email?: string;
    admin_phone?: string;
    hospital_type?: string;
    available_departments?: string[];
    has_pharmacy?: boolean;
    clinic_category?: string;
    consultation_facilities?: string;
    available_services?: string[];
    notes?: string;
  }) => { ok: boolean; hospital?: Hospital; error?: string };
  setHospitalStatus: (
    hospitalId: string,
    status: Hospital['status'],
    reason: string,
    actor: ActorInfo
  ) => Promise<{
    ok: boolean;
    status?: string;
    applicationStatus?: string;
    invitationStatus?: string;
    invitationMessage?: string;
    error?: string;
  }>;
  retryFacilityAdminInvite: (
    hospitalId: string
  ) => Promise<{
    ok: boolean;
    invitationStatus?: string;
    invitationMessage?: string;
    error?: string;
  }>;
  updateHospitalProfile: (
    hospitalId: string,
    updates: Partial<
      Pick<
        Hospital,
        | 'contact_phone'
        | 'contact_email'
        | 'bed_capacity'
        | 'icu_beds'
        | 'notes'
        | 'address'
        | 'has_pharmacy'
        | 'shared_inventory_enabled'
        | 'transfer_participation_enabled'
        | 'notification_preferences'
      >
    >,
    actor: ActorInfo
  ) => { ok: boolean; error?: string };
  assignFacilityAdmin: (
    facilityId: string,
    params: { adminName: string; adminEmail: string; adminPhone?: string; active?: boolean },
    actor: ActorInfo
  ) => { ok: boolean; error?: string };

  // Notifications
  sendBroadcastNotification: (
    params: {
      title: string;
      message: string;
      priority: AppNotification['priority'];
      targetHospitalId: string | null;
      targetHospitalIds?: string[];
      targetFacilityType?: 'all' | 'hospital' | 'clinic';
    },
    actor: ActorInfo
  ) => void;
  markNotificationRead: (id: string) => void;
  acknowledgeNotification: (id: string, actorName: string) => void;
}

const DataContext = createContext<DataContextValue | undefined>(undefined);

const uid = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const DEMO_INVENTORY_KEY = 'medinexus_demo_inventory_v1';
const DEMO_FACILITIES_KEY = 'medinexus_demo_facilities_v1';

function loadDemoFacilities(): Hospital[] | null {
  try {
    const raw = localStorage.getItem(DEMO_FACILITIES_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function loadDemoInventory(): {
  medicines?: Medicine[];
  batches?: MedicineBatch[];
  movements?: StockMovement[];
  consumptionRecords?: ConsumptionRecord[];
} | null {
  try {
    const raw = localStorage.getItem(DEMO_INVENTORY_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function extractEdgeFunctionError(fnErr: unknown, fnData: unknown): Promise<string> {
  if (fnData && typeof fnData === 'object' && 'error' in fnData && typeof (fnData as { error?: unknown }).error === 'string') {
    return (fnData as { error: string }).error;
  }
  if (fnErr && typeof fnErr === 'object' && 'context' in fnErr) {
    const ctx = (fnErr as { context?: { json?: () => Promise<unknown>; text?: () => Promise<string> } }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const body = await ctx.json();
        if (body && typeof body === 'object' && 'error' in body && typeof (body as { error?: unknown }).error === 'string') {
          return (body as { error: string }).error;
        }
      } catch {
        // Ignore non-JSON body
      }
    }
  }
  return fnErr instanceof Error ? fnErr.message : 'Edge Function request failed.';
}

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const isLive = DATA_MODE === 'supabase' && Boolean(supabase);
  const savedDemo = !isLive ? loadDemoInventory() : null;
  const savedFacilities = !isLive ? loadDemoFacilities() : null;

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [hospitals, setHospitals] = useState<Hospital[]>(
    isLive ? [] : savedFacilities ?? SEED_HOSPITALS
  );
  const [medicines, setMedicines] = useState<Medicine[]>(
    isLive ? [] : savedDemo?.medicines ?? SEED_MEDICINES
  );
  const [batches, setBatches] = useState<MedicineBatch[]>(
    isLive ? [] : savedDemo?.batches ?? SEED_BATCHES
  );
  const [movements, setMovements] = useState<StockMovement[]>(
    isLive ? [] : savedDemo?.movements ?? SEED_MOVEMENTS
  );
  const [consumptionRecords, setConsumptionRecords] = useState<ConsumptionRecord[]>(
    isLive ? [] : savedDemo?.consumptionRecords ?? SEED_CONSUMPTION
  );
  const [suppliers, setSuppliers] = useState<Supplier[]>(isLive ? [] : SEED_SUPPLIERS);
  const [supplierMedicines, setSupplierMedicines] = useState<SupplierMedicine[]>(isLive ? [] : SEED_SUPPLIER_MEDICINES);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(isLive ? [] : SEED_PURCHASE_ORDERS);
  const [medicineRequests, setMedicineRequests] = useState<MedicineRequestRecord[]>([]);
  const [transfers, setTransfers] = useState<TransferRequest[]>(isLive ? [] : SEED_TRANSFERS);
  const [notifications, setNotifications] = useState<AppNotification[]>(isLive ? [] : SEED_NOTIFICATIONS);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(isLive ? [] : SEED_AUDIT_LOGS);
  const [profiles, setProfiles] = useState<Profile[]>(isLive ? [] : SEED_PROFILES);
  const [paymentTransactions, setPaymentTransactions] = useState<PaymentTransaction[]>([]);

  const refreshData = useCallback(async () => {
    if (!isLive || !supabase) return;
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session) {
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const snap = await fetchAllSupabaseData(supabase);
      setHospitals(snap.hospitals);
      setMedicines(snap.medicines);
      setBatches(snap.batches);
      setMovements(snap.movements);
      setConsumptionRecords(snap.consumptionRecords);
      setSuppliers(snap.suppliers);
      setSupplierMedicines(snap.supplierMedicines);
      setPurchaseOrders(snap.purchaseOrders);
      setMedicineRequests(snap.medicineRequests);
      setTransfers(snap.transfers);
      setNotifications(snap.notifications);
      setAuditLogs(snap.auditLogs);
      setProfiles(snap.profiles);
      setPaymentTransactions(snap.paymentTransactions);
    } catch (err) {
      // Never silently fall back to demo data in live supabase mode
      setError(err instanceof Error ? err.message : 'Failed to load data from Supabase.');
    } finally {
      setLoading(false);
    }
  }, [isLive]);

  useEffect(() => {
    if (!isLive) return;
    if (!user) {
      setError(null);
      setLoading(false);
      setHospitals([]);
      setMedicines([]);
      setBatches([]);
      setMovements([]);
      setConsumptionRecords([]);
      setSuppliers([]);
      setSupplierMedicines([]);
      setPurchaseOrders([]);
      setMedicineRequests([]);
      setTransfers([]);
      setNotifications([]);
      setAuditLogs([]);
      setProfiles([]);
      setPaymentTransactions([]);
      return;
    }
    void refreshData();
  }, [isLive, user, refreshData]);

  useEffect(() => {
    if (isLive) return;
    try {
      localStorage.setItem(
        DEMO_INVENTORY_KEY,
        JSON.stringify({ medicines, batches, movements, consumptionRecords })
      );
      localStorage.setItem(DEMO_FACILITIES_KEY, JSON.stringify(hospitals));
    } catch {
      // Ignore storage quota errors
    }
  }, [isLive, medicines, batches, movements, consumptionRecords, hospitals]);

  const resetDemoInventory = () => {
    if (isLive) return;
    localStorage.removeItem(DEMO_INVENTORY_KEY);
    setMedicines(SEED_MEDICINES);
    setBatches(SEED_BATCHES);
    setMovements(SEED_MOVEMENTS);
    setConsumptionRecords(SEED_CONSUMPTION);
  };

  useSupabaseRealtime(() => {
    void refreshData();
  }, isLive && Boolean(user));

  const runLiveTask = (fn: (sb: SupabaseClient) => Promise<void>) => {
    if (!supabase) return;
    void fn(supabase)
      .then(() => refreshData())
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  };

  const appendAudit = (
    actor: ActorInfo,
    action: string,
    entityType: string,
    entityId: string,
    previousValue: string,
    newValue: string,
    reason: string,
    hospitalId: string | null = actor.hospitalId
  ) => {
    if (isLive && supabase) {
      void sbInsertAuditLog(supabase, {
        hospital_id: hospitalId,
        user_id: actor.id,
        user_role: actor.role,
        action,
        entity_type: entityType,
        entity_id: entityId,
        previous_value: previousValue,
        new_value: newValue,
        reason,
      }).catch((err) => setError(err instanceof Error ? err.message : String(err)));
      return;
    }

    const entry: AuditLog = {
      id: uid('aud'),
      hospital_id: hospitalId,
      user_id: actor.id,
      user_name: actor.name,
      user_role: actor.role,
      action,
      entity_type: entityType,
      entity_id: entityId,
      previous_value: previousValue,
      new_value: newValue,
      reason,
      created_at: new Date().toISOString(),
    };
    setAuditLogs((prev) => [entry, ...prev]);
  };

  const pushNotification = (notif: Omit<AppNotification, 'id' | 'is_read' | 'is_acknowledged' | 'created_at'>) => {
    if (isLive && supabase) {
      const sb = supabase;
      void (async () => {
        try {
          const { data: userRes } = await sb.auth.getUser();
          const authUserId = userRes?.user?.id ?? null;
          const { data, error: notifErr } = await sb
            .from('notifications')
            .insert({
              title: notif.title,
              message: notif.message,
              category: notif.category,
              priority: notif.priority,
              created_by: authUserId,
            })
            .select('id')
            .single();
          if (notifErr) throw new Error(notifErr.message);
          if (data?.id) {
            const { error: recErr } = await sb.from('notification_recipients').insert({
              notification_id: data.id,
              hospital_id: notif.target_hospital_id,
            });
            if (recErr) throw new Error(recErr.message);
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to send notification.');
        }
      })();
      return;
    }

    setNotifications((prev) => [
      {
        ...notif,
        id: uid('notif'),
        is_read: false,
        is_acknowledged: false,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  // Live deterministic predictions across all active hospitals & medicines
  const predictions = useMemo(() => {
    const list: StockoutPrediction[] = [];
    for (const h of hospitals) {
      if (h.status !== 'active') continue;
      for (const m of medicines) {
        const hBatches = batches.filter((b) => b.hospital_id === h.id && b.medicine_id === m.id);
        const hCons = consumptionRecords.filter((c) => c.hospital_id === h.id && c.medicine_id === m.id);
        const hPos = purchaseOrders.filter((po) => po.hospital_id === h.id && po.medicine_id === m.id);
        if (hBatches.length === 0 && hCons.length === 0) continue;
        list.push(
          computeStockoutPrediction({
            hospital: h,
            medicine: m,
            batches: hBatches,
            consumptionRecords: hCons,
            purchaseOrders: hPos,
          })
        );
      }
    }
    return list;
  }, [hospitals, medicines, batches, consumptionRecords, purchaseOrders]);

  const expiryRisks = useMemo(
    () => computeExpiryRisks(batches, hospitals, medicines),
    [batches, hospitals, medicines]
  );

  const addMedicine: DataContextValue['addMedicine'] = (med, actor) => {
    if (isLive && actor.role !== 'central_admin') {
      return {
        ok: false,
        error:
          'In live Supabase mode, shared master catalogue additions require Central Network Administrator approval. Use hospital-specific Medicine Criticality for local overrides.',
      };
    }
    const duplicate = medicines.find(
      (m) =>
        m.sku.trim().toLowerCase() === med.sku.trim().toLowerCase() ||
        (m.generic_name.trim().toLowerCase() === med.generic_name.trim().toLowerCase() &&
          m.strength.trim().toLowerCase() === med.strength.trim().toLowerCase() &&
          m.dosage_form.trim().toLowerCase() === med.dosage_form.trim().toLowerCase())
    );
    if (duplicate) {
      return {
        ok: false,
        error: `Duplicate medicine detected: ${duplicate.generic_name} ${duplicate.strength} (${duplicate.dosage_form}) already exists (${duplicate.sku}).`,
      };
    }

    const created: Medicine = { ...med, id: uid('med') };
    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { error: e } = await sb.from('medicines').insert({
          sku: med.sku,
          generic_name: med.generic_name,
          brand_name: med.brand_name,
          strength: med.strength,
          dosage_form: med.dosage_form,
          category: med.category,
          unit: med.unit,
          storage_condition: med.storage_condition,
          is_essential_who: med.is_essential_who,
          clinical_notes: med.clinical_notes ?? null,
        });
        if (e) throw new Error(e.message);
        appendAudit(actor, 'MEDICINE_CREATE', 'medicine', med.sku, 'none', `${med.generic_name} ${med.strength}`, 'Added new medicine to master catalog');
      });
      return { ok: true, medicine: created };
    }

    setMedicines((prev) => [created, ...prev]);
    appendAudit(actor, 'MEDICINE_CREATE', 'medicine', created.id, 'none', `${created.generic_name} ${created.strength}`, 'Added new medicine to master catalog');
    return { ok: true, medicine: created };
  };

  const editMedicine = (id: string, updates: Partial<Medicine>, actor: ActorInfo) => {
    if (isLive && actor.role !== 'central_admin') return;
    const existing = medicines.find((m) => m.id === id);
    if (!existing) return;
    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { error: e } = await sb.from('medicines').update(updates).eq('id', id);
        if (e) throw new Error(e.message);
        appendAudit(actor, 'MEDICINE_UPDATE', 'medicine', id, existing.generic_name, JSON.stringify(updates), 'Updated medicine master details');
      });
      return;
    }
    setMedicines((prev) => prev.map((m) => (m.id === id ? { ...m, ...updates } : m)));
    appendAudit(actor, 'MEDICINE_UPDATE', 'medicine', id, existing.generic_name, JSON.stringify(updates), 'Updated medicine master details');
  };

  const updateMedicineCriticality = (id: string, criticality: ClinicalCriticality, actor: ActorInfo) => {
    const existing = medicines.find((m) => m.id === id);
    if (!existing) return;
    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { data: existingCrit } = await sb
          .from('medicine_criticality')
          .select('id')
          .eq('medicine_id', id)
          .maybeSingle();
        const { error: e } = existingCrit?.id
          ? await sb
              .from('medicine_criticality')
              .update({
                criticality_level: criticality,
                hospital_id: actor.hospitalId,
                updated_by: actor.id,
              })
              .eq('id', existingCrit.id)
          : await sb.from('medicine_criticality').insert({
              medicine_id: id,
              hospital_id: actor.hospitalId,
              criticality_level: criticality,
              updated_by: actor.id,
            });
        if (e) throw new Error(e.message);
        appendAudit(actor, 'CRITICALITY_UPDATE', 'medicine', id, existing.clinical_criticality, criticality, 'Updated clinical criticality classification');
      });
      return;
    }
    setMedicines((prev) => prev.map((m) => (m.id === id ? { ...m, clinical_criticality: criticality } : m)));
    appendAudit(actor, 'CRITICALITY_UPDATE', 'medicine', id, existing.clinical_criticality, criticality, 'Updated clinical criticality classification');
  };

  const receiveStock: DataContextValue['receiveStock'] = (params, actor) => {
    if (actor.role === 'procurement_officer') {
      return { ok: false, error: 'Procurement Officers cannot mutate physical batch stock.' };
    }
    if (actor.role !== 'central_admin' && actor.hospitalId !== params.hospitalId) {
      return { ok: false, error: 'Cross-facility stock receipt is blocked.' };
    }
    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];

    if (!params.batchNumber.trim()) {
      return { ok: false, error: 'Batch or lot number is required.' };
    }
    if (params.quantity <= 0) {
      return { ok: false, error: 'Received quantity must be greater than zero.' };
    }
    if (!params.expiryDate || params.expiryDate <= todayIso) {
      return { ok: false, error: 'Cannot receive an already-expired batch. Expiry date must be in the future.' };
    }
    const dupBatch = batches.find(
      (b) =>
        b.hospital_id === params.hospitalId &&
        b.medicine_id === params.medicineId &&
        b.batch_number.trim().toLowerCase() === params.batchNumber.trim().toLowerCase()
    );
    if (dupBatch) {
      return {
        ok: false,
        error: `Batch ${params.batchNumber} already exists for this medicine in your hospital.`,
      };
    }

    const med = medicines.find((m) => m.id === params.medicineId);
    const isQuarantined = params.batchStatus === 'quarantined';

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { data: inserted, error: e } = await sb
          .from('medicine_batches')
          .insert({
            hospital_id: params.hospitalId,
            medicine_id: params.medicineId,
            batch_number: params.batchNumber.trim(),
            supplier_id: params.supplierId,
            quantity_on_hand: params.quantity,
            quantity_quarantined: isQuarantined ? params.quantity : 0,
            unit_cost: params.unitCost,
            expiry_date: params.expiryDate,
            received_date: todayIso,
            recall_status: 'none',
            reorder_point: med?.default_reorder_point ?? 120,
            safety_stock: med?.default_safety_stock ?? 70,
            min_stock_level: med?.default_min_stock ?? 90,
          })
          .select('id')
          .single();
        if (e || !inserted) throw new Error(e?.message ?? 'Failed to insert batch');

        const { error: movErr } = await sb.from('stock_movements').insert({
          hospital_id: params.hospitalId,
          medicine_id: params.medicineId,
          batch_id: inserted.id,
          movement_type: 'receipt',
          quantity_delta: params.quantity,
          previous_qty: 0,
          new_qty: params.quantity,
          reason: params.reason,
          reference_id: params.poReference ?? null,
          performed_by: actor.id,
        });
        if (movErr) throw new Error(movErr.message);
        appendAudit(actor, 'STOCK_RECEIVE', 'medicine_batch', params.batchNumber, '0', String(params.quantity), params.reason, params.hospitalId);
      });
      return { ok: true };
    }

    const newBatch: MedicineBatch = {
      id: uid('bat'),
      hospital_id: params.hospitalId,
      medicine_id: params.medicineId,
      batch_number: params.batchNumber.trim(),
      supplier_id: params.supplierId,
      quantity_on_hand: params.quantity,
      quantity_reserved: 0,
      quantity_damaged: 0,
      quantity_quarantined: isQuarantined ? params.quantity : 0,
      unit_cost: params.unitCost,
      expiry_date: params.expiryDate,
      received_date: todayIso,
      mfg_date: params.mfgDate,
      po_reference: params.poReference,
      batch_status: isQuarantined ? 'quarantined' : 'active',
      remarks: params.remarks,
      reorder_point: med?.default_reorder_point ?? 120,
      safety_stock: med?.default_safety_stock ?? 70,
      min_stock_level: med?.default_min_stock ?? 90,
      max_stock_level: 700,
      supplier_lead_time_days: 4,
      last_updated_at: nowIso,
    };
    setBatches((prev) => [newBatch, ...prev]);
    setMovements((prev) => [
      {
        id: uid('mov'),
        hospital_id: params.hospitalId,
        medicine_id: params.medicineId,
        batch_id: newBatch.id,
        movement_type: 'receipt',
        quantity_delta: params.quantity,
        previous_qty: 0,
        new_qty: params.quantity,
        reason: params.reason,
        reference_id: params.poReference,
        performed_by: actor.id,
        performed_by_name: actor.name,
        created_at: nowIso,
      },
      ...prev,
    ]);
    appendAudit(actor, 'STOCK_RECEIVE', 'medicine_batch', newBatch.batch_number, '0', String(params.quantity), params.reason, params.hospitalId);
    return { ok: true };
  };

  const recordStockIssue: DataContextValue['recordStockIssue'] = (params, actor) => {
    if (actor.role === 'procurement_officer') {
      return { ok: false, error: 'Procurement Officers cannot issue or dispense stock.' };
    }
    const batch = batches.find((b) => b.id === params.batchId);
    if (!batch) return { ok: false, error: 'Batch not found.' };
    if (actor.role !== 'central_admin' && actor.hospitalId !== batch.hospital_id) {
      return { ok: false, error: 'Cross-facility stock issue is blocked.' };
    }
    if (batch.recall_status === 'recalled' || batch.recall_status === 'under_investigation') {
      return { ok: false, error: 'Cannot issue batch under recall or investigation.' };
    }
    const available = batch.quantity_on_hand - batch.quantity_reserved - batch.quantity_damaged - batch.quantity_quarantined;
    if (params.quantity <= 0 || params.quantity > available) {
      return { ok: false, error: `Insufficient available batch stock (${available} available).` };
    }
    const todayIso = new Date().toISOString().split('T')[0];
    if (batch.expiry_date < todayIso) {
      return { ok: false, error: 'Cannot issue expired batch. Quarantine and dispose instead.' };
    }
    const nowIso = new Date().toISOString();
    const newQty = batch.quantity_on_hand - params.quantity;

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { error: e } = await sb
          .from('medicine_batches')
          .update({ quantity_on_hand: newQty, last_updated_at: nowIso })
          .eq('id', batch.id);
        if (e) throw new Error(e.message);

        const { error: movErr } = await sb.from('stock_movements').insert({
          hospital_id: batch.hospital_id,
          medicine_id: batch.medicine_id,
          batch_id: batch.id,
          movement_type: params.isConsumption ? 'consumption' : 'issue',
          quantity_delta: -params.quantity,
          previous_qty: batch.quantity_on_hand,
          new_qty: newQty,
          reason: params.reason,
          performed_by: actor.id,
        });
        if (movErr) throw new Error(movErr.message);
        if (params.isConsumption) {
          const { error: consErr } = await sb.from('consumption_records').insert({
            hospital_id: batch.hospital_id,
            medicine_id: batch.medicine_id,
            recorded_date: todayIso,
            quantity_consumed: params.quantity,
            department: params.department ?? 'Clinical Ward',
          });
          if (consErr) throw new Error(consErr.message);
        }
        appendAudit(actor, params.isConsumption ? 'CONSUMPTION_RECORD' : 'STOCK_ISSUE', 'medicine_batch', batch.batch_number || batch.id, String(batch.quantity_on_hand), String(newQty), params.reason, batch.hospital_id);
      });
      return { ok: true };
    }

    setBatches((prev) =>
      prev.map((b) => (b.id === batch.id ? { ...b, quantity_on_hand: newQty, last_updated_at: nowIso } : b))
    );
    setMovements((prev) => [
      {
        id: uid('mov'),
        hospital_id: batch.hospital_id,
        medicine_id: batch.medicine_id,
        batch_id: batch.id,
        movement_type: params.isConsumption ? 'consumption' : 'issue',
        quantity_delta: -params.quantity,
        previous_qty: batch.quantity_on_hand,
        new_qty: newQty,
        reason: params.reason,
        performed_by: actor.id,
        performed_by_name: actor.name,
        created_at: nowIso,
      },
      ...prev,
    ]);
    if (params.isConsumption) {
      setConsumptionRecords((prev) => [
        ...prev,
        {
          id: uid('cons'),
          hospital_id: batch.hospital_id,
          medicine_id: batch.medicine_id,
          date: todayIso,
          quantity_consumed: params.quantity,
          department: params.department ?? 'Clinical Ward',
        },
      ]);
    }
    appendAudit(
      actor,
      params.isConsumption ? 'CONSUMPTION_RECORD' : 'STOCK_ISSUE',
      'medicine_batch',
      batch.batch_number || batch.id,
      String(batch.quantity_on_hand),
      String(newQty),
      params.reason,
      batch.hospital_id
    );
    return { ok: true };
  };



  const adjustStock: DataContextValue['adjustStock'] = (params, actor) => {
    const batch = batches.find((b) => b.id === params.batchId);
    if (!batch) return { ok: false, error: 'Batch not found.' };
    const newQty = batch.quantity_on_hand + params.quantityDelta;
    const newQuarantine = batch.quantity_quarantined + (params.quarantineDelta ?? 0);
    if (newQty < 0 || newQuarantine < 0 || newQuarantine > newQty) {
      return { ok: false, error: 'Invalid adjustment: resulting stock cannot be negative.' };
    }
    const nowIso = new Date().toISOString();

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { error: e } = await sb
          .from('medicine_batches')
          .update({ quantity_on_hand: newQty, quantity_quarantined: newQuarantine, last_updated_at: nowIso })
          .eq('id', batch.id);
        if (e) throw new Error(e.message);

        await sb.from('stock_movements').insert({
          hospital_id: batch.hospital_id,
          medicine_id: batch.medicine_id,
          batch_id: batch.id,
          movement_type: 'adjustment',
          quantity_delta: params.quantityDelta,
          previous_qty: batch.quantity_on_hand,
          new_qty: newQty,
          reason: params.reason,
          performed_by: actor.id,
        });
        appendAudit(actor, 'STOCK_ADJUSTMENT', 'medicine_batch', batch.batch_number || batch.id, `on_hand:${batch.quantity_on_hand},quarantined:${batch.quantity_quarantined}`, `on_hand:${newQty},quarantined:${newQuarantine}`, params.reason, batch.hospital_id);
      });
      return { ok: true };
    }

    setBatches((prev) =>
      prev.map((b) =>
        b.id === batch.id
          ? { ...b, quantity_on_hand: newQty, quantity_quarantined: newQuarantine, last_updated_at: nowIso }
          : b
      )
    );
    setMovements((prev) => [
      {
        id: uid('mov'),
        hospital_id: batch.hospital_id,
        medicine_id: batch.medicine_id,
        batch_id: batch.id,
        movement_type: 'adjustment',
        quantity_delta: params.quantityDelta,
        previous_qty: batch.quantity_on_hand,
        new_qty: newQty,
        reason: params.reason,
        performed_by: actor.id,
        performed_by_name: actor.name,
        created_at: nowIso,
      },
      ...prev,
    ]);
    appendAudit(
      actor,
      'STOCK_ADJUSTMENT',
      'medicine_batch',
      batch.batch_number || batch.id,
      `on_hand:${batch.quantity_on_hand},quarantined:${batch.quantity_quarantined}`,
      `on_hand:${newQty},quarantined:${newQuarantine}`,
      params.reason,
      batch.hospital_id
    );
    return { ok: true };
  };



  const searchNetworkDonors = useCallback(
    async (medicineId: string, excludingHospitalId: string | null): Promise<NetworkMedicineSource[]> => {
      if (!medicineId) return [];
      if (isLive && supabase) {
        return sbGetNetworkMedicineAvailability(supabase, medicineId);
      }
      return findNetworkMedicineSources(
        medicineId,
        excludingHospitalId,
        hospitals,
        medicines,
        batches,
        consumptionRecords,
        purchaseOrders
      );
    },
    [isLive, hospitals, medicines, batches, consumptionRecords, purchaseOrders]
  );

  const createTransferRequest: DataContextValue['createTransferRequest'] = (params, actor) => {
    if (params.requestingHospitalId === params.sourceHospitalId) {
      return { ok: false, error: 'Requesting and source hospital cannot be the same.' };
    }
    if (params.quantity <= 0) {
      return { ok: false, error: 'Transfer quantity must be positive.' };
    }
    const todayIso = new Date().toISOString().split('T')[0];
    const sourceBatches = batches
      .filter((b) => b.hospital_id === params.sourceHospitalId && b.medicine_id === params.medicineId && b.expiry_date >= todayIso)
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));

    const totalAvail = sourceBatches.reduce(
      (s, b) => s + Math.max(0, b.quantity_on_hand - b.quantity_reserved - b.quantity_damaged - b.quantity_quarantined),
      0
    );
    const safetyFloor = sourceBatches.length > 0 ? Math.max(...sourceBatches.map((b) => b.safety_stock)) : 0;
    // In live Supabase mode, source hospital batches are RLS-hidden from requesting hospitals
    // and validated server-side by rpc_reserve_transfer_stock.
    if ((!isLive || sourceBatches.length > 0) && totalAvail - params.quantity < safetyFloor) {
      return {
        ok: false,
        error: `Transfer of ${params.quantity} would breach source hospital safety stock (${safetyFloor}). Max transferable: ${Math.max(0, totalAvail - safetyFloor)}.`,
      };
    }

    const nowIso = new Date().toISOString();
    const requiresAdmin = params.priority === 'emergency' || params.quantity >= 100;
    const requestCode = `TRF-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    const newTransfer: TransferRequest = {
      id: uid('tr'),
      request_code: requestCode,
      requesting_hospital_id: params.requestingHospitalId,
      source_hospital_id: params.sourceHospitalId,
      medicine_id: params.medicineId,
      batch_id: sourceBatches[0]?.id,
      batch_number: sourceBatches[0]?.batch_number,
      batch_expiry: sourceBatches[0]?.expiry_date,
      requested_quantity: params.quantity,
      priority: params.priority,
      reason: params.reason,
      status: 'requested',
      requires_admin_approval: requiresAdmin,
      requested_by: actor.name,
      created_at: nowIso,
      updated_at: nowIso,
      history: [
        {
          status: 'requested',
          actor_name: actor.name,
          actor_role: actor.role,
          timestamp: nowIso,
          note: params.reason,
        },
      ],
    };

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        await sbCreateTransferRequest(sb, {
          request_code: requestCode,
          requesting_hospital_id: params.requestingHospitalId,
          source_hospital_id: params.sourceHospitalId,
          medicine_id: params.medicineId,
          batch_id: sourceBatches[0]?.id,
          requested_quantity: params.quantity,
          priority: params.priority,
          reason: params.reason,
          requires_admin_approval: requiresAdmin,
          requested_by: actor.id,
        });
        appendAudit(actor, 'TRANSFER_REQUEST_CREATE', 'transfer_request', requestCode, 'none', `qty:${params.quantity},source:${params.sourceHospitalId}`, params.reason, params.requestingHospitalId);
      });
      return { ok: true, transfer: newTransfer };
    }

    setTransfers((prev) => [newTransfer, ...prev]);
    const medName = medicines.find((m) => m.id === params.medicineId)?.generic_name ?? 'Medicine';
    const reqHospName = hospitals.find((h) => h.id === params.requestingHospitalId)?.name ?? 'Hospital';

    pushNotification({
      title: `New Redistribution Request: ${medName}`,
      message: `${reqHospName} requested ${params.quantity} units (${newTransfer.request_code}). Review and approve if surplus is available.`,
      category: 'transfer',
      priority: params.priority === 'emergency' ? 'critical' : 'high',
      target_hospital_id: params.sourceHospitalId,
      target_role: 'all',
      created_by: actor.name,
      related_entity_id: newTransfer.id,
    });
    appendAudit(
      actor,
      'TRANSFER_REQUEST_CREATE',
      'transfer_request',
      newTransfer.request_code,
      'none',
      `qty:${params.quantity},source:${params.sourceHospitalId}`,
      params.reason,
      params.requestingHospitalId
    );
    return { ok: true, transfer: newTransfer };
  };

  const approveTransferBySource: DataContextValue['approveTransferBySource'] = (transferId, approvedQty, note, actor) => {
    const tr = transfers.find((t) => t.id === transferId);
    if (!tr) return { ok: false, error: 'Transfer not found.' };
    if (tr.status !== 'requested') return { ok: false, error: 'Transfer already processed.' };

    const batch = batches.find((b) => b.id === tr.batch_id) ??
      batches.find((b) => b.hospital_id === tr.source_hospital_id && b.medicine_id === tr.medicine_id);
    if (!batch) return { ok: false, error: 'Source batch not found.' };

    const avail = batch.quantity_on_hand - batch.quantity_reserved - batch.quantity_damaged - batch.quantity_quarantined;
    if (approvedQty <= 0 || approvedQty > avail) {
      return { ok: false, error: `Approved quantity exceeds batch availability (${avail}).` };
    }

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        await sbRpcReserveTransfer(sb, transferId, batch.id, approvedQty, note);
        appendAudit(actor, 'TRANSFER_SOURCE_APPROVE', 'transfer_request', tr.request_code, tr.status, tr.requires_admin_approval ? 'source_approved' : 'reserved', note, tr.source_hospital_id);
      });
      return { ok: true };
    }

    const nowIso = new Date().toISOString();
    const nextStatus = tr.requires_admin_approval ? 'source_approved' : 'reserved';

    setBatches((prev) =>
      prev.map((b) =>
        b.id === batch.id
          ? { ...b, quantity_reserved: b.quantity_reserved + approvedQty, last_updated_at: nowIso }
          : b
      )
    );

    setTransfers((prev) =>
      prev.map((t) =>
        t.id === transferId
          ? {
              ...t,
              status: nextStatus,
              approved_quantity: approvedQty,
              batch_id: batch.id,
              batch_number: batch.batch_number,
              batch_expiry: batch.expiry_date,
              updated_at: nowIso,
              history: [
                ...t.history,
                { status: nextStatus, actor_name: actor.name, actor_role: actor.role, timestamp: nowIso, note },
              ],
            }
          : t
      )
    );

    pushNotification({
      title: `Transfer ${tr.request_code} Source Approved`,
      message: `Source hospital approved ${approvedQty} units. ${tr.requires_admin_approval ? 'Awaiting Central Network Administrator clearance.' : 'Stock reserved for dispatch.'}`,
      category: 'transfer',
      priority: 'high',
      target_hospital_id: tr.requires_admin_approval ? null : tr.requesting_hospital_id,
      target_role: tr.requires_admin_approval ? 'central_admin' : 'all',
      created_by: actor.name,
      related_entity_id: tr.id,
    });
    appendAudit(actor, 'TRANSFER_SOURCE_APPROVE', 'transfer_request', tr.request_code, tr.status, nextStatus, note, tr.source_hospital_id);
    return { ok: true };
  };



  const rejectTransferBySource = (transferId: string, note: string, actor: ActorInfo) => {
    const tr = transfers.find((t) => t.id === transferId);
    if (!tr || tr.status !== 'requested') return;

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        await sbRpcSourceRejectTransfer(sb, transferId, note);
        appendAudit(actor, 'TRANSFER_SOURCE_REJECT', 'transfer_request', tr.request_code, tr.status, 'source_rejected', note, tr.source_hospital_id);
      });
      return;
    }

    const nowIso = new Date().toISOString();
    setTransfers((prev) =>
      prev.map((t) =>
        t.id === transferId
          ? {
              ...t,
              status: 'source_rejected',
              updated_at: nowIso,
              history: [...t.history, { status: 'source_rejected', actor_name: actor.name, actor_role: actor.role, timestamp: nowIso, note }],
            }
          : t
      )
    );
    pushNotification({
      title: `Transfer ${tr.request_code} Declined`,
      message: `Source hospital declined transfer: ${note}`,
      category: 'transfer',
      priority: 'high',
      target_hospital_id: tr.requesting_hospital_id,
      created_by: actor.name,
    });
    appendAudit(actor, 'TRANSFER_SOURCE_REJECT', 'transfer_request', tr.request_code, tr.status, 'source_rejected', note, tr.source_hospital_id);
  };

  const approveTransferByAdmin: DataContextValue['approveTransferByAdmin'] = (transferId, note, actor) => {
    const tr = transfers.find((t) => t.id === transferId);
    if (!tr) return { ok: false, error: 'Transfer not found.' };
    if (tr.status !== 'source_approved') return { ok: false, error: 'Transfer must be source-approved first.' };

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        await sbRpcAdminApproveTransfer(sb, transferId, note);
        appendAudit(actor, 'TRANSFER_ADMIN_APPROVE', 'transfer_request', tr.request_code, tr.status, 'reserved', note, null);
      });
      return { ok: true };
    }

    const nowIso = new Date().toISOString();
    setTransfers((prev) =>
      prev.map((t) =>
        t.id === transferId
          ? {
              ...t,
              status: 'reserved',
              updated_at: nowIso,
              history: [
                ...t.history,
                { status: 'admin_approved', actor_name: actor.name, actor_role: actor.role, timestamp: nowIso, note },
                { status: 'reserved', actor_name: 'MediNexus System', actor_role: 'central_admin', timestamp: nowIso, note: 'Stock reservation confirmed for dispatch.' },
              ],
            }
          : t
      )
    );
    pushNotification({
      title: `Transfer ${tr.request_code} Cleared by Central Admin`,
      message: `Central Network Administrator approved ${tr.approved_quantity} units. Source hospital may now dispatch.`,
      category: 'transfer',
      priority: 'high',
      target_hospital_id: tr.source_hospital_id,
      created_by: actor.name,
    });
    appendAudit(actor, 'TRANSFER_ADMIN_APPROVE', 'transfer_request', tr.request_code, tr.status, 'reserved', note, null);
    return { ok: true };
  };



  const rejectTransferByAdmin = (transferId: string, note: string, actor: ActorInfo) => {
    const tr = transfers.find((t) => t.id === transferId);
    if (!tr || tr.status !== 'source_approved') return;

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        await sbRpcAdminRejectTransfer(sb, transferId, note);
        appendAudit(actor, 'TRANSFER_ADMIN_REJECT', 'transfer_request', tr.request_code, tr.status, 'admin_rejected', note, null);
      });
      return;
    }

    const nowIso = new Date().toISOString();
    if (tr.batch_id && tr.approved_quantity) {
      setBatches((prev) =>
        prev.map((b) =>
          b.id === tr.batch_id
            ? { ...b, quantity_reserved: Math.max(0, b.quantity_reserved - tr.approved_quantity!), last_updated_at: nowIso }
            : b
        )
      );
    }
    setTransfers((prev) =>
      prev.map((t) =>
        t.id === transferId
          ? {
              ...t,
              status: 'admin_rejected',
              updated_at: nowIso,
              history: [...t.history, { status: 'admin_rejected', actor_name: actor.name, actor_role: actor.role, timestamp: nowIso, note }],
            }
          : t
      )
    );
    appendAudit(actor, 'TRANSFER_ADMIN_REJECT', 'transfer_request', tr.request_code, tr.status, 'admin_rejected', note, null);
  };

  const dispatchTransfer: DataContextValue['dispatchTransfer'] = (transferId, note, actor) => {
    const tr = transfers.find((t) => t.id === transferId);
    if (!tr) return { ok: false, error: 'Transfer not found.' };
    if (!['reserved', 'admin_approved'].includes(tr.status)) {
      return { ok: false, error: 'Transfer is not ready for dispatch.' };
    }

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        await sbRpcDispatchTransfer(sb, transferId, note);
        appendAudit(actor, 'TRANSFER_DISPATCH', 'transfer_request', tr.request_code, tr.status, 'dispatched', note, tr.source_hospital_id);
      });
      return { ok: true };
    }

    const qty = tr.approved_quantity ?? tr.requested_quantity;
    const nowIso = new Date().toISOString();

    if (tr.batch_id) {
      const srcBatch = batches.find((b) => b.id === tr.batch_id);
      if (srcBatch) {
        const nextOnHand = Math.max(0, srcBatch.quantity_on_hand - qty);
        const nextRes = Math.max(0, srcBatch.quantity_reserved - qty);
        setBatches((prev) =>
          prev.map((b) =>
            b.id === srcBatch.id ? { ...b, quantity_on_hand: nextOnHand, quantity_reserved: nextRes, last_updated_at: nowIso } : b
          )
        );
        setMovements((prev) => [
          {
            id: uid('mov'),
            hospital_id: tr.source_hospital_id,
            medicine_id: tr.medicine_id,
            batch_id: srcBatch.id,
            movement_type: 'transfer_out',
            quantity_delta: -qty,
            previous_qty: srcBatch.quantity_on_hand,
            new_qty: nextOnHand,
            reason: `Dispatched for ${tr.request_code}`,
            reference_id: tr.id,
            performed_by: actor.id,
            performed_by_name: actor.name,
            created_at: nowIso,
          },
          ...prev,
        ]);
      }
    }

    setTransfers((prev) =>
      prev.map((t) =>
        t.id === transferId
          ? {
              ...t,
              status: 'dispatched',
              updated_at: nowIso,
              history: [...t.history, { status: 'dispatched', actor_name: actor.name, actor_role: actor.role, timestamp: nowIso, note }],
            }
          : t
      )
    );
    pushNotification({
      title: `Transfer ${tr.request_code} Dispatched`,
      message: `${qty} units dispatched from source hospital. Confirm receipt upon arrival.`,
      category: 'transfer',
      priority: 'medium',
      target_hospital_id: tr.requesting_hospital_id,
      created_by: actor.name,
    });
    appendAudit(actor, 'TRANSFER_DISPATCH', 'transfer_request', tr.request_code, tr.status, 'dispatched', note, tr.source_hospital_id);
    return { ok: true };
  };



  const receiveTransfer: DataContextValue['receiveTransfer'] = (transferId, note, actor) => {
    const tr = transfers.find((t) => t.id === transferId);
    if (!tr) return { ok: false, error: 'Transfer not found.' };
    if (tr.status !== 'dispatched') return { ok: false, error: 'Transfer must be dispatched before receipt.' };

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        await sbRpcReceiveTransfer(sb, transferId, note);
        appendAudit(actor, 'TRANSFER_RECEIVE', 'transfer_request', tr.request_code, 'dispatched', 'received', note, tr.requesting_hospital_id);
      });
      return { ok: true };
    }

    const qty = tr.approved_quantity ?? tr.requested_quantity;
    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];

    const newDestBatch: MedicineBatch = {
      id: uid('bat'),
      hospital_id: tr.requesting_hospital_id,
      medicine_id: tr.medicine_id,
      batch_number: tr.batch_number ?? `TRF-${tr.request_code.slice(-4)}`,
      supplier_id: 'sup-1',
      quantity_on_hand: qty,
      quantity_reserved: 0,
      quantity_damaged: 0,
      quantity_quarantined: 0,
      unit_cost: 640,
      expiry_date: tr.batch_expiry ?? todayIso,
      received_date: todayIso,
      reorder_point: 180,
      safety_stock: 110,
      min_stock_level: 140,
      max_stock_level: 800,
      supplier_lead_time_days: 4,
      last_updated_at: nowIso,
    };

    setBatches((prev) => [newDestBatch, ...prev]);
    setMovements((prev) => [
      {
        id: uid('mov'),
        hospital_id: tr.requesting_hospital_id,
        medicine_id: tr.medicine_id,
        batch_id: newDestBatch.id,
        movement_type: 'transfer_in',
        quantity_delta: qty,
        previous_qty: 0,
        new_qty: qty,
        reason: `Received via ${tr.request_code}`,
        reference_id: tr.id,
        performed_by: actor.id,
        performed_by_name: actor.name,
        created_at: nowIso,
      },
      ...prev,
    ]);

    setTransfers((prev) =>
      prev.map((t) =>
        t.id === transferId
          ? {
              ...t,
              status: 'received',
              updated_at: nowIso,
              history: [...t.history, { status: 'received', actor_name: actor.name, actor_role: actor.role, timestamp: nowIso, note }],
            }
          : t
      )
    );

    pushNotification({
      title: `Transfer ${tr.request_code} Completed`,
      message: `${qty} units received and reconciled into destination hospital inventory.`,
      category: 'transfer',
      priority: 'low',
      target_hospital_id: tr.source_hospital_id,
      created_by: actor.name,
    });
    appendAudit(actor, 'TRANSFER_RECEIVE', 'transfer_request', tr.request_code, 'dispatched', 'received', note, tr.requesting_hospital_id);
    return { ok: true };
  };



  const createPurchaseOrder: DataContextValue['createPurchaseOrder'] = (params, actor) => {
    const poNumber = `PO-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const po: PurchaseOrder = {
      id: uid('po'),
      po_number: poNumber,
      hospital_id: params.hospitalId,
      supplier_id: params.supplierId,
      medicine_id: params.medicineId,
      quantity: params.quantity,
      unit_price: params.unitPrice,
      total_amount: params.quantity * params.unitPrice,
      status: 'pending_approval',
      expected_delivery_date: params.expectedDate,
      created_by: actor.name,
      created_at: new Date().toISOString(),
      notes: params.notes,
    };

    if (actor.role !== 'central_admin' && actor.role !== 'hospital_admin' && actor.role !== 'procurement_officer') {
      if (isLive) setError('Only Hospital Administrators, Procurement Officers, or Central Admins may create purchase orders.');
      return po;
    }

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { data: inserted, error: e } = await sb
          .from('purchase_orders')
          .insert({
            po_number: poNumber,
            hospital_id: params.hospitalId,
            supplier_id: params.supplierId,
            status: 'pending_approval',
            expected_delivery_date: params.expectedDate,
            created_by: actor.id,
            notes: params.notes ?? null,
          })
          .select('id')
          .single();
        if (e || !inserted) throw new Error(e?.message ?? 'Failed to create purchase order');
        const { error: itemErr } = await sb.from('purchase_order_items').insert({
          purchase_order_id: inserted.id,
          medicine_id: params.medicineId,
          quantity: params.quantity,
          unit_price: params.unitPrice,
        });
        if (itemErr) throw new Error(itemErr.message);
        appendAudit(actor, 'PO_CREATE', 'purchase_order', poNumber, 'none', `qty:${params.quantity},amt:${po.total_amount}`, 'Created purchase order pending approval', params.hospitalId);
      });
      return po;
    }

    setPurchaseOrders((prev) => [po, ...prev]);
    appendAudit(actor, 'PO_CREATE', 'purchase_order', po.po_number, 'none', `qty:${po.quantity},amt:${po.total_amount}`, 'Created purchase order pending approval', params.hospitalId);
    return po;
  };

  const createMedicineRequest: DataContextValue['createMedicineRequest'] = (params, actor) => {
    if (actor.role === 'procurement_officer') {
      return { ok: false, error: 'Procurement Officers cannot raise clinical medicine requests.' };
    }
    if (actor.role !== 'central_admin' && actor.hospitalId !== params.hospitalId) {
      return { ok: false, error: 'Cross-hospital medicine request creation is blocked.' };
    }
    if (params.quantity <= 0) {
      return { ok: false, error: 'Requested quantity must be greater than zero.' };
    }

    const reqRecord: MedicineRequestRecord = {
      id: uid('req'),
      hospital_id: params.hospitalId,
      requested_by: actor.name,
      priority: params.priority,
      status: 'open',
      items: [{ id: uid('ri'), request_id: '', medicine_id: params.medicineId, quantity: params.quantity }],
      created_at: new Date().toISOString(),
    };

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { data: inserted, error: reqErr } = await sb
          .from('medicine_requests')
          .insert({
            hospital_id: params.hospitalId,
            requested_by: actor.id,
            priority: params.priority,
            status: 'open',
          })
          .select('id')
          .single();
        if (reqErr || !inserted) throw new Error(reqErr?.message ?? 'Failed to create medicine request');

        const { error: itemErr } = await sb.from('request_items').insert({
          request_id: inserted.id,
          medicine_id: params.medicineId,
          quantity: params.quantity,
        });
        if (itemErr) throw new Error(itemErr.message);

        appendAudit(actor, 'MEDICINE_REQUEST_CREATE', 'medicine_request', inserted.id, 'none', 'open', `Requested qty:${params.quantity}`, params.hospitalId);
      });
      return { ok: true, request: reqRecord };
    }

    setMedicineRequests((prev) => [reqRecord, ...prev]);
    appendAudit(actor, 'MEDICINE_REQUEST_CREATE', 'medicine_request', reqRecord.id, 'none', 'open', `Requested qty:${params.quantity}`, params.hospitalId);
    return { ok: true, request: reqRecord };
  };

  const updateMedicineRequestStatus: DataContextValue['updateMedicineRequestStatus'] = (requestId, status, actor) => {
    if (actor.role === 'procurement_officer') {
      return { ok: false, error: 'Procurement Officers cannot modify clinical medicine request status.' };
    }
    const existing = medicineRequests.find((r) => r.id === requestId);
    if (!existing) return { ok: false, error: 'Medicine request not found.' };
    if (actor.role !== 'central_admin' && actor.hospitalId !== existing.hospital_id) {
      return { ok: false, error: 'Cross-hospital medicine request updates are blocked.' };
    }

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { error: e } = await sb
          .from('medicine_requests')
          .update({ status })
          .eq('id', requestId);
        if (e) throw new Error(e.message);
        appendAudit(actor, 'MEDICINE_REQUEST_STATUS', 'medicine_request', requestId, existing.status, status, `Updated medicine request status to ${status}`, existing.hospital_id);
      });
      return { ok: true };
    }

    setMedicineRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, status } : r)));
    appendAudit(actor, 'MEDICINE_REQUEST_STATUS', 'medicine_request', requestId, existing.status, status, `Updated medicine request status to ${status}`, existing.hospital_id);
    return { ok: true };
  };

  const approvePurchaseOrder = (poId: string, actor: ActorInfo) => {
    if (actor.role !== 'central_admin' && actor.role !== 'hospital_admin' && actor.role !== 'procurement_officer') return;
    const po = purchaseOrders.find((p) => p.id === poId);
    if (!po) return;
    if (actor.role !== 'central_admin' && actor.hospitalId !== po.hospital_id) return;
    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { error: e } = await sb
          .from('purchase_orders')
          .update({ status: 'ordered', approved_by: actor.id })
          .eq('id', poId);
        if (e) throw new Error(e.message);
        appendAudit(actor, 'PO_APPROVE', 'purchase_order', po.po_number, po.status, 'ordered', 'Approved purchase order for supplier dispatch', po.hospital_id);
      });
      return;
    }
    setPurchaseOrders((prev) =>
      prev.map((p) => (p.id === poId ? { ...p, status: 'ordered', approved_by: actor.name } : p))
    );
    appendAudit(actor, 'PO_APPROVE', 'purchase_order', po.po_number, po.status, 'ordered', 'Approved purchase order for supplier dispatch', po.hospital_id);
  };

  const recordVerifiedDemoPayment = (tx: PaymentTransaction) => {
    if (isLive) return;
    if (!tx.razorpay_payment_id || !tx.purchase_order_id) return;
    // Replay protection: prevent duplicate local UI updates for the same payment or already-paid PO
    const alreadyRecorded = paymentTransactions.some(
      (existing) =>
        existing.razorpay_payment_id === tx.razorpay_payment_id ||
        (existing.purchase_order_id === tx.purchase_order_id && existing.payment_status === 'paid')
    );
    if (alreadyRecorded) return;
    setPaymentTransactions((prev) => [tx, ...prev]);
    setPurchaseOrders((prev) =>
      prev.map((po) =>
        po.id === tx.purchase_order_id && po.payment_status !== 'paid'
          ? { ...po, payment_status: 'paid' }
          : po
      )
    );
  };

  const submitHospitalOnboarding: DataContextValue['submitHospitalOnboarding'] = async (params) => {
    const facilityType = params.facility_type ?? 'hospital';
    if (!params.name.trim() || !params.code.trim() || !params.license_number.trim() || !params.contact_email.trim() || !params.city.trim() || !params.state.trim()) {
      return { ok: false, error: 'Please complete all mandatory facility details.' };
    }
    if (facilityType === 'hospital' && params.bed_capacity <= 0) {
      return { ok: false, error: 'Hospital bed capacity must be greater than zero.' };
    }
    if (facilityType === 'clinic' && !params.clinic_category?.trim()) {
      return { ok: false, error: 'Clinic category or speciality is required for clinic registration.' };
    }

    if (isLive && supabase) {
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('hospital-onboarding', {
        body: {
          action: 'submit',
          facilityType,
          name: params.name.trim(),
          code: params.code.trim().toUpperCase(),
          licenseNumber: params.license_number.trim(),
          category: params.clinic_category || params.hospital_type || (facilityType === 'clinic' ? 'Clinic' : 'General Hospital'),
          address: params.address?.trim() || `${params.city.trim()}, ${params.state.trim()}`,
          city: params.city.trim(),
          state: params.state.trim(),
          region: params.region?.trim() || 'Central',
          adminName: params.admin_name?.trim() || params.name.trim(),
          adminEmail: params.admin_email?.trim() || params.contact_email.trim(),
          contactPhone: params.contact_phone.trim(),
          bedCapacity: facilityType === 'clinic' ? 0 : params.bed_capacity,
          icuBeds: facilityType === 'clinic' ? 0 : params.icu_beds,
        },
      });
      if (fnErr || fnData?.error || !fnData?.hospital) {
        const msg = await extractEdgeFunctionError(fnErr, fnData);
        return { ok: false, error: msg };
      }
      return { ok: true, hospital: fnData.hospital as Hospital };
    }

    return registerHospitalRequest(params);
  };

  const registerHospitalRequest: DataContextValue['registerHospitalRequest'] = (params) => {
    const facilityType = params.facility_type ?? 'hospital';
    if (!params.name.trim() || !params.code.trim() || !params.license_number.trim() || !params.contact_email.trim() || !params.city.trim() || !params.state.trim()) {
      return { ok: false, error: 'Please complete all mandatory facility details.' };
    }
    if (facilityType === 'hospital' && params.bed_capacity <= 0) {
      return { ok: false, error: 'Hospital bed capacity must be greater than zero.' };
    }
    if (facilityType === 'clinic' && !params.clinic_category?.trim()) {
      return { ok: false, error: 'Clinic category or speciality is required for clinic registration.' };
    }

    const dup = hospitals.find(
      (h) =>
        h.code.trim().toLowerCase() === params.code.trim().toLowerCase() ||
        h.license_number.trim().toLowerCase() === params.license_number.trim().toLowerCase() ||
        h.name.trim().toLowerCase() === params.name.trim().toLowerCase()
    );
    if (dup) {
      return {
        ok: false,
        error: `Duplicate registration blocked: "${dup.name}" (${dup.code}, License ${dup.license_number}) is already registered.`,
      };
    }

    const hasPharmacy = params.has_pharmacy ?? (facilityType === 'hospital');
    const hosp: Hospital = {
      id: uid(facilityType === 'clinic' ? 'clinic' : 'hosp'),
      ...params,
      facility_type: facilityType,
      application_id: `APP-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      bed_capacity: facilityType === 'clinic' ? 0 : params.bed_capacity,
      icu_beds: facilityType === 'clinic' ? 0 : params.icu_beds,
      has_pharmacy: hasPharmacy,
      shared_inventory_enabled: hasPharmacy,
      transfer_participation_enabled: hasPharmacy,
      is_demo_record: !isLive,
      status: 'pending',
      participating_since: new Date().toISOString().split('T')[0],
      last_sync_at: new Date().toISOString(),
      notes: params.notes?.trim() || `Submitted via ${facilityType} network onboarding request.`,
    };
    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { data: fnData, error: fnErr } = await sb.functions.invoke('hospital-onboarding', {
          body: {
            action: 'submit',
            facilityType,
            name: hosp.name,
            code: hosp.code,
            licenseNumber: hosp.license_number,
            category: hosp.clinic_category || (facilityType === 'clinic' ? 'Clinic' : 'General Hospital'),
            address: hosp.address || `${hosp.city}, ${hosp.state}`,
            city: hosp.city,
            state: hosp.state,
            adminName: hosp.admin_name || hosp.name,
            adminEmail: hosp.admin_email || hosp.contact_email,
            contactPhone: hosp.contact_phone,
            bedCapacity: hosp.bed_capacity,
          },
        });
        if (fnErr) throw new Error(fnErr.message);
        if (fnData?.error) throw new Error(fnData.error);
      });
      return { ok: true, hospital: hosp };
    }

    setHospitals((prev) => [hosp, ...prev]);
    pushNotification({
      title: `New ${facilityType === 'clinic' ? 'Clinic' : 'Hospital'} Registration: ${hosp.name}`,
      message: `${hosp.name} (${hosp.city}) requested network onboarding (${hosp.application_id}). Status: Pending Approval. License: ${hosp.license_number}.`,
      category: 'system',
      priority: 'medium',
      target_hospital_id: null,
      target_role: 'central_admin',
      created_by: 'Onboarding Portal',
    });
    appendAudit(
      {
        id: 'public-applicant',
        name: hosp.admin_name || hosp.name,
        role: 'hospital_admin',
        hospitalId: hosp.id,
      },
      'FACILITY_REGISTRATION_SUBMITTED',
      'hospital',
      hosp.code,
      'none',
      'pending',
      `Submitted ${facilityType} onboarding application (${hosp.application_id}, License ${hosp.license_number}) — Pending Approval.`,
      hosp.id
    );
    return { ok: true, hospital: hosp };
  };

  const setHospitalStatus: DataContextValue['setHospitalStatus'] = async (hospitalId, status, reason, actor) => {
    if (actor.role !== 'central_admin') {
      return { ok: false, error: 'Only Central Network Administrators may review facility applications.' };
    }
    const h = hospitals.find((x) => x.id === hospitalId);
    if (!h) return { ok: false, error: 'Facility not found.' };
    const actionName =
      status === 'active' || status === 'approved'
        ? 'FACILITY_APPROVE_ACTIVATE'
        : status === 'rejected'
        ? 'FACILITY_REJECT'
        : status === 'info_required'
        ? 'FACILITY_INFO_REQUEST'
        : status === 'under_review'
        ? 'FACILITY_UNDER_REVIEW'
        : 'FACILITY_SUSPEND';
    if (isLive && supabase) {
      const decision =
        status === 'active' || status === 'approved'
          ? 'approve'
          : status === 'rejected'
            ? 'reject'
            : status === 'suspended'
              ? 'suspend'
              : status;
      try {
        const { data: fnData, error: fnErr } = await supabase.functions.invoke('hospital-onboarding', {
          body: {
            action: 'review',
            hospitalId,
            decision,
            notes: reason,
          },
        });
        if (fnErr || fnData?.error) {
          const msg = await extractEdgeFunctionError(fnErr, fnData);
          return { ok: false, error: msg };
        }
        await refreshData();
        return {
          ok: true,
          status: fnData?.status ? String(fnData.status) : status,
          applicationStatus: fnData?.applicationStatus ? String(fnData.applicationStatus) : undefined,
          invitationStatus: fnData?.invitationStatus ? String(fnData.invitationStatus) : undefined,
          invitationMessage: fnData?.invitationMessage ? String(fnData.invitationMessage) : undefined,
        };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Failed to update facility status.' };
      }
    }
    setHospitals((prev) =>
      prev.map((x) =>
        x.id === hospitalId
          ? {
              ...x,
              status,
              status_remarks: reason,
              application_status:
                status === 'active' || status === 'approved'
                  ? 'approved'
                  : status === 'rejected'
                    ? 'rejected'
                    : x.application_status,
              invitation_status:
                status === 'active' || status === 'approved'
                  ? 'sent'
                  : status === 'rejected'
                    ? 'not_applicable'
                    : x.invitation_status,
            }
          : x
      )
    );
    if ((status === 'active' || status === 'approved') && h.admin_email && h.admin_name) {
      const targetEmail = h.admin_email.trim().toLowerCase();
      setProfiles((prev) => {
        const exists = prev.some((p) => p.email.toLowerCase() === targetEmail);
        if (exists) return prev;
        return [
          {
            id: uid('usr'),
            full_name: h.admin_name!,
            email: targetEmail,
            role: 'hospital_admin',
            hospital_id: hospitalId,
            hospital_name: h.name,
            department: 'Hospital Administration',
            phone: h.contact_phone,
            is_active: true,
            created_at: new Date().toISOString(),
          },
          ...prev,
        ];
      });
    }
    pushNotification({
      title: `Facility Status Updated: ${h.name}`,
      message: `${h.name} status changed from ${h.status.toUpperCase()} to ${status.toUpperCase()}. Remarks: ${reason}`,
      category: 'system',
      priority: status === 'suspended' || status === 'rejected' ? 'high' : 'medium',
      target_hospital_id: hospitalId,
      target_role: 'hospital_admin',
      created_by: actor.name,
    });
    appendAudit(actor, actionName, 'hospital', h.code, h.status, status, reason, hospitalId);
    return {
      ok: true,
      status,
      applicationStatus: status === 'active' || status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : undefined,
      invitationStatus: status === 'active' || status === 'approved' ? 'sent' : 'not_applicable',
      invitationMessage: status === 'active' || status === 'approved' ? 'Demo mode facility admin profile provisioned locally.' : undefined,
    };
  };

  const retryFacilityAdminInvite: DataContextValue['retryFacilityAdminInvite'] = async (hospitalId) => {
    if (!isLive || !supabase) {
      return { ok: true, invitationStatus: 'sent', invitationMessage: 'Demo mode: administrator invitation simulated.' };
    }
    try {
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('hospital-onboarding', {
        body: {
          action: 'retry_invite',
          hospitalId,
        },
      });
      if (fnErr || fnData?.error) {
        const msg = await extractEdgeFunctionError(fnErr, fnData);
        return { ok: false, error: msg };
      }
      await refreshData();
      return {
        ok: true,
        invitationStatus: fnData?.invitationStatus ? String(fnData.invitationStatus) : undefined,
        invitationMessage: fnData?.invitationMessage ? String(fnData.invitationMessage) : undefined,
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to retry invitation.' };
    }
  };

  const assignFacilityAdmin: DataContextValue['assignFacilityAdmin'] = (facilityId, params, actor) => {
    if (actor.role !== 'central_admin') {
      return { ok: false, error: 'Only Central Network Administrators may assign or revoke facility administrators.' };
    }
    const facility = hospitals.find((x) => x.id === facilityId);
    if (!facility) return { ok: false, error: 'Facility not found.' };
    if (!params.adminName.trim() || !params.adminEmail.trim()) {
      return { ok: false, error: 'Administrator name and email are required.' };
    }

    // Never reassign or alter the 5 preserved demo hospital accounts when assigning to another facility
    const existingProfile = profiles.find(
      (p) => p.email.toLowerCase() === params.adminEmail.trim().toLowerCase()
    );
    if (existingProfile && existingProfile.hospital_id && existingProfile.hospital_id !== facilityId) {
      return {
        ok: false,
        error: `${existingProfile.full_name} is already assigned to another facility and cannot be automatically reassigned.`,
      };
    }

    const isActive = params.active ?? true;
    setHospitals((prev) =>
      prev.map((x) =>
        x.id === facilityId
          ? {
              ...x,
              admin_name: params.adminName.trim(),
              admin_email: params.adminEmail.trim(),
              admin_phone: params.adminPhone?.trim() || x.admin_phone,
            }
          : x
      )
    );

    if (existingProfile) {
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === existingProfile.id ? { ...p, is_active: isActive, full_name: params.adminName.trim() } : p
        )
      );
    } else {
      const newProfile: Profile = {
        id: uid('usr-fac'),
        email: params.adminEmail.trim(),
        full_name: params.adminName.trim(),
        role: 'hospital_admin', // Strictly facility-scoped; never central_admin
        hospital_id: facilityId,
        phone: params.adminPhone?.trim(),
        department: facility.facility_type === 'clinic' ? 'Clinic Administration' : 'Hospital Administration',
        is_active: isActive,
        created_at: new Date().toISOString(),
      };
      setProfiles((prev) => [...prev, newProfile]);
    }

    appendAudit(
      actor,
      isActive ? 'FACILITY_ADMIN_ASSIGN' : 'FACILITY_ADMIN_REVOKE',
      'hospital',
      facility.code,
      facility.admin_email ?? 'unassigned',
      `${params.adminEmail.trim()} (${isActive ? 'active' : 'revoked'})`,
      isActive ? 'Assigned facility-scoped administrator' : 'Revoked facility administrator access',
      facilityId
    );
    return { ok: true };
  };

  const updateHospitalProfile: DataContextValue['updateHospitalProfile'] = (hospitalId, updates, actor) => {
    if (actor.role !== 'hospital_admin' && actor.role !== 'central_admin') {
      return { ok: false, error: 'Only Hospital Administrators may edit official hospital details.' };
    }
    if (actor.role === 'hospital_admin' && actor.hospitalId !== hospitalId) {
      return { ok: false, error: 'Cannot modify another hospital record.' };
    }
    const h = hospitals.find((x) => x.id === hospitalId);
    if (!h) return { ok: false, error: 'Hospital not found.' };

    if (isLive && supabase) {
      const dbUpdates: Record<string, unknown> = {};
      if (updates.contact_phone !== undefined) dbUpdates.contact_phone = updates.contact_phone;
      if (updates.contact_email !== undefined) dbUpdates.contact_email = updates.contact_email;
      if (updates.bed_capacity !== undefined) dbUpdates.bed_capacity = updates.bed_capacity;
      if (updates.icu_beds !== undefined) dbUpdates.icu_beds = updates.icu_beds;
      if (updates.notes !== undefined) dbUpdates.notes = updates.notes;
      runLiveTask(async (sb) => {
        if (Object.keys(dbUpdates).length > 0) {
          const { error: e } = await sb.from('hospitals').update(dbUpdates).eq('id', hospitalId);
          if (e) throw new Error(e.message);
        }
        appendAudit(actor, 'HOSPITAL_PROFILE_UPDATE', 'hospital', h.code, h.contact_email, JSON.stringify(dbUpdates), 'Hospital Administrator updated facility profile', hospitalId);
      });
      return { ok: true };
    }

    setHospitals((prev) => prev.map((x) => (x.id === hospitalId ? { ...x, ...updates } : x)));
    appendAudit(actor, 'HOSPITAL_PROFILE_UPDATE', 'hospital', h.code, h.contact_email, JSON.stringify(updates), 'Hospital Administrator updated facility profile', hospitalId);
    return { ok: true };
  };

  const setBatchRecallStatus: DataContextValue['setBatchRecallStatus'] = (
    batchId,
    recallStatus,
    reason,
    actor
  ) => {
    const batch = batches.find((b) => b.id === batchId);
    if (!batch) return;
    const nowIso = new Date().toISOString();
    const shouldQuarantine = recallStatus === 'recalled';
    const nextQuarantined = shouldQuarantine
      ? Math.max(batch.quantity_quarantined, batch.quantity_on_hand - batch.quantity_reserved)
      : recallStatus === 'resolved'
      ? 0
      : batch.quantity_quarantined;

    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { error: e } = await sb
          .from('medicine_batches')
          .update({
            recall_status: recallStatus,
            recall_reason: reason,
            quantity_quarantined: nextQuarantined,
            last_updated_at: nowIso,
          })
          .eq('id', batchId);
        if (e) throw new Error(e.message);

        if (nextQuarantined !== batch.quantity_quarantined) {
          const { error: movErr } = await sb.from('stock_movements').insert({
            hospital_id: batch.hospital_id,
            medicine_id: batch.medicine_id,
            batch_id: batch.id,
            movement_type: 'adjustment',
            quantity_delta: 0,
            previous_qty: batch.quantity_on_hand,
            new_qty: batch.quantity_on_hand,
            reason: `Recall status updated to ${recallStatus}: ${reason}`,
            performed_by: actor.id,
          });
          if (movErr) throw new Error(movErr.message);
        }

        appendAudit(
          actor,
          `BATCH_RECALL_${recallStatus.toUpperCase()}`,
          'medicine_batch',
          batch.batch_number || batch.id,
          batch.recall_status ?? 'none',
          recallStatus,
          reason,
          batch.hospital_id
        );
      });
      return;
    }

    setBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? {
              ...b,
              recall_status: recallStatus,
              recall_reason: reason,
              quantity_quarantined: nextQuarantined,
              last_updated_at: nowIso,
            }
          : b
      )
    );

    const medName = medicines.find((m) => m.id === batch.medicine_id)?.generic_name ?? 'Medicine';
    if (recallStatus === 'recalled' || recallStatus === 'under_investigation') {
      pushNotification({
        title: `Batch ${recallStatus === 'recalled' ? 'RECALL & QUARANTINE' : 'INVESTIGATION'}: ${medName}`,
        message: `Batch ${batch.batch_number || batch.id} marked ${recallStatus.replace('_', ' ')}. Reason: ${reason}. Strictly blocked from redistribution.`,
        category: 'system',
        priority: recallStatus === 'recalled' ? 'critical' : 'high',
        target_hospital_id: batch.hospital_id,
        created_by: actor.name,
      });
    }
    appendAudit(
      actor,
      `BATCH_RECALL_${recallStatus.toUpperCase()}`,
      'medicine_batch',
      batch.batch_number || batch.id,
      batch.recall_status ?? 'none',
      recallStatus,
      reason,
      batch.hospital_id
    );
  };



  const sendBroadcastNotification: DataContextValue['sendBroadcastNotification'] = (params, actor) => {
    const targetIds =
      params.targetHospitalIds && params.targetHospitalIds.length > 0
        ? params.targetHospitalIds
        : params.targetFacilityType && params.targetFacilityType !== 'all'
        ? hospitals
            .filter(
              (h) =>
                h.status === 'active' &&
                (h.facility_type ?? 'hospital') === params.targetFacilityType
            )
            .map((h) => h.id)
        : null;

    if (targetIds && targetIds.length > 0) {
      for (const hid of targetIds) {
        pushNotification({
          title: params.title,
          message: params.message,
          category: 'broadcast',
          priority: params.priority,
          target_hospital_id: hid,
          target_role: 'all',
          created_by: actor.name,
        });
      }
      appendAudit(
        actor,
        'NOTIFICATION_BROADCAST',
        'notification',
        targetIds.join(','),
        'none',
        params.title,
        `Targeted administrator broadcast to ${targetIds.length} facility(ies)`,
        null
      );
      return;
    }

    pushNotification({
      title: params.title,
      message: params.message,
      category: 'broadcast',
      priority: params.priority,
      target_hospital_id: params.targetHospitalId,
      target_role: 'all',
      created_by: actor.name,
    });
    appendAudit(
      actor,
      'NOTIFICATION_BROADCAST',
      'notification',
      params.targetHospitalId ?? 'NETWORK_ALL',
      'none',
      params.title,
      'Manual administrator broadcast',
      params.targetHospitalId
    );
  };

  const markNotificationRead = (id: string) => {
    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { error: e } = await sb.from('notification_recipients').update({ is_read: true }).eq('notification_id', id);
        if (e) throw new Error(e.message);
      });
      return;
    }
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const acknowledgeNotification = (id: string, actorName: string) => {
    if (isLive && supabase) {
      runLiveTask(async (sb) => {
        const { error: e } = await sb
          .from('notification_recipients')
          .update({ is_read: true, is_acknowledged: true, acknowledged_at: new Date().toISOString() })
          .eq('notification_id', id);
        if (e) throw new Error(e.message);
      });
      return;
    }
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, is_read: true, is_acknowledged: true, acknowledged_by: actorName, acknowledged_at: new Date().toISOString() } : n
      )
    );
  };

  return (
    <DataContext.Provider
      value={{
        isLive,
        loading,
        error,
        refreshData,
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
        predictions,
        expiryRisks,
        addMedicine,
        editMedicine,
        updateMedicineCriticality,
        receiveStock,
        recordStockIssue,
        adjustStock,
        setBatchRecallStatus,
        resetDemoInventory,
        searchNetworkDonors,
        createTransferRequest,
        approveTransferBySource,
        rejectTransferBySource,
        approveTransferByAdmin,
        rejectTransferByAdmin,
        dispatchTransfer,
        receiveTransfer,
        createPurchaseOrder,
        approvePurchaseOrder,
        recordVerifiedDemoPayment,
        createMedicineRequest,
        updateMedicineRequestStatus,
        submitHospitalOnboarding,
        registerHospitalRequest,
        setHospitalStatus,
        retryFacilityAdminInvite,
        updateHospitalProfile,
        assignFacilityAdmin,
        sendBroadcastNotification,
        markNotificationRead,
        acknowledgeNotification,
      }}
    >
      {isLive && error && (
        <div className="bg-[#FDECEC] border-b border-[#D84F54]/40 px-4 py-2 text-xs text-[#D84F54] font-semibold flex items-center justify-between gap-4">
          <span>Live Supabase Error: {error}</span>
          <div className="flex items-center gap-3 shrink-0">
            <button onClick={() => void refreshData()} className="underline">
              Retry Connection
            </button>
            <button onClick={() => setError(null)} className="underline text-slate-600">
              Dismiss
            </button>
          </div>
        </div>
      )}
      {isLive && loading && hospitals.length === 0 ? (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9] text-sm font-medium text-[#142C49]">
          Loading MediNexus AI live network data from Supabase...
        </div>
      ) : (
        children
      )}
    </DataContext.Provider>
  );
};

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
