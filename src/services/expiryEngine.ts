import { ExpiryRiskItem, Hospital, Medicine, MedicineBatch } from '@/types';
import { daysBetween } from '@/utils/formatters';

export function computeExpiryRisks(
  batches: MedicineBatch[],
  hospitals: Hospital[],
  medicines: Medicine[],
  referenceDate: Date = new Date()
): ExpiryRiskItem[] {
  const todayIso = referenceDate.toISOString().split('T')[0];
  const hospitalMap = new Map(hospitals.map((h) => [h.id, h]));
  const medicineMap = new Map(medicines.map((m) => [m.id, m]));

  // Group by hospital + medicine for FEFO priority ranking
  const grouped = new Map<string, MedicineBatch[]>();
  for (const b of batches) {
    const key = `${b.hospital_id}::${b.medicine_id}`;
    const list = grouped.get(key) ?? [];
    list.push(b);
    grouped.set(key, list);
  }

  const fefoRankMap = new Map<string, number>();
  for (const [, list] of grouped) {
    const sorted = [...list].sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
    sorted.forEach((b, idx) => fefoRankMap.set(b.id, idx + 1));
  }

  const results: ExpiryRiskItem[] = [];

  for (const batch of batches) {
    const hospital = hospitalMap.get(batch.hospital_id);
    const medicine = medicineMap.get(batch.medicine_id);
    if (!hospital || !medicine) continue;

    const available = Math.max(
      0,
      batch.quantity_on_hand - batch.quantity_reserved - batch.quantity_damaged - batch.quantity_quarantined
    );
    const daysUntil = daysBetween(todayIso, batch.expiry_date);

    let bucket: ExpiryRiskItem['bucket'] = 'safe';
    if (daysUntil < 0) bucket = 'expired';
    else if (daysUntil <= 7) bucket = '7_days';
    else if (daysUntil <= 30) bucket = '30_days';
    else if (daysUntil <= 60) bucket = '60_days';
    else if (daysUntil <= 90) bucket = '90_days';

    // Never recommend expired or quarantined stock for redistribution
    const isQuarantinedOnly = available === 0 && batch.quantity_quarantined > 0;
    const canRedistribute =
      daysUntil >= 14 && available > 0 && !isQuarantinedOnly && batch.quantity_damaged === 0;

    let redistributionNote = 'Safe shelf life — standard FEFO issue.';
    if (daysUntil < 0) {
      redistributionNote = 'EXPIRED: Strictly blocked from issue or redistribution. Quarantine & dispose per protocol.';
    } else if (batch.quantity_quarantined > 0 && available === 0) {
      redistributionNote = 'QUARANTINED: Blocked from redistribution.';
    } else if (daysUntil < 14) {
      redistributionNote = 'Expires in <14 days: Too short for inter-hospital transit; prioritize immediate local FEFO consumption.';
    } else if (daysUntil <= 90) {
      redistributionNote = `Eligible for FEFO redistribution to high-burn hospitals that can consume within ${daysUntil} days.`;
    }

    results.push({
      batch_id: batch.id,
      hospital_id: hospital.id,
      hospital_name: hospital.name,
      medicine_id: medicine.id,
      generic_name: medicine.generic_name,
      brand_name: medicine.brand_name,
      strength: medicine.strength,
      batch_number: batch.batch_number,
      quantity_available: available,
      quantity_quarantined: batch.quantity_quarantined,
      unit_cost: batch.unit_cost,
      value_at_risk: available * batch.unit_cost,
      expiry_date: batch.expiry_date,
      days_until_expiry: daysUntil,
      bucket,
      fefo_priority: fefoRankMap.get(batch.id) ?? 1,
      can_redistribute: canRedistribute,
      redistribution_note: redistributionNote,
    });
  }

  return results.sort((a, b) => a.days_until_expiry - b.days_until_expiry);
}
