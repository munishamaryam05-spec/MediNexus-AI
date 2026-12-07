import {
  ConsumptionRecord,
  Hospital,
  Medicine,
  MedicineBatch,
  NetworkMedicineSource,
  PurchaseOrder,
} from '@/types';
import { computeStockoutPrediction } from './predictionEngine';

/**
 * Searches verified network inventory for a given medicine across active hospitals
 * (excluding the requesting hospital) and calculates safe transferable quantities
 * without compromising the source hospital's safety stock or 7-day operational buffer.
 */
export function findNetworkMedicineSources(
  medicineId: string,
  excludingHospitalId: string | null,
  hospitals: Hospital[],
  medicines: Medicine[],
  batches: MedicineBatch[],
  consumptionRecords: ConsumptionRecord[],
  purchaseOrders: PurchaseOrder[],
  referenceDate: Date = new Date()
): NetworkMedicineSource[] {
  const medicine = medicines.find((m) => m.id === medicineId);
  if (!medicine) return [];

  const todayIso = referenceDate.toISOString().split('T')[0];
  const sources: NetworkMedicineSource[] = [];

  for (const hospital of hospitals) {
    if (hospital.status !== 'active') continue;
    if (excludingHospitalId && hospital.id === excludingHospitalId) continue;
    // Part D: Clinics without an authorized pharmacy or transfer participation cannot act as donor facilities
    if (hospital.facility_type === 'clinic' && hospital.has_pharmacy === false) continue;
    if (hospital.transfer_participation_enabled === false) continue;

    const hospBatches = batches.filter(
      (b) => b.hospital_id === hospital.id && b.medicine_id === medicineId
    );
    if (hospBatches.length === 0) continue;

    const hospConsumption = consumptionRecords.filter(
      (c) => c.hospital_id === hospital.id && c.medicine_id === medicineId
    );
    const hospPos = purchaseOrders.filter(
      (po) => po.hospital_id === hospital.id && po.medicine_id === medicineId
    );

    const prediction = computeStockoutPrediction({
      hospital,
      medicine,
      batches: hospBatches,
      consumptionRecords: hospConsumption,
      purchaseOrders: hospPos,
      referenceDate,
    });

    // Only valid, non-expired, non-quarantined, non-recalled batches can be transferred
    const validBatches = hospBatches
      .filter(
        (b) =>
          b.expiry_date >= todayIso &&
          b.recall_status !== 'recalled' &&
          b.recall_status !== 'under_investigation'
      )
      .map((b) => ({
        batch_id: b.id,
        batch_number: b.batch_number,
        expiry_date: b.expiry_date,
        available_qty: Math.max(
          0,
          b.quantity_on_hand - b.quantity_reserved - b.quantity_damaged - b.quantity_quarantined
        ),
      }))
      .filter((b) => b.available_qty > 0)
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date)); // FEFO order

    // Protect source hospital: keep safety stock + 7 days of average daily consumption
    const operationalBuffer = Math.ceil(prediction.avg_daily_consumption * 7);
    const protectedFloor = Math.max(prediction.safety_stock, operationalBuffer);
    const maxSafeTransferableQty = Math.max(0, prediction.available_stock - protectedFloor);

    sources.push({
      hospital_id: hospital.id,
      hospital_name: hospital.name,
      hospital_city: hospital.city,
      medicine_id: medicineId,
      total_on_hand: prediction.current_stock,
      reserved_stock: prediction.reserved_stock,
      safety_stock: prediction.safety_stock,
      available_stock: prediction.available_stock,
      avg_daily_consumption: prediction.avg_daily_consumption,
      days_of_stock_remaining: prediction.days_of_stock_remaining,
      max_safe_transferable_qty: maxSafeTransferableQty,
      earliest_valid_expiry: validBatches[0]?.expiry_date ?? null,
      batches: validBatches,
    });
  }

  return sources.sort((a, b) => b.max_safe_transferable_qty - a.max_safe_transferable_qty);
}
