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

      {/* Advanced Multi-Hospital Digital Twin */}
      <AdvancedNetworkDigitalTwin
        demandMultiplier={demandMultiplier}
        supplierDelayDays={supplierDelayDays}
        onApplyPreset={(mult, delay, expLoss, redistIn) => {
          setDemandMultiplier(mult);
          setSupplierDelayDays(delay);
          setNearExpiryLossQty(expLoss);
          setRedistributionInQty(redistIn);
        }}
      />
    </div>
  );
};

const DIGITAL_TWIN_PRESETS = [
  { id: 'surge_30', label: 'Sudden 30% Surge', mult: 1.3, delay: 0, expLoss: 0, redistIn: 0 },
  { id: 'surge_50', label: 'Sudden 50% Surge', mult: 1.5, delay: 2, expLoss: 0, redistIn: 0 },
  { id: 'sup_fail', label: 'Supplier Delivery Failure (+7d)', mult: 1.1, delay: 7, expLoss: 0, redistIn: 0 },
  { id: 'multi_short', label: 'Simultaneous Multi-Hospital Shortage', mult: 1.8, delay: 4, expLoss: 20, redistIn: 0 },
  { id: 'seasonal', label: 'Seasonal Respiratory Surge', mult: 1.6, delay: 3, expLoss: 0, redistIn: 80 },
  { id: 'near_exp', label: 'Near-Expiry Accumulation', mult: 1.0, delay: 0, expLoss: 65, redistIn: 0 },
  { id: 'multi_donor', label: 'Major Shortage + Multi-Donor Rescue', mult: 1.5, delay: 5, expLoss: 0, redistIn: 160 },
];

const AdvancedNetworkDigitalTwin: React.FC<{
  demandMultiplier: number;
  supplierDelayDays: number;
  onApplyPreset: (mult: number, delay: number, expLoss: number, redistIn: number) => void;
}> = ({ demandMultiplier, supplierDelayDays, onApplyPreset }) => {
  const { hospitals, medicines, predictions } = useData();
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const categories = ['ALL', ...Array.from(new Set(medicines.map((m) => m.category)))];

  const networkImpactRows = useMemo(() => {
    return predictions
      .filter((p) => (categoryFilter === 'ALL' ? true : p.category === categoryFilter))
      .slice(0, 10)
      .map((p) => {
        const baseDays = p.days_of_stock_remaining ?? 0;
        const simBurn = Number((p.avg_daily_consumption * demandMultiplier).toFixed(2));
        const simDays = simBurn > 0 ? Number((p.available_stock / simBurn).toFixed(1)) : 0;
        const effectiveLead = p.supplier_lead_time_days + supplierDelayDays;
        const simAtRisk = simDays <= effectiveLead || simDays <= 3;

        const potentialDonors = predictions.filter(
          (other) =>
            other.medicine_id === p.medicine_id &&
            other.hospital_id !== p.hospital_id &&
            other.available_stock - other.safety_stock > 40
        );
        const topDonor = potentialDonors[0];
        const donorRemainingSafety = topDonor
          ? Math.max(0, topDonor.available_stock - 60 - topDonor.safety_stock)
          : 0;

        return {
          key: `${p.hospital_id}-${p.medicine_id}`,
          hospital: p.hospital_name,
          medicine: `${p.generic_name} (${p.strength})`,
          baseDays,
          simDays,
          simAtRisk,
          topDonorName: topDonor?.hospital_name ?? 'External Procurement',
          donorRemainingSafety,
        };
      });
  }, [predictions, categoryFilter, demandMultiplier, supplierDelayDays]);

  const baseCriticalCount = networkImpactRows.filter((r) => r.baseDays <= 3).length;
  const simCriticalCount = networkImpactRows.filter((r) => r.simAtRisk).length;

  return (
    <div className="bg-white border border-slate-200 rounded-md p-5 shadow-card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <span className="px-2 py-0.5 rounded bg-[#FEF3EB] text-[#D97736] text-[10px] font-bold uppercase">
            SIMULATED MULTI-HOSPITAL DIGITAL TWIN
          </span>
          <h3 className="text-base font-bold text-[#142C49] mt-1">
            Before vs. After Network-Wide Stress Comparison
          </h3>
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-1.5 border border-slate-300 rounded bg-white text-xs"
        >
          {categories.map((c) => (
            <option key={c} value={c}>{c === 'ALL' ? 'All Medicine Categories' : c}</option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        {DIGITAL_TWIN_PRESETS.map((pr) => (
          <button
            key={pr.id}
            onClick={() => onApplyPreset(pr.mult, pr.delay, pr.expLoss, pr.redistIn)}
            className="px-2.5 py-1 rounded border border-slate-300 hover:border-[#087F75] hover:bg-[#EAF4F2]/60 text-xs font-medium text-[#142C49]"
          >
            {pr.label}
          </button>
        ))}
      </div>

      <div className="grid sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3 rounded bg-slate-50 border border-slate-200">
          <div className="text-slate-500">Baseline Critical (Sample)</div>
          <div className="text-lg font-bold text-[#142C49]">{baseCriticalCount}</div>
        </div>
        <div className="p-3 rounded bg-[#FEF3EB]/60 border border-[#D97736]/30">
          <div className="text-[#D97736] font-semibold">Simulated Exposed (After)</div>
          <div className="text-lg font-bold text-[#D97736]">{simCriticalCount}</div>
        </div>
        <div className="p-3 rounded bg-[#EAF4F2]/60 border border-[#087F75]/30">
          <div className="text-[#087F75] font-semibold">Participating Nodes</div>
          <div className="text-lg font-bold text-[#087F75]">{hospitals.filter((h) => h.status === 'active').length} Active</div>
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <th className="py-2 px-3">Hospital &amp; Medicine</th>
              <th className="py-2 px-3 text-right">Before (Days)</th>
              <th className="py-2 px-3 text-right">Simulated (Days)</th>
              <th className="py-2 px-3">Potential Donor / Backup</th>
              <th className="py-2 px-3 text-right">Donor Buffer Left</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {networkImpactRows.map((r) => (
              <tr key={r.key}>
                <td className="py-2 px-3">
                  <div className="font-semibold text-[#142C49]">{r.medicine}</div>
                  <div className="text-[11px] text-slate-500">{r.hospital}</div>
                </td>
                <td className="py-2 px-3 text-right font-mono">{r.baseDays}d</td>
                <td className={`py-2 px-3 text-right font-mono font-bold ${r.simAtRisk ? 'text-[#D84F54]' : 'text-[#087F75]'}`}>
                  {r.simDays}d (SIM)
                </td>
                <td className="py-2 px-3 text-slate-600">{r.topDonorName}</td>
                <td className="py-2 px-3 text-right font-mono text-slate-600">+{r.donorRemainingSafety}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const NetworkPerformancePage: React.FC = () => {
  const { transfers, hospitals, expiryRisks } = useData();
  const completed = transfers.filter((t) => t.status === 'received');
  const activeHospCount = hospitals.filter((h) => h.status === 'active').length;
  const totalQtyRedistributed = completed.reduce((s, t) => s + (t.approved_quantity ?? t.requested_quantity), 0);
  const nearExpiryUtilizable = expiryRisks.filter((e) => e.can_redistribute).reduce((s, e) => s + e.quantity_available, 0);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#142C49]">Network Performance &amp; Impact Intelligence</h2>
        <p className="text-xs text-slate-500">
          Strictly separates ACTUAL verified outcomes from ESTIMATED potential benefits and SIMULATED scenarios
        </p>
      </div>

      <div className="bg-[#EAF4F2] border border-[#087F75]/30 rounded-md p-3.5 text-xs text-[#142C49] flex items-center gap-2">
        <Info className="w-4 h-4 text-[#087F75] shrink-0" />
        <span>
          <strong>Data Integrity:</strong> Completed transfers, redistributed units, and hospital participation are <strong>ACTUAL</strong> verified records. Cost savings &amp; wastage avoided are <strong>ESTIMATED</strong>. Stress-test projections are <strong>SIMULATED</strong>.
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Completed Transfers [ACTUAL]" value={completed.length} subtext={`${totalQtyRedistributed} units reconciled`} icon={BarChart3} tone="teal" />
        <KpiCard label="Hospital Participation [ACTUAL]" value={`${activeHospCount}/${hospitals.length}`} subtext="Active reporting nodes" icon={BarChart3} tone="navy" />
        <KpiCard label="Near-Expiry Utilizable [ESTIMATED]" value={nearExpiryUtilizable} subtext={`Est. ${formatCurrency(148500)} wastage avoided`} icon={BarChart3} tone="amber" />
        <KpiCard label="Procurement Savings [ESTIMATED]" value={formatCurrency(312000)} subtext="Avg response ~18h (Estimated)" icon={BarChart3} tone="teal" />
      </div>

      {/* Hospital-Level Network Contribution */}
      <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-[#142C49]">
          Hospital-Level Network Contribution [ACTUAL Recorded Transfers]
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <th className="py-2.5 px-4">Hospital</th>
              <th className="py-2.5 px-3 text-right">Transfers Supplied</th>
              <th className="py-2.5 px-3 text-right">Transfers Received</th>
              <th className="py-2.5 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {hospitals.filter((h) => h.status === 'active').map((h) => {
              const supplied = transfers.filter((t) => t.source_hospital_id === h.id && t.status === 'received').length;
              const received = transfers.filter((t) => t.requesting_hospital_id === h.id && t.status === 'received').length;
              return (
                <tr key={h.id}>
                  <td className="py-2.5 px-4 font-semibold text-[#142C49]">{h.name}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{supplied}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{received}</td>
                  <td className="py-2.5 px-4 text-[#087F75] font-semibold">Active Node</td>
                </tr>
              );
            })}
          </tbody>
        </table>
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
