import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Plus, Send, Truck, XCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { TransferStatusBadge } from '@/components/StatusBadge';
import { findNetworkMedicineSources } from '@/services/networkSearchEngine';
import { NetworkMedicineSource } from '@/types';
import { formatDate, formatDateTime } from '@/utils/formatters';

interface TransfersWorkflowPageProps {
  mode: 'requests' | 'incoming' | 'outgoing' | 'admin_redistribution' | 'admin_approvals';
}

export const TransfersWorkflowPage: React.FC<TransfersWorkflowPageProps> = ({ mode }) => {
  const { user } = useAuth();
  const {
    isLive,
    hospitals,
    medicines,
    batches,
    consumptionRecords,
    purchaseOrders,
    transfers,
    searchNetworkDonors,
    createTransferRequest,
    approveTransferBySource,
    rejectTransferBySource,
    approveTransferByAdmin,
    rejectTransferByAdmin,
    dispatchTransfer,
    receiveTransfer,
  } = useData();

  const hospitalId = user?.hospital_id ?? 'hosp-a';
  const actor = {
    id: user?.id ?? 'usr',
    name: user?.full_name ?? 'User',
    role: user?.role ?? 'pharmacist',
    hospitalId: user?.hospital_id ?? null,
  };

  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedMedId, setSelectedMedId] = useState(medicines[0]?.id ?? 'med-1');
  const [selectedSourceId, setSelectedSourceId] = useState('hosp-b');
  const [liveNetworkSources, setLiveNetworkSources] = useState<NetworkMedicineSource[]>([]);
  const [loadingDonors, setLoadingDonors] = useState(false);
  const [donorError, setDonorError] = useState<string | null>(null);
  const [qty, setQty] = useState(120);
  const [priority, setPriority] = useState<'emergency' | 'high' | 'normal'>('emergency');
  const [reason, setReason] = useState('Critical ICU shortage (<3 days remaining).');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (medicines.length > 0 && !medicines.some((m) => m.id === selectedMedId)) {
      setSelectedMedId(medicines[0].id);
    }
  }, [medicines, selectedMedId]);

  const demoNetworkSources = useMemo(
    () =>
      isLive
        ? []
        : findNetworkMedicineSources(
            selectedMedId,
            hospitalId,
            hospitals,
            medicines,
            batches,
            consumptionRecords,
            purchaseOrders
          ),
    [isLive, selectedMedId, hospitalId, hospitals, medicines, batches, consumptionRecords, purchaseOrders]
  );

  useEffect(() => {
    if (!isLive || !showNewModal || !selectedMedId) return;
    let cancelled = false;
    setLoadingDonors(true);
    setDonorError(null);
    searchNetworkDonors(selectedMedId, hospitalId)
      .then((rows) => {
        if (cancelled) return;
        setLiveNetworkSources(rows);
      })
      .catch((err) => {
        if (cancelled) return;
        setLiveNetworkSources([]);
        setDonorError(err instanceof Error ? err.message : 'Failed to query network donors.');
      })
      .finally(() => {
        if (!cancelled) setLoadingDonors(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isLive, showNewModal, selectedMedId, hospitalId, searchNetworkDonors]);

  const networkSources = isLive ? liveNetworkSources : demoNetworkSources;

  useEffect(() => {
    if (networkSources.length === 0) {
      setSelectedSourceId('');
    } else if (!networkSources.some((s) => s.hospital_id === selectedSourceId)) {
      setSelectedSourceId(networkSources[0].hospital_id);
    }
  }, [networkSources, selectedSourceId]);

  const filteredTransfers = useMemo(() => {
    switch (mode) {
      case 'incoming':
      case 'requests':
        return transfers.filter((t) => t.requesting_hospital_id === hospitalId);
      case 'outgoing':
        return transfers.filter((t) => t.source_hospital_id === hospitalId);
      case 'admin_approvals':
        return transfers.filter((t) => t.status === 'source_approved' && t.requires_admin_approval);
      case 'admin_redistribution':
        return transfers;
    }
  }, [transfers, mode, hospitalId]);

  const titleMap: Record<TransfersWorkflowPageProps['mode'], string> = {
    requests: 'Medicine Request Centre',
    incoming: 'Incoming Transfers',
    outgoing: 'Outgoing Transfers (Source Approval & Dispatch)',
    admin_redistribution: 'Network Redistribution Centre',
    admin_approvals: 'Central Transfer Approvals',
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSourceId) {
      setFeedback('Blocked: No verified donor hospital has safe transferable stock for this medicine.');
      return;
    }
    const res = createTransferRequest(
      {
        requestingHospitalId: hospitalId,
        sourceHospitalId: selectedSourceId,
        medicineId: selectedMedId,
        quantity: qty,
        priority,
        reason,
      },
      actor
    );
    if (!res.ok) {
      setFeedback(`Blocked: ${res.error}`);
      return;
    }
    setFeedback(`Transfer request ${res.transfer?.request_code} submitted successfully.`);
    setShowNewModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#142C49]">{titleMap[mode]}</h2>
          <p className="text-xs text-slate-500">
            Atomic multi-stage redistribution: Request → Source Approval → Central Clearance → Reserve → Dispatch → Receipt
          </p>
        </div>

        {(mode === 'requests' || mode === 'incoming') && (
          <button
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            New Transfer Request
          </button>
        )}
      </div>

      {feedback && (
        <div className="p-3 rounded bg-[#EAF4F2] border border-[#087F75]/30 text-xs font-medium text-[#087F75] flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="underline">Dismiss</button>
        </div>
      )}

      <div className="space-y-3">
        {filteredTransfers.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-md p-8 text-center text-sm text-slate-500">
            No transfers in this queue right now.
          </div>
        ) : (
          filteredTransfers.map((tr) => {
            const reqHosp = hospitals.find((h) => h.id === tr.requesting_hospital_id);
            const srcHosp = hospitals.find((h) => h.id === tr.source_hospital_id);
            const med = medicines.find((m) => m.id === tr.medicine_id);

            return (
              <div key={tr.id} className="bg-white border border-slate-200 rounded-md p-5 shadow-card space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-[#142C49]">{tr.request_code}</span>
                      <TransferStatusBadge status={tr.status} />
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-semibold uppercase text-slate-700">
                        {tr.priority}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#142C49] mt-1">
                      {med?.generic_name} ({med?.strength}) — {tr.approved_quantity ?? tr.requested_quantity} {med?.unit}
                    </h3>
                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2 mt-1">
                      <span className="font-semibold">{srcHosp?.name}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#087F75]" />
                      <span className="font-semibold">{reqHosp?.name}</span>
                      {tr.batch_number && (
                        <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded">
                          Batch {tr.batch_number} (Exp {formatDate(tr.batch_expiry)})
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons per role & status */}
                  <div className="flex flex-wrap items-center gap-2">
                    {tr.status === 'requested' && (mode === 'outgoing' || mode === 'admin_redistribution') && (
                      <>
                        <button
                          onClick={() => {
                            const res = approveTransferBySource(tr.id, tr.requested_quantity, 'Verified surplus available; approved.', actor);
                            if (!res.ok) setFeedback(res.error ?? 'Failed');
                            else setFeedback(`Source approved ${tr.request_code}.`);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#087F75] text-white text-xs font-semibold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Reserve
                        </button>
                        <button
                          onClick={() => rejectTransferBySource(tr.id, 'Insufficient local buffer', actor)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#D84F54] text-[#D84F54] text-xs font-semibold"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    )}

                    {tr.status === 'source_approved' && tr.requires_admin_approval && (mode === 'admin_approvals' || mode === 'admin_redistribution') && (
                      <>
                        <button
                          onClick={() => {
                            const res = approveTransferByAdmin(tr.id, 'Central network corridor & safety stock verified.', actor);
                            if (res.ok) setFeedback(`Admin cleared ${tr.request_code}.`);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#142C49] text-white text-xs font-semibold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Central Admin Approve
                        </button>
                        <button
                          onClick={() => rejectTransferByAdmin(tr.id, 'Blocked by central policy', actor)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#D84F54] text-[#D84F54] text-xs font-semibold"
                        >
                          Reject
                        </button>
                      </>
                    )}

                    {tr.status === 'reserved' && (mode === 'outgoing' || mode === 'admin_redistribution') && (
                      <button
                        onClick={() => {
                          const res = dispatchTransfer(tr.id, 'Dispatched via temperature-controlled courier.', actor);
                          if (res.ok) setFeedback(`Dispatched ${tr.request_code}.`);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#D97736] text-white text-xs font-semibold"
                      >
                        <Truck className="w-3.5 h-3.5" /> Confirm Dispatch
                      </button>
                    )}

                    {tr.status === 'dispatched' && (mode === 'incoming' || mode === 'requests' || mode === 'admin_redistribution') && (
                      <button
                        onClick={() => {
                          const res = receiveTransfer(tr.id, 'Received, verified seal & reconciled into inventory.', actor);
                          if (res.ok) setFeedback(`Received ${tr.request_code} and updated inventory atomically.`);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#087F75] text-white text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Receipt
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded border border-slate-200/80">
                  <span className="font-semibold text-[#142C49]">Reason:</span> {tr.reason}
                </p>

                {/* Audit Timeline */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {tr.history.map((h, idx) => (
                    <div key={idx} className="text-[11px] px-2.5 py-1 rounded bg-slate-100 text-slate-700">
                      <span className="font-semibold uppercase">{h.status.replace('_', ' ')}</span> • {h.actor_name} ({formatDateTime(h.timestamp)})
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* New Transfer Request Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-lg w-full p-6 space-y-3 text-sm">
            <h3 className="text-base font-bold text-[#142C49]">Submit Inter-Hospital Transfer Request</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Medicine</label>
              <select
                value={selectedMedId}
                onChange={(e) => setSelectedMedId(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
              >
                {medicines.map((m) => (
                  <option key={m.id} value={m.id}>{m.generic_name} ({m.strength})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Verified Source Hospital</label>
              <select
                value={selectedSourceId}
                onChange={(e) => setSelectedSourceId(e.target.value)}
                disabled={loadingDonors || networkSources.length === 0}
                className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-100"
              >
                {loadingDonors ? (
                  <option value="">Searching verified donor hospitals...</option>
                ) : networkSources.length === 0 ? (
                  <option value="">No verified donor hospitals have safe transferable stock</option>
                ) : (
                  networkSources.map((s) => (
                    <option key={s.hospital_id} value={s.hospital_id}>
                      {s.hospital_name} ({s.hospital_city}) — Safe Transferable: {s.max_safe_transferable_qty}
                    </option>
                  ))
                )}
              </select>
              {donorError && <p className="text-xs text-red-600 mt-1">{donorError}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Requested Quantity</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'emergency' | 'high' | 'normal')}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                >
                  <option value="emergency">Emergency</option>
                  <option value="high">High</option>
                  <option value="normal">Normal</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Clinical Justification</label>
              <input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setShowNewModal(false)} className="px-4 py-1.5 rounded border border-slate-300 text-xs font-semibold">Cancel</button>
              <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#087F75] text-white text-xs font-semibold">
                <Send className="w-3.5 h-3.5" /> Submit Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
