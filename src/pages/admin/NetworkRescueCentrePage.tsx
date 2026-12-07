import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { CriticalityBadge, RiskBadge } from '@/components/StatusBadge';
import { buildShortageRescuePlan, RescueOption } from '@/services/rescueEngine';
import { formatDate, formatDateTime } from '@/utils/formatters';

const DEMO_STEPS = [
  {
    title: '1. Five Participating Hospitals Active',
    detail: 'MediNexus AI connects Metro Care (Mumbai), Apex Heart (Pune), Sunrise (Bengaluru), Lifeline (Hyderabad), and City Trust (New Delhi).',
  },
  {
    title: '2. Critical Shortage Detected at Metro Care (Hospital A)',
    detail: 'Meropenem 1 g IV Injection drops to 95 usable units against a 45/day ICU burn rate (~2.1 days remaining). Active PO-2026-0411 is delayed.',
  },
  {
    title: '3. Explainable AI Stockout Diagnosis',
    detail: 'Risk is CRITICAL because available stock (95) breached safety stock (135), 7-day consumption spiked, and supplier lead time is 5 days.',
  },
  {
    title: '4. AI Network Search Across Partner Hospitals',
    detail: 'Apex Heart & Trauma Institute (Hospital B) holds 680 usable units across two valid FEFO batches.',
  },
  {
    title: '5. Safe Transferable Quantity Calculated',
    detail: 'Protecting Hospital B’s safety stock (120) and 7-day buffer (126) leaves 554 units safely transferable.',
  },
  {
    title: '6. Compare Redistribution vs. Emergency Procurement',
    detail: 'Inter-hospital transfer delivers in ~24h (Score 95/100) vs. external supplier PO taking 3–5 days (exceeds 2.1d remaining).',
  },
  {
    title: '7. Rescue Plan Generated (Human Approval Required)',
    detail: 'Proposed transfer: 140 vials of Meropenem 1 g from Apex Heart → Metro Care. AI never auto-approves.',
  },
  {
    title: '8. Simulated Transfer Request Submitted',
    detail: 'In Demo Scenario, a simulated transfer request is staged without modifying live inventory.',
  },
  {
    title: '9. Approval, Dispatch & Receipt Lifecycle',
    detail: 'Source hospital reserves batch → Central Admin clears emergency corridor → Source dispatches → Destination reconciles receipt.',
  },
  {
    title: '10. Measurable Network Impact',
    detail: 'Critical ICU stockout avoided, ~₹89,600 in near-expiry wastage prevented, and full immutable audit trail recorded.',
  },
];

export const NetworkRescueCentrePage: React.FC = () => {
  const { user } = useAuth();
  const {
    hospitals,
    medicines,
    batches,
    consumptionRecords,
    purchaseOrders,
    suppliers,
    supplierMedicines,
    predictions,
    createTransferRequest,
  } = useData();

  const [hospitalFilter, setHospitalFilter] = useState('ALL');
  const [medicineFilter, setMedicineFilter] = useState('ALL');
  const [urgencyFilter, setUrgencyFilter] = useState<'ALL' | 'critical' | 'high'>('ALL');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [confirmOption, setConfirmOption] = useState<RescueOption | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Feature 7: Guided Hackathon Demonstration Mode (completely isolated from live inventory)
  const [showDemo, setShowDemo] = useState(false);
  const [demoStep, setDemoStep] = useState(0);

  const actor = {
    id: user?.id ?? 'usr-admin-1',
    name: user?.full_name ?? 'Dr. Arvind Mehta',
    role: user?.role ?? 'central_admin',
    hospitalId: user?.hospital_id ?? null,
  };

  const shortages = useMemo(() => {
    return predictions
      .filter((p) => p.risk_level === 'critical' || p.risk_level === 'high')
      .filter((p) => (hospitalFilter === 'ALL' ? true : p.hospital_id === hospitalFilter))
      .filter((p) => (medicineFilter === 'ALL' ? true : p.medicine_id === medicineFilter))
      .filter((p) => (urgencyFilter === 'ALL' ? true : p.risk_level === urgencyFilter))
      .sort((a, b) => (a.days_of_stock_remaining ?? 0) - (b.days_of_stock_remaining ?? 0));
  }, [predictions, hospitalFilter, medicineFilter, urgencyFilter]);

  const activeShortage =
    shortages.find((s) => `${s.hospital_id}::${s.medicine_id}` === selectedKey) ?? shortages[0];

  const rescuePlan = useMemo(() => {
    if (!activeShortage) return null;
    return buildShortageRescuePlan(
      activeShortage,
      hospitals,
      medicines,
      batches,
      consumptionRecords,
      purchaseOrders,
      suppliers,
      supplierMedicines
    );
  }, [activeShortage, hospitals, medicines, batches, consumptionRecords, purchaseOrders, suppliers, supplierMedicines]);

  const handleConfirmInitiate = () => {
    if (!confirmOption || !activeShortage || !confirmOption.donorHospitalId) return;
    const res = createTransferRequest(
      {
        requestingHospitalId: activeShortage.hospital_id,
        sourceHospitalId: confirmOption.donorHospitalId,
        medicineId: activeShortage.medicine_id,
        quantity: confirmOption.feasibleQty,
        priority: activeShortage.risk_level === 'critical' ? 'emergency' : 'high',
        reason: `AI Network Rescue Centre: ${confirmOption.reason}`,
      },
      actor
    );
    if (!res.ok) {
      setFeedback(`Transfer blocked: ${res.error}`);
    } else {
      setFeedback(
        `Transfer request ${res.transfer?.request_code} created (${confirmOption.feasibleQty} units from ${confirmOption.donorHospitalName} → ${activeShortage.hospital_name}). Pending source & admin approvals.`
      );
    }
    setConfirmOption(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-[#142C49] text-white rounded-md p-5 border border-[#0E1F35] shadow-card flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#EAF4F2]">
            <Bot className="w-4 h-4 text-[#087F75]" />
            PREDICT → DISCOVER → REDISTRIBUTE → PREVENT
          </div>
          <h2 className="text-xl font-bold mt-1">AI Network Rescue Centre</h2>
          <p className="text-xs text-slate-300 mt-1">
            Detects shortages network-wide, evaluates safe transferable stock, compares solutions, and initiates human-approved transfers.
          </p>
        </div>

        <button
          onClick={() => {
            setShowDemo((v) => !v);
            setDemoStep(0);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold"
        >
          <Sparkles className="w-4 h-4" />
          {showDemo ? 'Hide Hackathon Demo Mode' : 'Launch Guided Hackathon Demo'}
        </button>
      </div>

      {/* Feature 7: Guided Hackathon Demonstration Mode */}
      {showDemo && (
        <div className="bg-white border-2 border-[#087F75] rounded-md p-5 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <span className="px-2 py-0.5 rounded bg-[#FEF3EB] text-[#D97736] text-[10px] font-bold uppercase">
                SIMULATED DEMONSTRATION MODE • ISOLATED FROM LIVE INVENTORY
              </span>
              <h3 className="text-base font-bold text-[#142C49] mt-1">
                Network-Wide Medicine Shortage Rescue ({demoStep + 1} / {DEMO_STEPS.length})
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setDemoStep(0)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-slate-300 text-xs font-semibold text-[#142C49]"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Scenario
              </button>
              <button
                onClick={() => setDemoStep((s) => Math.min(DEMO_STEPS.length - 1, s + 1))}
                disabled={demoStep >= DEMO_STEPS.length - 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#087F75] text-white text-xs font-semibold disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" /> Next Step
              </button>
            </div>
          </div>

          <div className="grid md:grid-cols-5 gap-2">
            {DEMO_STEPS.map((st, idx) => (
              <button
                key={st.title}
                onClick={() => setDemoStep(idx)}
                className={`p-2 rounded border text-left text-[11px] transition-colors ${
                  idx === demoStep
                    ? 'bg-[#142C49] text-white border-[#142C49]'
                    : idx < demoStep
                    ? 'bg-[#EAF4F2] text-[#087F75] border-[#087F75]/30'
                    : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}
              >
                <div className="font-bold truncate">{st.title}</div>
              </button>
            ))}
          </div>

          <div className="p-4 rounded bg-[#EAF4F2]/60 border border-[#087F75]/30 text-xs text-[#142C49]">
            <div className="font-bold text-sm">{DEMO_STEPS[demoStep].title}</div>
            <p className="mt-1 text-slate-700 leading-relaxed">{DEMO_STEPS[demoStep].detail}</p>
          </div>
        </div>
      )}

      {feedback && (
        <div className="p-3 rounded bg-[#EAF4F2] border border-[#087F75]/30 text-xs font-semibold text-[#087F75] flex justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="underline">Dismiss</button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-md p-4 shadow-card flex flex-wrap gap-3 text-xs">
        <select value={hospitalFilter} onChange={(e) => setHospitalFilter(e.target.value)} className="px-3 py-1.5 border border-slate-300 rounded bg-white">
          <option value="ALL">All Active Hospitals</option>
          {hospitals.filter((h) => h.status === 'active').map((h) => (
            <option key={h.id} value={h.id}>{h.name}</option>
          ))}
        </select>
        <select value={medicineFilter} onChange={(e) => setMedicineFilter(e.target.value)} className="px-3 py-1.5 border border-slate-300 rounded bg-white">
          <option value="ALL">All Medicines</option>
          {medicines.map((m) => (
            <option key={m.id} value={m.id}>{m.generic_name} ({m.strength})</option>
          ))}
        </select>
        <select value={urgencyFilter} onChange={(e) => setUrgencyFilter(e.target.value as 'ALL' | 'critical' | 'high')} className="px-3 py-1.5 border border-slate-300 rounded bg-white">
          <option value="ALL">Critical &amp; High Urgency ({shortages.length})</option>
          <option value="critical">Critical Only</option>
          <option value="high">High Only</option>
        </select>
      </div>

      {/* Main Split: Shortages Queue + Rescue Comparison */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* A. Shortage Detection */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md shadow-card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-[#142C49]">
            A. Detected Network Shortages ({shortages.length})
          </div>
          <div className="divide-y divide-slate-200 max-h-[600px] overflow-y-auto">
            {shortages.map((s) => {
              const key = `${s.hospital_id}::${s.medicine_id}`;
              const isSelected = activeShortage && `${activeShortage.hospital_id}::${activeShortage.medicine_id}` === key;
              return (
                <button
                  key={key}
                  onClick={() => setSelectedKey(key)}
                  className={`w-full text-left p-3.5 transition-colors space-y-1 ${
                    isSelected ? 'bg-[#EAF4F2]/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-[#142C49]">{s.generic_name} ({s.strength})</span>
                    <RiskBadge risk={s.risk_level} />
                  </div>
                  <div className="text-[11px] text-slate-600">{s.hospital_name}</div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500 pt-0.5">
                    <span>Avail: {s.available_stock}</span>
                    <span>Safety: {s.safety_stock}</span>
                    <span>Burn: {s.avg_daily_consumption}/d</span>
                    <span className="font-bold text-[#D84F54]">
                      {s.insufficient_data ? 'Low Data' : `${s.days_of_stock_remaining}d left`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <CriticalityBadge level={s.clinical_criticality} />
                    <span className="text-[10px] text-slate-400">Updated {formatDateTime(s.last_updated_at)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* B, C, D, E: Rescue Recommendations & Solution Comparison */}
        <div className="lg:col-span-7 space-y-4">
          {rescuePlan ? (
            <>
              <div className="bg-white border border-slate-200 rounded-md p-5 shadow-card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <div className="text-xs font-mono text-slate-500">{rescuePlan.prediction.hospital_name}</div>
                    <h3 className="text-base font-bold text-[#142C49]">
                      Rescue Plan: {rescuePlan.prediction.generic_name} ({rescuePlan.prediction.strength})
                    </h3>
                  </div>
                  <div className="text-right text-xs">
                    <div className="text-slate-500">7-Day Target Need</div>
                    <div className="font-mono font-bold text-[#087F75]">{rescuePlan.shortageQtyNeeded} units</div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">Available / Safety</div>
                    <div className="font-mono font-bold text-[#142C49]">
                      {rescuePlan.prediction.available_stock} / {rescuePlan.prediction.safety_stock}
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">Predicted Stockout</div>
                    <div className="font-bold text-[#D84F54]">
                      {rescuePlan.prediction.insufficient_data
                        ? 'Withheld (<3d data)'
                        : formatDate(rescuePlan.prediction.predicted_stockout_date)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">Donor Hospitals Found</div>
                    <div className="font-mono font-bold text-[#087F75]">
                      {rescuePlan.donorSources.filter((d) => d.max_safe_transferable_qty > 0).length} feasible
                    </div>
                  </div>
                </div>
              </div>

              {/* Ranked Options Comparison */}
              <div className="space-y-3">
                {rescuePlan.rankedOptions.map((opt, idx) => (
                  <div key={opt.id} className="bg-white border border-slate-200 rounded-md p-4 shadow-card space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-[#142C49] text-white text-[10px] font-mono font-bold">
                            RANK #{idx + 1} • SCORE {opt.score}/100
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[#EAF4F2] text-[#087F75] text-[10px] font-semibold uppercase">
                            {opt.type === 'redistribution' ? 'Network Redistribution' : 'Supplier Procurement'}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-[#142C49] mt-1">{opt.title}</h4>
                      </div>

                      {opt.type === 'redistribution' ? (
                        <button
                          onClick={() => setConfirmOption(opt)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold"
                        >
                          Initiate Transfer Request <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 text-slate-600 text-xs font-medium">
                          <Truck className="w-3.5 h-3.5" /> {opt.estimatedLeadDays}d Lead Time
                        </span>
                      )}
                    </div>

                    <div className="grid sm:grid-cols-3 gap-2 text-xs bg-slate-50 p-2.5 rounded border border-slate-200">
                      <div>
                        <span className="text-slate-500">Feasible Qty:</span>{' '}
                        <strong className="font-mono">{opt.feasibleQty}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Est. Delivery:</span>{' '}
                        <strong className="font-mono">{opt.estimatedLeadDays} day(s)</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Batch / Expiry:</span>{' '}
                        <strong className="font-mono">{opt.batchNumber ?? 'Supplier'}</strong>
                      </div>
                    </div>

                    <div className="text-xs space-y-1 text-slate-600">
                      <div><strong>Reason:</strong> {opt.reason}</div>
                      <div><strong>Expected Benefits:</strong> {opt.expectedBenefits}</div>
                      <div><strong>Potential Risks:</strong> {opt.potentialRisks}</div>
                      <div className="text-[11px] text-slate-400 flex flex-wrap justify-between pt-1">
                        <span>Scoring: {opt.scoreBreakdown}</span>
                        <span>{opt.confidenceNote}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-md p-8 text-center text-sm text-slate-500">
              No active shortages match your filter.
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Modal (Human Approval Required) */}
      {confirmOption && activeShortage && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 text-sm font-bold text-[#142C49]">
              <ShieldCheck className="w-4 h-4 text-[#087F75]" />
              Confirm Transfer Request Initiation
            </div>
            <p className="text-slate-600 leading-relaxed">
              Submit a transfer request for <strong>{confirmOption.feasibleQty} units</strong> of{' '}
              <strong>{activeShortage.generic_name}</strong> from{' '}
              <strong>{confirmOption.donorHospitalName}</strong> to{' '}
              <strong>{activeShortage.hospital_name}</strong>?
            </p>
            <div className="p-2.5 rounded bg-[#FEF3EB] border border-[#D97736]/30 text-[#D97736] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>AI never auto-approves transfers. Source hospital and Central Admin approvals remain required.</span>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setConfirmOption(null)} className="px-3 py-1.5 rounded border border-slate-300 font-semibold">
                Cancel
              </button>
              <button onClick={handleConfirmInitiate} className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#087F75] text-white font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" /> Submit Transfer Request
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
