import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Globe,
  Package,
  ShieldAlert,
  ShoppingCart,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useData } from '@/contexts/DataContext';
import { DATA_MODE } from '@/integrations/supabase/client';
import { KpiCard } from '@/components/KpiCard';
import { RiskBadge, TransferStatusBadge } from '@/components/StatusBadge';
import { formatNumber } from '@/utils/formatters';

export const AdminOverviewPage: React.FC = () => {
  const { hospitals, medicines, predictions, expiryRisks, transfers, purchaseOrders, auditLogs } = useData();
  const navigate = useNavigate();

  const activeHospitals = hospitals.filter((h) => h.status === 'active');
  const hospitalFacilities = hospitals.filter((h) => (h.facility_type ?? 'hospital') === 'hospital');
  const clinicFacilities = hospitals.filter((h) => h.facility_type === 'clinic');
  const pendingApplications = hospitals.filter((h) => ['pending', 'under_review', 'info_required'].includes(h.status));
  const suspendedFacilities = hospitals.filter((h) => h.status === 'suspended');

  const facilityBreakdownData = [
    {
      type: 'Hospitals',
      active: hospitalFacilities.filter((h) => h.status === 'active').length,
      pending: hospitalFacilities.filter((h) => ['pending', 'under_review', 'info_required'].includes(h.status)).length,
      suspended: hospitalFacilities.filter((h) => h.status === 'suspended').length,
    },
    {
      type: 'Clinics',
      active: clinicFacilities.filter((h) => h.status === 'active').length,
      pending: clinicFacilities.filter((h) => ['pending', 'under_review', 'info_required'].includes(h.status)).length,
      suspended: clinicFacilities.filter((h) => h.status === 'suspended').length,
    },
  ];
  const totalNetworkStock = predictions.reduce((s, p) => s + p.available_stock, 0);
  const criticalPredictions = predictions.filter((p) => p.risk_level === 'critical');
  const hospitalsWithCritical = new Set(criticalPredictions.map((p) => p.hospital_id)).size;
  const expiryAlertsCount = expiryRisks.filter((e) => e.bucket !== 'safe').length;
  const pendingTransfers = transfers.filter((t) => !['received', 'cancelled', 'source_rejected', 'admin_rejected'].includes(t.status));
  const completedTransfers = transfers.filter((t) => t.status === 'received');
  const procurementReqs = purchaseOrders.filter((p) => p.status === 'pending_approval' || p.status === 'delayed');

  const hospitalComparison = activeHospitals.map((h) => {
    const hp = predictions.filter((p) => p.hospital_id === h.id);
    return {
      name: h.name.split(' ').slice(0, 2).join(' '),
      critical: hp.filter((p) => p.risk_level === 'critical').length,
      high: hp.filter((p) => p.risk_level === 'high').length,
      healthy: hp.filter((p) => p.risk_level === 'low').length,
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#142C49]">Network Overview</h2>
          <p className="text-xs text-slate-500">
            Real-time multi-hospital supply posture, predicted stockouts, and redistribution command
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/admin/approvals')}
            className="px-3 py-1.5 rounded bg-[#142C49] text-white text-xs font-semibold"
          >
            Review Transfer Approvals
          </button>
          <button
            onClick={() => navigate('/admin/simulation')}
            className="px-3 py-1.5 rounded border border-slate-300 bg-white text-xs font-semibold text-[#142C49]"
          >
            Open Simulation Lab
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Participating Facilities"
          value={`${hospitalFacilities.length} ${hospitalFacilities.length === 1 ? 'Hospital' : 'Hospitals'} / ${clinicFacilities.length} ${clinicFacilities.length === 1 ? 'Clinic' : 'Clinics'}`}
          subtext={`${activeHospitals.length} active • ${pendingApplications.length} pending • ${suspendedFacilities.length} suspended${DATA_MODE !== 'supabase' ? ' (DEMO)' : ''}`}
          icon={Building2}
          tone="navy"
          onClick={() => navigate('/admin/hospitals')}
        />
        <KpiCard
          label="Total Network Stock"
          value={formatNumber(totalNetworkStock)}
          subtext={`Across ${medicines.length} tracked medicines`}
          icon={Package}
          tone="teal"
          onClick={() => navigate('/admin/inventory')}
        />
        <KpiCard
          label="Critical Shortages"
          value={criticalPredictions.length}
          subtext={`In ${hospitalsWithCritical} hospital(s) • ${expiryAlertsCount} expiry alerts`}
          icon={ShieldAlert}
          tone="red"
          onClick={() => navigate('/admin/stockout')}
        />
        <KpiCard
          label="Transfers (Pending / Done)"
          value={`${pendingTransfers.length} / ${completedTransfers.length}`}
          subtext={`${procurementReqs.length} urgent procurement items`}
          icon={ArrowLeftRight}
          tone="amber"
          onClick={() => navigate('/admin/redistribution')}
        />
      </div>

      {/* Facility-Type Participation Breakdown */}
      <div className="bg-white border border-slate-200 rounded-md p-5 shadow-card grid lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-5 space-y-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[#142C49]">Facility-Type Participation Breakdown</h3>
            {DATA_MODE !== 'supabase' && (
              <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-700">
                DEMO DATA
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Hospitals and clinics are tracked separately based on authorized facility records.
          </p>
          <div className="grid grid-cols-2 gap-2 text-xs pt-1">
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">Total Hospitals</div>
              <div className="text-base font-bold font-mono text-[#142C49]">{hospitalFacilities.length}</div>
            </div>
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">Total Clinics</div>
              <div className="text-base font-bold font-mono text-[#087F75]">{clinicFacilities.length}</div>
            </div>
          </div>
        </div>
        <div className="lg:col-span-7 h-44">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={facilityBreakdownData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="type" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip />
              <Bar dataKey="active" name="Active" fill="#087F75" />
              <Bar dataKey="pending" name="Pending" fill="#D97736" />
              <Bar dataKey="suspended" name="Suspended" fill="#D84F54" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Charts & Critical Alerts */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#142C49] mb-1">Hospital Risk Comparison</h3>
          <p className="text-xs text-slate-500 mb-4">Critical vs High-Risk vs Healthy medicine counts per hospital</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hospitalComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="critical" name="Critical" stackId="a" fill="#D84F54" />
                <Bar dataKey="high" name="High Risk" stackId="a" fill="#D97736" />
                <Bar dataKey="healthy" name="Healthy" stackId="a" fill="#087F75" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#142C49]">Critical Network Shortages</h3>
            <button onClick={() => navigate('/admin/stockout')} className="text-xs font-semibold text-[#087F75] hover:underline">
              All Predictions →
            </button>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {criticalPredictions.slice(0, 6).map((p) => (
              <div key={`${p.hospital_id}-${p.medicine_id}`} className="p-2.5 rounded border border-slate-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#142C49] truncate">
                    {p.generic_name} ({p.strength})
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {p.hospital_name} • Avail: {p.available_stock} • {p.days_of_stock_remaining ?? 0}d left
                  </div>
                </div>
                <RiskBadge risk={p.risk_level} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Transfers & Recent Activity */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-md p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#142C49] mb-3 flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#087F75]" /> Active &amp; Recent Redistribution Transfers
          </h3>
          <div className="space-y-2">
            {transfers.slice(0, 5).map((t) => {
              const med = medicines.find((m) => m.id === t.medicine_id);
              const reqH = hospitals.find((h) => h.id === t.requesting_hospital_id);
              const srcH = hospitals.find((h) => h.id === t.source_hospital_id);
              return (
                <div key={t.id} className="p-2.5 rounded border border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-[#142C49]">
                      {t.request_code} • {med?.generic_name} ({t.approved_quantity ?? t.requested_quantity})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {srcH?.name} → {reqH?.name}
                    </div>
                  </div>
                  <TransferStatusBadge status={t.status} />
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#142C49] mb-3 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#142C49]" /> Recent Network Audit Activity
          </h3>
          <div className="space-y-2">
            {auditLogs.slice(0, 5).map((a) => (
              <div key={a.id} className="p-2.5 rounded bg-slate-50 border border-slate-200/80 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#142C49]">{a.action}</span>
                  <span className="text-[11px] text-slate-500">{a.user_name}</span>
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">{a.reason}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom quick links */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div onClick={() => navigate('/admin/expiry')} className="bg-white border border-slate-200 rounded-md p-4 shadow-card cursor-pointer hover:border-[#087F75] flex items-center gap-3">
          <CalendarClock className="w-5 h-5 text-[#D97736]" />
          <div className="text-xs">
            <div className="font-bold text-[#142C49]">Expiry Intelligence ({expiryAlertsCount} batches ≤90d)</div>
            <div className="text-slate-500">Identify near-expiry surplus for FEFO redistribution</div>
          </div>
        </div>
        <div onClick={() => navigate('/admin/procurement')} className="bg-white border border-slate-200 rounded-md p-4 shadow-card cursor-pointer hover:border-[#087F75] flex items-center gap-3">
          <ShoppingCart className="w-5 h-5 text-[#087F75]" />
          <div className="text-xs">
            <div className="font-bold text-[#142C49]">Procurement Intelligence ({procurementReqs.length} urgent POs)</div>
            <div className="text-slate-500">Review delayed deliveries &amp; network-first sourcing</div>
          </div>
        </div>
      </div>
    </div>
  );
};
