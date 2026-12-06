import {
  ChatMessage,
  ConsumptionRecord,
  ExpiryRiskItem,
  Hospital,
  Medicine,
  MedicineBatch,
  PurchaseOrder,
  StockoutPrediction,
} from '@/types';
import { DATA_MODE, supabase } from '@/integrations/supabase/client';
import { findNetworkMedicineSources } from './networkSearchEngine';

export interface AiQueryContext {
  mode: 'hospital' | 'admin';
  hospitalId: string | null;
  hospitals: Hospital[];
  medicines: Medicine[];
  batches: MedicineBatch[];
  consumptionRecords: ConsumptionRecord[];
  purchaseOrders: PurchaseOrder[];
  predictions: StockoutPrediction[];
  expiryRisks: ExpiryRiskItem[];
}

export async function queryMediNexusAi(
  prompt: string,
  ctx: AiQueryContext
): Promise<ChatMessage> {
  const nowIso = new Date().toISOString();
  const id = `msg-${Date.now()}`;

  // If live Supabase mode, call secure Edge Function (Gemini API key stays server-side)
  if (DATA_MODE === 'supabase' && supabase) {
    try {
      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          prompt,
          mode: ctx.mode,
          hospitalId: ctx.hospitalId,
        },
      });
      if (!error && data?.reply) {
        return {
          id,
          role: 'assistant',
          content: data.reply,
          timestamp: nowIso,
          sources: data.sources,
          suggested_transfer: data.suggested_transfer,
          verified_data_used: data.verified_data_used,
        };
      }
    } catch {
      // Fall through to deterministic grounded fallback if edge function unavailable
    }
  }

  // Deterministic grounded AI synthesis using ONLY verified state
  const q = prompt.toLowerCase();

  // Check if user is asking about a specific medicine
  const matchedMed = ctx.medicines.find(
    (m) =>
      q.includes(m.generic_name.toLowerCase()) ||
      q.includes(m.brand_name.toLowerCase()) ||
      q.includes(m.sku.toLowerCase())
  );

  if (ctx.mode === 'hospital') {
    const myHospital = ctx.hospitals.find((h) => h.id === ctx.hospitalId);
    const myPreds = ctx.predictions.filter((p) => p.hospital_id === ctx.hospitalId);
    const myCritical = myPreds
      .filter((p) => p.risk_level === 'critical' || p.risk_level === 'high')
      .sort((a, b) => (a.days_of_stock_remaining ?? 999) - (b.days_of_stock_remaining ?? 999));

    const targetMed =
      matchedMed ??
      (q.includes('shortage') || q.includes('risk') || q.includes('stockout') || q.includes('meropenem') || q.includes('find')
        ? ctx.medicines.find((m) => m.id === myCritical[0]?.medicine_id)
        : undefined);

    if (q.includes('expir')) {
      const myExp = ctx.expiryRisks.filter((e) => e.hospital_id === ctx.hospitalId && e.bucket !== 'safe');
      const lines = myExp.slice(0, 5).map(
        (e) =>
          `- **${e.generic_name} (${e.strength})** • Batch \`${e.batch_number || 'MISSING'}\` • ${e.quantity_available} avail • ${
            e.days_until_expiry < 0 ? 'EXPIRED' : `Expires in ${e.days_until_expiry}d`
          } (${e.redistribution_note})`
      );
      return {
        id,
        role: 'assistant',
        timestamp: nowIso,
        content:
          `### Verified Expiry Risk Summary — ${myHospital?.name}\n\n` +
          (lines.length > 0
            ? lines.join('\n')
            : 'No batches are expiring within 90 days.') +
          `\n\n*Policy Check: Expired or quarantined stock is strictly excluded from redistribution.*`,
        verified_data_used: ['medicine_batches', 'expiry_engine_fefo'],
      };
    }

    if (targetMed) {
      const myPred = myPreds.find((p) => p.medicine_id === targetMed.id);
      const sources = findNetworkMedicineSources(
        targetMed.id,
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
          `- **${s.hospital_name} (${s.hospital_city})**: On-hand \`${s.total_on_hand}\`, Reserved \`${s.reserved_stock}\`, Safety Floor \`${s.safety_stock}\`, Available \`${s.available_stock}\` → **Safe Transferable: ${s.max_safe_transferable_qty} ${targetMed.unit}** (Earliest valid expiry: ${s.earliest_valid_expiry ?? 'N/A'})`
      );

      return {
        id,
        role: 'assistant',
        timestamp: nowIso,
        content:
          `### Verified Shortage & Network Discovery: ${targetMed.generic_name} (${targetMed.strength})\n\n` +
          `**${myHospital?.name} Status:**\n` +
          `- Available Stock: \`${myPred?.available_stock ?? 0} ${targetMed.unit}\` (Reserved: \`${myPred?.reserved_stock ?? 0}\`)\n` +
          `- Average Daily Consumption: \`${myPred?.avg_daily_consumption ?? 0}/day\`\n` +
          `- Days Remaining: **${myPred?.days_of_stock_remaining ?? 'N/A'} days** (Risk: **${(myPred?.risk_level ?? 'low').toUpperCase()}**)\n` +
          (myPred?.has_delayed_replenishment ? `- ⚠️ Active Purchase Order is **DELAYED**.\n` : '') +
          `\n**Verified Network Sources (Safety Stock Protected):**\n` +
          (sourceLines.length > 0 ? sourceLines.join('\n') : 'No partner hospitals currently hold surplus above safety stock.') +
          (bestSource
            ? `\n\n**Recommendation:** Request **${recommendedQty} ${targetMed.unit}** from **${bestSource.hospital_name}** using the confirmation card below. Transfers require source hospital approval (and Central Admin approval if emergency/≥100 units).`
            : `\n\n**Recommendation:** No safe network surplus found. Initiate an expedited Purchase Order.`),
        sources,
        suggested_transfer:
          bestSource && recommendedQty > 0
            ? {
                source_hospital_id: bestSource.hospital_id,
                source_hospital_name: bestSource.hospital_name,
                medicine_id: targetMed.id,
                medicine_name: `${targetMed.generic_name} (${targetMed.strength})`,
                recommended_qty: recommendedQty,
                max_safe_qty: bestSource.max_safe_transferable_qty,
                reason: `Critical shortage at ${myHospital?.name} (${myPred?.days_of_stock_remaining ?? '<3'}d remaining). Verified surplus at ${bestSource.hospital_name}.`,
              }
            : undefined,
        verified_data_used: ['medicine_batches', 'stockout_predictions', 'network_search_engine'],
      };
    }

    // General Hospital Risk Summary
    const critLines = myCritical.slice(0, 5).map(
      (p) =>
        `- **${p.generic_name} (${p.strength})**: \`${p.available_stock}\` avail • \`${p.avg_daily_consumption}/day\` • **${p.days_of_stock_remaining ?? 'N/A'}d left** (${p.risk_level.toUpperCase()})`
    );
    return {
      id,
      role: 'assistant',
      timestamp: nowIso,
      content:
        `### ${myHospital?.name} — Verified Inventory Risk Brief\n\n` +
        `**Critical & High-Risk Medicines (${myCritical.length}):**\n` +
        (critLines.length > 0 ? critLines.join('\n') : 'No critical or high-risk shortages detected.') +
        `\n\nAsk me to search network availability for any medicine (e.g. *"Search network for Meropenem"*).`,
      verified_data_used: ['stockout_predictions', 'medicine_batches'],
    };
  }

  // ADMIN AI ASSISTANT
  const criticalAll = ctx.predictions
    .filter((p) => p.risk_level === 'critical')
    .sort((a, b) => (a.days_of_stock_remaining ?? 999) - (b.days_of_stock_remaining ?? 999));
  const unusualAll = ctx.predictions.filter((p) => p.has_unusual_consumption);
  const nearExpiryAll = ctx.expiryRisks.filter((e) => e.can_redistribute && e.days_until_expiry <= 60);

  if (q.includes('expir')) {
    const lines = nearExpiryAll.slice(0, 6).map(
      (e) =>
        `- **${e.hospital_name}**: ${e.generic_name} (Batch \`${e.batch_number}\`) — \`${e.quantity_available}\` units expiring in **${e.days_until_expiry}d**`
    );
    return {
      id,
      role: 'assistant',
      timestamp: nowIso,
      content:
        `### Network-Wide Near-Expiry Redistribution Opportunities (≤60 Days)\n\n` +
        (lines.length > 0 ? lines.join('\n') : 'No near-expiry redistributable batches found.') +
        `\n\n*Note: Expired and quarantined batches are automatically excluded.*`,
      verified_data_used: ['expiry_engine_fefo', 'hospitals'],
    };
  }

  const critSummary = criticalAll.slice(0, 6).map(
    (p) =>
      `- **${p.hospital_name}** — ${p.generic_name} (${p.strength}): \`${p.available_stock}\` avail, **${p.days_of_stock_remaining ?? 0}d left**`
  );

  return {
    id,
    role: 'assistant',
    timestamp: nowIso,
    content:
      `### Central Network Intelligence Summary\n\n` +
      `- **Active Hospitals:** ${ctx.hospitals.filter((h) => h.status === 'active').length}\n` +
      `- **Critical Shortages Across Network:** ${criticalAll.length}\n` +
      `- **Unusual Consumption Anomalies:** ${unusualAll.length}\n` +
      `- **Near-Expiry Redistributable Batches (≤60d):** ${nearExpiryAll.length}\n\n` +
      `**Top Priority Shortages:**\n${critSummary.join('\n')}\n\n` +
      `*All figures are computed directly from verified inventory records. Transfers require explicit hospital & admin authorization.*`,
    verified_data_used: ['hospitals', 'stockout_predictions', 'expiry_engine_fefo'],
  };
}
