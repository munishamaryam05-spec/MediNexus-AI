import {
  AiConversationContext,
  AiServiceStatusMode,
  AppNotification,
  AuditLog,
  ChatMessage,
  ConsumptionRecord,
  ExpiryRiskItem,
  Hospital,
  Medicine,
  MedicineBatch,
  Profile,
  PurchaseOrder,
  StockMovement,
  StockoutPrediction,
  Supplier,
  SupplierMedicine,
  TransferRequest,
  UserRole,
} from '@/types';
import { DATA_MODE, supabase } from '@/integrations/supabase/client';
import { findNetworkMedicineSources } from './networkSearchEngine';
import { buildShortageRescuePlan } from './rescueEngine';

export interface AiQueryContext {
  mode: 'hospital' | 'admin';
  userRole?: UserRole;
  hospitalId: string | null;
  hospitals: Hospital[];
  medicines: Medicine[];
  batches: MedicineBatch[];
  movements?: StockMovement[];
  consumptionRecords: ConsumptionRecord[];
  suppliers?: Supplier[];
  supplierMedicines?: SupplierMedicine[];
  purchaseOrders: PurchaseOrder[];
  transfers?: TransferRequest[];
  notifications?: AppNotification[];
  auditLogs?: AuditLog[];
  profiles?: Profile[];
  predictions: StockoutPrediction[];
  expiryRisks: ExpiryRiskItem[];
  conversationHistory?: { role: 'user' | 'assistant'; content: string }[];
  conversationContext?: AiConversationContext;
}

const CLINICAL_KEYWORDS = [
  'diagnos',
  'prescrib',
  'dosage for patient',
  'dose for',
  'treat patient',
  'side effect',
  'symptom',
  'clinical treatment',
  'should i give patient',
];

function isClinicalMedicalAdviceQuery(q: string): boolean {
  return CLINICAL_KEYWORDS.some((kw) => q.includes(kw));
}

function extractWindowDays(q: string): number | undefined {
  const match = q.match(/(\d+)\s*(day|days|d\b)/i);
  if (match) return Math.max(1, Math.min(365, Number(match[1])));
  if (q.includes('this week') || q.includes('7d')) return 7;
  if (q.includes('next month') || q.includes('30d') || q.includes('month')) return 30;
  if (q.includes('quarter') || q.includes('90d')) return 90;
  return undefined;
}

function extractSortPreference(q: string): AiConversationContext['lastSortBy'] | undefined {
  if (q.includes('criticality') || q.includes('life-saving') || q.includes('life saving')) return 'criticality';
  if (q.includes('expire first') || q.includes('expir')) return 'expiry';
  if (q.includes('lowest') || q.includes('days remaining') || q.includes('days left')) return 'days';
  if (q.includes('highest stock') || q.includes('most stock')) return 'stock';
  return undefined;
}

function findMedicineInPrompt(q: string, medicines: Medicine[]): Medicine | undefined {
  const exact = medicines.find(
    (m) =>
      q.includes(m.generic_name.toLowerCase()) ||
      q.includes(m.brand_name.toLowerCase()) ||
      q.includes(m.sku.toLowerCase())
  );
  if (exact) return exact;

  // Token-level match (e.g. "meropenem", "insulin", "amoxicillin", "paracetamol")
  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 4);
  return medicines.find((m) => {
    const hay = `${m.generic_name} ${m.brand_name} ${m.sku}`.toLowerCase();
    return tokens.some((tok) => hay.includes(tok));
  });
}

function findHospitalInPrompt(q: string, hospitals: Hospital[]): Hospital | undefined {
  const exact = hospitals.find(
    (h) => q.includes(h.name.toLowerCase()) || q.includes(h.city.toLowerCase())
  );
  if (exact) return exact;
  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 4);
  return hospitals.find((h) => {
    const hay = `${h.name} ${h.city}`.toLowerCase();
    return tokens.some((tok) => hay.includes(tok));
  });
}

function criticalityRank(c: string): number {
  if (c === 'life_saving') return 0;
  if (c === 'essential') return 1;
  return 2;
}

function getBatchAvailable(b: MedicineBatch): number {
  return Math.max(0, b.quantity_on_hand - b.quantity_reserved - b.quantity_damaged - b.quantity_quarantined);
}

function getMedicineAvailableForHospital(batches: MedicineBatch[], hospitalId: string, medicineId: string, todayIso: string) {
  const medBatches = batches.filter((b) => b.hospital_id === hospitalId && b.medicine_id === medicineId);
  const validBatches = medBatches.filter(
    (b) => b.expiry_date >= todayIso && b.recall_status !== 'recalled' && b.recall_status !== 'under_investigation'
  );
  const onHand = medBatches.reduce((s, b) => s + b.quantity_on_hand, 0);
  const reserved = medBatches.reduce((s, b) => s + b.quantity_reserved, 0);
  const quarantined = medBatches.reduce((s, b) => s + b.quantity_quarantined, 0);
  const available = validBatches.reduce((s, b) => s + getBatchAvailable(b), 0);
  const safetyFloor = medBatches.reduce((max, b) => Math.max(max, b.safety_stock), 0);
  return { medBatches, validBatches, onHand, reserved, quarantined, available, safetyFloor };
}

export async function queryMediNexusAi(
  prompt: string,
  ctx: AiQueryContext
): Promise<ChatMessage> {
  const nowIso = new Date().toISOString();
  const todayIso = nowIso.split('T')[0];
  const id = `msg-${Date.now()}`;
  const trimmedPrompt = prompt.trim();
  const q = trimmedPrompt.toLowerCase();
  const prevCtx = ctx.conversationContext ?? {};

  if (!trimmedPrompt) {
    return {
      id,
      role: 'assistant',
      timestamp: nowIso,
      status_mode: 'unavailable',
      data_timestamp: nowIso,
      content: 'Please enter a supply-chain or inventory question.',
      verified_data_used: [],
    };
  }

  // Clinical safety guardrail
  if (isClinicalMedicalAdviceQuery(q)) {
    return {
      id,
      role: 'assistant',
      timestamp: nowIso,
      status_mode: DATA_MODE === 'supabase' ? 'live_ai' : 'demo_ai',
      data_timestamp: nowIso,
      content:
        `### Scope Notice — Supply-Chain Assistant Only\n\n` +
        `MediNexus AI is a hospital pharmacy inventory and supply-chain operations assistant. It cannot provide clinical diagnoses, patient prescriptions, or treatment/dosage recommendations.\n\n` +
        `You can ask about stock availability, FEFO batch expiry, stockout forecasts, procurement, or inter-hospital transfers.`,
      verified_data_used: ['safety_policy'],
      updated_context: prevCtx,
    };
  }

  // Strict Part A + Part C RBAC check: hospital users cannot access Central Network AI mode or confidential cross-hospital data
  if (ctx.mode === 'admin' && ctx.userRole && ctx.userRole !== 'central_admin') {
    return {
      id,
      role: 'assistant',
      timestamp: nowIso,
      status_mode: 'unavailable',
      data_timestamp: nowIso,
      content:
        `### Access Restricted\n\n` +
        `Your role (**${ctx.userRole.replace(/_/g, ' ')}**) is restricted to your assigned hospital workspace and authorized shared network availability searches. Central Network AI records are restricted to Central Network Administrators.`,
      verified_data_used: ['rbac_role_guard'],
      updated_context: prevCtx,
    };
  }

  let liveFallbackNote = '';

  // Live Supabase Mode: invoke server-side Edge Function (Gemini API key remains server-side)
  if (DATA_MODE === 'supabase' && supabase) {
    try {
      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          prompt: trimmedPrompt,
          mode: ctx.mode,
          hospitalId: ctx.hospitalId,
          conversationHistory: (ctx.conversationHistory ?? []).slice(-6),
          conversationContext: prevCtx,
        },
      });
      if (!error && data?.reply && data?.status_mode === 'live_ai') {
        return {
          id,
          role: 'assistant',
          content: data.reply,
          timestamp: nowIso,
          status_mode: 'live_ai',
          data_timestamp: data.data_timestamp ?? nowIso,
          sources: data.sources,
          suggested_transfer: data.suggested_transfer,
          verified_data_used: data.verified_data_used ?? ['rls_scoped_postgres', 'gemini_live'],
          updated_context: prevCtx,
        };
      }
      if (data?.reply) {
        liveFallbackNote = `\n\n> *Note: Live Gemini AI unavailable (${data.reply}). Displaying verified deterministic analysis below.*`;
      }
    } catch {
      liveFallbackNote =
        '\n\n> *Note: Live Gemini Edge Function could not be reached. Displaying verified deterministic analysis below.*';
    }
  }

  const statusMode: AiServiceStatusMode = DATA_MODE === 'supabase' ? 'demo_ai' : 'demo_ai';

  // Resolve entities & follow-up context
  const mentionedMed = findMedicineInPrompt(q, ctx.medicines);
  const mentionedHosp = findHospitalInPrompt(q, ctx.hospitals);
  const windowDays = extractWindowDays(q);
  const sortBy = extractSortPreference(q);
  const isFollowUpRef =
    /\b(it|them|those|these|that medicine|same|sort them|sort by|what about|expire first|another hospital|transfer it)\b/i.test(
      q
    );

  // =========================================================================
  // HOSPITAL AI MEDICINE ASSISTANT
  // =========================================================================
  if (ctx.mode === 'hospital') {
    const myHospital = ctx.hospitals.find((h) => h.id === ctx.hospitalId);
    const myHospitalName = myHospital?.name ?? 'Assigned Hospital';

    // Guard against asking about another hospital's private records (staff, private movements, confidential inventory)
    if (
      mentionedHosp &&
      mentionedHosp.id !== ctx.hospitalId &&
      (q.includes('staff') || q.includes('audit') || q.includes('consumption') || q.includes('private') || q.includes('purchase order'))
    ) {
      return {
        id,
        role: 'assistant',
        timestamp: nowIso,
        status_mode: statusMode,
        data_timestamp: nowIso,
        content:
          `### Permission Safeguard\n\n` +
          `As a hospital user at **${myHospitalName}**, you cannot access **${mentionedHosp.name}**'s confidential staff, consumption, or procurement records.\n\n` +
          `You **can** ask whether **${mentionedHosp.name}** or other network hospitals have **safe transferable stock** for a specific medicine.` +
          liveFallbackNote,
        verified_data_used: ['rbac_hospital_isolation'],
        updated_context: prevCtx,
      };
    }

    // Staff query RBAC check (Part A: Staff Management restricted to hospital_admin)
    if (q.includes('staff') || q.includes('team member') || q.includes('employees')) {
      if (ctx.userRole !== 'hospital_admin') {
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### Staff Records Restricted\n\n` +
            `Only **Hospital Administrators** can review hospital staff records. Your current role (**${(ctx.userRole ?? 'user').replace(/_/g, ' ')}**) does not have permission to view staff rosters.` +
            liveFallbackNote,
          verified_data_used: ['rbac_role_guard'],
          updated_context: prevCtx,
        };
      }
      const myStaff = (ctx.profiles ?? []).filter((p) => p.hospital_id === ctx.hospitalId);
      const rows = myStaff.map((s) => [s.full_name, s.role.replace(/_/g, ' '), s.email, s.is_active === false ? 'Inactive' : 'Active']);
      return {
        id,
        role: 'assistant',
        timestamp: nowIso,
        status_mode: statusMode,
        data_timestamp: nowIso,
        content:
          `### ${myHospitalName} — Authorized Staff Directory (${myStaff.length})\n\n` +
          `Showing verified staff profiles assigned to **${myHospitalName}**.` +
          liveFallbackNote,
        table: { columns: ['Name', 'Role', 'Email', 'Status'], rows },
        navigation_links: [{ label: 'Open Staff Management', to: '/hospital/staff' }],
        verified_data_used: ['profiles', 'rbac_hospital_admin'],
        updated_context: { ...prevCtx, lastTopic: 'staff' },
      };
    }

    const myPreds = ctx.predictions.filter((p) => p.hospital_id === ctx.hospitalId);
    const myExpiry = ctx.expiryRisks.filter((e) => e.hospital_id === ctx.hospitalId);
    const myPos = ctx.purchaseOrders.filter((po) => po.hospital_id === ctx.hospitalId);
    const myTransfers = (ctx.transfers ?? []).filter(
      (t) => t.requesting_hospital_id === ctx.hospitalId || t.source_hospital_id === ctx.hospitalId
    );
    const myConsumption = ctx.consumptionRecords.filter((c) => c.hospital_id === ctx.hospitalId);

    const resolvedMed =
      mentionedMed ??
      (isFollowUpRef && prevCtx.lastMedicineId
        ? ctx.medicines.find((m) => m.id === prevCtx.lastMedicineId)
        : undefined);

    // Follow-up: "Sort them by criticality" / "Which ones expire first?" on previous medicine list
    if (
      isFollowUpRef &&
      prevCtx.lastMedicineIds &&
      prevCtx.lastMedicineIds.length > 0 &&
      (sortBy === 'criticality' || q.includes('expire first') || q.includes('another hospital'))
    ) {
      const subsetMeds = ctx.medicines.filter((m) => prevCtx.lastMedicineIds!.includes(m.id));
      if (q.includes('expire first')) {
        const expRows = myExpiry
          .filter((e) => prevCtx.lastMedicineIds!.includes(e.medicine_id) && e.quantity_available > 0)
          .sort((a, b) => a.days_until_expiry - b.days_until_expiry)
          .slice(0, 8)
          .map((e) => [
            `${e.generic_name} (${e.strength})`,
            e.batch_number,
            `${e.quantity_available}`,
            e.days_until_expiry < 0 ? 'EXPIRED' : `${e.days_until_expiry}d (${e.expiry_date})`,
            e.can_redistribute ? 'FEFO Eligible' : 'Restricted',
          ]);
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### Earliest Expiring Batches for Previously Listed Medicines\n\n` +
            (expRows.length > 0
              ? `Sorted by shortest days until expiry (FEFO order).`
              : `No active batches found for the previously discussed medicines.`) +
            liveFallbackNote,
          table: expRows.length > 0 ? { columns: ['Medicine', 'Batch', 'Available', 'Expiry', 'Status'], rows: expRows } : undefined,
          navigation_links: [{ label: 'Open Expiry Management', to: '/hospital/expiry' }],
          verified_data_used: ['medicine_batches', 'expiry_engine_fefo'],
          updated_context: { ...prevCtx, lastSortBy: 'expiry' },
        };
      }

      if (q.includes('another hospital')) {
        const topMed =
          subsetMeds.find((m) => myPreds.find((p) => p.medicine_id === m.id)?.risk_level === 'critical') ??
          subsetMeds[0];
        if (topMed) {
          const sources = findNetworkMedicineSources(
            topMed.id,
            ctx.hospitalId,
            ctx.hospitals,
            ctx.medicines,
            ctx.batches,
            ctx.consumptionRecords,
            ctx.purchaseOrders
          );
          const best = sources.find((s) => s.max_safe_transferable_qty > 0);
          return {
            id,
            role: 'assistant',
            timestamp: nowIso,
            status_mode: statusMode,
            data_timestamp: nowIso,
            content:
              `### Network Donor Search for ${topMed.generic_name} (${topMed.strength})\n\n` +
              (sources.length > 0
                ? `Checked **${sources.length}** active partner hospitals. **${best ? `${best.hospital_name} can safely transfer up to ${best.max_safe_transferable_qty} ${topMed.unit}` : 'No hospital currently holds surplus above safety stock'}**.`
                : `No partner hospitals hold transferable stock for ${topMed.generic_name}.`) +
              liveFallbackNote,
            sources,
            suggested_transfer: best
              ? {
                  source_hospital_id: best.hospital_id,
                  source_hospital_name: best.hospital_name,
                  medicine_id: topMed.id,
                  medicine_name: `${topMed.generic_name} (${topMed.strength})`,
                  recommended_qty: Math.min(best.max_safe_transferable_qty, 40),
                  max_safe_qty: best.max_safe_transferable_qty,
                  reason: `Follow-up network discovery for ${myHospitalName}.`,
                }
              : undefined,
            verified_data_used: ['network_search_engine', 'medicine_batches'],
            updated_context: { ...prevCtx, lastMedicineId: topMed.id },
          };
        }
      }

      // Sort previous set by criticality
      const sorted = [...subsetMeds].sort(
        (a, b) => criticalityRank(a.clinical_criticality) - criticalityRank(b.clinical_criticality)
      );
      const rows = sorted.map((m) => {
        const stats = getMedicineAvailableForHospital(ctx.batches, ctx.hospitalId ?? '', m.id, todayIso);
        const pred = myPreds.find((p) => p.medicine_id === m.id);
        return [
          `${m.generic_name} (${m.strength})`,
          m.clinical_criticality.replace('_', ' ').toUpperCase(),
          `${stats.available} ${m.unit}`,
          `${stats.safetyFloor}`,
          pred?.days_of_stock_remaining !== null && pred?.days_of_stock_remaining !== undefined
            ? `${pred.days_of_stock_remaining}d`
            : 'N/A',
        ];
      });
      return {
        id,
        role: 'assistant',
        timestamp: nowIso,
        status_mode: statusMode,
        data_timestamp: nowIso,
        content:
          `### Previously Retrieved Medicines — Sorted by Clinical Criticality\n\n` +
          `Ordered from **Life-Saving** → **Essential** → **General**.` +
          liveFallbackNote,
        table: { columns: ['Medicine', 'Criticality', 'Available', 'Safety Floor', 'Days Left'], rows },
        verified_data_used: ['medicines', 'medicine_batches', 'stockout_predictions'],
        updated_context: { ...prevCtx, lastSortBy: 'criticality' },
      };
    }

    // 1. EXPIRY & FEFO QUESTIONS
    if (
      q.includes('expir') ||
      q.includes('fefo') ||
      (isFollowUpRef && prevCtx.lastTopic === 'expiry' && resolvedMed)
    ) {
      const targetDays = windowDays ?? (q.includes('soon') ? 30 : 90);
      if (q.includes('already expired') || q.includes('expired batch')) {
        const expired = myExpiry.filter((e) => e.days_until_expiry < 0);
        const rows = expired.map((e) => [
          `${e.generic_name} (${e.strength})`,
          e.batch_number,
          `${e.quantity_available}`,
          e.expiry_date,
          e.redistribution_note,
        ]);
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### Already Expired Batches — ${myHospitalName}\n\n` +
            (expired.length > 0
              ? `Found **${expired.length}** expired batch(es). These are strictly blocked from dispensing and redistribution.`
              : `No expired batches are currently on record at ${myHospitalName}.`) +
            liveFallbackNote,
          table: rows.length > 0 ? { columns: ['Medicine', 'Batch', 'Qty', 'Expiry Date', 'Policy Note'], rows } : undefined,
          navigation_links: [{ label: 'Open Expiry Management', to: '/hospital/expiry' }],
          follow_up_prompts: ['What should be issued first according to FEFO?', 'Show medicines expiring within 30 days'],
          verified_data_used: ['medicine_batches', 'expiry_engine_fefo'],
          updated_context: { ...prevCtx, lastTopic: 'expiry', lastMedicineIds: expired.map((e) => e.medicine_id) },
        };
      }

      if (q.includes('fefo') || q.includes('issued first')) {
        const fefoList = myExpiry
          .filter((e) => e.days_until_expiry >= 0 && e.quantity_available > 0 && (!resolvedMed || e.medicine_id === resolvedMed.id))
          .sort((a, b) => a.days_until_expiry - b.days_until_expiry)
          .slice(0, 8);
        const rows = fefoList.map((e, idx) => [
          `#${idx + 1}`,
          `${e.generic_name} (${e.strength})`,
          e.batch_number,
          `${e.quantity_available}`,
          `${e.days_until_expiry}d (${e.expiry_date})`,
        ]);
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### FEFO (First-Expiry, First-Out) Issue Priority — ${myHospitalName}\n\n` +
            (resolvedMed
              ? `Showing valid non-expired, non-quarantined batches for **${resolvedMed.generic_name} (${resolvedMed.strength})** in FEFO order.`
              : `Batches ordered by earliest valid expiry date first. Expired, recalled, and quarantined batches are excluded.`) +
            liveFallbackNote,
          table: rows.length > 0 ? { columns: ['Priority', 'Medicine', 'Batch', 'Available', 'Expiry'], rows } : undefined,
          navigation_links: [
            { label: 'Record FEFO Issue in Inventory', to: '/hospital/inventory' },
            { label: 'Open Expiry Management', to: '/hospital/expiry' },
          ],
          verified_data_used: ['medicine_batches', 'expiry_engine_fefo'],
          updated_context: { ...prevCtx, lastTopic: 'expiry', lastMedicineId: resolvedMed?.id },
        };
      }

      const filteredExp = myExpiry
        .filter((e) => (!resolvedMed || e.medicine_id === resolvedMed.id) && e.days_until_expiry <= targetDays)
        .sort((a, b) => a.days_until_expiry - b.days_until_expiry);

      const redistributable = filteredExp.filter((e) => e.can_redistribute);
      const rows = filteredExp.slice(0, 8).map((e) => [
        `${e.generic_name} (${e.strength})`,
        e.batch_number,
        `${e.quantity_available}`,
        e.days_until_expiry < 0 ? 'EXPIRED' : `${e.days_until_expiry}d (${e.expiry_date})`,
        e.can_redistribute ? 'Redistributable' : 'Blocked',
      ]);

      return {
        id,
        role: 'assistant',
        timestamp: nowIso,
        status_mode: statusMode,
        data_timestamp: nowIso,
        content:
          `### Verified Expiry Analysis (≤${targetDays} Days) — ${myHospitalName}${resolvedMed ? ` • ${resolvedMed.generic_name}` : ''}\n\n` +
          `- **Matching Batches:** ${filteredExp.length}\n` +
          `- **Redistributable Near-Expiry (≥14d, non-quarantined):** ${redistributable.length}\n` +
          `- *Policy Check:* Expired, quarantined, damaged, and <14-day batches are blocked from inter-hospital redistribution.` +
          liveFallbackNote,
        table: rows.length > 0 ? { columns: ['Medicine', 'Batch', 'Available', 'Expiry', 'Redistribution'], rows } : undefined,
        navigation_links: [{ label: 'Open Expiry Management', to: '/hospital/expiry' }],
        follow_up_prompts: resolvedMed
          ? [`Can we transfer ${resolvedMed.generic_name}?`, 'What should be issued first according to FEFO?']
          : ['What should be issued first according to FEFO?', 'Which batches are already expired?'],
        verified_data_used: ['medicine_batches', 'expiry_engine_fefo'],
        updated_context: {
          ...prevCtx,
          lastTopic: 'expiry',
          lastMedicineId: resolvedMed?.id ?? filteredExp[0]?.medicine_id,
          lastMedicineIds: filteredExp.map((e) => e.medicine_id),
          lastWindowDays: targetDays,
        },
      };
    }

    // 2. TRANSFER STATUS & FEASIBILITY QUESTIONS
    if (
      q.includes('transfer') ||
      q.includes('request') ||
      q.includes('awaiting approval') ||
      q.includes('donor') ||
      q.includes('supply this') ||
      q.includes('safe transferable')
    ) {
      if (q.includes('pending') || q.includes('awaiting approval') || q.includes('what happened')) {
        const activeTransfers = myTransfers.filter(
          (t) =>
            t.status !== 'received' &&
            t.status !== 'source_rejected' &&
            t.status !== 'admin_rejected' &&
            t.status !== 'cancelled'
        );
        const rows = activeTransfers.map((t) => {
          const med = ctx.medicines.find((m) => m.id === t.medicine_id);
          const partner = ctx.hospitals.find(
            (h) => h.id === (t.requesting_hospital_id === ctx.hospitalId ? t.source_hospital_id : t.requesting_hospital_id)
          );
          return [
            t.request_code,
            med ? `${med.generic_name} (${med.strength})` : t.medicine_id,
            partner?.name ?? 'Partner Hospital',
            `${t.requested_quantity}`,
            t.status.replace(/_/g, ' ').toUpperCase(),
          ];
        });
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### Transfer Requests Status — ${myHospitalName}\n\n` +
            (activeTransfers.length > 0
              ? `Found **${activeTransfers.length}** active/pending transfer(s) involving **${myHospitalName}**.`
              : `No pending transfer requests found for **${myHospitalName}**.`) +
            liveFallbackNote,
          table: rows.length > 0 ? { columns: ['Code', 'Medicine', 'Partner', 'Qty', 'Status'], rows } : undefined,
          navigation_links: [{ label: 'Open Medicine Request Centre', to: '/hospital/requests' }],
          verified_data_used: ['transfer_requests', 'hospitals'],
          updated_context: { ...prevCtx, lastTopic: 'transfers' },
        };
      }

      if (resolvedMed) {
        const myPred = myPreds.find((p) => p.medicine_id === resolvedMed.id);
        const sources = findNetworkMedicineSources(
          resolvedMed.id,
          ctx.hospitalId,
          ctx.hospitals,
          ctx.medicines,
          ctx.batches,
          ctx.consumptionRecords,
          ctx.purchaseOrders
        );
        const best = sources.find((s) => s.max_safe_transferable_qty > 0);
        const recommendedQty = best
          ? Math.min(best.max_safe_transferable_qty, Math.max(30, Math.ceil((myPred?.avg_daily_consumption ?? 15) * 4)))
          : 0;
        const rows = sources.map((s) => [
          `${s.hospital_name} (${s.hospital_city})`,
          `${s.available_stock}`,
          `${s.safety_stock}`,
          `${s.max_safe_transferable_qty} ${resolvedMed.unit}`,
          s.earliest_valid_expiry ?? 'N/A',
        ]);
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### Transfer Feasibility & Safe Transferable Quantity: ${resolvedMed.generic_name} (${resolvedMed.strength})\n\n` +
            (best
              ? `**${best.hospital_name}** can safely supply up to **${best.max_safe_transferable_qty} ${resolvedMed.unit}** while protecting its safety stock and 7-day operational buffer.\n\n` +
                `You can prepare a transfer request for **${recommendedQty} ${resolvedMed.unit}** below (human confirmation required).`
              : `No partner hospital currently holds transferable surplus above its safety floor & 7-day buffer for **${resolvedMed.generic_name}**. Consider initiating a Purchase Order instead.`) +
            liveFallbackNote,
          table: rows.length > 0 ? { columns: ['Partner Hospital', 'Available', 'Safety Floor', 'Max Safe Qty', 'Earliest Expiry'], rows } : undefined,
          sources,
          suggested_transfer:
            best && recommendedQty > 0
              ? {
                  source_hospital_id: best.hospital_id,
                  source_hospital_name: best.hospital_name,
                  medicine_id: resolvedMed.id,
                  medicine_name: `${resolvedMed.generic_name} (${resolvedMed.strength})`,
                  recommended_qty: recommendedQty,
                  max_safe_qty: best.max_safe_transferable_qty,
                  reason: `Verified surplus at ${best.hospital_name} for ${myHospitalName}.`,
                }
              : undefined,
          navigation_links: [{ label: 'Open Medicine Request Centre', to: '/hospital/requests' }],
          verified_data_used: ['network_search_engine', 'medicine_batches', 'stockout_predictions'],
          updated_context: { ...prevCtx, lastTopic: 'transfers', lastMedicineId: resolvedMed.id },
        };
      }
    }

    // 3. PROCUREMENT & SUPPLIERS
    if (
      q.includes('procurement') ||
      q.includes('purchase order') ||
      q.includes('supplier') ||
      q.includes('replenish') ||
      q.includes('delayed')
    ) {
      const delayedPos = myPos.filter((po) => po.status === 'delayed');
      const allSuppliers = ctx.suppliers ?? [];
      const supMeds = ctx.supplierMedicines ?? [];

      if (q.includes('delayed')) {
        const rows = delayedPos.map((po) => {
          const med = ctx.medicines.find((m) => m.id === po.medicine_id);
          const sup = allSuppliers.find((s) => s.id === po.supplier_id);
          return [
            po.po_number,
            med ? `${med.generic_name} (${med.strength})` : po.medicine_id,
            sup?.name ?? po.supplier_id,
            `${po.quantity}`,
            po.expected_delivery_date,
          ];
        });
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### Delayed Purchase Orders — ${myHospitalName}\n\n` +
            (delayedPos.length > 0
              ? `Found **${delayedPos.length}** delayed purchase order(s) impacting replenishment.`
              : `No delayed purchase orders recorded for **${myHospitalName}**.`) +
            liveFallbackNote,
          table: rows.length > 0 ? { columns: ['PO Number', 'Medicine', 'Supplier', 'Qty', 'Expected Date'], rows } : undefined,
          navigation_links: [{ label: 'Open Procurement & Suppliers', to: '/hospital/procurement' }],
          verified_data_used: ['purchase_orders', 'suppliers'],
          updated_context: { ...prevCtx, lastTopic: 'procurement' },
        };
      }

      if (q.includes('single supplier')) {
        const singleSupMeds = ctx.medicines.filter(
          (m) => supMeds.filter((sm) => sm.medicine_id === m.id).length === 1
        );
        const rows = singleSupMeds.slice(0, 8).map((m) => {
          const sm = supMeds.find((x) => x.medicine_id === m.id);
          const sup = allSuppliers.find((s) => s.id === sm?.supplier_id);
          return [`${m.generic_name} (${m.strength})`, sup?.name ?? 'N/A', `${sup?.on_time_rate_pct ?? 'N/A'}%`, `${sm?.lead_time_days ?? 'N/A'}d`];
        });
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### Single-Supplier Dependency Risk\n\n` +
            `Identified **${singleSupMeds.length}** medicine(s) in the catalogue mapped to only a single active supplier.` +
            liveFallbackNote,
          table: rows.length > 0 ? { columns: ['Medicine', 'Sole Supplier', 'On-Time Rate', 'Lead Time'], rows } : undefined,
          navigation_links: [{ label: 'Open Supplier Management', to: '/hospital/suppliers' }],
          verified_data_used: ['supplier_medicines', 'suppliers', 'medicines'],
          updated_context: { ...prevCtx, lastTopic: 'procurement', lastMedicineIds: singleSupMeds.map((m) => m.id) },
        };
      }

      if (q.includes('reliability') || q.includes('poor')) {
        const rankedSuppliers = [...allSuppliers].sort((a, b) => a.on_time_rate_pct - b.on_time_rate_pct);
        const rows = rankedSuppliers.map((s) => [
          s.name,
          `${s.on_time_rate_pct}%`,
          `${s.avg_lead_time_days}d`,
          s.is_active ? 'ACTIVE' : 'INACTIVE',
        ]);
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### Supplier Delivery Reliability Comparison\n\n` +
            `Ordered from lowest to highest reliability score.` +
            liveFallbackNote,
          table: { columns: ['Supplier', 'Reliability', 'Avg Lead Time', 'Status'], rows },
          navigation_links: [{ label: 'Open Supplier Management', to: '/hospital/suppliers' }],
          verified_data_used: ['suppliers'],
          updated_context: { ...prevCtx, lastTopic: 'procurement' },
        };
      }

      // General procurement needs
      const needsProc = myPreds
        .filter((p) => p.risk_level === 'critical' || p.risk_level === 'high' || p.available_stock <= p.safety_stock)
        .sort((a, b) => (a.days_of_stock_remaining ?? 999) - (b.days_of_stock_remaining ?? 999));
      const topNeed = needsProc[0];
      const topNeedMed = topNeed ? ctx.medicines.find((m) => m.id === topNeed.medicine_id) : undefined;
      const topSupMap = topNeedMed ? supMeds.find((sm) => sm.medicine_id === topNeedMed.id) : undefined;
      const topSup = topSupMap ? allSuppliers.find((s) => s.id === topSupMap.supplier_id) : undefined;
      const rows = needsProc.slice(0, 8).map((p) => [
        `${p.generic_name} (${p.strength})`,
        `${p.available_stock}`,
        `${p.safety_stock}`,
        `${p.days_of_stock_remaining ?? 'N/A'}d`,
        p.has_delayed_replenishment ? 'PO Delayed' : 'Reorder Recommended',
      ]);
      return {
        id,
        role: 'assistant',
        timestamp: nowIso,
        status_mode: statusMode,
        data_timestamp: nowIso,
        content:
          `### Procurement & Replenishment Needs — ${myHospitalName}\n\n` +
          `- **Medicines Needing Replenishment:** ${needsProc.length}\n` +
          `- **Delayed Purchase Orders:** ${delayedPos.length}\n\n` +
          (topNeedMed
            ? `Highest priority is **${topNeedMed.generic_name} (${topNeedMed.strength})**. You can review network transfer options or prepare a Purchase Order draft below.`
            : `All tracked medicines are currently above safety stock.`) +
          liveFallbackNote,
        table: rows.length > 0 ? { columns: ['Medicine', 'Available', 'Safety Stock', 'Days Left', 'Action'], rows } : undefined,
        suggested_procurement: topNeedMed
          ? {
              medicine_id: topNeedMed.id,
              medicine_name: `${topNeedMed.generic_name} (${topNeedMed.strength})`,
              suggested_qty: Math.max(100, Math.ceil((topNeed?.avg_daily_consumption ?? 20) * 14)),
              supplier_id: topSup?.id,
              supplier_name: topSup?.name,
              reason: `Replenishment for ${topNeedMed.generic_name} (${topNeed?.days_of_stock_remaining ?? 'low'}d remaining).`,
            }
          : undefined,
        navigation_links: [{ label: 'Open Procurement & Suppliers', to: '/hospital/procurement' }],
        verified_data_used: ['stockout_predictions', 'purchase_orders', 'suppliers'],
        updated_context: { ...prevCtx, lastTopic: 'procurement', lastMedicineIds: needsProc.map((p) => p.medicine_id) },
      };
    }

    // 4. DEMAND FORECASTING QUESTIONS
    if (
      q.includes('forecast') ||
      q.includes('next month') ||
      q.includes('projected') ||
      q.includes('30-day demand') ||
      q.includes('supply gap') ||
      q.includes('assumption')
    ) {
      if (q.includes('assumption') || q.includes('limitation')) {
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### Demand Forecast Assumptions & Limitations\n\n` +
            `- **Source of Truth:** Uses historical daily consumption averages from verified consumption records (` +
            `${myConsumption.length} records at ${myHospitalName}).\n` +
            `- **Minimum History Guard:** Medicines with fewer than 3 days of recorded consumption withhold numeric days-remaining projections rather than guessing.\n` +
            `- **Limitations:** Does not automatically model sudden clinical outbreaks or unlogged manual issues unless consumption records are updated.` +
            liveFallbackNote,
          navigation_links: [{ label: 'Open Demand Forecasting', to: '/hospital/forecasting' }],
          verified_data_used: ['stockout_predictions', 'consumption_records'],
          updated_context: { ...prevCtx, lastTopic: 'forecasting' },
        };
      }

      const horizon = windowDays ?? 30;
      const forecastRows = myPreds
        .map((p) => {
          const projected = Math.round(p.avg_daily_consumption * horizon);
          const gap = Math.max(0, projected - p.available_stock);
          return { p, projected, gap };
        })
        .sort((a, b) => b.gap - a.gap)
        .slice(0, 8);

      const rows = forecastRows.map(({ p, projected, gap }) => [
        `${p.generic_name} (${p.strength})`,
        `${p.available_stock}`,
        `${p.avg_daily_consumption}/day`,
        `${projected}`,
        gap > 0 ? `${gap} deficit` : 'Covered',
      ]);
      return {
        id,
        role: 'assistant',
        timestamp: nowIso,
        status_mode: statusMode,
        data_timestamp: nowIso,
        content:
          `### Projected ${horizon}-Day Demand & Supply Gap — ${myHospitalName}\n\n` +
          `Calculated strictly from deterministic average daily consumption × ${horizon} days compared against current usable stock.` +
          liveFallbackNote,
        table: { columns: ['Medicine', 'Available', 'Avg Burn', `${horizon}d Demand`, 'Supply Gap'], rows },
        navigation_links: [{ label: 'Open Demand Forecasting', to: '/hospital/forecasting' }],
        verified_data_used: ['stockout_predictions', 'consumption_records', 'medicine_batches'],
        updated_context: {
          ...prevCtx,
          lastTopic: 'forecasting',
          lastMedicineIds: forecastRows.map((f) => f.p.medicine_id),
        },
      };
    }

    // 5. CONSUMPTION ANALYTICS QUESTIONS
    if (
      q.includes('consumption') ||
      q.includes('usage') ||
      q.includes('spike') ||
      q.includes('last month') ||
      q.includes('this month')
    ) {
      const unusual = myPreds.filter((p) => p.has_unusual_consumption);
      const byMed = new Map<string, number>();
      for (const c of myConsumption) {
        byMed.set(c.medicine_id, (byMed.get(c.medicine_id) ?? 0) + c.quantity_consumed);
      }
      const rankedUsage = [...myPreds].sort((a, b) => b.avg_daily_consumption - a.avg_daily_consumption).slice(0, 8);
      const rows = rankedUsage.map((p) => [
        `${p.generic_name} (${p.strength})`,
        `${p.avg_daily_consumption}/day`,
        `${byMed.get(p.medicine_id) ?? 0}`,
        p.has_unusual_consumption ? 'Spike Detected' : 'Normal',
      ]);
      const totalUnits = myConsumption.reduce((s, c) => s + c.quantity_consumed, 0);

      return {
        id,
        role: 'assistant',
        timestamp: nowIso,
        status_mode: statusMode,
        data_timestamp: nowIso,
        content:
          `### Historical Consumption Summary — ${myHospitalName}\n\n` +
          `- **Total Logged Consumption:** ${totalUnits.toLocaleString()} units across ${myConsumption.length} entries\n` +
          `- **Unusual Consumption Spikes:** ${unusual.length} medicine(s)${
            unusual.length > 0 ? ` (${unusual.map((u) => u.generic_name).join(', ')})` : ''
          }\n` +
          `- **Highest Daily Usage:** ${rankedUsage[0] ? `${rankedUsage[0].generic_name} (${rankedUsage[0].avg_daily_consumption}/day)` : 'N/A'}` +
          liveFallbackNote,
        table: rows.length > 0 ? { columns: ['Medicine', 'Avg Daily Usage', 'Logged Total', 'Trend'], rows } : undefined,
        navigation_links: [{ label: 'Open Consumption Analytics', to: '/hospital/consumption' }],
        verified_data_used: ['consumption_records', 'stockout_predictions'],
        updated_context: {
          ...prevCtx,
          lastTopic: 'consumption',
          lastMedicineIds: rankedUsage.map((r) => r.medicine_id),
        },
      };
    }

    // 6. INVENTORY QUERIES (Out-of-stock, below safety stock, highest stock, batch count, specific medicine stock)
    if (
      q.includes('out of stock') ||
      q.includes('zero stock') ||
      q.includes('below') ||
      q.includes('safety') ||
      q.includes('highest') ||
      q.includes('batch') ||
      q.includes('available') ||
      q.includes('how much') ||
      q.includes('reserved')
    ) {
      if (q.includes('out of stock') || q.includes('zero stock')) {
        const oos = ctx.medicines.filter(
          (m) => getMedicineAvailableForHospital(ctx.batches, ctx.hospitalId ?? '', m.id, todayIso).available === 0
        );
        const rows = oos.map((m) => [
          `${m.generic_name} (${m.strength})`,
          m.sku,
          m.clinical_criticality.replace('_', ' ').toUpperCase(),
          '0 available',
        ]);
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### Out-of-Stock Medicines — ${myHospitalName}\n\n` +
            (oos.length > 0
              ? `Found **${oos.length}** medicine(s) with **0 usable available stock** at ${myHospitalName}.`
              : `No medicines are currently at zero usable stock at ${myHospitalName}.`) +
            liveFallbackNote,
          table: rows.length > 0 ? { columns: ['Medicine', 'SKU', 'Criticality', 'Status'], rows } : undefined,
          navigation_links: [{ label: 'Open Medicine Inventory', to: '/hospital/inventory' }],
          verified_data_used: ['medicine_batches', 'medicines'],
          updated_context: { ...prevCtx, lastTopic: 'inventory', lastMedicineIds: oos.map((m) => m.id) },
        };
      }

      if (q.includes('below') || q.includes('safety')) {
        const below = ctx.medicines.filter((m) => {
          const st = getMedicineAvailableForHospital(ctx.batches, ctx.hospitalId ?? '', m.id, todayIso);
          return st.safetyFloor > 0 && st.available < st.safetyFloor;
        });
        const rows = below.map((m) => {
          const st = getMedicineAvailableForHospital(ctx.batches, ctx.hospitalId ?? '', m.id, todayIso);
          return [
            `${m.generic_name} (${m.strength})`,
            m.clinical_criticality.replace('_', ' ').toUpperCase(),
            `${st.available} ${m.unit}`,
            `${st.safetyFloor}`,
            `${st.safetyFloor - st.available} deficit`,
          ];
        });
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### Medicines Below Safety Stock — ${myHospitalName}\n\n` +
            (below.length > 0
              ? `Found **${below.length}** medicine(s) currently below their configured safety floor.`
              : `All tracked medicines are currently at or above safety stock.`) +
            liveFallbackNote,
          table: rows.length > 0 ? { columns: ['Medicine', 'Criticality', 'Available', 'Safety Floor', 'Deficit'], rows } : undefined,
          follow_up_prompts: ['Sort them by criticality', 'Which ones are likely to expire first?', 'Can another hospital help?'],
          navigation_links: [{ label: 'Open Medicine Inventory', to: '/hospital/inventory' }],
          verified_data_used: ['medicine_batches', 'medicines'],
          updated_context: { ...prevCtx, lastTopic: 'inventory', lastMedicineIds: below.map((m) => m.id) },
        };
      }

      if (resolvedMed) {
        const st = getMedicineAvailableForHospital(ctx.batches, ctx.hospitalId ?? '', resolvedMed.id, todayIso);
        const pred = myPreds.find((p) => p.medicine_id === resolvedMed.id);
        const rows = st.medBatches.map((b) => [
          b.batch_number,
          `${b.quantity_on_hand}`,
          `${b.quantity_reserved}`,
          `${b.quantity_quarantined}`,
          `${getBatchAvailable(b)}`,
          b.expiry_date,
        ]);
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### Verified Stock & Batch Details: ${resolvedMed.generic_name} (${resolvedMed.strength})\n\n` +
            `- **On-Hand Total:** \`${st.onHand} ${resolvedMed.unit}\` across **${st.medBatches.length}** batch(es)\n` +
            `- **Reserved:** \`${st.reserved}\` | **Quarantined:** \`${st.quarantined}\`\n` +
            `- **Usable Available (excl. reserved/quarantined/expired):** **${st.available} ${resolvedMed.unit}**\n` +
            `- **Stockout Risk:** **${(pred?.risk_level ?? 'low').toUpperCase()}** (${pred?.days_of_stock_remaining ?? 'N/A'} days remaining)` +
            liveFallbackNote,
          table: rows.length > 0 ? { columns: ['Batch', 'On Hand', 'Reserved', 'Quarantined', 'Usable Avail', 'Expiry'], rows } : undefined,
          follow_up_prompts: [`Can another hospital supply ${resolvedMed.generic_name}?`, `Why is ${resolvedMed.generic_name} at this risk level?`],
          navigation_links: [{ label: 'Open Medicine Inventory', to: '/hospital/inventory' }],
          verified_data_used: ['medicine_batches', 'medicines', 'stockout_predictions'],
          updated_context: { ...prevCtx, lastTopic: 'inventory', lastMedicineId: resolvedMed.id },
        };
      }

      // Highest stock or general available inventory
      const invSummary = ctx.medicines
        .map((m) => ({
          m,
          st: getMedicineAvailableForHospital(ctx.batches, ctx.hospitalId ?? '', m.id, todayIso),
        }))
        .filter((x) => x.st.medBatches.length > 0)
        .sort((a, b) => b.st.available - a.st.available);

      const rows = invSummary.slice(0, 8).map(({ m, st }) => [
        `${m.generic_name} (${m.strength})`,
        `${st.medBatches.length}`,
        `${st.onHand}`,
        `${st.reserved}`,
        `${st.available} ${m.unit}`,
      ]);
      return {
        id,
        role: 'assistant',
        timestamp: nowIso,
        status_mode: statusMode,
        data_timestamp: nowIso,
        content:
          `### Verified Available Inventory — ${myHospitalName}\n\n` +
          `Showing **${invSummary.length}** stocked medicine(s) ordered by usable available quantity (excluding reserved, damaged, quarantined, and expired stock).` +
          liveFallbackNote,
        table: { columns: ['Medicine', 'Batches', 'On Hand', 'Reserved', 'Usable Avail'], rows },
        navigation_links: [{ label: 'Open Medicine Inventory', to: '/hospital/inventory' }],
        verified_data_used: ['medicine_batches', 'medicines'],
        updated_context: { ...prevCtx, lastTopic: 'inventory', lastMedicineIds: invSummary.map((x) => x.m.id) },
      };
    }

    // 7. STOCKOUT INTELLIGENCE & WHAT-IF SPIKE
    if (q.includes('consumption increases') || q.includes('what if') || q.includes('if demand')) {
      const target =
        resolvedMed ??
        ctx.medicines.find((m) => m.id === myPreds.sort((a, b) => (a.days_of_stock_remaining ?? 999) - (b.days_of_stock_remaining ?? 999))[0]?.medicine_id);
      if (target) {
        const pred = myPreds.find((p) => p.medicine_id === target.id);
        const baseBurn = pred?.avg_daily_consumption ?? 0;
        const avail = pred?.available_stock ?? 0;
        const d25 = baseBurn > 0 ? (avail / (baseBurn * 1.25)).toFixed(1) : 'N/A';
        const d50 = baseBurn > 0 ? (avail / (baseBurn * 1.5)).toFixed(1) : 'N/A';
        return {
          id,
          role: 'assistant',
          timestamp: nowIso,
          status_mode: statusMode,
          data_timestamp: nowIso,
          content:
            `### Consumption Spike Sensitivity — ${target.generic_name} (${target.strength})\n\n` +
            `- **Current Usable Stock:** \`${avail} ${target.unit}\` | **Current Burn:** \`${baseBurn}/day\` (${pred?.days_of_stock_remaining ?? 'N/A'}d remaining)\n` +
            `- **If consumption increases +25%:** ~**${d25} days** remaining\n` +
            `- **If consumption increases +50%:** ~**${d50} days** remaining` +
            liveFallbackNote,
          navigation_links: [{ label: 'Open Stockout Intelligence', to: '/hospital/stockout' }],
          verified_data_used: ['stockout_predictions', 'medicine_batches'],
          updated_context: { ...prevCtx, lastTopic: 'stockout', lastMedicineId: target.id },
        };
      }
    }

    if (resolvedMed) {
      const myPred = myPreds.find((p) => p.medicine_id === resolvedMed.id);
      const sources = findNetworkMedicineSources(
        resolvedMed.id,
        ctx.hospitalId,
        ctx.hospitals,
        ctx.medicines,
        ctx.batches,
        ctx.consumptionRecords,
        ctx.purchaseOrders
      );
      const bestSource = sources.find((s) => s.max_safe_transferable_qty > 0);
      const recommendedQty = bestSource
        ? Math.min(bestSource.max_safe_transferable_qty, Math.max(40, Math.ceil((myPred?.avg_daily_consumption ?? 20) * 3)))
        : 0;
      const sourceLines = sources.slice(0, 4).map(
        (s) =>
          `- **${s.hospital_name} (${s.hospital_city})**: Available \`${s.available_stock}\`, Safety Floor \`${s.safety_stock}\` → **Safe Transferable: ${s.max_safe_transferable_qty} ${resolvedMed.unit}**`
      );
      return {
        id,
        role: 'assistant',
        timestamp: nowIso,
        status_mode: statusMode,
        data_timestamp: nowIso,
        content:
          `### Verified Shortage & Network Discovery: ${resolvedMed.generic_name} (${resolvedMed.strength})\n\n` +
          `**${myHospitalName} Status:**\n` +
          `- Available Stock: \`${myPred?.available_stock ?? 0} ${resolvedMed.unit}\` (Reserved: \`${myPred?.reserved_stock ?? 0}\`)\n` +
          `- Average Daily Consumption: \`${myPred?.avg_daily_consumption ?? 0}/day\`\n` +
          `- Days Remaining: **${myPred?.days_of_stock_remaining ?? 'N/A'} days** (Risk: **${(myPred?.risk_level ?? 'low').toUpperCase()}**)\n` +
          (myPred?.has_delayed_replenishment ? `- ⚠️ Active Purchase Order is **DELAYED**.\n` : '') +
          `\n**Verified Network Sources (Safety Stock Protected):**\n` +
          (sourceLines.length > 0 ? sourceLines.join('\n') : 'No partner hospitals currently hold surplus above safety stock.') +
          liveFallbackNote,
        sources,
        suggested_transfer:
          bestSource && recommendedQty > 0
            ? {
                source_hospital_id: bestSource.hospital_id,
                source_hospital_name: bestSource.hospital_name,
                medicine_id: resolvedMed.id,
                medicine_name: `${resolvedMed.generic_name} (${resolvedMed.strength})`,
                recommended_qty: recommendedQty,
                max_safe_qty: bestSource.max_safe_transferable_qty,
                reason: `Shortage risk at ${myHospitalName} (${myPred?.days_of_stock_remaining ?? '<3'}d remaining).`,
              }
            : undefined,
        navigation_links: [{ label: 'Open Stockout Intelligence', to: '/hospital/stockout' }],
        verified_data_used: ['medicine_batches', 'stockout_predictions', 'network_search_engine'],
        updated_context: { ...prevCtx, lastTopic: 'stockout', lastMedicineId: resolvedMed.id },
      };
    }

    // Default Hospital Stockout / Immediate Attention Overview
    const myCritical = myPreds
      .filter((p) => p.risk_level === 'critical' || p.risk_level === 'high')
      .sort((a, b) => (a.days_of_stock_remaining ?? 999) - (b.days_of_stock_remaining ?? 999));
    const rows = myCritical.slice(0, 8).map((p) => [
      `${p.generic_name} (${p.strength})`,
      p.clinical_criticality.replace('_', ' ').toUpperCase(),
      `${p.available_stock}`,
      `${p.avg_daily_consumption}/day`,
      `${p.days_of_stock_remaining ?? 'N/A'}d`,
      p.risk_level.toUpperCase(),
    ]);
    return {
      id,
      role: 'assistant',
      timestamp: nowIso,
      status_mode: statusMode,
      data_timestamp: nowIso,
      content:
        `### ${myHospitalName} — Verified Inventory Risk Brief\n\n` +
        `Found **${myCritical.length}** critical or high-risk medicine(s) needing attention. Ask follow-up questions about any medicine, expiry, consumption, procurement, or network transfers.` +
        liveFallbackNote,
      table: rows.length > 0 ? { columns: ['Medicine', 'Criticality', 'Available', 'Burn', 'Days Left', 'Risk'], rows } : undefined,
      follow_up_prompts: ['Sort them by criticality', 'Which medicines expire within 30 days?', 'Which medicines need procurement?'],
      navigation_links: [{ label: 'Open Stockout Intelligence', to: '/hospital/stockout' }],
      verified_data_used: ['stockout_predictions', 'medicine_batches'],
      updated_context: { ...prevCtx, lastTopic: 'stockout', lastMedicineIds: myCritical.map((c) => c.medicine_id) },
    };
  }

  // =========================================================================
  // CENTRAL NETWORK AI ASSISTANT (central_admin only)
  // =========================================================================
  const activeHospitals = ctx.hospitals.filter((h) => h.status === 'active');
  const criticalAll = ctx.predictions
    .filter((p) => p.risk_level === 'critical')
    .sort((a, b) => (a.days_of_stock_remaining ?? 999) - (b.days_of_stock_remaining ?? 999));
  const unusualAll = ctx.predictions.filter((p) => p.has_unusual_consumption);
  const nearExpiryAll = ctx.expiryRisks.filter((e) => e.can_redistribute && e.days_until_expiry <= (windowDays ?? 60));
  const allTransfers = ctx.transfers ?? [];
  const allPos = ctx.purchaseOrders;
  const allSuppliers = ctx.suppliers ?? [];
  const supMeds = ctx.supplierMedicines ?? [];

  // 1. Network Expiry Management
  if (q.includes('expir') || q.includes('wastage') || q.includes('cannot be redistributed')) {
    if (q.includes('cannot be redistributed') || q.includes('blocked')) {
      const blocked = ctx.expiryRisks.filter((e) => !e.can_redistribute && e.bucket !== 'safe');
      const rows = blocked.slice(0, 8).map((e) => [
        e.hospital_name,
        `${e.generic_name} (${e.strength})`,
        e.batch_number,
        `${e.quantity_available}`,
        e.redistribution_note,
      ]);
      return {
        id,
        role: 'assistant',
        timestamp: nowIso,
        status_mode: statusMode,
        data_timestamp: nowIso,
        content:
          `### Non-Redistributable Network Batches (${blocked.length})\n\n` +
          `Expired, quarantined, damaged, recalled, and <14-day batches are blocked from inter-hospital transfers.` +
          liveFallbackNote,
        table: rows.length > 0 ? { columns: ['Hospital', 'Medicine', 'Batch', 'Qty', 'Block Reason'], rows } : undefined,
        navigation_links: [{ label: 'Open Network Expiry View', to: '/admin/expiry' }],
        verified_data_used: ['expiry_engine_fefo', 'medicine_batches'],
        updated_context: { ...prevCtx, lastTopic: 'admin_expiry' },
      };
    }

    const rows = nearExpiryAll.slice(0, 8).map((e) => [
      e.hospital_name,
      `${e.generic_name} (${e.strength})`,
      e.batch_number,
      `${e.quantity_available}`,
      `${e.days_until_expiry}d (${e.expiry_date})`,
    ]);
    return {
      id,
      role: 'assistant',
      timestamp: nowIso,
      status_mode: statusMode,
      data_timestamp: nowIso,
      content:
        `### Network-Wide Near-Expiry Redistribution Opportunities (≤${windowDays ?? 60} Days)\n\n` +
        `Found **${nearExpiryAll.length}** redistributable near-expiry batch(es) across participating hospitals.` +
        liveFallbackNote,
      table: rows.length > 0 ? { columns: ['Hospital', 'Medicine', 'Batch', 'Available', 'Expiry'], rows } : undefined,
      navigation_links: [{ label: 'Open Network Expiry View', to: '/admin/expiry' }],
      verified_data_used: ['expiry_engine_fefo', 'hospitals'],
      updated_context: { ...prevCtx, lastTopic: 'admin_expiry' },
    };
  }

  // 2. Network Redistribution & Rescue Plan
  if (q.includes('redistribut') || q.includes('surplus') || q.includes('donor') || q.includes('rescue') || q.includes('supply')) {
    const targetMed = mentionedMed ?? (prevCtx.lastMedicineId ? ctx.medicines.find((m) => m.id === prevCtx.lastMedicineId) : undefined);
    if (targetMed) {
      const donors = findNetworkMedicineSources(
        targetMed.id,
        null,
        ctx.hospitals,
        ctx.medicines,
        ctx.batches,
        ctx.consumptionRecords,
        ctx.purchaseOrders
      );
      const rows = donors.map((d) => [
        `${d.hospital_name} (${d.hospital_city})`,
        `${d.available_stock}`,
        `${d.safety_stock}`,
        `${d.max_safe_transferable_qty} ${targetMed.unit}`,
        d.earliest_valid_expiry ?? 'N/A',
      ]);
      return {
        id,
        role: 'assistant',
        timestamp: nowIso,
        status_mode: statusMode,
        data_timestamp: nowIso,
        content:
          `### Donor Hospital Comparison — ${targetMed.generic_name} (${targetMed.strength})\n\n` +
          `Calculated with safety stock + 7-day buffer protection.` +
          liveFallbackNote,
        table: rows.length > 0 ? { columns: ['Hospital', 'Available', 'Safety Floor', 'Max Safe Surplus', 'Earliest Expiry'], rows } : undefined,
        navigation_links: [{ label: 'Open Network Rescue Centre', to: '/admin/rescue' }],
        verified_data_used: ['network_search_engine', 'medicine_batches'],
        updated_context: { ...prevCtx, lastTopic: 'admin_redistribution', lastMedicineId: targetMed.id },
      };
    }

    const plans = criticalAll.slice(0, 5).map((p) =>
      buildShortageRescuePlan(p, ctx.hospitals, ctx.medicines, ctx.batches, ctx.consumptionRecords, ctx.purchaseOrders, allSuppliers, supMeds)
    );
    const rows = plans.map((pl) => {
      const topOpt = pl.rankedOptions[0];
      return [
        pl.prediction.hospital_name,
        `${pl.prediction.generic_name} (${pl.prediction.strength})`,
        `${pl.shortageQtyNeeded}`,
        topOpt ? topOpt.title : 'Procurement Needed',
        topOpt ? `${topOpt.score}/100` : 'N/A',
      ];
    });
    return {
      id,
      role: 'assistant',
      timestamp: nowIso,
      status_mode: statusMode,
      data_timestamp: nowIso,
      content:
        `### Network Redistribution & Rescue Feasibility\n\n` +
        `Evaluated **${plans.length}** top critical shortages against verified donor surplus using the deterministic rescue engine.` +
        liveFallbackNote,
      table: rows.length > 0 ? { columns: ['Recipient', 'Medicine', 'Needed', 'Top Ranked Option', 'Score'], rows } : undefined,
      navigation_links: [{ label: 'Open Network Rescue Centre', to: '/admin/rescue' }],
      verified_data_used: ['rescue_engine', 'network_search_engine', 'stockout_predictions'],
      updated_context: { ...prevCtx, lastTopic: 'admin_redistribution' },
    };
  }

  // 3. Network Procurement
  if (q.includes('procurement') || q.includes('supplier') || q.includes('single supplier') || q.includes('delay')) {
    const delayed = allPos.filter((po) => po.status === 'delayed');
    const singleSup = ctx.medicines.filter((m) => supMeds.filter((sm) => sm.medicine_id === m.id).length === 1);
    const rows = delayed.map((po) => {
      const hosp = ctx.hospitals.find((h) => h.id === po.hospital_id);
      const med = ctx.medicines.find((m) => m.id === po.medicine_id);
      const sup = allSuppliers.find((s) => s.id === po.supplier_id);
      return [po.po_number, hosp?.name ?? po.hospital_id, med?.generic_name ?? po.medicine_id, sup?.name ?? po.supplier_id, po.expected_delivery_date];
    });
    return {
      id,
      role: 'assistant',
      timestamp: nowIso,
      status_mode: statusMode,
      data_timestamp: nowIso,
      content:
        `### Network Procurement & Supplier Exposure\n\n` +
        `- **Delayed Purchase Orders Across Network:** ${delayed.length}\n` +
        `- **Single-Supplier Medicines:** ${singleSup.length} (${singleSup.slice(0, 4).map((m) => m.generic_name).join(', ')})\n` +
        `- **Emergency Procurement Candidates:** ${criticalAll.length} critical shortage(s)` +
        liveFallbackNote,
      table: rows.length > 0 ? { columns: ['PO Number', 'Hospital', 'Medicine', 'Supplier', 'Expected'], rows } : undefined,
      navigation_links: [{ label: 'Open Network Procurement', to: '/admin/procurement' }],
      verified_data_used: ['purchase_orders', 'suppliers', 'supplier_medicines'],
      updated_context: { ...prevCtx, lastTopic: 'admin_procurement' },
    };
  }

  // 4. Network Performance & Transfers
  if (q.includes('performance') || q.includes('completed transfer') || q.includes('contributed') || q.includes('redistribution activity')) {
    const completed = allTransfers.filter((t) => t.status === 'received');
    const contributorCounts = new Map<string, number>();
    for (const t of completed) {
      contributorCounts.set(t.source_hospital_id, (contributorCounts.get(t.source_hospital_id) ?? 0) + (t.approved_quantity ?? t.requested_quantity));
    }
    const rows = allTransfers.slice(0, 8).map((t) => {
      const reqH = ctx.hospitals.find((h) => h.id === t.requesting_hospital_id)?.name ?? t.requesting_hospital_id;
      const srcH = ctx.hospitals.find((h) => h.id === t.source_hospital_id)?.name ?? t.source_hospital_id;
      const med = ctx.medicines.find((m) => m.id === t.medicine_id)?.generic_name ?? t.medicine_id;
      return [t.request_code, med, srcH, reqH, `${t.requested_quantity}`, t.status.replace(/_/g, ' ').toUpperCase()];
    });
    return {
      id,
      role: 'assistant',
      timestamp: nowIso,
      status_mode: statusMode,
      data_timestamp: nowIso,
      content:
        `### Network Redistribution Performance\n\n` +
        `- **Total Logged Transfers:** ${allTransfers.length} (**${completed.length}** completed)\n` +
        `- **Participating Surplus Contributors:** ${contributorCounts.size} hospital(s)` +
        liveFallbackNote,
      table: rows.length > 0 ? { columns: ['Code', 'Medicine', 'From', 'To', 'Qty', 'Status'], rows } : undefined,
      navigation_links: [{ label: 'Open Simulation & Reports', to: '/admin/reports' }],
      verified_data_used: ['transfer_requests', 'hospitals'],
      updated_context: { ...prevCtx, lastTopic: 'admin_performance' },
    };
  }

  // 5. Network Reporting / Daily Summary / Hospital-Wise Risk Report
  if (q.includes('report') || q.includes('daily') || q.includes('alert') || q.includes('hospital-wise') || q.includes('most assistance')) {
    const rows = activeHospitals.map((h) => {
      const hPreds = ctx.predictions.filter((p) => p.hospital_id === h.id);
      const crit = hPreds.filter((p) => p.risk_level === 'critical').length;
      const high = hPreds.filter((p) => p.risk_level === 'high').length;
      const exp = ctx.expiryRisks.filter((e) => e.hospital_id === h.id && e.bucket !== 'safe').length;
      return [h.name, h.city, `${crit}`, `${high}`, `${exp}`];
    });
    return {
      id,
      role: 'assistant',
      timestamp: nowIso,
      status_mode: statusMode,
      data_timestamp: nowIso,
      content:
        `### Daily Network Hospital-Wise Inventory Risk Report\n\n` +
        `- **Active Hospitals:** ${activeHospitals.length}\n` +
        `- **Critical Alerts / Unread Notifications:** ${(ctx.notifications ?? []).filter((n) => !n.is_read).length}\n` +
        `- **Total Critical Shortages:** ${criticalAll.length}` +
        liveFallbackNote,
      table: { columns: ['Hospital', 'City', 'Critical', 'High Risk', 'Expiry Alerts'], rows },
      navigation_links: [{ label: 'Open Admin Overview', to: '/admin/overview' }],
      verified_data_used: ['hospitals', 'stockout_predictions', 'expiry_engine_fefo', 'notifications'],
      updated_context: { ...prevCtx, lastTopic: 'admin_report' },
    };
  }

  // Default Central Network Intelligence Summary
  const rows = criticalAll.slice(0, 8).map((p) => [
    p.hospital_name,
    `${p.generic_name} (${p.strength})`,
    `${p.available_stock}`,
    `${p.days_of_stock_remaining ?? 0}d`,
    p.risk_level.toUpperCase(),
  ]);

  return {
    id,
    role: 'assistant',
    timestamp: nowIso,
    status_mode: statusMode,
    data_timestamp: nowIso,
    content:
      `### Central Network Intelligence Summary\n\n` +
      `- **Active Hospitals:** ${activeHospitals.length}\n` +
      `- **Critical Shortages Across Network:** ${criticalAll.length}\n` +
      `- **Unusual Consumption Anomalies:** ${unusualAll.length}\n` +
      `- **Near-Expiry Redistributable Batches (≤60d):** ${nearExpiryAll.length}\n\n` +
      `*All figures are computed directly from verified inventory records. Transfers require explicit hospital & admin authorization.*` +
      liveFallbackNote,
    table: rows.length > 0 ? { columns: ['Hospital', 'Medicine', 'Available', 'Days Left', 'Risk'], rows } : undefined,
    follow_up_prompts: [
      'Generate a daily network shortage summary',
      'Which hospitals have medicines nearing expiry?',
      'Which medicines need emergency procurement?',
    ],
    navigation_links: [{ label: 'Open Network Rescue Centre', to: '/admin/rescue' }],
    verified_data_used: ['hospitals', 'stockout_predictions', 'expiry_engine_fefo'],
    updated_context: { ...prevCtx, lastTopic: 'admin_overview' },
  };
}
