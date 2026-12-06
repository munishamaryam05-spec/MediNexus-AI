import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  Clock,
  Package,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { KpiCard } from '@/components/KpiCard';
import { RiskBadge, TransferStatusBadge } from '@/components/StatusBadge';
import { formatDateTime, formatNumber } from '@/utils/formatters';

export const HospitalOverviewPage: React.FC = () => {
  const { user } = useAuth();
  const { predictions, expiryRisks, transfers, purchaseOrders, movements, medicines } = useData();
  const navigate = useNavigate();

  const hospitalId = user?.hospital_id ?? 'hosp-a';
  const myPredictions = predictions.filter((p) => p.hospital_id === hospitalId);
  const myExpiry = expiryRisks.filter((e) => e.hospital_id === hospitalId && e.bucket !== 'safe');
  const myIncoming = transfers.filter((t) => t.requesting_hospital_id === hospitalId);
  const myOutgoing = transfers.filter((t) => t.source_hospital_id === hospitalId);
  const myPos = purchaseOrders.filter((p) => p.hospital_id === hospitalId);
  const myMovements = movements.filter((m) => m.hospital_id === hospitalId).slice(0, 8);

  const totalAvailable = myPredictions.reduce((s, p) => s + p.available_stock, 0);
  const criticalItems = myPredictions.filter((p) => p.risk_level === 'critical');
  const lowStockItems = myPredictions.filter((p) => p.risk_level === 'high' || p.risk_level === 'critical');
  const outOfStock = myPredictions.filter((p) => p.available_stock === 0);
  const unusualItems = myPredictions.filter((p) => p.has_unusual_consumption);
  const delayedPos = myPos.filter((p) => p.status === 'delayed');
  const pendingOutgoingApprovals = myOutgoing.filter((t) => t.status === 'requested');

  const chartData = [...myPredictions]
    .sort((a, b) => (a.days_of_stock_remaining ?? 999) - (b.days_of_stock_remaining ?? 999))
    .slice(0, 8)
    .map((p) => ({
      name: p.generic_name.length > 14 ? `${p.generic_name.slice(0, 14)}…` : p.generic_name,
      days: p.days_of_stock_remaining ?? 0,
      leadTime: p.supplier_lead_time_days,
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#142C49]">Hospital Overview</h2>
          <p className="text-xs text-slate-500">
            Real-time clinical pharmacy readiness, stockout risk, and transfer coordination
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/hospital/stockout')}
            className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142C49]"
          >
            Open Stockout Intelligence
          </button>
          <button
            onClick={() => navigate('/hospital/ai-assistant')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold"
          >
            <Bot className="w-3.5 h-3.5" />
            Resolve Shortages with AI
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Tracked Medicines"
          value={myPredictions.length}
          subtext={`${formatNumber(totalAvailable)} total usable units`}
          icon={Package}
          tone="navy"
          onClick={() => navigate('/hospital/inventory')}
        />
        <KpiCard
          label="Critical Shortages"
          value={criticalItems.length}
          subtext={`${outOfStock.length} out of stock • ${lowStockItems.length} low stock`}
          icon={ShieldAlert}
          tone="red"
          onClick={() => navigate('/hospital/stockout')}
        />
        <KpiCard
          label="Expiry Alerts (≤90d)"
          value={myExpiry.length}
          subtext={`${myExpiry.filter((e) => e.bucket === 'expired' || e.bucket === '7_days').length} urgent (≤7d/expired)`}
          icon={CalendarClock}
          tone="amber"
          onClick={() => navigate('/hospital/expiry')}
        />
        <KpiCard
          label="Active Transfers"
          value={myIncoming.filter((t) => t.status !== 'received').length + myOutgoing.filter((t) => t.status !== 'received').length}
          subtext={`${pendingOutgoingApprovals.length} awaiting your approval`}
          icon={ArrowDownLeft}
          tone="teal"
          onClick={() => navigate('/hospital/transfers-in')}
        />
      </div>

      {/* ACTION REQUIRED TODAY */}
      <div className="bg-white border border-slate-200 border-l-4 border-l-[#D84F54] rounded-md shadow-card p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-5 h-5 text-[#D84F54]" />
            <h3 className="text-base font-bold text-[#142C49]">ACTION REQUIRED TODAY</h3>
          </div>
          <span className="text-xs font-medium text-slate-500">Prioritized clinical &amp; supply interventions</span>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
          {outOfStock.map((item) => (
            <div key={`oos-${item.medicine_id}`} className="p-3.5 rounded border border-[#D84F54]/30 bg-[#FDECEC]/60">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#D84F54] uppercase">Out of Stock</span>
                <RiskBadge risk={item.risk_level} />
              </div>
              <div className="mt-1 font-semibold text-sm text-[#142C49]">
                {item.generic_name} ({item.strength})
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Available: 0 • Incoming PO: {item.incoming_supply}
              </p>
              <button
                onClick={() => navigate('/hospital/ai-assistant')}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#087F75] hover:underline"
              >
                Search Network Surplus <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          ))}

          {criticalItems
            .filter((p) => p.available_stock > 0)
            .map((item) => (
              <div key={`crit-${item.medicine_id}`} className="p-3.5 rounded border border-[#D97736]/30 bg-[#FEF3EB]/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#D97736] uppercase">
                    Predicted Stockout ({item.days_of_stock_remaining}d)
                  </span>
                  <RiskBadge risk={item.risk_level} />
                </div>
                <div className="mt-1 font-semibold text-sm text-[#142C49]">
                  {item.generic_name} ({item.strength})
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Avail: {item.available_stock} • Burn: {item.avg_daily_consumption}/day
                </p>
                <button
                  onClick={() => navigate('/hospital/ai-assistant')}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#087F75] hover:underline"
                >
                  Open AI Redistribution Finder <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            ))}

          {delayedPos.map((po) => {
            const med = medicines.find((m) => m.id === po.medicine_id);
            return (
              <div key={po.id} className="p-3.5 rounded border border-amber-300 bg-amber-50/70">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 uppercase">
                  <Clock className="w-3.5 h-3.5" /> Delayed Supply ({po.po_number})
                </div>
                <div className="mt-1 font-semibold text-sm text-[#142C49]">
                  {med?.generic_name} ({po.quantity} units)
                </div>
                <p className="text-xs text-slate-600 mt-1">{po.notes ?? 'Supplier delivery delayed.'}</p>
              </div>
            );
          })}

          {unusualItems.slice(0, 2).map((item) => (
            <div key={`unusual-${item.medicine_id}`} className="p-3.5 rounded border border-slate-200 bg-slate-50">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#142C49] uppercase">
                <TrendingUp className="w-3.5 h-3.5 text-[#D97736]" /> Unusual Consumption Spike
              </div>
              <div className="mt-1 font-semibold text-sm text-[#142C49]">
                {item.generic_name}
              </div>
              <p className="text-xs text-slate-600 mt-1">
                7d avg {item.recent_7d_avg}/day vs 30d baseline {item.historical_30d_avg}/day
              </p>
            </div>
          ))}

          {myExpiry
            .filter((e) => e.bucket === '7_days' || e.bucket === 'expired')
            .slice(0, 2)
            .map((exp) => (
              <div key={exp.batch_id} className="p-3.5 rounded border border-[#D97736]/30 bg-white">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#D97736] uppercase">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {exp.days_until_expiry < 0 ? 'Expired Batch' : `Expires in ${exp.days_until_expiry}d`}
                </div>
                <div className="mt-1 font-semibold text-sm text-[#142C49]">
                  {exp.generic_name} • Batch {exp.batch_number}
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {exp.quantity_available} usable / {exp.quantity_quarantined} quarantined
                </p>
              </div>
            ))}

          {pendingOutgoingApprovals.map((tr) => {
            const med = medicines.find((m) => m.id === tr.medicine_id);
            return (
              <div key={tr.id} className="p-3.5 rounded border border-[#087F75]/30 bg-[#EAF4F2]/60">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#087F75] uppercase">
                  <ArrowUpRight className="w-3.5 h-3.5" /> Pending Transfer Approval
                </div>
                <div className="mt-1 font-semibold text-sm text-[#142C49]">
                  {tr.request_code} — {med?.generic_name} ({tr.requested_quantity})
                </div>
                <button
                  onClick={() => navigate('/hospital/transfers-out')}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#087F75] hover:underline"
                >
                  Review Request <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          {outOfStock.length === 0 && criticalItems.length === 0 && delayedPos.length === 0 && (
            <div className="col-span-full flex items-center gap-2 text-sm text-[#087F75] font-medium">
              <CheckCircle2 className="w-5 h-5" />
              All critical clinical stock levels are currently within safe operating buffers.
            </div>
          )}
        </div>
      </div>

      {/* Chart + Recent Activity */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#142C49]">Lowest Days of Stock Remaining</h3>
              <p className="text-xs text-slate-500">Compared against supplier lead time (days)</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="days" name="Days Remaining" fill="#087F75" radius={[3, 3, 0, 0]} />
                <Bar dataKey="leadTime" name="Supplier Lead Time (d)" fill="#D97736" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-5 shadow-card flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#142C49]">Recent Transfers &amp; Movements</h3>
            <button
              onClick={() => navigate('/hospital/activity')}
              className="text-xs font-semibold text-[#087F75] hover:underline"
            >
              View All
            </button>
          </div>
          <div className="space-y-2.5 flex-1 overflow-y-auto">
            {[...myIncoming, ...myOutgoing].slice(0, 3).map((tr) => {
              const med = medicines.find((m) => m.id === tr.medicine_id);
              return (
                <div key={tr.id} className="p-2.5 rounded border border-slate-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#142C49] truncate">
                      {tr.request_code} • {med?.generic_name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Qty: {tr.approved_quantity ?? tr.requested_quantity} • {formatDateTime(tr.updated_at)}
                    </div>
                  </div>
                  <TransferStatusBadge status={tr.status} />
                </div>
              );
            })}
            {myMovements.slice(0, 4).map((mov) => {
              const med = medicines.find((m) => m.id === mov.medicine_id);
              return (
                <div key={mov.id} className="p-2.5 rounded bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#142C49] truncate">
                      {mov.movement_type.toUpperCase()} • {med?.generic_name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{mov.reason}</div>
                  </div>
                  <span
                    className={`text-xs font-mono font-semibold ${
                      mov.quantity_delta >= 0 ? 'text-[#087F75]' : 'text-[#D84F54]'
                    }`}
                  >
                    {mov.quantity_delta >= 0 ? `+${mov.quantity_delta}` : mov.quantity_delta}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
