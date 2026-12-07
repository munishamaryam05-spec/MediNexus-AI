import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Download,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { KpiCard } from '@/components/KpiCard';
import { exportToCsv, formatNumber } from '@/utils/formatters';

export const ConsumptionAnalyticsPage: React.FC = () => {
  const { user, isDemoMode } = useAuth();
  const { medicines, consumptionRecords, hospitals, predictions } = useData();

  const defaultHospitalId = user?.hospital_id ?? 'hosp-a';
  const [hospitalFilter, setHospitalFilter] = useState<string>(defaultHospitalId);
  const [medicineFilter, setMedicineFilter] = useState<string>('ALL');
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30 | 90>(14);
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const scopedRecords = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - rangeDays);
    const cutoffIso = cutoff.toISOString().split('T')[0];

    return consumptionRecords.filter((r) => {
      if (hospitalFilter !== 'ALL' && r.hospital_id !== hospitalFilter) return false;
      if (medicineFilter !== 'ALL' && r.medicine_id !== medicineFilter) return false;
      return r.date >= cutoffIso;
    });
  }, [consumptionRecords, hospitalFilter, medicineFilter, rangeDays]);

  const summary = useMemo(() => {
    const total = scopedRecords.reduce((s, r) => s + r.quantity_consumed, 0);
    const uniqueDays = Math.max(1, new Set(scopedRecords.map((r) => r.date)).size);
    const avgDaily = Number((total / uniqueDays).toFixed(1));
    const avgWeekly = Math.round(avgDaily * 7);
    const avgMonthly = Math.round(avgDaily * 30);

    // Medicine totals
    const byMed = new Map<string, number>();
    for (const r of scopedRecords) {
      byMed.set(r.medicine_id, (byMed.get(r.medicine_id) ?? 0) + r.quantity_consumed);
    }
    let highestMed = { name: 'N/A', qty: 0 };
    let lowestMed = { name: 'N/A', qty: Infinity };
    for (const [mId, qty] of byMed.entries()) {
      const mName = medicines.find((m) => m.id === mId)?.generic_name ?? mId;
      if (qty > highestMed.qty) highestMed = { name: mName, qty };
      if (qty < lowestMed.qty) lowestMed = { name: mName, qty };
    }
    if (lowestMed.qty === Infinity) lowestMed = { name: 'N/A', qty: 0 };

    // Compare first half vs second half of selected period
    const sortedDates = Array.from(new Set(scopedRecords.map((r) => r.date))).sort();
    const mid = Math.floor(sortedDates.length / 2);
    const firstHalfDates = new Set(sortedDates.slice(0, mid));
    const firstHalfQty = scopedRecords
      .filter((r) => firstHalfDates.has(r.date))
      .reduce((s, r) => s + r.quantity_consumed, 0);
    const secondHalfQty = total - firstHalfQty;
    const pctChange =
      firstHalfQty > 0 ? Number((((secondHalfQty - firstHalfQty) / firstHalfQty) * 100).toFixed(1)) : 0;

    return { total, avgDaily, avgWeekly, avgMonthly, highestMed, lowestMed, pctChange };
  }, [scopedRecords, medicines]);

  const trendSeries = useMemo(() => {
    const buckets = new Map<string, number>();
    for (const r of scopedRecords) {
      let key = r.date.slice(5); // MM-DD
      if (granularity === 'weekly') {
        const d = new Date(r.date);
        const weekNum = Math.ceil(d.getDate() / 7);
        key = `${r.date.slice(0, 7)} W${weekNum}`;
      } else if (granularity === 'monthly') {
        key = r.date.slice(0, 7);
      }
      buckets.set(key, (buckets.get(key) ?? 0) + r.quantity_consumed);
    }
    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, qty]) => ({ period, qty }));
  }, [scopedRecords, granularity]);

  const hospitalComparison = useMemo(() => {
    return hospitals
      .filter((h) => h.status === 'active')
      .map((h) => {
        const hRecs = consumptionRecords.filter(
          (r) =>
            r.hospital_id === h.id &&
            (medicineFilter === 'ALL' ? true : r.medicine_id === medicineFilter)
        );
        const total = hRecs.reduce((s, r) => s + r.quantity_consumed, 0);
        const days = Math.max(1, new Set(hRecs.map((r) => r.date)).size);
        return {
          hospital: h.name,
          total,
          dailyAvg: Number((total / days).toFixed(1)),
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [hospitals, consumptionRecords, medicineFilter]);

  const anomalies = useMemo(() => {
    return predictions
      .filter((p) => (hospitalFilter === 'ALL' ? true : p.hospital_id === hospitalFilter))
      .filter((p) => p.has_unusual_consumption || p.insufficient_data);
  }, [predictions, hospitalFilter]);

  const handleExport = () => {
    exportToCsv(
      `medinexus-consumption-${hospitalFilter}-${rangeDays}d.csv`,
      scopedRecords.map((r) => ({
        Date: r.date,
        Hospital: hospitals.find((h) => h.id === r.hospital_id)?.name ?? r.hospital_id,
        Medicine: medicines.find((m) => m.id === r.medicine_id)?.generic_name ?? r.medicine_id,
        QuantityConsumed: r.quantity_consumed,
        Department: r.department,
        UnusualSpike: r.is_unusual_spike ? 'Yes' : 'No',
      }))
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-slate-200 text-[#142C49] text-[10px] font-mono font-bold uppercase">
              Historical Usage Analysis
            </span>
            {isDemoMode && (
              <span className="px-2 py-0.5 rounded bg-[#FEF3EB] text-[#D97736] text-[10px] font-semibold">
                Simulated Historical Records
              </span>
            )}
          </div>
          <h2 className="text-xl font-bold text-[#142C49] mt-1">
            Consumption Analytics — How Much Medicine Have We Used?
          </h2>
          <p className="text-xs text-slate-500">
            Analyses recorded historical medicine consumption, period-over-period shifts, and usage anomalies.
          </p>
        </div>

        <button
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#142C49] hover:bg-[#1E3F66] text-white text-xs font-semibold"
        >
          <Download className="w-3.5 h-3.5" />
          Export Consumption Report
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-md p-4 shadow-card flex flex-wrap items-center gap-3 text-xs">
        <select
          value={hospitalFilter}
          onChange={(e) => setHospitalFilter(e.target.value)}
          className="px-3 py-1.5 border border-slate-300 rounded bg-white"
        >
          <option value="ALL">All Participating Hospitals</option>
          {hospitals
            .filter((h) => h.status === 'active')
            .map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
        </select>

        <select
          value={medicineFilter}
          onChange={(e) => setMedicineFilter(e.target.value)}
          className="px-3 py-1.5 border border-slate-300 rounded bg-white"
        >
          <option value="ALL">All Medicines</option>
          {medicines.map((m) => (
            <option key={m.id} value={m.id}>
              {m.generic_name} ({m.strength})
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded">
          {([7, 14, 30, 90] as const).map((d) => (
            <button
              key={d}
              onClick={() => setRangeDays(d)}
              className={`px-2.5 py-1 rounded font-semibold ${
                rangeDays === d ? 'bg-white text-[#142C49] shadow-sm' : 'text-slate-600'
              }`}
            >
              {d}d
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded ml-auto">
          {(['daily', 'weekly', 'monthly'] as const).map((g) => (
            <button
              key={g}
              onClick={() => setGranularity(g)}
              className={`px-2.5 py-1 rounded capitalize font-semibold ${
                granularity === g ? 'bg-[#142C49] text-white' : 'text-slate-600'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* A. Consumption Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label={`Total Consumed (${rangeDays}d)`}
          value={formatNumber(summary.total)}
          subtext={`${summary.pctChange >= 0 ? '+' : ''}${summary.pctChange}% vs prior half-period`}
          icon={Activity}
          tone="navy"
        />
        <KpiCard
          label="Avg Daily / Weekly / Monthly"
          value={`${summary.avgDaily}/d`}
          subtext={`${formatNumber(summary.avgWeekly)}/wk • ${formatNumber(summary.avgMonthly)}/mo`}
          icon={BarChart3}
          tone="teal"
        />
        <KpiCard
          label="Highest Consumption"
          value={summary.highestMed.name}
          subtext={`${formatNumber(summary.highestMed.qty)} units recorded`}
          icon={TrendingUp}
          tone="amber"
        />
        <KpiCard
          label="Lowest Consumption"
          value={summary.lowestMed.name}
          subtext={`${formatNumber(summary.lowestMed.qty)} units recorded`}
          icon={TrendingDown}
          tone="navy"
        />
      </div>

      {/* B. Historical Consumption Trends + C. Hospital-Wise Comparison */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#142C49] mb-1">
            Historical Usage Trend ({granularity.toUpperCase()})
          </h3>
          <p className="text-xs text-slate-500 mb-4">Actual recorded units dispensed/consumed</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="qty" name="Units Used" fill="#142C49" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-5 shadow-card space-y-3">
          <h3 className="text-sm font-bold text-[#142C49]">Hospital-Wise Historical Usage</h3>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {hospitalComparison.map((h) => (
              <div key={h.hospital} className="p-2.5 rounded border border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#142C49]">{h.hospital}</span>
                <span className="font-mono text-slate-600">
                  {formatNumber(h.total)} total • <strong>{h.dailyAvg}/d</strong>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* D. Consumption Anomaly Detection */}
      <div className="bg-white border border-slate-200 rounded-md p-5 shadow-card space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#142C49]">
          <AlertTriangle className="w-4 h-4 text-[#D97736]" />
          Consumption Anomaly &amp; Data-Quality Flags ({anomalies.length})
        </div>
        {anomalies.length === 0 ? (
          <p className="text-xs text-slate-500">No sudden spikes or data-quality warnings detected for this filter.</p>
        ) : (
          <div className="grid md:grid-cols-2 gap-3 text-xs">
            {anomalies.map((a) => (
              <div key={`${a.hospital_id}-${a.medicine_id}`} className="p-3 rounded border border-[#D97736]/30 bg-[#FEF3EB]/50">
                <div className="font-bold text-[#142C49]">
                  {a.generic_name} ({a.strength}) — {a.hospital_name}
                </div>
                <div className="text-slate-600 mt-1">
                  {a.has_unusual_consumption &&
                    `Spike: 7d avg (${a.recent_7d_avg}/d) is >45% above 30d baseline (${a.historical_30d_avg}/d). `}
                  {a.insufficient_data && 'Data-quality warning: fewer than 3 days of consumption history.'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
