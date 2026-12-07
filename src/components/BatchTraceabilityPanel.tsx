import React, { useMemo, useState } from 'react';
import { AlertOctagon, Barcode, CheckCircle2, History, Search, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { formatDate, formatDateTime } from '@/utils/formatters';

export interface ParsedGs1Barcode {
  raw: string;
  gtin?: string;
  batchNumber?: string;
  expiryDate?: string;
  serialNumber?: string;
}

export function parseGs1OrManualBarcode(input: string): ParsedGs1Barcode {
  const raw = input.trim();
  if (!raw) return { raw };

  const gtinMatch = raw.match(/\(01\)(\d{14})/) ?? raw.match(/^01(\d{14})/);
  const batchMatch = raw.match(/\(10\)([A-Za-z0-9-]+)/);
  const expMatch = raw.match(/\(17\)(\d{6})/);
  const serialMatch = raw.match(/\(21\)([A-Za-z0-9-]+)/);

  let expiryDate: string | undefined;
  if (expMatch?.[1]) {
    const yy = expMatch[1].slice(0, 2);
    const mm = expMatch[1].slice(2, 4);
    const dd = expMatch[1].slice(4, 6);
    expiryDate = `20${yy}-${mm}-${dd === '00' ? '28' : dd}`;
  }

  return {
    raw,
    gtin: gtinMatch?.[1],
    batchNumber: batchMatch?.[1] ?? (!gtinMatch && !expMatch ? raw : undefined),
    expiryDate,
    serialNumber: serialMatch?.[1],
  };
}

export const BatchTraceabilityPanel: React.FC<{ isAdminScope?: boolean }> = ({ isAdminScope = false }) => {
  const { user } = useAuth();
  const { batches, medicines, hospitals, suppliers, movements, setBatchRecallStatus } = useData();

  const [query, setQuery] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('(01)08901234567890(10)MRN-2604A(17)270425(21)SN88412');
  const [parsedBarcode, setParsedBarcode] = useState<ParsedGs1Barcode | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [recallReason, setRecallReason] = useState('Quality inspection / supplier advisory');
  const [feedback, setFeedback] = useState<string | null>(null);

  const hospitalId = user?.hospital_id ?? 'hosp-a';
  const actor = {
    id: user?.id ?? 'usr',
    name: user?.full_name ?? 'Administrator',
    role: user?.role ?? 'central_admin',
    hospitalId: user?.hospital_id ?? null,
  };

  const canManageRecall =
    user?.role === 'central_admin' || user?.role === 'hospital_admin' || user?.role === 'pharmacist';

  const matchingBatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return batches
      .filter((b) => (isAdminScope ? true : b.hospital_id === hospitalId))
      .filter((b) => {
        if (!q) return true;
        const med = medicines.find((m) => m.id === b.medicine_id);
        const sup = suppliers.find((s) => s.id === b.supplier_id);
        const hosp = hospitals.find((h) => h.id === b.hospital_id);
        return (
          b.batch_number.toLowerCase().includes(q) ||
          (b.gtin ?? '').toLowerCase().includes(q) ||
          (b.serial_number ?? '').toLowerCase().includes(q) ||
          (med?.generic_name ?? '').toLowerCase().includes(q) ||
          (med?.brand_name ?? '').toLowerCase().includes(q) ||
          (sup?.name ?? '').toLowerCase().includes(q) ||
          (hosp?.name ?? '').toLowerCase().includes(q)
        );
      });
  }, [batches, isAdminScope, hospitalId, query, medicines, suppliers, hospitals]);

  const selectedBatch = matchingBatches.find((b) => b.id === selectedBatchId) ?? matchingBatches[0];
  const selectedMovements = useMemo(
    () => (selectedBatch ? movements.filter((m) => m.batch_id === selectedBatch.id) : []),
    [movements, selectedBatch]
  );

  const handleParseBarcode = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseGs1OrManualBarcode(barcodeInput);
    setParsedBarcode(parsed);
    if (parsed.batchNumber) {
      setQuery(parsed.batchNumber);
    }
  };

  return (
    <div className="space-y-5">
      {/* Barcode / GS1 DataMatrix Scanner & Manual Entry */}
      <div className="bg-white border border-slate-200 rounded-md p-4 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#142C49]">
            <Barcode className="w-4 h-4 text-[#087F75]" />
            GS1 DataMatrix / Manual Barcode Lookup
          </div>
          <span className="text-[11px] text-slate-500">
            Parses GTIN (01), Batch (10), Expiry (17), Serial (21). Does not claim external cryptographic authentication.
          </span>
        </div>

        <form onSubmit={handleParseBarcode} className="flex flex-wrap gap-2 text-xs">
          <input
            value={barcodeInput}
            onChange={(e) => setBarcodeInput(e.target.value)}
            placeholder="Scan or enter GS1 string e.g. (01)08901234567890(10)MRN-2604A(17)270425(21)SN01"
            className="flex-1 min-w-[260px] px-3 py-1.5 border border-slate-300 rounded font-mono"
          />
          <button type="submit" className="px-3.5 py-1.5 rounded bg-[#087F75] text-white font-semibold">
            Parse &amp; Trace Batch
          </button>
        </form>

        {parsedBarcode && (
          <div className="grid sm:grid-cols-4 gap-2 text-xs bg-slate-50 p-2.5 rounded border border-slate-200">
            <div><span className="text-slate-500">GTIN:</span> <strong className="font-mono">{parsedBarcode.gtin ?? 'N/A'}</strong></div>
            <div><span className="text-slate-500">Batch:</span> <strong className="font-mono">{parsedBarcode.batchNumber ?? 'N/A'}</strong></div>
            <div><span className="text-slate-500">Expiry:</span> <strong className="font-mono">{parsedBarcode.expiryDate ?? 'N/A'}</strong></div>
            <div><span className="text-slate-500">Serial:</span> <strong className="font-mono">{parsedBarcode.serialNumber ?? 'N/A'}</strong></div>
          </div>
        )}
      </div>

      {feedback && (
        <div className="p-3 rounded bg-[#EAF4F2] border border-[#087F75]/30 text-xs font-semibold text-[#087F75] flex justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="underline">Dismiss</button>
        </div>
      )}

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Trace by batch number, GTIN, medicine, supplier, or hospital..."
          className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded text-sm bg-white"
        />
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <th className="py-2.5 px-3">Batch &amp; Medicine</th>
                {isAdminScope && <th className="py-2.5 px-3">Hospital</th>}
                <th className="py-2.5 px-3">Expiry</th>
                <th className="py-2.5 px-3 text-right">Qty / Quar.</th>
                <th className="py-2.5 px-3">Recall Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {matchingBatches.slice(0, 20).map((b) => {
                const med = medicines.find((m) => m.id === b.medicine_id);
                const hosp = hospitals.find((h) => h.id === b.hospital_id);
                const rs = b.recall_status ?? 'none';
                return (
                  <tr
                    key={b.id}
                    onClick={() => setSelectedBatchId(b.id)}
                    className={`cursor-pointer ${selectedBatch?.id === b.id ? 'bg-[#EAF4F2]/70' : 'hover:bg-slate-50'}`}
                  >
                    <td className="py-2.5 px-3">
                      <div className="font-mono font-bold text-[#142C49]">{b.batch_number || 'MISSING'}</div>
                      <div className="text-[11px] text-slate-500">{med?.generic_name} ({med?.strength})</div>
                    </td>
                    {isAdminScope && <td className="py-2.5 px-3 text-slate-600">{hosp?.name}</td>}
                    <td className="py-2.5 px-3 whitespace-nowrap">{formatDate(b.expiry_date)}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{b.quantity_on_hand} / {b.quantity_quarantined}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          rs === 'recalled'
                            ? 'bg-[#FDECEC] text-[#D84F54]'
                            : rs === 'under_investigation'
                            ? 'bg-[#FEF3EB] text-[#D97736]'
                            : rs === 'resolved'
                            ? 'bg-[#EAF4F2] text-[#087F75]'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {rs.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Recall & Movement Detail */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-4 shadow-card space-y-4 text-xs">
          {selectedBatch ? (
            <>
              <div className="border-b border-slate-200 pb-2.5">
                <div className="font-mono font-bold text-sm text-[#142C49]">
                  Batch {selectedBatch.batch_number || selectedBatch.id}
                </div>
                <div className="text-slate-500 mt-0.5">
                  Supplier: {suppliers.find((s) => s.id === selectedBatch.supplier_id)?.name ?? 'Unknown'} • Received {formatDate(selectedBatch.received_date)}
                </div>
              </div>

              {canManageRecall && (
                <div className="space-y-2 p-3 rounded bg-slate-50 border border-slate-200">
                  <div className="font-bold text-[#142C49] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-[#D84F54]" /> Recall &amp; Quarantine Controls
                  </div>
                  <input
                    value={recallReason}
                    onChange={(e) => setRecallReason(e.target.value)}
                    placeholder="Recall / investigation reason..."
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setBatchRecallStatus(selectedBatch.id, 'under_investigation', recallReason, actor);
                        setFeedback(`Batch ${selectedBatch.batch_number} marked Under Investigation and blocked from redistribution.`);
                      }}
                      className="px-2.5 py-1 rounded bg-[#D97736] text-white font-semibold"
                    >
                      Mark Investigation
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBatchRecallStatus(selectedBatch.id, 'recalled', recallReason, actor);
                        setFeedback(`Batch ${selectedBatch.batch_number} RECALLED, quarantined, and recall alert dispatched.`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#D84F54] text-white font-semibold"
                    >
                      <AlertOctagon className="w-3 h-3" /> Quarantine &amp; Recall
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBatchRecallStatus(selectedBatch.id, 'resolved', recallReason, actor);
                        setFeedback(`Batch ${selectedBatch.batch_number} recall marked Resolved.`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#087F75] text-white font-semibold"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Resolve
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="font-bold text-[#142C49] flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[#087F75]" /> Batch Movement History ({selectedMovements.length})
                </div>
                {selectedMovements.length === 0 ? (
                  <p className="text-slate-500">No recorded movements yet for this batch.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {selectedMovements.map((m) => (
                      <div key={m.id} className="p-2 rounded bg-slate-50 border border-slate-200 flex justify-between gap-2">
                        <div>
                          <div className="font-mono font-semibold uppercase">{m.movement_type}</div>
                          <div className="text-[11px] text-slate-500">{m.reason}</div>
                        </div>
                        <div className="text-right font-mono">
                          <div className="font-bold">{m.quantity_delta >= 0 ? `+${m.quantity_delta}` : m.quantity_delta}</div>
                          <div className="text-[10px] text-slate-400">{formatDateTime(m.created_at)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="text-slate-500">Select a batch to trace history or manage recalls.</div>
          )}
        </div>
      </div>
    </div>
  );
};
