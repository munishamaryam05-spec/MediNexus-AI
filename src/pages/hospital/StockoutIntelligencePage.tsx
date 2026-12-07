import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  Calculator,
  Clock,
  Info,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { CriticalityBadge, RiskBadge } from '@/components/StatusBadge';
import { formatDate, formatDateTime } from '@/utils/formatters';

export const StockoutIntelligencePage: React.FC<{ isAdminScope?: boolean }> = ({ isAdminScope = false }) => {
  const { user } = useAuth();
  const { predictions, hospitals } = useData();
  const navigate = useNavigate();

  const [hospitalFilter, setHospitalFilter] = useState<string>(
    isAdminScope ? 'ALL' : user?.hospital_id ?? 'hosp-a'
  );
  const [horizonFilter, setHorizonFilter] = useState<'ALL' | 'OOS' | '3D' | '7D' | '15D' | '30D' | 'UNUSUAL' | 'INSUFFICIENT'>('ALL');
  const [selectedMedKey, setSelectedMedKey] = useState<string | null>(null);

  const scoped = useMemo(() => {
    return predictions.filter((p) => (hospitalFilter === 'ALL' ? true : p.hospital_id === hospitalFilter));
  }, [predictions, hospitalFilter]);

  const counts = useMemo(() => {
    return {
      oos: scoped.filter((p) => p.available_stock === 0).length,
      d3: scoped.filter((p) => p.days_of_stock_remaining !== null && p.days_of_stock_remaining <= 3 && p.available_stock > 0).length,
      d7: scoped.filter((p) => p.days_of_stock_remaining !== null && p.days_of_stock_remaining <= 7).length,
      d15: scoped.filter((p) => p.days_of_stock_remaining !== null && p.days_of_stock_remaining <= 15).length,
      d30: scoped.filter((p) => p.days_of_stock_remaining !== null && p.days_of_stock_remaining <= 30).length,
      unusual: scoped.filter((p) => p.has_unusual_consumption).length,
      insufficient: scoped.filter((p) => p.insufficient_data).length,
    };
  }, [scoped]);

  const filtered = useMemo(() => {
    return scoped
      .filter((p) => {
        switch (horizonFilter) {
          case 'OOS':
            return p.available_stock === 0;
          case '3D':
            return p.days_of_stock_remaining !== null && p.days_of_stock_remaining <= 3;
          case '7D':
            return p.days_of_stock_remaining !== null && p.days_of_stock_remaining <= 7;
          case '15D':
            return p.days_of_stock_remaining !== null && p.days_of_stock_remaining <= 15;
          case '30D':
            return p.days_of_stock_remaining !== null && p.days_of_stock_remaining <= 30;
          case 'UNUSUAL':
            return p.has_unusual_consumption;
          case 'INSUFFICIENT':
            return p.insufficient_data;
          default:
            return true;
        }
      })
      .sort((a, b) => (a.days_of_stock_remaining ?? 9999) - (b.days_of_stock_remaining ?? 9999));
  }, [scoped, horizonFilter]);

  const selectedPrediction = filtered.find(
    (p) => `${p.hospital_id}::${p.medicine_id}` === selectedMedKey
  ) ?? filtered[0];

  return (
    <div className="space-y-5">
      {/* Distinct Intelligence Header */}
      <div className="bg-[#142C49] text-white rounded-md p-5 border border-[#0E1F35] shadow-card flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#EAF4F2]">
            <ShieldAlert className="w-4 h-4 text-[#D97736]" />
            Deterministic Stockout Prediction Engine
          </div>
          <h2 className="text-xl font-bold mt-1">Stockout Intelligence Command</h2>
          <p className="text-xs text-slate-300 mt-1">
            Formula: Days Remaining = Available Stock ÷ (Weighted 7d/30d Daily Burn × Seasonal Factor)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdminScope && (
            <select
              value={hospitalFilter}
              onChange={(e) => setHospitalFilter(e.target.value)}
              className="px-3 py-1.5 rounded bg-[#0E1F35] border border-white/20 text-xs text-white"
            >
              <option value="ALL">All Active Hospitals</option>
              {hospitals
                .filter((h) => h.status === 'active')
                .map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
            </select>
          )}
          <button
            onClick={() => navigate(isAdminScope ? '/admin/ai-assistant' : '/hospital/ai-assistant')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold"
          >
            <Bot className="w-3.5 h-3.5" />
            Ask AI About Shortages
          </button>
        </div>
      </div>

      {/* Horizon Filter Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {[
          { key: 'ALL', label: 'All Tracked', count: scoped.length, tone: 'border-slate-300' },
          { key: 'OOS', label: 'Out of Stock', count: counts.oos, tone: 'border-[#D84F54] bg-[#FDECEC]/60' },
          { key: '3D', label: '≤ 3 Days', count: counts.d3, tone: 'border-[#D84F54]/60 bg-[#FDECEC]/30' },
          { key: '7D', label: '≤ 7 Days', count: counts.d7, tone: 'border-[#D97736]/60 bg-[#FEF3EB]/50' },
          { key: '15D', label: '≤ 15 Days', count: counts.d15, tone: 'border-amber-300 bg-amber-50/40' },
          { key: '30D', label: '≤ 30 Days', count: counts.d30, tone: 'border-slate-300' },
          { key: 'UNUSUAL', label: 'Spike Alert', count: counts.unusual, tone: 'border-[#D97736]/50' },
          { key: 'INSUFFICIENT', label: 'Low Data', count: counts.insufficient, tone: 'border-slate-300' },
        ].map((pill) => (
          <button
            key={pill.key}
            onClick={() => setHorizonFilter(pill.key as typeof horizonFilter)}
            className={`p-2.5 rounded border text-left transition-all ${pill.tone} ${
              horizonFilter === pill.key ? 'ring-2 ring-[#142C49]' : 'bg-white'
            }`}
          >
            <div className="text-[11px] font-medium text-slate-600">{pill.label}</div>
            <div className="text-lg font-bold text-[#142C49] tabular-nums">{pill.count}</div>
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Table */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <th className="py-3 px-4 font-semibold">Medicine</th>
                {isAdminScope && <th className="py-3 px-3 font-semibold">Hospital</th>}
                <th className="py-3 px-3 font-semibold text-right">Avail / Res</th>
                <th className="py-3 px-3 font-semibold text-right">Daily Burn</th>
                <th className="py-3 px-3 font-semibold text-right">Days Left</th>
                <th className="py-3 px-3 font-semibold">Stockout Date</th>
                <th className="py-3 px-3 font-semibold">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((p) => {
                const rowKey = `${p.hospital_id}::${p.medicine_id}`;
                const isSelected = selectedPrediction && `${selectedPrediction.hospital_id}::${selectedPrediction.medicine_id}` === rowKey;
                return (
                  <tr
                    key={rowKey}
                    onClick={() => setSelectedMedKey(rowKey)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#EAF4F2]/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#142C49]">
                        {p.generic_name} <span className="font-normal text-slate-500">({p.strength})</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <CriticalityBadge level={p.clinical_criticality} />
                        {p.has_unusual_consumption && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#D97736]">
                            <TrendingUp className="w-3 h-3" /> Spike
                          </span>
                        )}
                        {p.insufficient_data && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-500">
                            <Info className="w-3 h-3" /> Low Data
                          </span>
                        )}
                      </div>
                    </td>
                    {isAdminScope && <td className="py-3 px-3 text-slate-700">{p.hospital_name}</td>}
                    <td className="py-3 px-3 text-right font-mono">
                      <span className="font-bold text-[#142C49]">{p.available_stock}</span>
                      <span className="text-slate-400"> / {p.reserved_stock}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono">{p.avg_daily_consumption}/d</td>
                    <td className="py-3 px-3 text-right font-mono font-bold">
                      {p.insufficient_data ? (
                        <span className="text-slate-400">N/A</span>
                      ) : (
                        <span
                          className={
                            (p.days_of_stock_remaining ?? 99) <= 3
                              ? 'text-[#D84F54]'
                              : (p.days_of_stock_remaining ?? 99) <= 7
                              ? 'text-[#D97736]'
                              : 'text-[#087F75]'
                          }
                        >
                          {p.days_of_stock_remaining}d
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {p.insufficient_data ? 'Withheld' : formatDate(p.predicted_stockout_date)}
                    </td>
                    <td className="py-3 px-3">
                      <RiskBadge risk={p.risk_level} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Prediction Explanation Panel */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-md shadow-card p-5 space-y-4 h-fit sticky top-20">
          {selectedPrediction ? (
            <>
              <div className="border-b border-slate-200 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-slate-500">{selectedPrediction.hospital_name}</span>
                  <RiskBadge risk={selectedPrediction.risk_level} />
                </div>
                <h3 className="text-base font-bold text-[#142C49] mt-1">
                  {selectedPrediction.generic_name} ({selectedPrediction.strength})
                </h3>
              </div>

              {selectedPrediction.data_quality_warnings.length > 0 && (
                <div className="p-3 rounded bg-[#FEF3EB] border border-[#D97736]/30 text-xs text-[#D97736] space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> Data Quality Warning
                  </div>
                  {selectedPrediction.data_quality_warnings.map((w, i) => (
                    <p key={i}>{w}</p>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Available / Safety</div>
                  <div className="font-mono font-bold text-[#142C49] mt-0.5">
                    {selectedPrediction.available_stock} / {selectedPrediction.safety_stock}
                  </div>
                </div>
                <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Reorder / Incoming</div>
                  <div className="font-mono font-bold text-[#142C49] mt-0.5">
                    {selectedPrediction.reorder_point} / +{selectedPrediction.incoming_supply}
                  </div>
                </div>
                <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Supplier Lead Time</div>
                  <div className="font-mono font-bold text-[#142C49] mt-0.5">
                    {selectedPrediction.supplier_lead_time_days} days
                  </div>
                </div>
                <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Seasonal Factor</div>
                  <div className="font-mono font-bold text-[#142C49] mt-0.5">
                    ×{selectedPrediction.seasonal_factor}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#142C49]">
                  <Calculator className="w-3.5 h-3.5 text-[#087F75]" />
                  Calculation Details
                </div>
                <p className="text-xs font-mono bg-slate-50 p-2.5 rounded border border-slate-200 text-slate-700 leading-relaxed">
                  {selectedPrediction.calculation_details}
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold text-[#142C49]">Why is this medicine at risk?</div>
                <p className="text-xs text-slate-600 leading-relaxed">{selectedPrediction.explanation}</p>
                <div className="space-y-1 text-[11px] bg-slate-50 p-2.5 rounded border border-slate-200">
                  <div className="font-semibold text-[#142C49]">Verified Contributing Factors:</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                    {selectedPrediction.available_stock === 0 && (
                      <li>Zero usable stock remaining after reserved/quarantined units.</li>
                    )}
                    {selectedPrediction.available_stock > 0 && selectedPrediction.available_stock <= selectedPrediction.safety_stock && (
                      <li>Safety stock violation: available ({selectedPrediction.available_stock}) ≤ safety threshold ({selectedPrediction.safety_stock}).</li>
                    )}
                    {selectedPrediction.has_unusual_consumption && (
                      <li>Consumption increase: 7d avg ({selectedPrediction.recent_7d_avg}/d) exceeds 30d baseline ({selectedPrediction.historical_30d_avg}/d).</li>
                    )}
                    {selectedPrediction.has_delayed_replenishment && (
                      <li>Incoming supply delay: active purchase order is marked delayed.</li>
                    )}
                    {selectedPrediction.days_of_stock_remaining !== null && selectedPrediction.days_of_stock_remaining <= selectedPrediction.supplier_lead_time_days && (
                      <li>Supplier lead time ({selectedPrediction.supplier_lead_time_days}d) exceeds remaining stock ({selectedPrediction.days_of_stock_remaining}d).</li>
                    )}
                    {selectedPrediction.seasonal_factor > 1 && (
                      <li>Seasonal demand multiplier applied (×{selectedPrediction.seasonal_factor}).</li>
                    )}
                    <li>
                      Confidence: {selectedPrediction.insufficient_data ? 'Low (<3 days history)' : 'High (7d/30d verified consumption)'}.
                    </li>
                  </ul>
                </div>
                <p className="text-xs font-semibold text-[#087F75] pt-1">{selectedPrediction.recommended_action}</p>
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Updated {formatDateTime(selectedPrediction.last_updated_at)}
                </span>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500">Select a medicine row to inspect prediction details.</div>
          )}
        </div>
      </div>
    </div>
  );
};
