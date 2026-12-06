import React, { useMemo, useState } from 'react';
import { AlertOctagon, CalendarClock, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { ExpiryRiskItem } from '@/types';
import { formatCurrency, formatDate } from '@/utils/formatters';

export const ExpiryManagementPage: React.FC<{ isAdminScope?: boolean }> = ({ isAdminScope = false }) => {
  const { user } = useAuth();
  const { expiryRisks } = useData();
  const [bucketFilter, setBucketFilter] = useState<'ALL' | ExpiryRiskItem['bucket']>('ALL');

  const hospitalId = user?.hospital_id ?? 'hosp-a';
  const scoped = useMemo(
    () => expiryRisks.filter((e) => (isAdminScope ? true : e.hospital_id === hospitalId)),
    [expiryRisks, isAdminScope, hospitalId]
  );

  const counts = useMemo(
    () => ({
      expired: scoped.filter((e) => e.bucket === 'expired').length,
      d7: scoped.filter((e) => e.bucket === '7_days').length,
      d30: scoped.filter((e) => e.bucket === '30_days').length,
      d60: scoped.filter((e) => e.bucket === '60_days').length,
      d90: scoped.filter((e) => e.bucket === '90_days').length,
      valueAtRisk: scoped
        .filter((e) => e.bucket !== 'safe')
        .reduce((s, e) => s + e.value_at_risk, 0),
    }),
    [scoped]
  );

  const filtered = useMemo(
    () =>
      scoped.filter((e) =>
        bucketFilter === 'ALL' ? e.bucket !== 'safe' : e.bucket === bucketFilter
      ),
    [scoped, bucketFilter]
  );

  const bucketBadge = (b: ExpiryRiskItem['bucket']) => {
    switch (b) {
      case 'expired':
        return 'bg-[#FDECEC] text-[#D84F54] border-[#D84F54]/30';
      case '7_days':
        return 'bg-[#FDECEC] text-[#D84F54] border-[#D84F54]/30';
      case '30_days':
        return 'bg-[#FEF3EB] text-[#D97736] border-[#D97736]/30';
      case '60_days':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case '90_days':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      default:
        return 'bg-[#EAF4F2] text-[#087F75] border-[#087F75]/30';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#142C49]">
            {isAdminScope ? 'Network Expiry Intelligence (FEFO)' : 'Expiry Management (FEFO)'}
          </h2>
          <p className="text-xs text-slate-500">
            First-Expiry-First-Out tracking. Expired &amp; quarantined batches are strictly blocked from redistribution.
          </p>
        </div>
        <div className="px-3.5 py-2 rounded bg-[#FEF3EB] border border-[#D97736]/30 text-xs font-semibold text-[#D97736]">
          Value at Risk (≤90d): {formatCurrency(counts.valueAtRisk)}
        </div>
      </div>

      {/* Bucket Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { key: 'ALL', label: 'All At-Risk (≤90d)', val: counts.expired + counts.d7 + counts.d30 + counts.d60 + counts.d90 },
          { key: 'expired', label: 'Already Expired', val: counts.expired },
          { key: '7_days', label: 'Within 7 Days', val: counts.d7 },
          { key: '30_days', label: 'Within 30 Days', val: counts.d30 },
          { key: '60_days', label: 'Within 60 Days', val: counts.d60 },
          { key: '90_days', label: 'Within 90 Days', val: counts.d90 },
        ].map((card) => (
          <button
            key={card.key}
            onClick={() => setBucketFilter(card.key as typeof bucketFilter)}
            className={`p-3 rounded border text-left bg-white transition-all ${
              bucketFilter === card.key ? 'border-[#087F75] ring-2 ring-[#087F75]/30' : 'border-slate-200'
            }`}
          >
            <div className="text-xs text-slate-500 font-medium">{card.label}</div>
            <div className="text-xl font-bold text-[#142C49] mt-1 tabular-nums">{card.val}</div>
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <th className="py-3 px-4 font-semibold">FEFO</th>
              <th className="py-3 px-3 font-semibold">Medicine &amp; Batch</th>
              {isAdminScope && <th className="py-3 px-3 font-semibold">Hospital</th>}
              <th className="py-3 px-3 font-semibold text-right">Qty / Value</th>
              <th className="py-3 px-3 font-semibold">Expiry Date</th>
              <th className="py-3 px-3 font-semibold">Bucket</th>
              <th className="py-3 px-4 font-semibold">Redistribution Policy</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.map((item) => (
              <tr key={item.batch_id} className="hover:bg-slate-50/70">
                <td className="py-3 px-4 font-mono font-bold text-[#142C49]">#{item.fefo_priority}</td>
                <td className="py-3 px-3">
                  <div className="font-semibold text-[#142C49]">
                    {item.generic_name} ({item.strength})
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">Batch: {item.batch_number || 'MISSING'}</div>
                </td>
                {isAdminScope && <td className="py-3 px-3 text-slate-700">{item.hospital_name}</td>}
                <td className="py-3 px-3 text-right font-mono">
                  <div className="font-semibold text-[#142C49]">{item.quantity_available} avail</div>
                  <div className="text-[11px] text-slate-500">{formatCurrency(item.value_at_risk)}</div>
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <div>{formatDate(item.expiry_date)}</div>
                  <div className="text-[11px] text-slate-500">
                    {item.days_until_expiry < 0
                      ? `${Math.abs(item.days_until_expiry)}d ago`
                      : `in ${item.days_until_expiry}d`}
                  </div>
                </td>
                <td className="py-3 px-3">
                  <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold uppercase ${bucketBadge(item.bucket)}`}>
                    {item.bucket.replace('_', ' ')}
                  </span>
                </td>
                <td className="py-3 px-4 max-w-xs">
                  <div className="flex items-start gap-1.5">
                    {item.can_redistribute ? (
                      <ShieldCheck className="w-4 h-4 text-[#087F75] shrink-0 mt-0.5" />
                    ) : item.days_until_expiry < 0 || item.quantity_quarantined > 0 ? (
                      <AlertOctagon className="w-4 h-4 text-[#D84F54] shrink-0 mt-0.5" />
                    ) : (
                      <CalendarClock className="w-4 h-4 text-[#D97736] shrink-0 mt-0.5" />
                    )}
                    <span className="text-slate-600">{item.redistribution_note}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
