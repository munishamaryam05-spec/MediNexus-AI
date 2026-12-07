import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Calendar, Info, ShieldCheck, ShoppingCart, TrendingUp } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { KpiCard } from '@/components/KpiCard';
import { findNetworkMedicineSources } from '@/services/networkSearchEngine';
import { addDaysIso, formatDateTime, formatNumber } from '@/utils/formatters';

export const DemandForecastingPage: React.FC<{ isAdminScope?: boolean }> = ({
  isAdminScope = false,
}) => {
  const { user, isDemoMode } = useAuth();
  const {
    medicines,
    consumptionRecords,
    predictions,
    hospitals,
    batches,
    purchaseOrders,
  } = useData();

  const [selectedMedId, setSelectedMedId] = useState(medicines[0]?.id ?? 'med-1');
  const [horizonDays, setHorizonDays] = useState<7 | 15 | 30 | 90>(30);

  const hospitalId = user?.hospital_id ?? 'hosp-a';
  const scopedPredictions = useMemo(
    () => predictions.filter((p) => (isAdminScope ? true : p.hospital_id === hospitalId)),
    [predictions, isAdminScope, hospitalId]
  );

  const selectedMed = medicines.find((m) => m.id === selectedMedId);
  const myPred = scopedPredictions.find((p) => p.medicine_id === selectedMedId) ?? scopedPredictions[0];

  // A. Future Demand Summary across 7, 15, 30, 90 days
  const summary = useMemo(() => {
    const reliable = scopedPredictions.filter((p) => !p.insufficient_data);
    const d7 = reliable.reduce((s, p) => s + Math.ceil(p.avg_daily_consumption * 7), 0);
    const d15 = reliable.reduce((s, p) => s + Math.ceil(p.avg_daily_consumption * 15), 0);
    const d30 = reliable.reduce((s, p) => s + Math.ceil(p.avg_daily_consumption * 30), 0);
    const d90 = reliable.reduce((s, p) => s + Math.ceil(p.avg_daily_consumption * 90), 0);

    const totalGap = reliable.reduce((s, p) => {
      const req = Math.ceil(p.avg_daily_consumption * horizonDays);
      // Usable available stock + expected incoming supply (reserved already excluded from available_stock)
      const projectedPosition = p.available_stock + p.incoming_supply;
      return s + Math.max(0, req - projectedPosition);
    }, 0);

    return {
      d7,
      d15,
      d30,
      d90,
      totalGap,
      reliableCount: reliable.length,
      insufficientCount: scopedPredictions.length - reliable.length,
    };
  }, [scopedPredictions, horizonDays]);

  // B. Future Demand Forecast Chart (Historical solid series + Predicted dashed series + Uncertainty Band)
  const forecastSeries = useMemo(() => {
    const records = consumptionRecords.filter(
      (c) => c.medicine_id === selectedMedId && (isAdminScope ? true : c.hospital_id === hospitalId)
    );
    const byDate = new Map<string, number>();
    for (const r of records) {
      byDate.set(r.date, (byDate.get(r.date) ?? 0) + r.quantity_consumed);
    }

    const histPoints = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, qty]) => ({
        label: date.slice(5),
        historical: qty,
        forecast: null as number | null,
        upperBand: null as number | null,
        lowerBand: null as number | null,
        isSplit: false,
      }));

    if (histPoints.length > 0) {
      histPoints[histPoints.length - 1].isSplit = true;
    }

    const dailyForecast = myPred && !myPred.insufficient_data ? myPred.avg_daily_consumption : 0;
    const today = new Date();
    const stepSize = horizonDays === 90 ? 6 : horizonDays === 30 ? 2 : 1;
    const futurePoints = [];

    if (dailyForecast > 0) {
      for (let d = stepSize; d <= horizonDays; d += stepSize) {
        const iso = addDaysIso(today, d).slice(5);
        const val = Number(dailyForecast.toFixed(1));
        futurePoints.push({
          label: `+${d}d (${iso})`,
          historical: null as number | null,
          forecast: val,
          upperBand: Number((val * 1.15).toFixed(1)),
          lowerBand: Number((val * 0.85).toFixed(1)),
          isSplit: false,
        });
      }
    }

    const splitLabel = histPoints[histPoints.length - 1]?.label;
    return { points: [...histPoints, ...futurePoints], splitLabel };
  }, [consumptionRecords, selectedMedId, isAdminScope, hospitalId, myPred, horizonDays]);

  // C & D. Medicine-Wise Forecast + Future Stock Requirement Analysis
  const forecastRows = useMemo(() => {
    return scopedPredictions.map((p) => {
      const p7 = p.insufficient_data ? null : Math.ceil(p.avg_daily_consumption * 7);
      const p15 = p.insufficient_data ? null : Math.ceil(p.avg_daily_consumption * 15);
      const p30 = p.insufficient_data ? null : Math.ceil(p.avg_daily_consumption * 30);
      const p90 = p.insufficient_data ? null : Math.ceil(p.avg_daily_consumption * 90);
      const expectedReq = p.insufficient_data ? null : Math.ceil(p.avg_daily_consumption * horizonDays);
      // Avoid double-counting: available_stock already excludes reserved_stock
      const projectedPosition = p.available_stock + p.incoming_supply;
      const supplyGap = expectedReq !== null ? Math.max(0, expectedReq - projectedPosition) : null;

      const netSources = findNetworkMedicineSources(
        p.medicine_id,
        p.hospital_id,
        hospitals,
        medicines,
        batches,
        consumptionRecords,
        purchaseOrders
      );
      const networkTransferable = netSources.reduce((s, x) => s + x.max_safe_transferable_qty, 0);

      return {
        p,
        p7,
        p15,
        p30,
        p90,
        expectedReq,
        projectedPosition,
        supplyGap,
        networkTransferable,
      };
    });
  }, [scopedPredictions, horizonDays, hospitals, medicines, batches, consumptionRecords, purchaseOrders]);

  // F. Hospital-Wise Future 30-Day Demand Comparison
  const hospitalFutureComparison = useMemo(() => {
    return hospitals
      .filter((h) => h.status === 'active')
      .map((h) => {
        const pred = predictions.find((p) => p.hospital_id === h.id && p.medicine_id === selectedMedId);
        return {
          hospital: h.name.split(' ').slice(0, 2).join(' '),
          projectedHorizonDemand:
            pred && !pred.insufficient_data ? Math.ceil(pred.avg_daily_consumption * horizonDays) : 0,
          available: pred?.available_stock ?? 0,
        };
      });
  }, [hospitals, predictions, selectedMedId, horizonDays]);

  const procurementGaps = forecastRows.filter((r) => (r.supplyGap ?? 0) > 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#EAF4F2] text-[#087F75] text-[10px] font-mono font-bold uppercase">
              Forward-Looking Projection
            </span>
            {isDemoMode && (
              <span className="px-2 py-0.5 rounded bg-[#FEF3EB] text-[#D97736] text-[10px] font-semibold">
                Simulated Forecasts (Deterministic)
              </span>
            )}
          </div>
          <h2 className="text-xl font-bold text-[#142C49] mt-1">
            Demand Forecasting — How Much Medicine Will We Need In The Future?
          </h2>
          <p className="text-xs text-slate-500">
            Projects future medicine requirements, supply gaps, and network-first replenishment needs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedMedId}
            onChange={(e) => setSelectedMedId(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded text-xs bg-white font-medium"
          >
            {medicines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.generic_name} ({m.strength})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded text-xs">
            {([7, 15, 30, 90] as const).map((h) => (
              <button
                key={h}
                onClick={() => setHorizonDays(h)}
                className={`px-2.5 py-1 rounded font-semibold ${
                  horizonDays === h ? 'bg-[#087F75] text-white' : 'text-slate-600'
                }`}
              >
                {h}d Horizon
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* A. Future Demand Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="7-Day / 15-Day Forecast"
          value={`${formatNumber(summary.d7)} / ${formatNumber(summary.d15)}`}
          subtext="Expected units across reliable items"
          icon={Calendar}
          tone="navy"
        />
        <KpiCard
          label="30-Day / 90-Day Forecast"
          value={`${formatNumber(summary.d30)} / ${formatNumber(summary.d90)}`}
          subtext="Projected multi-month requirement"
          icon={TrendingUp}
          tone="teal"
        />
        <KpiCard
          label={`Projected Supply Gap (${horizonDays}d)`}
          value={formatNumber(summary.totalGap)}
          subtext={`${procurementGaps.length} item(s) below ${horizonDays}d requirement`}
          icon={ShoppingCart}
          tone={summary.totalGap > 0 ? 'red' : 'teal'}
        />
        <KpiCard
          label="Forecast Data Sufficiency"
          value={`${summary.reliableCount} Verified`}
          subtext={`${summary.insufficientCount} withheld (<3d data)`}
          icon={ShieldCheck}
          tone={summary.insufficientCount > 0 ? 'amber' : 'teal'}
        />
      </div>

      {/* B. Historical vs. Projected Time-Series Chart + F. Hospital Comparison */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#142C49]">
                Historical Usage vs. {horizonDays}-Day Projected Demand ({selectedMed?.generic_name})
              </h3>
              <p className="text-xs text-slate-500">
                Solid navy = recorded history • Dashed teal = projected daily burn (±15% band)
              </p>
            </div>
            {myPred?.insufficient_data && (
              <span className="px-2 py-0.5 rounded bg-[#FEF3EB] text-[#D97736] text-[11px] font-semibold">
                Projection Withheld (&lt;3d data)
              </span>
            )}
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={forecastSeries.points}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                {forecastSeries.splitLabel && (
                  <ReferenceLine
                    x={forecastSeries.splitLabel}
                    stroke="#D97736"
                    strokeDasharray="3 3"
                    label={{ value: 'Forecast Start', position: 'top', fontSize: 10, fill: '#D97736' }}
                  />
                )}
                <Area type="monotone" dataKey="upperBand" name="Upper Band (+15%)" stroke="none" fill="#EAF4F2" />
                <Line type="monotone" dataKey="historical" name="Historical Consumption" stroke="#142C49" strokeWidth={2.2} dot={false} />
                <Line type="monotone" dataKey="forecast" name="Projected Demand" stroke="#087F75" strokeWidth={2.2} strokeDasharray="5 5" dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#142C49] mb-1">
            Hospital-Wise Future {horizonDays}-Day Requirement
          </h3>
          <p className="text-xs text-slate-500 mb-4">Projected demand vs. current usable stock</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hospitalFutureComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="hospital" tick={{ fontSize: 10, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="projectedHorizonDemand" name={`Projected ${horizonDays}d Need`} fill="#087F75" radius={[3, 3, 0, 0]} />
                <Bar dataKey="available" name="Usable Stock" fill="#142C49" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* C & D. Medicine-Wise Demand Forecast & Future Stock Requirement Table */}
      <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-[#142C49]">
          Medicine-Wise Demand Forecast &amp; Future Stock Position ({horizonDays}-Day Horizon)
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <th className="py-2.5 px-4">Medicine</th>
              <th className="py-2.5 px-3 text-right">Avail (+In / Res)</th>
              <th className="py-2.5 px-3 text-right">Burn/d</th>
              <th className="py-2.5 px-3 text-right">7d / 15d</th>
              <th className="py-2.5 px-3 text-right">30d / 90d</th>
              <th className="py-2.5 px-3 text-right">Supply Gap ({horizonDays}d)</th>
              <th className="py-2.5 px-3">Confidence</th>
              <th className="py-2.5 px-4">Network / Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {forecastRows.slice(0, 12).map(({ p, p7, p15, p30, p90, supplyGap, networkTransferable }) => (
              <tr key={`${p.hospital_id}-${p.medicine_id}`} className="hover:bg-slate-50/70">
                <td className="py-2.5 px-4 font-semibold text-[#142C49]">
                  {p.generic_name} <span className="font-normal text-slate-500">({p.strength})</span>
                </td>
                <td className="py-2.5 px-3 text-right font-mono">
                  {p.available_stock} <span className="text-slate-400">(+{p.incoming_supply} / {p.reserved_stock}r)</span>
                </td>
                <td className="py-2.5 px-3 text-right font-mono">{p.avg_daily_consumption}</td>
                <td className="py-2.5 px-3 text-right font-mono">{p7 ?? 'N/A'} / {p15 ?? 'N/A'}</td>
                <td className="py-2.5 px-3 text-right font-mono">{p30 ?? 'N/A'} / {p90 ?? 'N/A'}</td>
                <td className={`py-2.5 px-3 text-right font-mono font-bold ${(supplyGap ?? 0) > 0 ? 'text-[#D84F54]' : 'text-[#087F75]'}`}>
                  {supplyGap === null ? 'Withheld' : supplyGap > 0 ? `-${supplyGap}` : 'Covered'}
                </td>
                <td className="py-2.5 px-3">
                  {p.insufficient_data ? (
                    <span className="px-2 py-0.5 rounded bg-[#FEF3EB] text-[#D97736] font-semibold">Insufficient Data</span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-[#EAF4F2] text-[#087F75] font-semibold">Verified</span>
                  )}
                </td>
                <td className="py-2.5 px-4 text-slate-600">
                  {networkTransferable > 0 && (supplyGap ?? 0) > 0
                    ? `${networkTransferable} in network`
                    : p.recommended_action.split('.')[0]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* G. Forecast Reliability */}
      <div className="bg-[#EAF4F2] border border-[#087F75]/30 rounded-md p-4 flex items-start gap-3 text-xs text-[#142C49]">
        <Info className="w-4 h-4 text-[#087F75] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-bold flex items-center gap-2">
            Forecast Reliability &amp; Methodology ({selectedMed?.generic_name})
            {myPred?.insufficient_data && <AlertTriangle className="w-3.5 h-3.5 text-[#D97736]" />}
          </div>
          <p>
            Historical basis: 60% recent 7-day average ({myPred?.recent_7d_avg ?? 0}/d) + 40% 30-day baseline ({myPred?.historical_30d_avg ?? 0}/d) × Seasonal Factor (×{myPred?.seasonal_factor ?? 1.0}).
            Last calculated: {formatDateTime(myPred?.last_updated_at)}. No POs are auto-generated.
          </p>
        </div>
      </div>
    </div>
  );
};
