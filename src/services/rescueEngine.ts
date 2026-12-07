import {
  ConsumptionRecord,
  Hospital,
  Medicine,
  MedicineBatch,
  NetworkMedicineSource,
  PurchaseOrder,
  StockoutPrediction,
  Supplier,
  SupplierMedicine,
} from '@/types';
import { findNetworkMedicineSources } from './networkSearchEngine';

export interface RescueOption {
  id: string;
  type: 'redistribution' | 'emergency_procurement';
  title: string;
  donorHospitalId?: string;
  donorHospitalName?: string;
  donorCity?: string;
  batchNumber?: string;
  batchExpiry?: string | null;
  supplierName?: string;
  feasibleQty: number;
  estimatedLeadDays: number;
  score: number; // 0-100 transparent deterministic score
  scoreBreakdown: string;
  reason: string;
  expectedBenefits: string;
  potentialRisks: string;
  donorDaysRemainingAfter?: number | null;
  dataFreshness: string;
  confidenceNote: string;
}

export interface ShortageRescuePlan {
  prediction: StockoutPrediction;
  shortageQtyNeeded: number;
  donorSources: NetworkMedicineSource[];
  rankedOptions: RescueOption[];
}

export function buildShortageRescuePlan(
  prediction: StockoutPrediction,
  hospitals: Hospital[],
  medicines: Medicine[],
  batches: MedicineBatch[],
  consumptionRecords: ConsumptionRecord[],
  purchaseOrders: PurchaseOrder[],
  suppliers: Supplier[],
  supplierMedicines: SupplierMedicine[]
): ShortageRescuePlan {
  const targetDays = 7;
  const burn = Math.max(1, prediction.avg_daily_consumption);
  const shortageQtyNeeded = Math.max(20, Math.ceil(burn * targetDays - prediction.available_stock));

  const donorSources = findNetworkMedicineSources(
    prediction.medicine_id,
    prediction.hospital_id,
    hospitals,
    medicines,
    batches,
    consumptionRecords,
    purchaseOrders
  );

  const rankedOptions: RescueOption[] = [];

  const severityBonus =
    prediction.risk_level === 'critical' ? 25 : prediction.risk_level === 'high' ? 18 : 10;
  const criticalityBonus =
    prediction.clinical_criticality === 'life_saving'
      ? 20
      : prediction.clinical_criticality === 'essential'
      ? 15
      : 8;

  for (const src of donorSources) {
    if (src.max_safe_transferable_qty <= 0) continue;

    const feasibleQty = Math.min(shortageQtyNeeded, src.max_safe_transferable_qty);
    const coverageRatio = Math.min(1, feasibleQty / shortageQtyNeeded);
    const qtyScore = Math.round(coverageRatio * 30);
    const donorBurn = Math.max(0.5, src.avg_daily_consumption);
    const donorDaysAfter = Number(((src.available_stock - feasibleQty) / donorBurn).toFixed(1));
    const donorImpactScore = donorDaysAfter >= 14 ? 15 : donorDaysAfter >= 7 ? 10 : 4;
    const expiryScore = src.earliest_valid_expiry ? 10 : 5;
    const totalScore = Math.min(100, severityBonus + criticalityBonus + qtyScore + donorImpactScore + expiryScore);

    const topBatch = src.batches[0];
    rankedOptions.push({
      id: `redist-${src.hospital_id}`,
      type: 'redistribution',
      title: `Inter-Hospital Transfer from ${src.hospital_name}`,
      donorHospitalId: src.hospital_id,
      donorHospitalName: src.hospital_name,
      donorCity: src.hospital_city,
      batchNumber: topBatch?.batch_number || 'FEFO Batch',
      batchExpiry: src.earliest_valid_expiry,
      feasibleQty,
      estimatedLeadDays: 1,
      score: totalScore,
      scoreBreakdown: `Severity(${severityBonus}) + Criticality(${criticalityBonus}) + Qty(${qtyScore}) + DonorSafety(${donorImpactScore}) + Expiry(${expiryScore})`,
      reason: `${src.hospital_name} holds ${src.available_stock} usable units (${src.max_safe_transferable_qty} safely transferable above safety stock ${src.safety_stock} + 7d buffer).`,
      expectedBenefits: `Covers ${Math.round(coverageRatio * 100)}% of 7-day emergency need within ~24h while keeping donor at ${donorDaysAfter}d cover.`,
      potentialRisks:
        donorDaysAfter < 10
          ? `Donor remaining cover drops to ${donorDaysAfter} days; monitor donor consumption.`
          : 'Requires source hospital approval, cold-chain/courier dispatch, and destination receipt confirmation.',
      donorDaysRemainingAfter: donorDaysAfter,
      dataFreshness: prediction.last_updated_at,
      confidenceNote: prediction.insufficient_data
        ? 'Low confidence: destination has <3 days consumption history.'
        : 'Verified inventory & deterministic safety-stock floor.',
    });
  }

  // Emergency Supplier Procurement Comparison Option
  const supMed = supplierMedicines.find((sm) => sm.medicine_id === prediction.medicine_id);
  const supplier = suppliers.find((s) => s.id === supMed?.supplier_id) ?? suppliers[0];
  if (supplier) {
    const leadDays = supMed?.lead_time_days ?? supplier.avg_lead_time_days;
    const leadPenalty = leadDays > (prediction.days_of_stock_remaining ?? 0) ? 5 : 18;
    const procScore = Math.min(95, severityBonus + criticalityBonus + leadPenalty + 15);
    rankedOptions.push({
      id: `proc-${supplier.id}`,
      type: 'emergency_procurement',
      title: `Emergency Purchase Order — ${supplier.name}`,
      supplierName: supplier.name,
      feasibleQty: Math.max(supMed?.min_order_qty ?? 50, shortageQtyNeeded),
      estimatedLeadDays: leadDays,
      score: procScore,
      scoreBreakdown: `Severity(${severityBonus}) + Criticality(${criticalityBonus}) + LeadFeasibility(${leadPenalty}) + Reliability(15)`,
      reason: `External procurement from ${supplier.name} (${supplier.on_time_rate_pct}% on-time SLA, ${leadDays}d lead time).`,
      expectedBenefits: `Replenishes full target stock without drawing from partner hospitals.`,
      potentialRisks:
        prediction.days_of_stock_remaining !== null && leadDays > prediction.days_of_stock_remaining
          ? `Lead time (${leadDays}d) exceeds remaining stock (${prediction.days_of_stock_remaining}d) — stockout may occur before delivery.`
          : 'Requires Procurement Officer & Hospital Admin PO approval.',
      dataFreshness: prediction.last_updated_at,
      confidenceNote: `Based on supplier SLA (${supplier.on_time_rate_pct}% on-time).`,
    });
  }

  rankedOptions.sort((a, b) => b.score - a.score);

  return {
    prediction,
    shortageQtyNeeded,
    donorSources,
    rankedOptions,
  };
}
