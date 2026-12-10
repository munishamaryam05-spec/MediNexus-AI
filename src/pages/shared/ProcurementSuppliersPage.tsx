import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, CreditCard, FileText, RefreshCw, ShoppingCart, Truck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { findNetworkMedicineSources } from '@/services/networkSearchEngine';
import {
  initiatePurchaseOrderPayment,
  isDemoTestPaymentMode,
  isPaymentModuleEnabled,
} from '@/services/paymentService';
import { DATA_MODE } from '@/integrations/supabase/client';
import { PaymentTransaction } from '@/types';
import { formatCurrency, formatDate, formatDateTime } from '@/utils/formatters';
import { canInitiatePurchaseOrderPayment } from '@/utils/permissions';

export const ProcurementSuppliersPage: React.FC<{ isAdminScope?: boolean; tab?: 'procurement' | 'suppliers' }> = ({
  isAdminScope = false,
  tab = 'procurement',
}) => {
  const { user } = useAuth();
  const {
    isLive,
    predictions,
    suppliers,
    supplierMedicines,
    purchaseOrders,
    paymentTransactions,
    medicines,
    hospitals,
    batches,
    consumptionRecords,
    createPurchaseOrder,
    approvePurchaseOrder,
    recordVerifiedDemoPayment,
    refreshData,
  } = useData();

  const hospitalId = user?.hospital_id ?? 'hosp-a';
  const actor = {
    id: user?.id ?? 'usr',
    name: user?.full_name ?? 'Procurement Officer',
    role: user?.role ?? 'procurement_officer',
    hospitalId: user?.hospital_id ?? null,
  };

  const [feedback, setFeedback] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [payingPoId, setPayingPoId] = useState<string | null>(null);
  const [receiptTx, setReceiptTx] = useState<PaymentTransaction | null>(null);
  const paymentEnabled = isPaymentModuleEnabled();
  const demoTestPayments = isDemoTestPaymentMode();
  const canPay = !isAdminScope && canInitiatePurchaseOrderPayment(user?.role);
  const myHospitalName = hospitals.find((h) => h.id === hospitalId)?.name ?? 'Hospital';

  const scopedPayments = useMemo(
    () => paymentTransactions.filter((tx) => (isAdminScope ? true : tx.hospital_id === hospitalId)),
    [paymentTransactions, isAdminScope, hospitalId]
  );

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

  const supplierWarnings = useMemo(() => {
    return suppliers.map((s) => {
      const sPos = purchaseOrders.filter((po) => po.supplier_id === s.id);
      const delayedCount = sPos.filter((po) => po.status === 'delayed').length;
      const singleSourceMeds = medicines.filter((m) => {
        const offers = supplierMedicines.filter((sm) => sm.medicine_id === m.id);
        return offers.length <= 1 && offers.some((o) => o.supplier_id === s.id);
      });
      const isAtRisk = delayedCount > 0 || s.on_time_rate_pct < 90;
      return {
        supplier: s,
        totalPos: sPos.length,
        delayedCount,
        singleSourceCount: singleSourceMeds.length,
        isAtRisk,
        expectedVsActual: delayedCount > 0 ? `${s.avg_lead_time_days}d SLA → +3d delay trend` : `${s.avg_lead_time_days}d SLA (On Track)`,
      };
    });
  }, [suppliers, purchaseOrders, medicines, supplierMedicines]);

  if (tab === 'suppliers') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-[#142C49]">Supplier Management &amp; Early Warning</h2>
          <p className="text-xs text-slate-500">
            Verified pharmaceutical distributors, delivery delay trends, single-source risks, and on-time SLA metrics
          </p>
        </div>

        {/* Smart Supplier Early Warning Banner */}
        <div className="bg-white border border-slate-200 border-l-4 border-l-[#D97736] rounded-md p-4 shadow-card space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#D97736] uppercase">
            <AlertTriangle className="w-4 h-4" /> Smart Supplier Early Warning
          </div>
          <div className="grid sm:grid-cols-2 gap-2 text-xs">
            {supplierWarnings
              .filter((w) => w.isAtRisk)
              .map((w) => (
                <div key={w.supplier.id} className="p-2.5 rounded bg-[#FEF3EB]/60 border border-[#D97736]/30">
                  <div className="font-bold text-[#142C49]">{w.supplier.name}</div>
                  <div className="text-slate-600 mt-0.5">
                    {w.expectedVsActual} • Delayed POs: <strong>{w.delayedCount}</strong> • On-time SLA: <strong>{w.supplier.on_time_rate_pct}%</strong>
                  </div>
                </div>
              ))}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {supplierWarnings.map(({ supplier: s, delayedCount, expectedVsActual, singleSourceCount, isAtRisk }) => (
            <div key={s.id} className="bg-white border border-slate-200 rounded-md p-5 shadow-card space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-base text-[#142C49]">{s.name}</span>
                <div className="flex items-center gap-1.5">
                  {isAtRisk && (
                    <span className="px-2 py-0.5 rounded bg-[#FEF3EB] text-[#D97736] text-[10px] font-bold uppercase">
                      Delay Watch
                    </span>
                  )}
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#EAF4F2] text-[#087F75]">{s.code}</span>
                </div>
              </div>
              <div className="text-xs text-slate-600">
                Contact: {s.contact_person} • {s.email} • {s.phone}
              </div>
              <div className="text-[11px] text-slate-500">
                Lead Trend: <strong className="text-[#142C49]">{expectedVsActual}</strong> • Delayed POs: <strong>{delayedCount}</strong> • Single-source items: <strong>{singleSourceCount}</strong>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 text-xs">
                <div className="p-2 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Avg Lead Time</div>
                  <div className="font-bold text-[#142C49]">{s.avg_lead_time_days} days</div>
                </div>
                <div className="p-2 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">On-Time SLA</div>
                  <div className={`font-bold ${s.on_time_rate_pct < 90 ? 'text-[#D97736]' : 'text-[#087F75]'}`}>{s.on_time_rate_pct}%</div>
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
      {paymentError && (
        <div className="p-3 rounded bg-[#FDECEC] border border-[#D84F54]/30 text-xs font-medium text-[#D84F54] flex justify-between">
          <span>{paymentError}</span>
          <button onClick={() => setPaymentError(null)} className="underline">Dismiss</button>
        </div>
      )}
      {!paymentEnabled ? (
        <div className="p-3 rounded bg-amber-50 border border-amber-200 text-xs text-amber-800">
          <strong>
            {DATA_MODE === 'supabase'
              ? 'Razorpay Test Payments Disabled:'
              : 'Razorpay Test Payments Disabled in Demo Mode:'}
          </strong>{' '}
          Purchase order payments require <span className="font-mono">VITE_ENABLE_TEST_PAYMENTS=true</span> with deployed server-side Razorpay Test Mode Edge Functions and secrets. No simulated payments or fake receipts are generated.
        </div>
      ) : demoTestPayments ? (
        <div className="p-3 rounded bg-[#EAF4F2] border border-[#087F75]/30 text-xs text-[#142C49]">
          <strong className="text-[#087F75]">RAZORPAY TEST MODE – DEMO:</strong> Real Razorpay Test Checkout is enabled for allowlisted demo Purchase Orders (<span className="font-mono">rzp_test_*</span> only). Demo payment status is local to this session and is <strong>not</strong> a persisted real procurement payment or supplier settlement.
        </div>
      ) : null}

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
              <th className="py-2.5 px-3">PO Status</th>
              <th className="py-2.5 px-3">Payment</th>
              <th className="py-2.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {scopedPos.map((po) => {
              const med = medicines.find((m) => m.id === po.medicine_id);
              const sup = suppliers.find((s) => s.id === po.supplier_id);
              const payStatus = po.payment_status ?? 'unpaid';
              const isEligibleForPay = ['approved', 'ordered', 'delayed'].includes(po.status) && payStatus !== 'paid' && payStatus !== 'refunded';
              const matchedTx = scopedPayments.find((tx) => tx.purchase_order_id === po.id);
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
                  <td className="py-3 px-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                        payStatus === 'paid'
                          ? 'bg-[#EAF4F2] text-[#087F75]'
                          : payStatus === 'failed'
                          ? 'bg-[#FDECEC] text-[#D84F54]'
                          : payStatus === 'refunded'
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {payStatus}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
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
                    ) : canPay && isEligibleForPay ? (
                      <button
                        type="button"
                        disabled={!paymentEnabled || payingPoId === po.id}
                        title={!paymentEnabled ? 'Payments disabled (VITE_ENABLE_TEST_PAYMENTS=false)' : 'Pay via Razorpay Test Mode'}
                        onClick={async () => {
                          if (payingPoId) return;
                          setPaymentError(null);
                          setPayingPoId(po.id);
                          const res = await initiatePurchaseOrderPayment({
                            purchaseOrderId: po.id,
                            hospitalName: myHospitalName,
                            supplierName: sup?.name ?? 'Supplier',
                            userName: actor.name,
                            userEmail: user?.email ?? '',
                            onStatusChange: (state, msg) => {
                              if (state === 'creating_order' || state === 'checkout_open' || state === 'verifying' || state === 'paid') {
                                setFeedback(msg ?? null);
                              }
                            },
                          });
                          setPayingPoId(null);
                          if (!res.ok && res.error) {
                            setPaymentError(res.error);
                          } else if (res.ok && res.verifiedTransaction) {
                            recordVerifiedDemoPayment(res.verifiedTransaction);
                          } else if (res.ok) {
                            await refreshData();
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#142C49] text-white font-semibold disabled:opacity-50"
                      >
                        {payStatus === 'failed' ? <RefreshCw className="w-3 h-3" /> : <CreditCard className="w-3 h-3" />}
                        {payingPoId === po.id ? 'Processing...' : payStatus === 'failed' ? 'Retry Payment' : 'Pay Now'}
                      </button>
                    ) : matchedTx ? (
                      <button
                        type="button"
                        onClick={() => setReceiptTx(matchedTx)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-[#142C49] font-semibold"
                      >
                        <FileText className="w-3 h-3" /> Receipt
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

      {/* Verified Payment Transactions & Receipts */}
      <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm text-[#142C49] flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#087F75]" />
            {demoTestPayments ? 'RAZORPAY TEST MODE – DEMO Transactions' : 'Razorpay Test Payment Transactions'} ({scopedPayments.length})
          </div>
          <span className="text-[11px] text-slate-500">
            Collected to MediNexus AI Platform Merchant Account (Test Mode) • Supplier payouts/Route excluded
          </span>
        </div>
        {scopedPayments.length === 0 ? (
          <div className="p-4 text-xs text-slate-500">
            {paymentEnabled
              ? 'No payment transactions recorded yet.'
              : isLive
                ? 'Razorpay Test Payments are disabled in this live environment (VITE_ENABLE_TEST_PAYMENTS=false).'
                : 'No payment transactions in Demo Mode (live Supabase + Razorpay Test Mode required).'}
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <th className="py-2.5 px-4">Transaction ID</th>
                <th className="py-2.5 px-3">Razorpay Order / Payment</th>
                <th className="py-2.5 px-3 text-right">Amount (INR)</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Updated</th>
                <th className="py-2.5 px-4 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {scopedPayments.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2.5 px-4 font-mono text-[11px]">{tx.id.slice(0, 8)}…</td>
                  <td className="py-2.5 px-3 font-mono text-[11px]">
                    {tx.razorpay_order_id ?? '—'} {tx.razorpay_payment_id ? `• ${tx.razorpay_payment_id}` : ''}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold">
                    {formatCurrency(tx.amount_paise / 100)}
                  </td>
                  <td className="py-2.5 px-3 uppercase font-semibold">{tx.payment_status}</td>
                  <td className="py-2.5 px-3 text-slate-500">{formatDateTime(tx.updated_at)}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setReceiptTx(tx)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 text-[#142C49] font-semibold"
                    >
                      <FileText className="w-3 h-3" /> View Receipt
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Verified Payment Receipt Modal */}
      {receiptTx && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="text-sm font-bold text-[#142C49]">
                {demoTestPayments || receiptTx.id.startsWith('demo-tx-')
                  ? 'RAZORPAY TEST MODE – DEMO Receipt'
                  : 'Payment Transaction Receipt (Test Mode)'}
              </h3>
              <button type="button" onClick={() => setReceiptTx(null)} className="text-slate-500 underline">
                Close
              </button>
            </div>
            {(demoTestPayments || receiptTx.id.startsWith('demo-tx-')) && (
              <div className="p-2 rounded bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                <strong>RAZORPAY TEST MODE – DEMO:</strong> Local demo session receipt only — not a persisted real procurement payment or supplier settlement.
              </div>
            )}
            <div className="space-y-1.5">
              <div><strong>Transaction UUID:</strong> <span className="font-mono">{receiptTx.id}</span></div>
              <div><strong>Razorpay Order ID:</strong> <span className="font-mono">{receiptTx.razorpay_order_id ?? 'N/A'}</span></div>
              <div><strong>Razorpay Payment ID:</strong> <span className="font-mono">{receiptTx.razorpay_payment_id ?? 'Pending'}</span></div>
              <div><strong>Amount:</strong> <span className="font-mono font-bold">{formatCurrency(receiptTx.amount_paise / 100)} ({receiptTx.currency})</span></div>
              <div><strong>Status:</strong> <span className="uppercase font-semibold">{receiptTx.payment_status}</span></div>
              <div><strong>Settlement Scope:</strong> MediNexus AI Platform Razorpay Merchant Account (Test Mode). Funds are not automatically transferred to the supplier.</div>
              {receiptTx.failure_reason && (
                <div className="text-[#D84F54]"><strong>Failure Reason:</strong> {receiptTx.failure_reason}</div>
              )}
              {receiptTx.refund_reference && (
                <div><strong>Refund Reference:</strong> <span className="font-mono">{receiptTx.refund_reference}</span> ({receiptTx.refund_status})</div>
              )}
              <div><strong>Timestamp:</strong> {formatDateTime(receiptTx.updated_at)}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
