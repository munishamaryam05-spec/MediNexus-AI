import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  Download,
  Edit3,
  Package,
  PackagePlus,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { CriticalityBadge } from '@/components/StatusBadge';
import { BatchTraceabilityPanel } from '@/components/BatchTraceabilityPanel';
import { KpiCard } from '@/components/KpiCard';
import { ClinicalCriticality, Medicine, MedicineBatch } from '@/types';
import { exportToCsv, formatCurrency, formatDate, formatNumber } from '@/utils/formatters';
import { canAdjustOrQuarantineStock, canManageCatalogue, canMutateInventory } from '@/utils/permissions';

export const MedicineInventoryPage: React.FC = () => {
  const { user, isDemoMode } = useAuth();
  const {
    medicines,
    batches,
    suppliers,
    movements,
    predictions,
    expiryRisks,
    addMedicine,
    editMedicine,
    receiveStock,
    recordStockIssue,
    adjustStock,
    resetDemoInventory,
  } = useData();

  const hospitalId = user?.hospital_id ?? 'hosp-a';
  const canMutate = canMutateInventory(user?.role);
  const canCatalogue = canManageCatalogue(user?.role) && (isDemoMode || user?.role === 'central_admin');
  const canAdjust = canAdjustOrQuarantineStock(user?.role);

  const actor = {
    id: user?.id ?? 'usr-hosp-a-pharm',
    name: user?.full_name ?? 'Hospital Pharmacist',
    role: user?.role ?? 'pharmacist',
    hospitalId,
  };

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [criticalityFilter, setCriticalityFilter] = useState<'ALL' | ClinicalCriticality>('ALL');
  const [activeTab, setActiveTab] = useState<'batches' | 'catalogue' | 'movements' | 'traceability'>('batches');

  // Modals
  const [showAddMed, setShowAddMed] = useState(false);
  const [editingMed, setEditingMed] = useState<Medicine | null>(null);
  const [showReceive, setShowReceive] = useState(false);
  const [showConsumeModal, setShowConsumeModal] = useState(false);
  const [issueBatch, setIssueBatch] = useState<MedicineBatch | null>(null);
  const [adjustBatch, setAdjustBatch] = useState<MedicineBatch | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Forms
  const [medForm, setMedForm] = useState({
    sku: '',
    generic_name: '',
    brand_name: '',
    strength: '',
    dosage_form: 'IV Vial',
    route_of_administration: 'Intravenous (IV)',
    category: 'Antibiotics',
    unit: 'vials',
    manufacturer: '',
    storage_condition: 'Below 25°C',
    cold_chain_required: false,
    is_essential_who: true,
    clinical_criticality: 'essential' as ClinicalCriticality,
    default_min_stock: 90,
    default_safety_stock: 70,
    default_reorder_point: 120,
  });

  const [receiveForm, setReceiveForm] = useState({
    medicineId: medicines[0]?.id ?? 'med-1',
    batchNumber: '',
    supplierId: suppliers[0]?.id ?? 'sup-1',
    quantity: 100,
    unitCost: 250,
    mfgDate: '',
    expiryDate: '2027-06-30',
    poReference: '',
    batchStatus: 'active' as 'active' | 'quarantined',
    remarks: '',
    reason: 'Routine supplier receipt',
  });

  const [issueForm, setIssueForm] = useState({
    medicineId: medicines[0]?.id ?? 'med-1',
    batchId: '',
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

  // Overview KPIs
  const overviewStats = useMemo(() => {
    const myBatchesAll = batches.filter((b) => b.hospital_id === hospitalId);
    const myPreds = predictions.filter((p) => p.hospital_id === hospitalId);
    const myExp = expiryRisks.filter((e) => e.hospital_id === hospitalId);
    const todayIso = new Date().toISOString().split('T')[0];

    const activeBatches = myBatchesAll.filter(
      (b) => b.expiry_date >= todayIso && b.quantity_on_hand > 0 && b.recall_status !== 'recalled'
    ).length;
    const usableStock = myPreds.reduce((s, p) => s + p.available_stock, 0);
    const lowStock = myPreds.filter((p) => p.risk_level === 'high' || p.risk_level === 'critical').length;
    const outOfStock = myPreds.filter((p) => p.available_stock === 0).length;
    const nearExpiry = myExp.filter((e) => e.bucket !== 'safe' && e.bucket !== 'expired').length;
    const quarantined = myBatchesAll.filter((b) => b.quantity_quarantined > 0 || b.recall_status === 'recalled').length;

    return {
      uniqueMeds: medicines.length,
      activeBatches,
      usableStock,
      lowStock,
      outOfStock,
      nearExpiry,
      quarantined,
    };
  }, [batches, predictions, expiryRisks, hospitalId, medicines.length]);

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
        if (criticalityFilter !== 'ALL' && med.clinical_criticality !== criticalityFilter) return false;
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          med.generic_name.toLowerCase().includes(q) ||
          med.brand_name.toLowerCase().includes(q) ||
          med.sku.toLowerCase().includes(q) ||
          batch.batch_number.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.batch.expiry_date.localeCompare(b.batch.expiry_date));
  }, [batches, hospitalId, medicines, suppliers, categoryFilter, criticalityFilter, search]);

  const filteredCatalogue = useMemo(() => {
    return medicines.filter((m) => {
      if (categoryFilter !== 'ALL' && m.category !== categoryFilter) return false;
      if (criticalityFilter !== 'ALL' && m.clinical_criticality !== criticalityFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        m.generic_name.toLowerCase().includes(q) ||
        m.brand_name.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q)
      );
    });
  }, [medicines, categoryFilter, criticalityFilter, search]);

  // Duplicate check while typing in Add Medicine modal
  const potentialCatalogMatches = useMemo(() => {
    if (editingMed || !medForm.generic_name.trim()) return [];
    const q = medForm.generic_name.trim().toLowerCase();
    return medicines.filter(
      (m) => m.generic_name.toLowerCase().includes(q) || m.brand_name.toLowerCase().includes(q)
    );
  }, [medicines, medForm.generic_name, editingMed]);

  // FEFO eligible batches for Record Consumption modal
  const fefoEligibleBatches = useMemo(() => {
    const todayIso = new Date().toISOString().split('T')[0];
    return batches
      .filter(
        (b) =>
          b.hospital_id === hospitalId &&
          b.medicine_id === issueForm.medicineId &&
          b.expiry_date >= todayIso &&
          b.recall_status !== 'recalled' &&
          b.recall_status !== 'under_investigation' &&
          b.quantity_on_hand - b.quantity_reserved - b.quantity_damaged - b.quantity_quarantined > 0
      )
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
  }, [batches, hospitalId, issueForm.medicineId]);

  const hospitalMovements = useMemo(
    () => movements.filter((m) => m.hospital_id === hospitalId),
    [movements, hospitalId]
  );

  const handleAddOrEditMed = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingMed) {
      editMedicine(editingMed.id, medForm, actor);
      setFeedback({ type: 'success', text: `Updated medicine ${medForm.generic_name}.` });
      setEditingMed(null);
      return;
    }
    const res = addMedicine(medForm, actor);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error ?? 'Failed to add medicine.' });
      return;
    }
    setFeedback({ type: 'success', text: `Added ${medForm.generic_name} to master catalog (0 physical stock until batch receipt).` });
    setShowAddMed(false);
  };

  const handleReceive = (e: React.FormEvent) => {
    e.preventDefault();
    const res = receiveStock({ ...receiveForm, hospitalId }, actor);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error ?? 'Failed to receive batch.' });
      return;
    }
    setFeedback({ type: 'success', text: `Received ${receiveForm.quantity} units into batch ${receiveForm.batchNumber}.` });
    setShowReceive(false);
  };

  const handleIssue = (e: React.FormEvent) => {
    e.preventDefault();
    const targetBatchId = issueBatch?.id ?? issueForm.batchId ?? fefoEligibleBatches[0]?.id;
    if (!targetBatchId) {
      setFeedback({ type: 'error', text: 'No eligible non-expired, non-quarantined batch available.' });
      return;
    }
    const res = recordStockIssue(
      {
        batchId: targetBatchId,
        quantity: issueForm.quantity,
        reason: issueForm.reason,
        isConsumption: issueForm.isConsumption,
        department: issueForm.department,
      },
      actor
    );
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error ?? 'Issue failed.' });
      return;
    }
    setFeedback({
      type: 'success',
      text: `Recorded ${issueForm.isConsumption ? 'consumption' : 'issue'} of ${issueForm.quantity} units (updated Inventory, Consumption Analytics & Stockout Engine).`,
    });
    setIssueBatch(null);
    setShowConsumeModal(false);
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
      setFeedback({ type: 'error', text: res.error ?? 'Adjustment failed.' });
      return;
    }
    setFeedback({ type: 'success', text: `Stock adjustment logged for batch ${adjustBatch.batch_number || adjustBatch.id}.` });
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
          <h2 className="text-xl font-bold text-[#142C49]">Medicine Inventory &amp; Pharmacy Operations</h2>
          <p className="text-xs text-slate-500">
            Catalogue master, FEFO batch receipts, consumption recording, quarantine, and movement audit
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
          {isDemoMode && user?.role === 'hospital_admin' && (
            <button
              onClick={() => {
                resetDemoInventory();
                setFeedback({ type: 'success', text: 'Demo inventory restored to default seed state.' });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Demo Data
            </button>
          )}
          {canMutate ? (
            <>
              <button
                onClick={() => {
                  setIssueBatch(null);
                  setIssueForm({
                    medicineId: medicines[0]?.id ?? 'med-1',
                    batchId: '',
                    quantity: 5,
                    isConsumption: true,
                    department: 'ICU & Critical Care',
                    reason: 'Daily ward consumption',
                  });
                  setShowConsumeModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#087F75] text-[#087F75] bg-white hover:bg-[#EAF4F2] text-xs font-semibold"
              >
                <Activity className="w-3.5 h-3.5" />
                Record Consumption
              </button>
              <button
                onClick={() => setShowReceive(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold"
              >
                <PackagePlus className="w-3.5 h-3.5" />
                Receive Stock
              </button>
              {canCatalogue && (
                <button
                  onClick={() => {
                    setEditingMed(null);
                    setMedForm({
                      sku: `MNX-NEW-${Math.floor(100 + Math.random() * 899)}`,
                      generic_name: '',
                      brand_name: '',
                      strength: '',
                      dosage_form: 'IV Vial',
                      route_of_administration: 'Intravenous (IV)',
                      category: 'Antibiotics',
                      unit: 'vials',
                      manufacturer: '',
                      storage_condition: 'Below 25°C',
                      cold_chain_required: false,
                      is_essential_who: true,
                      clinical_criticality: 'essential',
                      default_min_stock: 90,
                      default_safety_stock: 70,
                      default_reorder_point: 120,
                    });
                    setShowAddMed(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#142C49] hover:bg-[#1E3F66] text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Medicine
                </button>
              )}
              {!isDemoMode && user?.role !== 'central_admin' && (
                <span
                  title="Shared master catalogue entries require Central Network Administrator approval in live Supabase mode"
                  className="px-2.5 py-1 rounded bg-slate-100 text-slate-600 text-[11px] font-medium"
                >
                  Shared Catalogue: Read-Only (Central Admin Approval Required)
                </span>
              )}
            </>
          ) : (
            <span className="px-2.5 py-1 rounded bg-slate-100 text-slate-600 text-xs font-semibold">
              Read-Only Access
            </span>
          )}
        </div>
      </div>

      {/* Inventory Overview KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Catalogue / Active Batches"
          value={`${overviewStats.uniqueMeds} / ${overviewStats.activeBatches}`}
          subtext="Unique medicines & valid batches"
          icon={Package}
          tone="navy"
        />
        <KpiCard
          label="Usable Available Stock"
          value={formatNumber(overviewStats.usableStock)}
          subtext="Excludes expired, damaged & quarantined"
          icon={Activity}
          tone="teal"
        />
        <KpiCard
          label="Low / Out of Stock"
          value={`${overviewStats.lowStock} / ${overviewStats.outOfStock}`}
          subtext="Requires replenishment attention"
          icon={ShieldAlert}
          tone="red"
        />
        <KpiCard
          label="Near-Expiry / Quarantined"
          value={`${overviewStats.nearExpiry} / ${overviewStats.quarantined}`}
          subtext="Expiring ≤90d & blocked lots"
          icon={CalendarClock}
          tone="amber"
        />
      </div>

      {feedback && (
        <div
          className={`p-3 rounded border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-[#EAF4F2] border-[#087F75]/30 text-[#087F75]'
              : 'bg-[#FDECEC] border-[#D84F54]/30 text-[#D84F54]'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Filters & Tabs */}
      <div className="bg-white border border-slate-200 rounded-md p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search generic, brand, SKU, batch..."
              className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded text-xs"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded text-xs bg-white"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All Categories' : c}
              </option>
            ))}
          </select>
          <select
            value={criticalityFilter}
            onChange={(e) => setCriticalityFilter(e.target.value as 'ALL' | ClinicalCriticality)}
            className="px-3 py-1.5 border border-slate-300 rounded text-xs bg-white"
          >
            <option value="ALL">All Criticalities</option>
            <option value="life_saving">Life-Saving</option>
            <option value="essential">WHO Essential</option>
            <option value="high_priority">High Priority</option>
            <option value="standard">Standard</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded">
          <button
            onClick={() => setActiveTab('batches')}
            className={`px-3 py-1 rounded text-xs font-semibold ${
              activeTab === 'batches' ? 'bg-white text-[#142C49] shadow-sm' : 'text-slate-600'
            }`}
          >
            Batch Stock ({hospitalBatches.length})
          </button>
          <button
            onClick={() => setActiveTab('catalogue')}
            className={`px-3 py-1 rounded text-xs font-semibold ${
              activeTab === 'catalogue' ? 'bg-white text-[#142C49] shadow-sm' : 'text-slate-600'
            }`}
          >
            Medicine Catalogue ({filteredCatalogue.length})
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
      ) : activeTab === 'catalogue' ? (
        <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <th className="py-3 px-4 font-semibold">SKU &amp; Medicine</th>
                <th className="py-3 px-3 font-semibold">Form / Route</th>
                <th className="py-3 px-3 font-semibold">Category &amp; Storage</th>
                <th className="py-3 px-3 font-semibold">Criticality</th>
                <th className="py-3 px-3 font-semibold text-right">Hospital Stock</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredCatalogue.map((m) => {
                const medStock = batches
                  .filter((b) => b.hospital_id === hospitalId && b.medicine_id === m.id)
                  .reduce((s, b) => s + Math.max(0, b.quantity_on_hand - b.quantity_reserved - b.quantity_damaged - b.quantity_quarantined), 0);
                return (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#142C49]">
                        {m.generic_name} ({m.strength})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        <span className="font-mono">{m.sku}</span> • {m.brand_name}
                        {m.manufacturer ? ` • ${m.manufacturer}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-700">
                      <div>{m.dosage_form}</div>
                      <div className="text-[11px] text-slate-500">{m.route_of_administration ?? 'Standard'}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div>{m.category}</div>
                      <div className="text-[11px] text-slate-500">
                        {m.storage_condition} {m.cold_chain_required ? '• Cold Chain' : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3"><CriticalityBadge level={m.clinical_criticality} /></td>
                    <td className="py-3 px-3 text-right font-mono font-bold">
                      {medStock === 0 ? <span className="text-[#D84F54]">0 (No Stock)</span> : `${medStock} ${m.unit}`}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5">
                      {canMutate && (
                        <button
                          onClick={() => {
                            setReceiveForm((prev) => ({ ...prev, medicineId: m.id }));
                            setShowReceive(true);
                          }}
                          className="px-2 py-1 rounded bg-[#EAF4F2] text-[#087F75] font-semibold"
                        >
                          + Receive Batch
                        </button>
                      )}
                      {canCatalogue && (
                        <button
                          onClick={() => {
                            setEditingMed(m);
                            setMedForm({
                              sku: m.sku,
                              generic_name: m.generic_name,
                              brand_name: m.brand_name,
                              strength: m.strength,
                              dosage_form: m.dosage_form,
                              route_of_administration: m.route_of_administration ?? 'Standard',
                              category: m.category,
                              unit: m.unit,
                              manufacturer: m.manufacturer ?? '',
                              storage_condition: m.storage_condition,
                              cold_chain_required: m.cold_chain_required ?? false,
                              is_essential_who: m.is_essential_who,
                              clinical_criticality: m.clinical_criticality,
                              default_min_stock: m.default_min_stock ?? 90,
                              default_safety_stock: m.default_safety_stock ?? 70,
                              default_reorder_point: m.default_reorder_point ?? 120,
                            });
                          }}
                          className="px-2 py-1 rounded border border-slate-300 text-slate-700"
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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
                    {canMutate ? (
                      <>
                        <button
                          onClick={() => {
                            setIssueBatch(batch);
                            setIssueForm({
                              medicineId: batch.medicine_id,
                              batchId: batch.id,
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
                        {canAdjust && (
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
                        )}
                        {med && canCatalogue && (
                          <button
                            onClick={() => {
                              setEditingMed(med);
                              setMedForm({
                                sku: med.sku,
                                generic_name: med.generic_name,
                                brand_name: med.brand_name,
                                strength: med.strength,
                                dosage_form: med.dosage_form,
                                route_of_administration: med.route_of_administration ?? 'Standard',
                                category: med.category,
                                unit: med.unit,
                                manufacturer: med.manufacturer ?? '',
                                storage_condition: med.storage_condition,
                                cold_chain_required: med.cold_chain_required ?? false,
                                is_essential_who: med.is_essential_who,
                                clinical_criticality: med.clinical_criticality,
                                default_min_stock: med.default_min_stock ?? 90,
                                default_safety_stock: med.default_safety_stock ?? 70,
                                default_reorder_point: med.default_reorder_point ?? 120,
                              });
                            }}
                            className="px-2 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100"
                            title="Edit medicine"
                          >
                            <Edit3 className="w-3.5 h-3.5 inline" />
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="text-[11px] text-slate-400">View Only</span>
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

      {/* Add / Edit Medicine Modal (with live duplicate search) */}
      {(showAddMed || editingMed) && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAddOrEditMed} className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-xl w-full p-6 space-y-3 text-xs max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-[#142C49]">
              {editingMed ? 'Edit Medicine Master Record' : 'Add Medicine to Master Catalogue'}
            </h3>
            {potentialCatalogMatches.length > 0 && (
              <div className="p-2.5 rounded bg-[#FEF3EB] border border-[#D97736]/30 text-[#D97736] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <strong>Existing Catalogue Matches:</strong>{' '}
                  {potentialCatalogMatches.slice(0, 3).map((m) => `${m.generic_name} ${m.strength} (${m.dosage_form})`).join(', ')}. Avoid duplicates.
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Generic Name</label>
                <input required value={medForm.generic_name} onChange={(e) => setMedForm({ ...medForm, generic_name: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Brand Name</label>
                <input required value={medForm.brand_name} onChange={(e) => setMedForm({ ...medForm, brand_name: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Strength / Concentration</label>
                <input required value={medForm.strength} onChange={(e) => setMedForm({ ...medForm, strength: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" placeholder="e.g. 500 mg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Dosage Form</label>
                <input required value={medForm.dosage_form} onChange={(e) => setMedForm({ ...medForm, dosage_form: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Route of Administration</label>
                <input value={medForm.route_of_administration} onChange={(e) => setMedForm({ ...medForm, route_of_administration: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Category</label>
                <input required value={medForm.category} onChange={(e) => setMedForm({ ...medForm, category: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Unit of Measure</label>
                <input required value={medForm.unit} onChange={(e) => setMedForm({ ...medForm, unit: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Manufacturer</label>
                <input value={medForm.manufacturer} onChange={(e) => setMedForm({ ...medForm, manufacturer: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Storage Requirements</label>
                <input value={medForm.storage_condition} onChange={(e) => setMedForm({ ...medForm, storage_condition: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Clinical Criticality</label>
                <select value={medForm.clinical_criticality} onChange={(e) => setMedForm({ ...medForm, clinical_criticality: e.target.value as ClinicalCriticality })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white">
                  <option value="life_saving">Life-Saving</option>
                  <option value="essential">WHO Essential</option>
                  <option value="high_priority">High Priority</option>
                  <option value="standard">Standard</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Min Stock</label>
                <input type="number" min={0} value={medForm.default_min_stock} onChange={(e) => setMedForm({ ...medForm, default_min_stock: Number(e.target.value) })} className="w-full px-2 py-1 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Safety Stock</label>
                <input type="number" min={0} value={medForm.default_safety_stock} onChange={(e) => setMedForm({ ...medForm, default_safety_stock: Number(e.target.value) })} className="w-full px-2 py-1 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Reorder Point</label>
                <input type="number" min={0} value={medForm.default_reorder_point} onChange={(e) => setMedForm({ ...medForm, default_reorder_point: Number(e.target.value) })} className="w-full px-2 py-1 border border-slate-300 rounded" />
              </div>
            </div>
            <div className="flex gap-4 pt-1">
              <label className="flex items-center gap-1.5 font-medium">
                <input type="checkbox" checked={medForm.is_essential_who} onChange={(e) => setMedForm({ ...medForm, is_essential_who: e.target.checked })} />
                WHO Essential Medicine
              </label>
              <label className="flex items-center gap-1.5 font-medium">
                <input type="checkbox" checked={medForm.cold_chain_required} onChange={(e) => setMedForm({ ...medForm, cold_chain_required: e.target.checked })} />
                Cold-Chain Required (2°C–8°C)
              </label>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => { setShowAddMed(false); setEditingMed(null); }} className="px-4 py-1.5 rounded border border-slate-300 font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#142C49] text-white font-semibold">Save Medicine</button>
            </div>
          </form>
        </div>
      )}

      {/* Receive Stock / Add Batch Modal */}
      {showReceive && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleReceive} className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-lg w-full p-6 space-y-3 text-xs">
            <h3 className="text-base font-bold text-[#142C49]">Receive New Stock Batch</h3>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Medicine</label>
              <select value={receiveForm.medicineId} onChange={(e) => setReceiveForm({ ...receiveForm, medicineId: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white">
                {medicines.map((m) => (
                  <option key={m.id} value={m.id}>{m.generic_name} ({m.strength})</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Batch / Lot Number</label>
                <input required value={receiveForm.batchNumber} onChange={(e) => setReceiveForm({ ...receiveForm, batchNumber: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" placeholder="BN-2026-01" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">PO / GRN Reference</label>
                <input value={receiveForm.poReference} onChange={(e) => setReceiveForm({ ...receiveForm, poReference: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" placeholder="PO-2026-0411" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Manufacturing Date</label>
                <input type="date" value={receiveForm.mfgDate} onChange={(e) => setReceiveForm({ ...receiveForm, mfgDate: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Expiry Date</label>
                <input type="date" required value={receiveForm.expiryDate} onChange={(e) => setReceiveForm({ ...receiveForm, expiryDate: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Quantity Received</label>
                <input type="number" min={1} required value={receiveForm.quantity} onChange={(e) => setReceiveForm({ ...receiveForm, quantity: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Unit Cost (₹)</label>
                <input type="number" min={1} required value={receiveForm.unitCost} onChange={(e) => setReceiveForm({ ...receiveForm, unitCost: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Supplier</label>
                <select value={receiveForm.supplierId} onChange={(e) => setReceiveForm({ ...receiveForm, supplierId: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white">
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Initial Batch Status</label>
                <select value={receiveForm.batchStatus} onChange={(e) => setReceiveForm({ ...receiveForm, batchStatus: e.target.value as 'active' | 'quarantined' })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white">
                  <option value="active">Active (Usable)</option>
                  <option value="quarantined">Quarantined (Hold for QA)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Remarks</label>
              <input value={receiveForm.remarks} onChange={(e) => setReceiveForm({ ...receiveForm, remarks: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" placeholder="Cold-chain seal verified, intact cartons" />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setShowReceive(false)} className="px-4 py-1.5 rounded border border-slate-300 font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#087F75] text-white font-semibold">Confirm Receipt</button>
            </div>
          </form>
        </div>
      )}

      {/* Record Consumption / Issue Modal (with FEFO batch auto-selection) */}
      {(issueBatch || showConsumeModal) && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleIssue} className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-md w-full p-6 space-y-3 text-xs">
            <h3 className="text-base font-bold text-[#142C49]">Record Medicine Consumption / Issue</h3>
            {!issueBatch ? (
              <>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Medicine</label>
                  <select
                    value={issueForm.medicineId}
                    onChange={(e) => setIssueForm({ ...issueForm, medicineId: e.target.value, batchId: '' })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    {medicines.map((m) => (
                      <option key={m.id} value={m.id}>{m.generic_name} ({m.strength})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Eligible Batch (FEFO Recommended First)</label>
                  <select
                    value={issueForm.batchId || fefoEligibleBatches[0]?.id || ''}
                    onChange={(e) => setIssueForm({ ...issueForm, batchId: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white font-mono"
                  >
                    {fefoEligibleBatches.length === 0 ? (
                      <option value="">No eligible non-expired batch available</option>
                    ) : (
                      fefoEligibleBatches.map((b, idx) => {
                        const avail = b.quantity_on_hand - b.quantity_reserved - b.quantity_damaged - b.quantity_quarantined;
                        return (
                          <option key={b.id} value={b.id}>
                            {idx === 0 ? '[FEFO #1] ' : ''}{b.batch_number} • Avail: {avail} • Exp: {b.expiry_date}
                          </option>
                        );
                      })
                    )}
                  </select>
                </div>
              </>
            ) : (
              <p className="text-slate-500">
                Selected Batch: <span className="font-mono font-semibold">{issueBatch.batch_number || issueBatch.id}</span> (Exp {formatDate(issueBatch.expiry_date)})
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Quantity</label>
                <input type="number" min={1} required value={issueForm.quantity} onChange={(e) => setIssueForm({ ...issueForm, quantity: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Department / Unit</label>
                <input required value={issueForm.department} onChange={(e) => setIssueForm({ ...issueForm, department: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
            </div>
            <label className="flex items-center gap-2 font-medium text-slate-700">
              <input type="checkbox" checked={issueForm.isConsumption} onChange={(e) => setIssueForm({ ...issueForm, isConsumption: e.target.checked })} />
              Log as clinical consumption (feeds Consumption Analytics &amp; Prediction Engine)
            </label>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Reason / Transaction Reference</label>
              <input required value={issueForm.reason} onChange={(e) => setIssueForm({ ...issueForm, reason: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>
            <div className="text-[11px] text-slate-400">Recording Staff: {actor.name}</div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => { setIssueBatch(null); setShowConsumeModal(false); }} className="px-4 py-1.5 rounded border border-slate-300 font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#087F75] text-white font-semibold">Confirm Issue</button>
            </div>
          </form>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {adjustBatch && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAdjust} className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-md w-full p-6 space-y-3 text-xs">
            <h3 className="text-base font-bold text-[#142C49]">Adjust Batch Stock (Audited)</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Quantity Delta (+/-)</label>
                <input type="number" required value={adjustForm.quantityDelta} onChange={(e) => setAdjustForm({ ...adjustForm, quantityDelta: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Quarantine Delta (+/-)</label>
                <input type="number" value={adjustForm.quarantineDelta} onChange={(e) => setAdjustForm({ ...adjustForm, quarantineDelta: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Mandatory Audit Reason</label>
              <input required value={adjustForm.reason} onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" placeholder="e.g. Physical cycle count reconciliation" />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustBatch(null)} className="px-4 py-1.5 rounded border border-slate-300 font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#142C49] text-white font-semibold">Apply Adjustment</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
