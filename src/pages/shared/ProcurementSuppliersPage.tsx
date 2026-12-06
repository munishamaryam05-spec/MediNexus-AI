import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShoppingCart, Truck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { findNetworkMedicineSources } from '@/services/networkSearchEngine';
import { formatCurrency, formatDate } from '@/utils/formatters';

export const ProcurementSuppliersPage: React.FC<{ isAdminScope?: boolean; tab?: 'procurement' | 'suppliers' }> = ({
  isAdminScope = false,
  tab = 'procurement',
}) => {
  const { user } = useAuth();
  const {
    predictions,
    suppliers,
    supplierMedicines,
    purchaseOrders,
    medicines,
    hospitals,
    batches,
    consumptionRecords,
    createPurchaseOrder,
    approvePurchaseOrder,
  } = useData();

  const hospitalId = user?.hospital_id ?? 'hosp-a';
  const actor = {
    id: user?.id ?? 'usr',
    name: user?.full_name ?? 'Procurement Officer',
    role: user?.role ?? 'procurement_officer',
    hospitalId: user?.hospital_id ?? null,
  };

  const [feedback, setFeedback] = useState<string | null>(null);

  const reorderRecs = useMemo(() => {
    return predictions
      .filter((p) => (isAdminScope ? true : p.hospital_id === hospitalId))
      .filter((p) => p.risk_level === 'critical' || p.risk_level === 'high' || p.available_stock <= p.reorder_point)
      .map((p) => {
        const netSources = findNetworkMedicineSources(
          p.medicine_id,
          p.hospital_id,
          hospitals,
          medicines,
          batches,
          consumptionRecords,
          purchaseOrders
        );
        const totalNetworkSurplus = netSources.reduce((s, x) => s + x.max_safe_transferable_qty, 0);
        const suggestedQty = Math.max(50, Math.ceil(p.avg_daily_consumption * 30 - p.available_stock));
        const supMed = supplierMedicines.find((sm) => sm.medicine_id === p.medicine_id);
        const supplier = suppliers.find((s) => s.id === supMed?.supplier_id) ?? suppliers[0];

        return {
          prediction: p,
          totalNetworkSurplus,
          preferRedistribution: totalNetworkSurplus >= 40,
          suggestedQty,
          unitPrice: supMed?.unit_price ?? 200,
          supplier,
        };
      });
  }, [predictions, isAdminScope, hospitalId, hospitals, medicines, batches, consumptionRecords, purchaseOrders, supplierMedicines, suppliers]);

  const scopedPos = useMemo(
    () => purchaseOrders.filter((po) => (isAdminScope ? true : po.hospital_id === hospitalId)),
    [purchaseOrders, isAdminScope, hospitalId]
  );

  if (tab === 'suppliers') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-[#142C49]">Supplier Management</h2>
          <p className="text-xs text-slate-500">Verified pharmaceutical distributors, lead times, and on-time SLA metrics</p>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          {suppliers.map((s) => (
            <div key={s.id} className="bg-white border border-slate-200 rounded-md p-5 shadow-card space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-base text-[#142C49]">{s.name}</span>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#EAF4F2] text-[#087F75]">{s.code}</span>
              </div>
              <div className="text-xs text-slate-600">
                Contact: {s.contact_person} • {s.email} • {s.phone}
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 text-xs">
                <div className="p-2 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Avg Lead Time</div>
                  <div className="font-bold text-[#142C49]">{s.avg_lead_time_days} days</div>
                </div>
                <div className="p-2 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">On-Time SLA</div>
                  <div className="font-bold text-[#087F75]">{s.on_time_rate_pct}%</div>
                </div>
                <div className="p-2 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Rating</div>
                  <div className="font-bold text-[#142C49]">{s.rating} / 5.0</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#142C49]">Procurement Intelligence</h2>
        <p className="text-xs text-slate-500">
          Prioritizes safe inter-hospital redistribution before recommending external supplier purchase orders.
        </p>
      </div>

      {feedback && (
        <div className="p-3 rounded bg-[#EAF4F2] border border-[#087F75]/30 text-xs font-medium text-[#087F75] flex justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="underline">Dismiss</button>
        </div>
      )}

      {/* Recommendations */}
      <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-[#142C49] flex items-center gap-2">
          <ShoppingCart className="w-4 h-4 text-[#087F75]" />
          Reorder &amp; Redistribution Recommendations ({reorderRecs.length})
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <th className="py-2.5 px-4">Medicine</th>
              {isAdminScope && <th className="py-2.5 px-3">Hospital</th>}
              <th className="py-2.5 px-3 text-right">Avail / Reorder</th>
              <th className="py-2.5 px-3">Network Surplus</th>
              <th className="py-2.5 px-3">Suggested PO</th>
              <th className="py-2.5 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {reorderRecs.slice(0, 10).map((rec) => (
              <tr key={`${rec.prediction.hospital_id}-${rec.prediction.medicine_id}`}>
                <td className="py-3 px-4 font-semibold text-[#142C49]">
                  {rec.prediction.generic_name} ({rec.prediction.strength})
                </td>
                {isAdminScope && <td className="py-3 px-3">{rec.prediction.hospital_name}</td>}
                <td className="py-3 px-3 text-right font-mono">
                  {rec.prediction.available_stock} / {rec.prediction.reorder_point}
                </td>
                <td className="py-3 px-3">
                  {rec.preferRedistribution ? (
                    <span className="px-2 py-0.5 rounded bg-[#EAF4F2] text-[#087F75] font-semibold">
                      {rec.totalNetworkSurplus} avail in network (Prefer Transfer)
                    </span>
                  ) : (
                    <span className="text-slate-500">{rec.totalNetworkSurplus} avail</span>
                  )}
                </td>
                <td className="py-3 px-3 font-mono">
                  {rec.suggestedQty} × {formatCurrency(rec.unitPrice)} ({rec.supplier.name.split(' ')[0]})
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    onClick={() => {
                      const expected = new Date();
                      expected.setDate(expected.getDate() + rec.supplier.avg_lead_time_days);
                      const po = createPurchaseOrder(
                        {
                          hospitalId: rec.prediction.hospital_id,
                          supplierId: rec.supplier.id,
                          medicineId: rec.prediction.medicine_id,
                          quantity: rec.suggestedQty,
                          unitPrice: rec.unitPrice,
                          expectedDate: expected.toISOString().split('T')[0],
                          notes: 'Created from Procurement Intelligence recommendation (pending approval).',
                        },
                        actor
                      );
                      setFeedback(`Drafted ${po.po_number} for ${rec.prediction.generic_name} (Pending Approval).`);
                    }}
                    className="px-2.5 py-1 rounded bg-[#142C49] text-white font-semibold hover:bg-[#1E3F66]"
                  >
                    Draft PO
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Purchase Orders */}
      <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-[#142C49] flex items-center gap-2">
          <Truck className="w-4 h-4 text-[#142C49]" />
          Purchase Orders ({scopedPos.length})
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <th className="py-2.5 px-4">PO Number</th>
              <th className="py-2.5 px-3">Medicine</th>
              <th className="py-2.5 px-3">Supplier</th>
              <th className="py-2.5 px-3 text-right">Qty / Total</th>
              <th className="py-2.5 px-3">Expected</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-4 text-right">Approval</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {scopedPos.map((po) => {
              const med = medicines.find((m) => m.id === po.medicine_id);
              const sup = suppliers.find((s) => s.id === po.supplier_id);
              return (
                <tr key={po.id}>
                  <td className="py-3 px-4 font-mono font-bold text-[#142C49]">{po.po_number}</td>
                  <td className="py-3 px-3 font-semibold">{med?.generic_name}</td>
                  <td className="py-3 px-3 text-slate-600">{sup?.name}</td>
                  <td className="py-3 px-3 text-right font-mono">
                    {po.quantity} • {formatCurrency(po.total_amount)}
                  </td>
                  <td className="py-3 px-3">{formatDate(po.expected_delivery_date)}</td>
                  <td className="py-3 px-3">
                    {po.status === 'delayed' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FDECEC] text-[#D84F54] font-semibold uppercase">
                        <AlertTriangle className="w-3 h-3" /> Delayed
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold uppercase">
                        {po.status.replace('_', ' ')}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {po.status === 'pending_approval' ? (
                      <button
                        onClick={() => {
                          approvePurchaseOrder(po.id, actor);
                          setFeedback(`Approved ${po.po_number} for dispatch.`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#087F75] text-white font-semibold"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Approve PO
                      </button>
                    ) : (
                      <span className="text-slate-400">{po.approved_by ?? '—'}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
