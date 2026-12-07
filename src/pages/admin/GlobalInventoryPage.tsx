import React, { useMemo, useState } from 'react';
import { Globe, Search } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { CriticalityBadge, RiskBadge } from '@/components/StatusBadge';
import { BatchTraceabilityPanel } from '@/components/BatchTraceabilityPanel';

export const GlobalInventoryPage: React.FC = () => {
  const { predictions, hospitals } = useData();
  const [search, setSearch] = useState('');
  const [hospFilter, setHospFilter] = useState('ALL');
  const [tab, setTab] = useState<'inventory' | 'traceability'>('inventory');

  const filtered = useMemo(() => {
    return predictions.filter((p) => {
      if (hospFilter !== 'ALL' && p.hospital_id !== hospFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        p.generic_name.toLowerCase().includes(q) ||
        p.brand_name.toLowerCase().includes(q) ||
        p.hospital_name.toLowerCase().includes(q)
      );
    });
  }, [predictions, hospFilter, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#142C49] flex items-center gap-2">
            <Globe className="w-5 h-5 text-[#087F75]" />
            Global Medicine Inventory
          </h2>
          <p className="text-xs text-slate-500">Network-wide visibility across all active participating hospitals</p>
        </div>
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded">
          <button
            onClick={() => setTab('inventory')}
            className={`px-3 py-1 rounded text-xs font-semibold ${tab === 'inventory' ? 'bg-white text-[#142C49] shadow-sm' : 'text-slate-600'}`}
          >
            Global Stock
          </button>
          <button
            onClick={() => setTab('traceability')}
            className={`px-3 py-1 rounded text-xs font-semibold ${tab === 'traceability' ? 'bg-white text-[#142C49] shadow-sm' : 'text-slate-600'}`}
          >
            Batch Traceability &amp; Recall
          </button>
        </div>
      </div>

      {tab === 'traceability' ? (
        <BatchTraceabilityPanel isAdminScope />
      ) : (
        <>

      <div className="bg-white border border-slate-200 rounded-md p-4 shadow-card flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search medicine or hospital..."
            className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded text-sm"
          />
        </div>
        <select
          value={hospFilter}
          onChange={(e) => setHospFilter(e.target.value)}
          className="px-3 py-1.5 border border-slate-300 rounded text-sm bg-white"
        >
          <option value="ALL">All Active Hospitals</option>
          {hospitals
            .filter((h) => h.status === 'active')
            .map((h) => (
              <option key={h.id} value={h.id}>{h.name}</option>
            ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <th className="py-3 px-4">Hospital</th>
              <th className="py-3 px-3">Medicine</th>
              <th className="py-3 px-3">Criticality</th>
              <th className="py-3 px-3 text-right">Available</th>
              <th className="py-3 px-3 text-right">Safety Stock</th>
              <th className="py-3 px-3 text-right">Daily Burn</th>
              <th className="py-3 px-4">Risk</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.map((p) => (
              <tr key={`${p.hospital_id}-${p.medicine_id}`} className="hover:bg-slate-50/70">
                <td className="py-2.5 px-4 font-medium text-[#142C49]">{p.hospital_name}</td>
                <td className="py-2.5 px-3 font-semibold">{p.generic_name} ({p.strength})</td>
                <td className="py-2.5 px-3"><CriticalityBadge level={p.clinical_criticality} /></td>
                <td className="py-2.5 px-3 text-right font-mono font-bold">{p.available_stock}</td>
                <td className="py-2.5 px-3 text-right font-mono text-slate-500">{p.safety_stock}</td>
                <td className="py-2.5 px-3 text-right font-mono">{p.avg_daily_consumption}/d</td>
                <td className="py-2.5 px-4"><RiskBadge risk={p.risk_level} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
        </>
      )}
    </div>
  );
};
