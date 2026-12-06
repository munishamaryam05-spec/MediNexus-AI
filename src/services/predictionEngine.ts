import {
  ConsumptionRecord,
  Hospital,
  Medicine,
  MedicineBatch,
  PurchaseOrder,
  RiskLevel,
  StockoutPrediction,
} from '@/types';
import { addDaysIso } from '@/utils/formatters';

export interface PredictionInput {
  hospital: Hospital;
  medicine: Medicine;
  batches: MedicineBatch[];
  consumptionRecords: ConsumptionRecord[];
  purchaseOrders: PurchaseOrder[];
  referenceDate?: Date;
}

const SEASONAL_FACTORS_BY_CATEGORY: Record<string, number> = {
  'Antibiotics': 1.08,
  'Respiratory': 1.15,
  'Critical Care': 1.05,
  'Cardiovascular': 1.0,
  'Endocrinology': 1.0,
  'Analgesics': 1.02,
  'IV Fluids': 1.1,
  'Emergency': 1.05,
  'Oncology': 1.0,
  'Vaccines': 1.04,
};

export function computeStockoutPrediction(input: PredictionInput): StockoutPrediction {
  const { hospital, medicine, batches, consumptionRecords, purchaseOrders, referenceDate = new Date() } = input;
  const todayIso = referenceDate.toISOString().split('T')[0];

  const validBatches = batches.filter((b) => b.expiry_date >= todayIso);
  const expiredBatches = batches.filter((b) => b.expiry_date < todayIso);

  const currentStock = validBatches.reduce((sum, b) => sum + b.quantity_on_hand, 0);
  const reservedStock = validBatches.reduce((sum, b) => sum + b.quantity_reserved, 0);
  const damagedOrQuarantined =
    batches.reduce((sum, b) => sum + b.quantity_damaged + b.quantity_quarantined, 0) +
    expiredBatches.reduce((sum, b) => sum + b.quantity_on_hand, 0);

  const availableStock = Math.max(0, currentStock - reservedStock - validBatches.reduce((s, b) => s + b.quantity_damaged + b.quantity_quarantined, 0));

  const reorderPoint = batches.length > 0 ? Math.max(...batches.map((b) => b.reorder_point)) : 100;
  const safetyStock = batches.length > 0 ? Math.max(...batches.map((b) => b.safety_stock)) : 50;
  const minStockLevel = batches.length > 0 ? Math.max(...batches.map((b) => b.min_stock_level)) : 80;
  const leadTimeDays = batches.length > 0 ? Math.max(...batches.map((b) => b.supplier_lead_time_days)) : 5;

  const incomingSupply = purchaseOrders
    .filter((po) => ['approved', 'ordered', 'delayed'].includes(po.status))
    .reduce((sum, po) => sum + po.quantity, 0);

  const hasDelayedReplenishment = purchaseOrders.some((po) => po.status === 'delayed');

  // Sort consumption chronologically
  const sortedConsumption = [...consumptionRecords].sort((a, b) => a.date.localeCompare(b.date));
  const dataQualityWarnings: string[] = [];

  if (batches.some((b) => !b.batch_number || !b.expiry_date)) {
    dataQualityWarnings.push('One or more batches are missing batch numbers or expiry dates.');
  }
  if (expiredBatches.length > 0) {
    dataQualityWarnings.push(`${expiredBatches.length} expired batch(es) excluded from usable available stock.`);
  }

  const insufficientData = sortedConsumption.length < 3;
  if (insufficientData) {
    dataQualityWarnings.push(
      `Insufficient consumption history (${sortedConsumption.length} day(s) recorded; minimum 3 days required for reliable forecast).`
    );
  }

  const last7 = sortedConsumption.slice(-7);
  const last30 = sortedConsumption.slice(-30);

  const recent7dAvg =
    last7.length > 0 ? last7.reduce((s, r) => s + r.quantity_consumed, 0) / last7.length : 0;
  const historical30dAvg =
    last30.length > 0 ? last30.reduce((s, r) => s + r.quantity_consumed, 0) / last30.length : 0;

  const seasonalFactor = SEASONAL_FACTORS_BY_CATEGORY[medicine.category] ?? 1.0;

  // Weighted average: 60% recent 7d, 40% historical 30d, adjusted by seasonal factor
  const baseDailyAvg =
    historical30dAvg > 0
      ? recent7dAvg * 0.6 + historical30dAvg * 0.4
      : recent7dAvg;
  const avgDailyConsumption = Number((baseDailyAvg * seasonalFactor).toFixed(2));

  // Detect unusual consumption spike (> 45% above 30d average)
  const hasUnusualConsumption =
    historical30dAvg > 0 && recent7dAvg > historical30dAvg * 1.45;

  let daysRemaining: number | null = null;
  let predictedStockoutDate: string | null = null;

  if (!insufficientData && avgDailyConsumption > 0) {
    daysRemaining = Number((availableStock / avgDailyConsumption).toFixed(1));
    predictedStockoutDate = addDaysIso(referenceDate, Math.floor(daysRemaining));
  } else if (!insufficientData && avgDailyConsumption === 0 && availableStock === 0) {
    daysRemaining = 0;
    predictedStockoutDate = todayIso;
  }

  let riskLevel: RiskLevel = 'low';
  if (availableStock === 0) {
    riskLevel = 'critical';
  } else if (daysRemaining !== null) {
    if (daysRemaining <= 3 || availableStock <= safetyStock * 0.5) {
      riskLevel = 'critical';
    } else if (daysRemaining <= 7 || availableStock <= safetyStock || daysRemaining <= leadTimeDays) {
      riskLevel = 'high';
    } else if (daysRemaining <= 15 || availableStock <= reorderPoint) {
      riskLevel = 'moderate';
    } else {
      riskLevel = 'low';
    }
  } else if (availableStock <= minStockLevel) {
    riskLevel = 'high';
  }

  let recommendedAction = 'Monitor routine consumption.';
  if (availableStock === 0) {
    recommendedAction = 'URGENT: Out of stock. Initiate emergency network transfer immediately and place expedited PO.';
  } else if (riskLevel === 'critical') {
    recommendedAction = `CRITICAL: Stockout in ${daysRemaining ?? '<3'} days. Search network for immediate redistribution before supplier lead time (${leadTimeDays}d).`;
  } else if (riskLevel === 'high') {
    recommendedAction = `HIGH RISK: Below safety/lead-time threshold (${leadTimeDays}d lead time). Request network transfer or trigger immediate reorder.`;
  } else if (riskLevel === 'moderate') {
    recommendedAction = `MODERATE: Approaching reorder point (${reorderPoint} ${medicine.unit}). Prepare purchase order or check near-expiry surplus in network.`;
  }

  const calculationDetails = insufficientData
    ? `Available Stock = ${availableStock} ${medicine.unit} (On-hand ${currentStock} - Reserved ${reservedStock}). Prediction withheld due to insufficient consumption records (<3 days).`
    : `Days Remaining = Available (${availableStock}) / Adjusted Daily Burn (${avgDailyConsumption}/day) = ${daysRemaining ?? 'N/A'} days. [7d avg: ${recent7dAvg.toFixed(1)}, 30d avg: ${historical30dAvg.toFixed(1)}, Seasonal: ×${seasonalFactor}]`;

  const explanationParts: string[] = [];
  if (availableStock === 0) {
    explanationParts.push('Zero usable stock remaining after accounting for reserved and quarantined units.');
  } else if (daysRemaining !== null) {
    explanationParts.push(`At ${avgDailyConsumption} ${medicine.unit}/day, current usable stock covers ${daysRemaining} days.`);
  }
  if (hasUnusualConsumption) {
    explanationParts.push(`Unusual consumption spike detected: 7-day average (${recent7dAvg.toFixed(1)}/day) is >45% above 30-day baseline (${historical30dAvg.toFixed(1)}/day).`);
  }
  if (hasDelayedReplenishment) {
    explanationParts.push('Active purchase order is marked delayed, increasing stockout exposure.');
  }
  if (incomingSupply > 0) {
    explanationParts.push(`${incomingSupply} ${medicine.unit} incoming via active purchase orders.`);
  }

  const lastUpdatedAt =
    batches.length > 0
      ? batches.reduce((latest, b) => (b.last_updated_at > latest ? b.last_updated_at : latest), batches[0].last_updated_at)
      : new Date().toISOString();

  return {
    hospital_id: hospital.id,
    hospital_name: hospital.name,
    medicine_id: medicine.id,
    generic_name: medicine.generic_name,
    brand_name: medicine.brand_name,
    strength: medicine.strength,
    dosage_form: medicine.dosage_form,
    category: medicine.category,
    clinical_criticality: medicine.clinical_criticality,
    current_stock: currentStock,
    reserved_stock: reservedStock,
    damaged_or_quarantined: damagedOrQuarantined,
    available_stock: availableStock,
    avg_daily_consumption: avgDailyConsumption,
    recent_7d_avg: Number(recent7dAvg.toFixed(2)),
    historical_30d_avg: Number(historical30dAvg.toFixed(2)),
    seasonal_factor: seasonalFactor,
    days_of_stock_remaining: daysRemaining,
    predicted_stockout_date: predictedStockoutDate,
    reorder_point: reorderPoint,
    safety_stock: safetyStock,
    min_stock_level: minStockLevel,
    incoming_supply: incomingSupply,
    supplier_lead_time_days: leadTimeDays,
    risk_level: riskLevel,
    recommended_action: recommendedAction,
    explanation: explanationParts.join(' ') || 'Stock levels are within healthy operating parameters.',
    calculation_details: calculationDetails,
    has_unusual_consumption: hasUnusualConsumption,
    has_delayed_replenishment: hasDelayedReplenishment,
    insufficient_data: insufficientData,
    data_quality_warnings: dataQualityWarnings,
    last_updated_at: lastUpdatedAt,
  };
}
