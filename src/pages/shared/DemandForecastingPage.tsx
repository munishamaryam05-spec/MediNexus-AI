import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info, TrendingUp } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';

export const DemandForecastingPage: React.FC<{ isAdminScope?: boolean; mode?: 'forecast' | 'consumption' }> = ({
  isAdminScope = false,
  mode = 'forecast',
}) => {
  const { user } = useAuth();
  const { medicines, consumptionRecords, predictions, hospitals } = useData();
  const [selectedMedId, setSelectedMedId] = useState(medicines[0]?.id ?? 'med-1');

  const hospitalId = user?.hospital_id ?? 'hosp-a';

  const dailySeries = useMemo(() => {
    const records = consumptionRecords.filter(
      (c) => c.medicine_id === selectedMedId && (isAdminScope ? true : c.hospital_id === hospitalId)
    );
    const byDate = new Map<string, number>();
    for (const r of records) {
      byDate.set(r.date, (byDate.get(r.date) ?? 0) + r.quantity_consumed);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, qty]) => ({ date: date.slice(5), qty }));
  }, [consumptionRecords, selectedMedId, isAdminScope, hospitalId]);

  const hospitalComparison = useMemo(() => {
    return hospitals
      .filter((h) => h.status === 'active')
      .map((h) => {
        const pred = predictions.find((p) => p.hospital_id === h.id && p.medicine_id === selectedMedId);
        return {
          hospital: h.name.split(' ').slice(0, 2).join(' '),
          dailyBurn: pred?.avg_daily_consumption ?? 0,
          available: pred?.available_stock ?? 0,
        };
      });
  }, [hospitals, predictions, selectedMedId]);

  const selectedMed = medicines.find((m) => m.id === selectedMedId);
  const myPred = predictions.find((p) => p.medicine_id === selectedMedId && (isAdminScope ? true : p.hospital_id === hospitalId));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#142C49]">
            {mode === 'consumption' ? 'Consumption Analytics' : 'Demand Forecasting & Trends'}
          </h2>
          <p className="text-xs text-slate-500">
            Weighted 7-day / 30-day consumption velocity, seasonal multipliers, and anomaly detection
          </p>
        </div>

        <select
          value={selectedMedId}
          onChange={(e) => setSelectedMedId(e.target.value)}
          className="px-3 py-1.5 border border-slate-300 rounded text-sm bg-white font-medium"
        >
          {medicines.map((m) => (
            <option key={m.id} value={m.id}>
              {m.generic_name} ({m.strength})
            </option>
          ))}
        </select>
      </div>

      {/* Assumptions Banner */}
      <div className="bg-[#EAF4F2] border border-[#087F75]/30 rounded-md p-4 flex items-start gap-3 text-xs text-[#142C49]">
        <Info className="w-4 h-4 text-[#087F75] shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Forecasting Assumptions for {selectedMed?.generic_name}:</span>{' '}
          60% weight on recent 7-day average ({myPred?.recent_7d_avg ?? 0}/day) + 40% weight on 30-day baseline (
          {myPred?.historical_30d_avg ?? 0}/day) × Category Seasonal Factor (×{myPred?.seasonal_factor ?? 1.0}).
          30-day projected requirement:{' '}
          <span className="font-mono font-bold">
            {Math.ceil((myPred?.avg_daily_consumption ?? 0) * 30)} {selectedMed?.unit}
          </span>.
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-[#142C49]">Daily Consumption Trend</h3>
            {myPred?.has_unusual_consumption && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEF3EB] text-[#D97736] text-xs font-semibold">
                <TrendingUp className="w-3.5 h-3.5" /> Unusual Spike Detected
              </span>
            )}
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Area type="monotone" dataKey="qty" name="Units Consumed" stroke="#087F75" fill="#EAF4F2" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#142C49] mb-4">Hospital-Wise Demand Comparison</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hospitalComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="hospital" tick={{ fontSize: 10, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="dailyBurn" name="Daily Burn Rate" fill="#142C49" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
