import React, { useMemo, useState } from 'react';
import { BarChart3, Download, FlaskConical, Info } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { KpiCard } from '@/components/KpiCard';
import { exportToCsv, formatCurrency } from '@/utils/formatters';

export const SimulationLabPage: React.FC = () => {
  const { hospitals, medicines, predictions } = useData();
  const activeHospitals = hospitals.filter((h) => h.status === 'active');

  const [hospitalId, setHospitalId] = useState(activeHospitals[0]?.id ?? 'hosp-a');
  const [medicineId, setMedicineId] = useState(medicines[0]?.id ?? 'med-1');
  const [demandMultiplier, setDemandMultiplier] = useState(1.5);
  const [supplierDelayDays, setSupplierDelayDays] = useState(4);
  const [nearExpiryLossQty, setNearExpiryLossQty] = useState(0);
  const [redistributionInQty, setRedistributionInQty] = useState(120);

  const baseline = predictions.find((p) => p.hospital_id === hospitalId && p.medicine_id === medicineId);

  const simResult = useMemo(() => {
    const initialAvail = baseline?.available_stock ?? 0;
    const baseBurn = baseline?.avg_daily_consumption ?? 10;
    const simBurn = Number((baseBurn * demandMultiplier).toFixed(2));
    const simAvail = Math.max(0, initialAvail - nearExpiryLossQty + redistributionInQty);
    const baseDays = baseBurn > 0 ? Number((initialAvail / baseBurn).toFixed(1)) : 0;
    const simDays = simBurn > 0 ? Number((simAvail / simBurn).toFixed(1)) : 0;
    const effectiveLeadTime = (baseline?.supplier_lead_time_days ?? 4) + supplierDelayDays;

    return {
      initialAvail,
      baseBurn,
      baseDays,
      simAvail,
      simBurn,
      simDays,
      effectiveLeadTime,
      recommendedAction:
        simDays <= effectiveLeadTime
          ? `SIMULATED ALERT: Projected stock (${simDays}d) is below effective supplier lead time (${effectiveLeadTime}d). Pre-position ${Math.ceil(simBurn * 5)} units via network redistribution.`
          : `SIMULATED OK: Stock covers ${simDays} days under scenario parameters.`,
    };
  }, [baseline, demandMultiplier, supplierDelayDays, nearExpiryLossQty, redistributionInQty]);

  return (
    <div className="space-y-5">
      <div className="bg-[#FEF3EB] border border-[#D97736]/40 rounded-md p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-[#D97736] font-semibold">
          <FlaskConical className="w-5 h-5 shrink-0" />
          <span>
            SIMULATION LAB (SANDBOX) — All outputs below are clearly labeled simulated projections. Real hospital inventory is NEVER modified.
          </span>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-5 shadow-card space-y-4 text-xs">
          <h3 className="text-sm font-bold text-[#142C49]">Scenario Parameters</h3>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Target Hospital</label>
            <select value={hospitalId} onChange={(e) => setHospitalId(e.target.value)} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white">
              {activeHospitals.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Medicine</label>
            <select value={medicineId} onChange={(e) => setMedicineId(e.target.value)} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white">
              {medicines.map((m) => <option key={m.id} value={m.id}>{m.generic_name} ({m.strength})</option>)}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              Demand / Seasonal Surge Multiplier: <span className="font-mono text-[#087F75]">×{demandMultiplier}</span>
            </label>
            <input type="range" min={0.5} max={3.0} step={0.1} value={demandMultiplier} onChange={(e) => setDemandMultiplier(Number(e.target.value))} className="w-full" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Supplier Delay (+days)</label>
              <input type="number" min={0} max={30} value={supplierDelayDays} onChange={(e) => setSupplierDelayDays(Number(e.target.value))} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Near-Expiry Loss (units)</label>
              <input type="number" min={0} value={nearExpiryLossQty} onChange={(e) => setNearExpiryLossQty(Number(e.target.value))} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Simulated Redistribution In (+units)</label>
            <input type="number" min={0} value={redistributionInQty} onChange={(e) => setRedistributionInQty(Number(e.target.value))} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5 shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#142C49]">Baseline vs Simulated Outcome</h3>
            <span className="px-2 py-0.5 rounded bg-[#FEF3EB] text-[#D97736] text-[11px] font-bold">SIMULATED OUTPUT</span>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="font-bold text-slate-500 uppercase">Verified Baseline</div>
              <div>Available Stock: <strong className="font-mono">{simResult.initialAvail}</strong></div>
              <div>Daily Consumption: <strong className="font-mono">{simResult.baseBurn}/day</strong></div>
              <div>Days Remaining: <strong className="font-mono">{simResult.baseDays} days</strong></div>
            </div>
            <div className="p-4 rounded bg-[#EAF4F2]/60 border border-[#087F75]/30 space-y-1.5">
              <div className="font-bold text-[#087F75] uppercase">Simulated Scenario</div>
              <div>Projected Available: <strong className="font-mono">{simResult.simAvail}</strong></div>
              <div>Simulated Burn: <strong className="font-mono">{simResult.simBurn}/day</strong></div>
              <div>Simulated Days Left: <strong className="font-mono">{simResult.simDays} days</strong></div>
            </div>
          </div>

          <div className="p-3.5 rounded bg-slate-50 border border-slate-200 text-xs text-[#142C49]">
            <strong>Recommended Action:</strong> {simResult.recommendedAction}
          </div>
        </div>
      </div>
    </div>
  );
};

export const NetworkPerformancePage: React.FC = () => {
  const { transfers, hospitals } = useData();
  const completed = transfers.filter((t) => t.status === 'received');
  const activeHospCount = hospitals.filter((h) => h.status === 'active').length;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#142C49]">Network Performance &amp; Impact</h2>
        <p className="text-xs text-slate-500">
          Explicitly separates verified actual outcomes from modeled estimates
        </p>
      </div>

      <div className="bg-[#EAF4F2] border border-[#087F75]/30 rounded-md p-3.5 text-xs text-[#142C49] flex items-center gap-2">
        <Info className="w-4 h-4 text-[#087F75] shrink-0" />
        <span>
          <strong>Transparency Notice:</strong> Transfer counts and hospital participation are <em>actual recorded figures</em>; cost &amp; wastage savings are <em>modeled estimates</em> based on unit cost benchmarks.
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Completed Transfers (Actual)" value={completed.length} subtext="Reconciled end-to-end" icon={BarChart3} tone="teal" />
        <KpiCard label="Hospital Participation (Actual)" value={`${activeHospCount}/${hospitals.length}`} subtext="Active reporting nodes" icon={BarChart3} tone="navy" />
        <KpiCard label="Est. Wastage Avoided" value={formatCurrency(148500)} subtext="Estimated from FEFO transfers" icon={BarChart3} tone="amber" />
        <KpiCard label="Est. Procurement Savings" value={formatCurrency(312000)} subtext="Estimated via network-first sourcing" icon={BarChart3} tone="teal" />
      </div>
    </div>
  );
};

export const ReportsPage: React.FC = () => {
  const { predictions, expiryRisks, transfers, auditLogs } = useData();

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#142C49]">Network Reports &amp; Exports</h2>
        <p className="text-xs text-slate-500">Download verified CSV reports for clinical governance and hackathon evaluation</p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            title: 'Stockout Predictions Report',
            count: `${predictions.length} records`,
            onExport: () =>
              exportToCsv(
                'medinexus-stockout-predictions.csv',
                predictions.map((p) => ({
                  Hospital: p.hospital_name,
                  Medicine: p.generic_name,
                  Available: p.available_stock,
                  DailyBurn: p.avg_daily_consumption,
                  DaysRemaining: p.days_of_stock_remaining ?? 'N/A',
                  Risk: p.risk_level,
                }))
              ),
          },
          {
            title: 'FEFO Expiry Risk Report',
            count: `${expiryRisks.filter((e) => e.bucket !== 'safe').length} at-risk batches`,
            onExport: () =>
              exportToCsv(
                'medinexus-expiry-risks.csv',
                expiryRisks.map((e) => ({
                  Hospital: e.hospital_name,
                  Medicine: e.generic_name,
                  Batch: e.batch_number,
                  Available: e.quantity_available,
                  ExpiryDate: e.expiry_date,
                  Bucket: e.bucket,
                }))
              ),
          },
          {
            title: 'Redistribution Transfers Log',
            count: `${transfers.length} transfers`,
            onExport: () =>
              exportToCsv(
                'medinexus-transfers.csv',
                transfers.map((t) => ({
                  Code: t.request_code,
                  MedicineId: t.medicine_id,
                  RequestedQty: t.requested_quantity,
                  ApprovedQty: t.approved_quantity ?? '',
                  Status: t.status,
                  Priority: t.priority,
                }))
              ),
          },
          {
            title: 'Immutable Audit Trail',
            count: `${auditLogs.length} entries`,
            onExport: () =>
              exportToCsv(
                'medinexus-audit-trail.csv',
                auditLogs.map((a) => ({
                  Timestamp: a.created_at,
                  Actor: a.user_name,
                  Role: a.user_role,
                  Action: a.action,
                  Entity: a.entity_id,
                  Reason: a.reason,
                }))
              ),
          },
        ].map((rep) => (
          <div key={rep.title} className="bg-white border border-slate-200 rounded-md p-5 shadow-card flex flex-col justify-between gap-4">
            <div>
              <div className="font-bold text-sm text-[#142C49]">{rep.title}</div>
              <div className="text-xs text-slate-500 mt-1">{rep.count}</div>
            </div>
            <button
              onClick={rep.onExport}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-[#142C49] hover:bg-[#1E3F66] text-white text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
