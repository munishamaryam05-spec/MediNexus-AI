import React, { useMemo, useState } from 'react';
import { Download, Edit3, PackagePlus, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { CriticalityBadge } from '@/components/StatusBadge';
import { BatchTraceabilityPanel } from '@/components/BatchTraceabilityPanel';
import { ClinicalCriticality, Medicine, MedicineBatch } from '@/types';
import { exportToCsv, formatCurrency, formatDate } from '@/utils/formatters';

export const MedicineInventoryPage: React.FC = () => {
  const { user } = useAuth();
  const {
    medicines,
    batches,
    suppliers,
    movements,
    addMedicine,
    editMedicine,
    receiveStock,
    recordStockIssue,
    adjustStock,
  } = useData();

  const hospitalId = user?.hospital_id ?? 'hosp-a';
  const actor = {
    id: user?.id ?? 'usr-hosp-a-pharm',
    name: user?.full_name ?? 'Hospital Pharmacist',
    role: user?.role ?? 'pharmacist',
    hospitalId,
  };

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [activeTab, setActiveTab] = useState<'batches' | 'movements' | 'traceability'>('batches');

  // Modals
  const [showAddMed, setShowAddMed] = useState(false);
  const [editingMed, setEditingMed] = useState<Medicine | null>(null);
  const [showReceive, setShowReceive] = useState(false);
  const [issueBatch, setIssueBatch] = useState<MedicineBatch | null>(null);
  const [adjustBatch, setAdjustBatch] = useState<MedicineBatch | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Forms
  const [medForm, setMedForm] = useState({
    sku: '',
    generic_name: '',
    brand_name: '',
    strength: '',
    dosage_form: 'IV Vial',
    category: 'Antibiotics',
    unit: 'vials',
    storage_condition: 'Below 25°C',
    is_essential_who: true,
    clinical_criticality: 'essential' as ClinicalCriticality,
  });

  const [receiveForm, setReceiveForm] = useState({
    medicineId: medicines[0]?.id ?? 'med-1',
    batchNumber: '',
    supplierId: suppliers[0]?.id ?? 'sup-1',
    quantity: 100,
    unitCost: 250,
    expiryDate: '2027-06-30',
    reason: 'Routine supplier receipt',
  });

  const [issueForm, setIssueForm] = useState({
    quantity: 10,
    isConsumption: true,
    department: 'ICU & Critical Care',
    reason: 'Ward dispensing',
  });

  const [adjustForm, setAdjustForm] = useState({
    quantityDelta: 0,
    quarantineDelta: 0,
    reason: '',
  });

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(medicines.map((m) => m.category)))],
    [medicines]
  );

  const hospitalBatches = useMemo(() => {
    return batches
      .filter((b) => b.hospital_id === hospitalId)
      .map((b) => {
        const med = medicines.find((m) => m.id === b.medicine_id);
        const sup = suppliers.find((s) => s.id === b.supplier_id);
        const available = Math.max(
          0,
          b.quantity_on_hand - b.quantity_reserved - b.quantity_damaged - b.quantity_quarantined
        );
        return { batch: b, med, sup, available };
      })
      .filter(({ med, batch }) => {
        if (!med) return false;
        if (categoryFilter !== 'ALL' && med.category !== categoryFilter) return false;
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          med.generic_name.toLowerCase().includes(q) ||
          med.brand_name.toLowerCase().includes(q) ||
          med.sku.toLowerCase().includes(q) ||
          batch.batch_number.toLowerCase().includes(q)
        );
      });
  }, [batches, hospitalId, medicines, suppliers, categoryFilter, search]);

  const hospitalMovements = useMemo(
    () => movements.filter((m) => m.hospital_id === hospitalId),
    [movements, hospitalId]
  );

  const handleAddOrEditMed = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingMed) {
      editMedicine(editingMed.id, medForm, actor);
      setFeedback(`Updated medicine ${medForm.generic_name}.`);
      setEditingMed(null);
    } else {
      addMedicine(medForm, actor);
      setFeedback(`Added ${medForm.generic_name} to master catalog.`);
      setShowAddMed(false);
    }
  };

  const handleReceive = (e: React.FormEvent) => {
    e.preventDefault();
    receiveStock({ ...receiveForm, hospitalId }, actor);
    setFeedback(`Received ${receiveForm.quantity} units into batch ${receiveForm.batchNumber}.`);
    setShowReceive(false);
  };

  const handleIssue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueBatch) return;
    const res = recordStockIssue(
      {
        batchId: issueBatch.id,
        quantity: issueForm.quantity,
        reason: issueForm.reason,
        isConsumption: issueForm.isConsumption,
        department: issueForm.department,
      },
      actor
    );
    if (!res.ok) {
      setFeedback(`Error: ${res.error}`);
      return;
    }
    setFeedback(`Recorded ${issueForm.isConsumption ? 'consumption' : 'issue'} of ${issueForm.quantity} units.`);
    setIssueBatch(null);
  };

  const handleAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustBatch) return;
    const res = adjustStock(
      {
        batchId: adjustBatch.id,
        quantityDelta: adjustForm.quantityDelta,
        quarantineDelta: adjustForm.quarantineDelta,
        reason: adjustForm.reason,
      },
      actor
    );
    if (!res.ok) {
      setFeedback(`Error: ${res.error}`);
      return;
    }
    setFeedback(`Stock adjustment logged for batch ${adjustBatch.batch_number || adjustBatch.id}.`);
    setAdjustBatch(null);
  };

  const handleExport = () => {
    exportToCsv(
      `medinexus-inventory-${hospitalId}.csv`,
      hospitalBatches.map(({ batch, med, sup, available }) => ({
        SKU: med?.sku,
        GenericName: med?.generic_name,
        BrandName: med?.brand_name,
        Strength: med?.strength,
        Category: med?.category,
        BatchNumber: batch.batch_number || 'MISSING',
        OnHand: batch.quantity_on_hand,
        Reserved: batch.quantity_reserved,
        Damaged: batch.quantity_damaged,
        Quarantined: batch.quantity_quarantined,
        Available: available,
        ExpiryDate: batch.expiry_date,
        Supplier: sup?.name,
        UnitCost: batch.unit_cost,
      }))
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#142C49]">Medicine Inventory Dashboard</h2>
          <p className="text-xs text-slate-500">
            Batch-level stock control, receipts, issues, consumption, and quarantine management
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142C49]"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={() => setShowReceive(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold"
          >
            <PackagePlus className="w-3.5 h-3.5" />
            Receive Stock
          </button>
          <button
            onClick={() => {
              setEditingMed(null);
              setMedForm({
                sku: `MNX-NEW-${Math.floor(100 + Math.random() * 899)}`,
                generic_name: '',
                brand_name: '',
                strength: '',
                dosage_form: 'IV Vial',
                category: 'Antibiotics',
                unit: 'vials',
                storage_condition: 'Below 25°C',
                is_essential_who: true,
                clinical_criticality: 'essential',
              });
              setShowAddMed(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#142C49] hover:bg-[#1E3F66] text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Medicine
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded bg-[#EAF4F2] border border-[#087F75]/30 text-xs font-medium text-[#087F75] flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Filters & Tabs */}
      <div className="bg-white border border-slate-200 rounded-md p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search generic, brand, SKU, or batch..."
              className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded text-sm"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded text-sm bg-white"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All Categories' : c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded">
          <button
            onClick={() => setActiveTab('batches')}
            className={`px-3 py-1 rounded text-xs font-semibold ${
              activeTab === 'batches' ? 'bg-white text-[#142C49] shadow-sm' : 'text-slate-600'
            }`}
          >
            Batch Inventory ({hospitalBatches.length})
          </button>
          <button
            onClick={() => setActiveTab('movements')}
            className={`px-3 py-1 rounded text-xs font-semibold ${
              activeTab === 'movements' ? 'bg-white text-[#142C49] shadow-sm' : 'text-slate-600'
            }`}
          >
            Stock Ledger ({hospitalMovements.length})
          </button>
          <button
            onClick={() => setActiveTab('traceability')}
            className={`px-3 py-1 rounded text-xs font-semibold ${
              activeTab === 'traceability' ? 'bg-white text-[#142C49] shadow-sm' : 'text-slate-600'
            }`}
          >
            Traceability &amp; Recall
          </button>
        </div>
      </div>

      {activeTab === 'traceability' ? (
        <BatchTraceabilityPanel />
      ) : activeTab === 'batches' ? (
        <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4 font-semibold">Medicine (Generic / Brand)</th>
                <th className="py-3 px-3 font-semibold">Category</th>
                <th className="py-3 px-3 font-semibold">Batch No.</th>
                <th className="py-3 px-3 font-semibold text-right">Available</th>
                <th className="py-3 px-3 font-semibold text-right">Reserved</th>
                <th className="py-3 px-3 font-semibold text-right">Damaged / Quar.</th>
                <th className="py-3 px-3 font-semibold">Expiry</th>
                <th className="py-3 px-3 font-semibold">Supplier</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {hospitalBatches.map(({ batch, med, sup, available }) => (
                <tr key={batch.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#142C49]">
                      {med?.generic_name} <span className="font-normal text-slate-500">({med?.strength})</span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                      <span>{med?.brand_name} • {med?.dosage_form}</span>
                      {med && <CriticalityBadge level={med.clinical_criticality} />}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-slate-700">{med?.category}</td>
                  <td className="py-3 px-3 font-mono">
                    {batch.batch_number ? (
                      batch.batch_number
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-[#FDECEC] text-[#D84F54] font-semibold">
                        MISSING
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-semibold text-[#142C49]">
                    {available} {med?.unit}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-600">{batch.quantity_reserved}</td>
                  <td className="py-3 px-3 text-right font-mono text-[#D97736]">
                    {batch.quantity_damaged + batch.quantity_quarantined}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">{formatDate(batch.expiry_date)}</td>
                  <td className="py-3 px-3 text-slate-600">
                    <div>{sup?.name ?? 'Unknown'}</div>
                    <div className="text-[11px] text-slate-400">{formatCurrency(batch.unit_cost)}/unit</div>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                    <button
                      onClick={() => {
                        setIssueBatch(batch);
                        setIssueForm({
                          quantity: 5,
                          isConsumption: true,
                          department: 'ICU & Critical Care',
                          reason: 'Clinical ward consumption',
                        });
                      }}
                      className="px-2 py-1 rounded bg-[#EAF4F2] text-[#087F75] font-semibold hover:bg-[#087F75] hover:text-white transition-colors"
                    >
                      Issue / Consume
                    </button>
                    <button
                      onClick={() => {
                        setAdjustBatch(batch);
                        setAdjustForm({ quantityDelta: 0, quarantineDelta: 0, reason: '' });
                      }}
                      className="px-2 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100"
                      title="Adjust stock"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 inline" />
                    </button>
                    {med && (
                      <button
                        onClick={() => {
                          setEditingMed(med);
                          setMedForm({
                            sku: med.sku,
                            generic_name: med.generic_name,
                            brand_name: med.brand_name,
                            strength: med.strength,
                            dosage_form: med.dosage_form,
                            category: med.category,
                            unit: med.unit,
                            storage_condition: med.storage_condition,
                            is_essential_who: med.is_essential_who,
                            clinical_criticality: med.clinical_criticality,
                          });
                        }}
                        className="px-2 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100"
                        title="Edit medicine"
                      >
                        <Edit3 className="w-3.5 h-3.5 inline" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <th className="py-3 px-4 font-semibold">Type</th>
                <th className="py-3 px-3 font-semibold">Medicine</th>
                <th className="py-3 px-3 font-semibold text-right">Delta</th>
                <th className="py-3 px-3 font-semibold text-right">Prev → New</th>
                <th className="py-3 px-3 font-semibold">Reason</th>
                <th className="py-3 px-4 font-semibold">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {hospitalMovements.map((m) => {
                const med = medicines.find((x) => x.id === m.medicine_id);
                return (
                  <tr key={m.id}>
                    <td className="py-2.5 px-4 font-mono uppercase">{m.movement_type}</td>
                    <td className="py-2.5 px-3 font-semibold text-[#142C49]">{med?.generic_name}</td>
                    <td className={`py-2.5 px-3 text-right font-mono font-bold ${m.quantity_delta >= 0 ? 'text-[#087F75]' : 'text-[#D84F54]'}`}>
                      {m.quantity_delta >= 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                      {m.previous_qty} → {m.new_qty}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{m.reason}</td>
                    <td className="py-2.5 px-4 text-slate-500">{m.performed_by_name}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Medicine Modal */}
      {(showAddMed || editingMed) && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAddOrEditMed} className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-lg w-full p-6 space-y-3 text-sm">
            <h3 className="text-base font-bold text-[#142C49]">
              {editingMed ? 'Edit Medicine Master Record' : 'Add Medicine to Master Catalog'}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Generic Name</label>
                <input required value={medForm.generic_name} onChange={(e) => setMedForm({ ...medForm, generic_name: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Brand Name</label>
                <input required value={medForm.brand_name} onChange={(e) => setMedForm({ ...medForm, brand_name: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Strength</label>
                <input required value={medForm.strength} onChange={(e) => setMedForm({ ...medForm, strength: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" placeholder="e.g. 500 mg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Dosage Form</label>
                <input required value={medForm.dosage_form} onChange={(e) => setMedForm({ ...medForm, dosage_form: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
                <input required value={medForm.category} onChange={(e) => setMedForm({ ...medForm, category: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Criticality</label>
                <select value={medForm.clinical_criticality} onChange={(e) => setMedForm({ ...medForm, clinical_criticality: e.target.value as ClinicalCriticality })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white">
                  <option value="life_saving">Life-Saving</option>
                  <option value="essential">WHO Essential</option>
                  <option value="high_priority">High Priority</option>
                  <option value="standard">Standard</option>
                </select>
              </div>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => { setShowAddMed(false); setEditingMed(null); }} className="px-4 py-1.5 rounded border border-slate-300 text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#142C49] text-white text-xs font-semibold">Save Medicine</button>
            </div>
          </form>
        </div>
      )}

      {/* Receive Stock Modal */}
      {showReceive && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleReceive} className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-md w-full p-6 space-y-3 text-sm">
            <h3 className="text-base font-bold text-[#142C49]">Receive New Stock Batch</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Medicine</label>
              <select value={receiveForm.medicineId} onChange={(e) => setReceiveForm({ ...receiveForm, medicineId: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white">
                {medicines.map((m) => (
                  <option key={m.id} value={m.id}>{m.generic_name} ({m.strength})</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Batch Number</label>
                <input required value={receiveForm.batchNumber} onChange={(e) => setReceiveForm({ ...receiveForm, batchNumber: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" placeholder="BN-2026-01" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Expiry Date</label>
                <input type="date" required value={receiveForm.expiryDate} onChange={(e) => setReceiveForm({ ...receiveForm, expiryDate: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Quantity</label>
                <input type="number" min={1} required value={receiveForm.quantity} onChange={(e) => setReceiveForm({ ...receiveForm, quantity: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Unit Cost (₹)</label>
                <input type="number" min={1} required value={receiveForm.unitCost} onChange={(e) => setReceiveForm({ ...receiveForm, unitCost: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Supplier</label>
              <select value={receiveForm.supplierId} onChange={(e) => setReceiveForm({ ...receiveForm, supplierId: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white">
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setShowReceive(false)} className="px-4 py-1.5 rounded border border-slate-300 text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#087F75] text-white text-xs font-semibold">Confirm Receipt</button>
            </div>
          </form>
        </div>
      )}

      {/* Issue / Consumption Modal */}
      {issueBatch && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleIssue} className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-md w-full p-6 space-y-3 text-sm">
            <h3 className="text-base font-bold text-[#142C49]">Record Stock Issue / Consumption</h3>
            <p className="text-xs text-slate-500">Batch: <span className="font-mono font-semibold">{issueBatch.batch_number || issueBatch.id}</span></p>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Quantity</label>
              <input type="number" min={1} required value={issueForm.quantity} onChange={(e) => setIssueForm({ ...issueForm, quantity: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input type="checkbox" checked={issueForm.isConsumption} onChange={(e) => setIssueForm({ ...issueForm, isConsumption: e.target.checked })} />
              Log as clinical consumption (updates prediction engine)
            </label>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Reason / Ward</label>
              <input required value={issueForm.reason} onChange={(e) => setIssueForm({ ...issueForm, reason: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setIssueBatch(null)} className="px-4 py-1.5 rounded border border-slate-300 text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#087F75] text-white text-xs font-semibold">Confirm Issue</button>
            </div>
          </form>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {adjustBatch && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAdjust} className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-md w-full p-6 space-y-3 text-sm">
            <h3 className="text-base font-bold text-[#142C49]">Adjust Batch Stock (Audited)</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Quantity Delta (+/-)</label>
                <input type="number" required value={adjustForm.quantityDelta} onChange={(e) => setAdjustForm({ ...adjustForm, quantityDelta: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Quarantine Delta (+/-)</label>
                <input type="number" value={adjustForm.quarantineDelta} onChange={(e) => setAdjustForm({ ...adjustForm, quarantineDelta: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Mandatory Audit Reason</label>
              <input required value={adjustForm.reason} onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" placeholder="e.g. Physical cycle count reconciliation" />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustBatch(null)} className="px-4 py-1.5 rounded border border-slate-300 text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#142C49] text-white text-xs font-semibold">Apply Adjustment</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
