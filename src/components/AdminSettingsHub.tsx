import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  Bot,
  Building2,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  Globe,
  HardDrive,
  Lock,
  Package,
  RotateCcw,
  Save,
  Shield,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { ADMIN_LOGIN_SLUG, DATA_MODE, isSupabaseConfigured } from '@/integrations/supabase/client';
import {
  AdminSettingsState,
  DEFAULT_ADMIN_SETTINGS,
  loadAdminSettings,
  resetAdminSettingsToDefault,
  saveAdminSettings,
} from '@/services/adminSettingsStore';
import { exportToCsv, formatDateTime, getRoleLabel } from '@/utils/formatters';

type SectionKey =
  | 'profile'
  | 'network'
  | 'hospitals'
  | 'users'
  | 'inventory'
  | 'stockout_expiry'
  | 'redistribution'
  | 'notifications'
  | 'ai'
  | 'system'
  | 'security_audit'
  | 'data';

const SECTIONS: { key: SectionKey; code: string; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'profile', code: 'A', label: 'Administrator Profile', icon: UserCheck },
  { key: 'network', code: 'B', label: 'Network Information', icon: Globe },
  { key: 'hospitals', code: 'C', label: 'Hospital Config', icon: Building2 },
  { key: 'users', code: 'D', label: 'User & Role Management', icon: Users },
  { key: 'inventory', code: 'E', label: 'Inventory Config', icon: Package },
  { key: 'stockout_expiry', code: 'F', label: 'Stockout & Expiry', icon: ShieldAlert },
  { key: 'redistribution', code: 'G', label: 'Redistribution Rules', icon: ArrowLeftRight },
  { key: 'notifications', code: 'H', label: 'Notification Settings', icon: Bell },
  { key: 'ai', code: 'I', label: 'AI Assistant Preferences', icon: Bot },
  { key: 'system', code: 'J', label: 'System Settings', icon: Activity },
  { key: 'security_audit', code: 'K', label: 'Security & Audit', icon: Lock },
  { key: 'data', code: 'L', label: 'Data Management', icon: Database },
];

export const AdminSettingsHub: React.FC<{ criticalityMatrix?: React.ReactNode }> = ({ criticalityMatrix }) => {
  const { user, isDemoMode } = useAuth();
  const { hospitals, profiles, auditLogs, predictions, transfers, setHospitalStatus } = useData();
  const navigate = useNavigate();

  const [settings, setSettings] = useState<AdminSettingsState>(() => loadAdminSettings());
  const [draft, setDraft] = useState<AdminSettingsState>(() => loadAdminSettings());
  const [activeSection, setActiveSection] = useState<SectionKey>('profile');
  const [isEditing, setIsEditing] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const hasUnsavedChanges = isEditing && JSON.stringify(draft) !== JSON.stringify(settings);

  const handleSelectSection = (key: SectionKey) => {
    if (hasUnsavedChanges) {
      setConfirmModal({
        title: 'Unsaved Changes',
        message: 'You have unsaved edits in the current section. Discard changes and switch sections?',
        onConfirm: () => {
          setDraft(settings);
          setIsEditing(false);
          setActiveSection(key);
          setConfirmModal(null);
        },
      });
      return;
    }
    setIsEditing(false);
    setStatusBanner(null);
    setActiveSection(key);
  };

  const validateSection = (sec: SectionKey, d: AdminSettingsState): string | null => {
    if (sec === 'profile') {
      if (!d.adminProfile.fullName.trim()) return 'Full name is required.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.adminProfile.email)) return 'Valid email address is required.';
      if (d.adminProfile.sessionTimeoutMinutes < 5) return 'Session timeout must be at least 5 minutes.';
    }
    if (sec === 'network') {
      if (!d.networkInfo.networkName.trim() || !d.networkInfo.networkCode.trim()) {
        return 'Network name and identification code are required.';
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.networkInfo.supportEmail)) return 'Valid support email is required.';
    }
    if (sec === 'inventory') {
      if (d.inventoryConfig.defaultMinStock < 0 || d.inventoryConfig.defaultSafetyStock < 0) {
        return 'Stock thresholds cannot be negative.';
      }
      if (d.inventoryConfig.defaultReorderPoint < d.inventoryConfig.defaultSafetyStock) {
        return 'Reorder point should be greater than or equal to default safety stock.';
      }
    }
    if (sec === 'stockout_expiry') {
      if (d.stockoutExpiryConfig.minConsumptionDaysForPrediction < 1) {
        return 'Minimum consumption days for prediction must be at least 1.';
      }
    }
    if (sec === 'redistribution') {
      if (d.redistributionConfig.maxTransferQtyPerRequest < 1) {
        return 'Transfer quantity limit must be at least 1.';
      }
      if (d.redistributionConfig.minRemainingShelfLifeDays < 7) {
        return 'Minimum remaining shelf-life must be at least 7 days for safe transit.';
      }
    }
    if (sec === 'data') {
      if (d.dataConfig.retentionDays < 30) return 'Data retention period must be at least 30 days.';
    }
    return null;
  };

  const commitSave = () => {
    const err = validateSection(activeSection, draft);
    if (err) {
      setStatusBanner({ type: 'error', text: err });
      return;
    }

    const isSensitive = ['users', 'security_audit', 'redistribution'].includes(activeSection);
    const apply = () => {
      saveAdminSettings(draft);
      setSettings(draft);
      setIsEditing(false);
      setStatusBanner({
        type: 'success',
        text: isDemoMode
          ? 'Settings saved locally for this demo session (persists across browser refresh).'
          : 'Settings saved.',
      });
      setConfirmModal(null);
    };

    if (isSensitive) {
      setConfirmModal({
        title: 'Confirm Sensitive Configuration Change',
        message: 'You are updating governance, user access, or redistribution safeguard settings. Apply these changes?',
        onConfirm: apply,
      });
    } else {
      apply();
    }
  };

  const handleCancel = () => {
    setDraft(settings);
    setIsEditing(false);
    setStatusBanner(null);
  };

  const handleResetDemoSettings = () => {
    setConfirmModal({
      title: 'Reset Demo Settings to Defaults',
      message:
        'This will restore all simulated Admin Settings in local storage to their factory defaults. Real Supabase data is never affected.',
      onConfirm: () => {
        const fresh = resetAdminSettingsToDefault();
        setSettings(fresh);
        setDraft(fresh);
        setIsEditing(false);
        setStatusBanner({ type: 'success', text: 'Demo settings restored to factory defaults.' });
        setConfirmModal(null);
      },
    });
  };

  const renderEditControls = (editable = true) => {
    if (!editable) return null;
    return (
      <div className="flex items-center gap-2">
        {isEditing ? (
          <>
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
            <button
              type="button"
              onClick={commitSave}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold"
            >
              <Save className="w-3.5 h-3.5" /> Save Changes
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraft(settings);
              setIsEditing(true);
              setStatusBanner(null);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#142C49] hover:bg-[#1E3F66] text-white text-xs font-semibold"
          >
            <Edit3 className="w-3.5 h-3.5" /> Edit
          </button>
        )}
      </div>
    );
  };

  const disabledInput = !isEditing;

  return (
    <div className="space-y-5">
      {/* Top Banner */}
      <div className="bg-white border border-slate-200 rounded-md p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#142C49]">Central Network Administration Settings</h3>
          <p className="text-xs text-slate-500">
            Configure administrator profile, network governance, inventory &amp; prediction thresholds, redistribution safeguards, AI, and system preferences.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isDemoMode && (
            <span className="px-2.5 py-1 rounded bg-[#FEF3EB] border border-[#D97736]/30 text-[11px] font-semibold text-[#D97736]">
              Simulated Settings Storage (Local)
            </span>
          )}
          <button
            type="button"
            onClick={handleResetDemoSettings}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142C49]"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
          </button>
        </div>
      </div>

      {statusBanner && (
        <div
          className={`p-3 rounded border text-xs font-semibold flex items-center justify-between ${
            statusBanner.type === 'success'
              ? 'bg-[#EAF4F2] border-[#087F75]/30 text-[#087F75]'
              : 'bg-[#FDECEC] border-[#D84F54]/30 text-[#D84F54]'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button onClick={() => setStatusBanner(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Section Selector */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-md shadow-card p-2 space-y-0.5">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            const active = activeSection === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => handleSelectSection(s.key)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded text-left text-xs font-medium transition-colors ${
                  active ? 'bg-[#142C49] text-white' : 'text-slate-700 hover:bg-[#EAF4F2]/60 hover:text-[#142C49]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded text-[10px] font-mono font-bold flex items-center justify-center shrink-0 ${
                    active ? 'bg-[#087F75] text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {s.code}
                </span>
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Section Panel */}
        <div className="lg:col-span-9 bg-white border border-slate-200 rounded-md shadow-card p-5 space-y-5">
          {/* A. Administrator Profile */}
          {activeSection === 'profile' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-[#142C49]">A. Administrator Profile &amp; Security Preferences</h4>
                  <p className="text-xs text-slate-500">Account identity and session controls for {user?.email}</p>
                </div>
                {renderEditControls(true)}
              </div>
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-[#142C49] text-white flex items-center justify-center font-bold text-lg shrink-0">
                  {draft.adminProfile.fullName
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div className="text-xs space-y-1">
                  <div className="font-bold text-sm text-[#142C49]">{draft.adminProfile.fullName}</div>
                  <div className="text-slate-500">{draft.adminProfile.designation}</div>
                  <span className="inline-block px-2 py-0.5 rounded bg-[#EAF4F2] text-[#087F75] font-semibold">
                    {draft.adminProfile.accountStatus}
                  </span>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Full Name</label>
                  <input disabled={disabledInput} value={draft.adminProfile.fullName} onChange={(e) => setDraft({ ...draft, adminProfile: { ...draft.adminProfile, fullName: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Designation</label>
                  <input disabled={disabledInput} value={draft.adminProfile.designation} onChange={(e) => setDraft({ ...draft, adminProfile: { ...draft.adminProfile, designation: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Email Address</label>
                  <input disabled={disabledInput} type="email" value={draft.adminProfile.email} onChange={(e) => setDraft({ ...draft, adminProfile: { ...draft.adminProfile, email: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Phone Number</label>
                  <input disabled={disabledInput} value={draft.adminProfile.phone} onChange={(e) => setDraft({ ...draft, adminProfile: { ...draft.adminProfile, phone: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Department</label>
                  <input disabled={disabledInput} value={draft.adminProfile.department} onChange={(e) => setDraft({ ...draft, adminProfile: { ...draft.adminProfile, department: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Session Timeout (minutes)</label>
                  <input disabled={disabledInput} type="number" min={5} value={draft.adminProfile.sessionTimeoutMinutes} onChange={(e) => setDraft({ ...draft, adminProfile: { ...draft.adminProfile, sessionTimeoutMinutes: Number(e.target.value) } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input disabled={disabledInput} type="checkbox" checked={draft.adminProfile.requireMfa} onChange={(e) => setDraft({ ...draft, adminProfile: { ...draft.adminProfile, requireMfa: e.target.checked } })} />
                Require MFA / secondary verification for Central Command actions (simulated policy flag)
              </label>
            </>
          )}

          {/* B. Network Information */}
          {activeSection === 'network' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-[#142C49]">B. Network Information</h4>
                  <p className="text-xs text-slate-500">Central office identity and support metadata</p>
                </div>
                {renderEditControls(true)}
              </div>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Network Name</label>
                  <input disabled={disabledInput} value={draft.networkInfo.networkName} onChange={(e) => setDraft({ ...draft, networkInfo: { ...draft.networkInfo, networkName: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Network Identification Code</label>
                  <input disabled={disabledInput} value={draft.networkInfo.networkCode} onChange={(e) => setDraft({ ...draft, networkInfo: { ...draft.networkInfo, networkCode: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono disabled:bg-slate-50" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Central Office Address</label>
                  <input disabled={disabledInput} value={draft.networkInfo.officeAddress} onChange={(e) => setDraft({ ...draft, networkInfo: { ...draft.networkInfo, officeAddress: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">City</label>
                  <input disabled={disabledInput} value={draft.networkInfo.city} onChange={(e) => setDraft({ ...draft, networkInfo: { ...draft.networkInfo, city: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">State</label>
                  <input disabled={disabledInput} value={draft.networkInfo.state} onChange={(e) => setDraft({ ...draft, networkInfo: { ...draft.networkInfo, state: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Official Contact Number</label>
                  <input disabled={disabledInput} value={draft.networkInfo.contactNumber} onChange={(e) => setDraft({ ...draft, networkInfo: { ...draft.networkInfo, contactNumber: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Support Email</label>
                  <input disabled={disabledInput} type="email" value={draft.networkInfo.supportEmail} onChange={(e) => setDraft({ ...draft, networkInfo: { ...draft.networkInfo, supportEmail: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Network Description</label>
                  <textarea disabled={disabledInput} rows={2} value={draft.networkInfo.description} onChange={(e) => setDraft({ ...draft, networkInfo: { ...draft.networkInfo, description: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
              </div>
            </>
          )}

          {/* C. Hospital Information & Configuration */}
          {activeSection === 'hospitals' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-[#142C49]">C. Hospital Information &amp; Onboarding Configuration</h4>
                  <p className="text-xs text-slate-500">Reuses live Hospital Management records without duplication</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/admin/hospitals')}
                    className="px-3 py-1.5 rounded border border-slate-300 text-xs font-semibold text-[#142C49] hover:bg-slate-50"
                  >
                    Open Hospital Management →
                  </button>
                  {renderEditControls(true)}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-3.5 rounded border border-slate-200">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Default Hospital Type</label>
                  <input disabled={disabledInput} value={draft.hospitalConfig.defaultHospitalType} onChange={(e) => setDraft({ ...draft, hospitalConfig: { ...draft.hospitalConfig, defaultHospitalType: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-100" />
                </div>
                <div className="space-y-1.5 pt-1">
                  <label className="flex items-center gap-2 font-medium">
                    <input disabled={disabledInput} type="checkbox" checked={draft.hospitalConfig.requireLicenseVerification} onChange={(e) => setDraft({ ...draft, hospitalConfig: { ...draft.hospitalConfig, requireLicenseVerification: e.target.checked } })} />
                    Require pharmacy license verification before activation
                  </label>
                  <label className="flex items-center gap-2 font-medium">
                    <input disabled={disabledInput} type="checkbox" checked={draft.hospitalConfig.requireColdChainAttestation} onChange={(e) => setDraft({ ...draft, hospitalConfig: { ...draft.hospitalConfig, requireColdChainAttestation: e.target.checked } })} />
                    Require cold-chain attestation on onboarding
                  </label>
                </div>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                      <th className="py-2 px-3">Hospital &amp; ID</th>
                      <th className="py-2 px-3">License &amp; Contact</th>
                      <th className="py-2 px-3 text-right">Beds / ICU</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {hospitals.map((h) => (
                      <tr key={h.id}>
                        <td className="py-2 px-3">
                          <div className="font-semibold text-[#142C49]">{h.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">{h.code} • {h.city}, {h.state}</div>
                        </td>
                        <td className="py-2 px-3 text-slate-600">
                          <div className="font-mono">{h.license_number}</div>
                          <div className="text-[11px]">{h.contact_email}</div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono">{h.bed_capacity} / {h.icu_beds}</td>
                        <td className="py-2 px-3 uppercase font-semibold">{h.status}</td>
                        <td className="py-2 px-3 text-right">
                          {h.status !== 'active' ? (
                            <button
                              type="button"
                              onClick={() =>
                                setHospitalStatus(h.id, 'active', 'Activated via Admin Settings', {
                                  id: user?.id ?? 'usr-admin-1',
                                  name: user?.full_name ?? 'Admin',
                                  role: user?.role ?? 'central_admin',
                                  hospitalId: null,
                                })
                              }
                              className="px-2 py-1 rounded bg-[#087F75] text-white font-semibold"
                            >
                              Activate
                            </button>
                          ) : (
                            <span className="text-[#087F75] font-semibold">Verified</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* D. User & Role Management */}
          {activeSection === 'users' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-[#142C49]">D. User &amp; Role Management</h4>
                  <p className="text-xs text-slate-500">Preserves existing RBAC roles &amp; Supabase RLS isolation</p>
                </div>
                {renderEditControls(true)}
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                      <th className="py-2 px-3">User &amp; Contact</th>
                      <th className="py-2 px-3">Hospital &amp; Role</th>
                      <th className="py-2 px-3">Transfer / PO Perm</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {profiles.map((p) => {
                      const hosp = hospitals.find((h) => h.id === p.hospital_id);
                      const ov = draft.userOverrides[p.id] ?? {
                        isActive: p.is_active,
                        designation: p.department ?? getRoleLabel(p.role),
                        canApproveTransfers: ['central_admin', 'hospital_admin', 'inventory_manager'].includes(p.role),
                        canApprovePO: ['central_admin', 'hospital_admin', 'procurement_officer'].includes(p.role),
                      };
                      return (
                        <tr key={p.id}>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-[#142C49]">{p.full_name}</div>
                            <div className="text-[11px] font-mono text-slate-500">{p.email}</div>
                          </td>
                          <td className="py-2 px-3">
                            <div>{hosp?.name ?? 'Central Network'}</div>
                            <div className="text-[11px] text-[#087F75] font-medium">{getRoleLabel(p.role)}</div>
                          </td>
                          <td className="py-2 px-3 space-x-2">
                            <label className="inline-flex items-center gap-1">
                              <input
                                type="checkbox"
                                disabled={disabledInput}
                                checked={ov.canApproveTransfers}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    userOverrides: {
                                      ...draft.userOverrides,
                                      [p.id]: { ...ov, canApproveTransfers: e.target.checked },
                                    },
                                  })
                                }
                              />
                              Transfers
                            </label>
                            <label className="inline-flex items-center gap-1">
                              <input
                                type="checkbox"
                                disabled={disabledInput}
                                checked={ov.canApprovePO}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    userOverrides: {
                                      ...draft.userOverrides,
                                      [p.id]: { ...ov, canApprovePO: e.target.checked },
                                    },
                                  })
                                }
                              />
                              POs
                            </label>
                          </td>
                          <td className="py-2 px-3">
                            <button
                              type="button"
                              disabled={disabledInput || p.role === 'central_admin'}
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  userOverrides: {
                                    ...draft.userOverrides,
                                    [p.id]: { ...ov, isActive: !ov.isActive },
                                  },
                                })
                              }
                              className={`px-2 py-0.5 rounded font-semibold ${
                                ov.isActive ? 'bg-[#EAF4F2] text-[#087F75]' : 'bg-[#FDECEC] text-[#D84F54]'
                              } disabled:opacity-60`}
                            >
                              {ov.isActive ? 'Active' : 'Deactivated'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* E. Inventory Configuration */}
          {activeSection === 'inventory' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-[#142C49]">E. Inventory Configuration</h4>
                  <p className="text-xs text-slate-500">Default stock thresholds, categories, and quarantine governance</p>
                </div>
                {renderEditControls(true)}
              </div>
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Default Minimum Stock</label>
                  <input disabled={disabledInput} type="number" value={draft.inventoryConfig.defaultMinStock} onChange={(e) => setDraft({ ...draft, inventoryConfig: { ...draft.inventoryConfig, defaultMinStock: Number(e.target.value) } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Default Safety Stock</label>
                  <input disabled={disabledInput} type="number" value={draft.inventoryConfig.defaultSafetyStock} onChange={(e) => setDraft({ ...draft, inventoryConfig: { ...draft.inventoryConfig, defaultSafetyStock: Number(e.target.value) } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Default Reorder Point</label>
                  <input disabled={disabledInput} type="number" value={draft.inventoryConfig.defaultReorderPoint} onChange={(e) => setDraft({ ...draft, inventoryConfig: { ...draft.inventoryConfig, defaultReorderPoint: Number(e.target.value) } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
              </div>
              <div className="space-y-2 text-xs">
                <label className="flex items-center gap-2 font-medium">
                  <input disabled={disabledInput} type="checkbox" checked={draft.inventoryConfig.autoReserveOnApproval} onChange={(e) => setDraft({ ...draft, inventoryConfig: { ...draft.inventoryConfig, autoReserveOnApproval: e.target.checked } })} />
                  Automatically reserve batch stock upon source transfer approval
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input disabled={disabledInput} type="checkbox" checked={draft.inventoryConfig.quarantineExpiredAutomatically} onChange={(e) => setDraft({ ...draft, inventoryConfig: { ...draft.inventoryConfig, quarantineExpiredAutomatically: e.target.checked } })} />
                  Block expired &amp; quarantined stock from dispensing and redistribution
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input disabled={disabledInput} type="checkbox" checked={draft.inventoryConfig.requireReasonForAdjustment} onChange={(e) => setDraft({ ...draft, inventoryConfig: { ...draft.inventoryConfig, requireReasonForAdjustment: e.target.checked } })} />
                  Require mandatory audit reason for manual stock adjustments
                </label>
              </div>
              <div className="text-xs">
                <div className="font-semibold text-slate-600 mb-1.5">Active Inventory Categories</div>
                <div className="flex flex-wrap gap-1.5">
                  {draft.inventoryConfig.categories.map((cat) => (
                    <span key={cat} className="px-2.5 py-1 rounded bg-[#EAF4F2] text-[#087F75] font-medium">
                      {cat}
                    </span>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* F. Stockout & Expiry Configuration + Existing Medicine Criticality Matrix */}
          {activeSection === 'stockout_expiry' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-[#142C49]">F. Stockout, Expiry &amp; Criticality Configuration</h4>
                  <p className="text-xs text-slate-500">Preserves deterministic prediction engine calculations</p>
                </div>
                {renderEditControls(true)}
              </div>
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Stockout Warning Horizons (days)</label>
                  <input disabled value={draft.stockoutExpiryConfig.stockoutWarningDays.join(', ')} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-slate-50 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Expiry Warning Horizons (days)</label>
                  <input disabled value={draft.stockoutExpiryConfig.expiryWarningDays.join(', ')} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-slate-50 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Min Data Days for Prediction</label>
                  <input disabled={disabledInput} type="number" min={1} value={draft.stockoutExpiryConfig.minConsumptionDaysForPrediction} onChange={(e) => setDraft({ ...draft, stockoutExpiryConfig: { ...draft.stockoutExpiryConfig, minConsumptionDaysForPrediction: Number(e.target.value) } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
              </div>
              {criticalityMatrix && <div className="pt-2">{criticalityMatrix}</div>}
            </>
          )}

          {/* G. Redistribution Configuration */}
          {activeSection === 'redistribution' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-[#142C49]">G. Redistribution Safeguards &amp; Transfer Rules</h4>
                  <p className="text-xs text-slate-500">Preserves existing safe-transfer calculator &amp; atomic workflow</p>
                </div>
                {renderEditControls(true)}
              </div>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Central Admin Approval Threshold (Qty)</label>
                  <input disabled={disabledInput} type="number" value={draft.redistributionConfig.centralAdminThresholdQty} onChange={(e) => setDraft({ ...draft, redistributionConfig: { ...draft.redistributionConfig, centralAdminThresholdQty: Number(e.target.value) } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Max Transfer Quantity per Request</label>
                  <input disabled={disabledInput} type="number" value={draft.redistributionConfig.maxTransferQtyPerRequest} onChange={(e) => setDraft({ ...draft, redistributionConfig: { ...draft.redistributionConfig, maxTransferQtyPerRequest: Number(e.target.value) } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Source Hospital Demand Buffer (days)</label>
                  <input disabled={disabledInput} type="number" value={draft.redistributionConfig.sourceDemandBufferDays} onChange={(e) => setDraft({ ...draft, redistributionConfig: { ...draft.redistributionConfig, sourceDemandBufferDays: Number(e.target.value) } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Min Remaining Shelf-Life for Transit (days)</label>
                  <input disabled={disabledInput} type="number" value={draft.redistributionConfig.minRemainingShelfLifeDays} onChange={(e) => setDraft({ ...draft, redistributionConfig: { ...draft.redistributionConfig, minRemainingShelfLifeDays: Number(e.target.value) } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
              </div>
              <div className="space-y-2 text-xs">
                <label className="flex items-center gap-2 font-medium">
                  <input disabled={disabledInput} type="checkbox" checked={draft.redistributionConfig.requireCentralAdminForEmergency} onChange={(e) => setDraft({ ...draft, redistributionConfig: { ...draft.redistributionConfig, requireCentralAdminForEmergency: e.target.checked } })} />
                  Require Central Network Administrator clearance for emergency transfers
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input disabled={disabledInput} type="checkbox" checked={draft.redistributionConfig.protectSafetyStock} onChange={(e) => setDraft({ ...draft, redistributionConfig: { ...draft.redistributionConfig, protectSafetyStock: e.target.checked } })} />
                  Strictly enforce source hospital safety stock protection
                </label>
              </div>
            </>
          )}

          {/* H. Notification Settings */}
          {activeSection === 'notifications' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-[#142C49]">H. Notification Settings</h4>
                  <p className="text-xs text-slate-500">Extends the existing notification &amp; broadcast system</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/admin/communication')}
                    className="px-3 py-1.5 rounded border border-slate-300 text-xs font-semibold text-[#142C49]"
                  >
                    Open Broadcasts →
                  </button>
                  {renderEditControls(true)}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                {[
                  { key: 'stockoutAlerts', label: 'Automatic Stockout Prediction Alerts' },
                  { key: 'expiryAlerts', label: 'FEFO Expiry Warning Alerts' },
                  { key: 'unusualConsumptionAlerts', label: 'Unusual Consumption Spike Alerts' },
                  { key: 'transferNotifications', label: 'Inter-Hospital Transfer Lifecycle Alerts' },
                  { key: 'procurementNotifications', label: 'Procurement & Delayed PO Alerts' },
                  { key: 'networkAnnouncements', label: 'Central Admin Network Announcements' },
                  { key: 'inAppSoundEnabled', label: 'In-App Audible Alert Chime' },
                  { key: 'digestEmailEnabled', label: 'Daily Executive Summary Digest (Simulated)' },
                ].map((item) => (
                  <label key={item.key} className="flex items-center gap-2 p-2.5 rounded border border-slate-200 bg-slate-50/70 font-medium">
                    <input
                      type="checkbox"
                      disabled={disabledInput}
                      checked={Boolean(draft.notificationConfig[item.key as keyof typeof draft.notificationConfig])}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          notificationConfig: { ...draft.notificationConfig, [item.key]: e.target.checked },
                        })
                      }
                    />
                    {item.label}
                  </label>
                ))}
              </div>
            </>
          )}

          {/* I. AI Assistant Preferences */}
          {activeSection === 'ai' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-[#142C49]">I. AI Assistant Preferences</h4>
                  <p className="text-xs text-slate-500">Role-aware grounded AI configuration (API keys remain server-side only)</p>
                </div>
                {renderEditControls(true)}
              </div>
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">AI Service Mode</div>
                  <div className="font-bold text-[#142C49] mt-0.5">
                    {DATA_MODE === 'supabase' ? 'Edge Function (Gemini Server-Side)' : 'Demo Grounded Engine'}
                  </div>
                </div>
                <div className="p-3 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Model Target</div>
                  <div className="font-mono font-bold text-[#087F75] mt-0.5">
                    {DATA_MODE === 'supabase' ? 'gemini-2.5-flash (Server)' : 'Deterministic Verified Context'}
                  </div>
                </div>
                <div className="p-3 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Transfer Safeguard</div>
                  <div className="font-bold text-[#142C49] mt-0.5">Human Approval Enforced</div>
                </div>
              </div>
              <div className="space-y-2 text-xs">
                <label className="flex items-center gap-2 font-medium">
                  <input disabled={disabledInput} type="checkbox" checked={draft.aiConfig.hospitalAiEnabled} onChange={(e) => setDraft({ ...draft, aiConfig: { ...draft.aiConfig, hospitalAiEnabled: e.target.checked } })} />
                  Enable Hospital AI Medicine Assistant across hospital workspaces
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input disabled={disabledInput} type="checkbox" checked={draft.aiConfig.networkAiEnabled} onChange={(e) => setDraft({ ...draft, aiConfig: { ...draft.aiConfig, networkAiEnabled: e.target.checked } })} />
                  Enable Central Network AI Assistant
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input disabled={disabledInput} type="checkbox" checked={draft.aiConfig.includeCalculationBreakdown} onChange={(e) => setDraft({ ...draft, aiConfig: { ...draft.aiConfig, includeCalculationBreakdown: e.target.checked } })} />
                  Always cite verified inventory tables &amp; safety stock calculations in AI responses
                </label>
              </div>
            </>
          )}

          {/* J. System Settings */}
          {activeSection === 'system' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-[#142C49]">J. System &amp; Environment Status</h4>
                  <p className="text-xs text-slate-500">Honest runtime mode, Supabase configuration, and localization settings</p>
                </div>
                {renderEditControls(true)}
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded border border-slate-200 bg-slate-50">
                  <div className="text-slate-500">Application Mode</div>
                  <div className="font-mono font-bold text-[#142C49] mt-0.5">{DATA_MODE.toUpperCase()}</div>
                </div>
                <div className="p-3 rounded border border-slate-200 bg-slate-50">
                  <div className="text-slate-500">Supabase Client</div>
                  <div className={`font-bold mt-0.5 ${isSupabaseConfigured ? 'text-[#087F75]' : 'text-[#D97736]'}`}>
                    {isSupabaseConfigured ? 'Configured (.env present)' : 'Not Configured'}
                  </div>
                </div>
                <div className="p-3 rounded border border-slate-200 bg-slate-50">
                  <div className="text-slate-500">Realtime Subscription</div>
                  <div className="font-bold text-[#142C49] mt-0.5">
                    {DATA_MODE === 'supabase' ? 'Active Channel' : 'Inactive (Demo Mode)'}
                  </div>
                </div>
                <div className="p-3 rounded border border-slate-200 bg-slate-50">
                  <div className="text-slate-500">Admin Portal Slug</div>
                  <div className="font-mono font-bold text-[#142C49] mt-0.5">{ADMIN_LOGIN_SLUG}</div>
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Timezone</label>
                  <select disabled={disabledInput} value={draft.systemConfig.timezone} onChange={(e) => setDraft({ ...draft, systemConfig: { ...draft.systemConfig, timezone: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value="Asia/Kolkata (IST)">Asia/Kolkata (IST)</option>
                    <option value="UTC">UTC</option>
                    <option value="Asia/Singapore">Asia/Singapore</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Date Format</label>
                  <select disabled={disabledInput} value={draft.systemConfig.dateFormat} onChange={(e) => setDraft({ ...draft, systemConfig: { ...draft.systemConfig, dateFormat: e.target.value as AdminSettingsState['systemConfig']['dateFormat'] } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value="DD MMM YYYY">DD MMM YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Language</label>
                  <select disabled={disabledInput} value={draft.systemConfig.language} onChange={(e) => setDraft({ ...draft, systemConfig: { ...draft.systemConfig, language: e.target.value as AdminSettingsState['systemConfig']['language'] } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value="en-IN">English (India)</option>
                    <option value="en-US">English (US)</option>
                    <option value="en-GB">English (UK)</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {/* K. Security & Audit */}
          {activeSection === 'security_audit' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-[#142C49]">K. Security &amp; Audit Governance</h4>
                  <p className="text-xs text-slate-500">Read-only view of recent audit &amp; session security policies</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/admin/audit')}
                    className="px-3 py-1.5 rounded border border-slate-300 text-xs font-semibold text-[#142C49]"
                  >
                    Open Full Audit Trail →
                  </button>
                  {renderEditControls(true)}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Idle Lock Timeout (minutes)</label>
                  <input disabled={disabledInput} type="number" min={5} value={draft.securityConfig.idleLockMinutes} onChange={(e) => setDraft({ ...draft, securityConfig: { ...draft.securityConfig, idleLockMinutes: Number(e.target.value) } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div className="pt-5">
                  <label className="flex items-center gap-2 font-medium">
                    <input disabled={disabledInput} type="checkbox" checked={draft.securityConfig.logAllConfigChanges} onChange={(e) => setDraft({ ...draft, securityConfig: { ...draft.securityConfig, logAllConfigChanges: e.target.checked } })} />
                    Log all configuration &amp; permission changes to Audit Trail
                  </label>
                </div>
              </div>
              <div className="border border-slate-200 rounded overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-bold text-[#142C49] flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-[#087F75]" /> Recent Immutable Audit Events ({auditLogs.length})
                </div>
                <div className="divide-y divide-slate-200 text-xs">
                  {auditLogs.slice(0, 5).map((log) => (
                    <div key={log.id} className="px-3 py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-[#142C49]">{log.action}</span> • {log.user_name}
                        <div className="text-[11px] text-slate-500">{log.reason}</div>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">{formatDateTime(log.created_at)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* L. Data Management */}
          {activeSection === 'data' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-[#142C49]">L. Data Management &amp; Retention</h4>
                  <p className="text-xs text-slate-500">Network exports, retention policy, and safe demo settings reset</p>
                </div>
                {renderEditControls(true)}
              </div>
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Audit &amp; History Retention (days)</label>
                  <input disabled={disabledInput} type="number" min={30} value={draft.dataConfig.retentionDays} onChange={(e) => setDraft({ ...draft, dataConfig: { ...draft.dataConfig, retentionDays: Number(e.target.value) } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Backup Schedule</label>
                  <select disabled={disabledInput} value={draft.dataConfig.autoBackupFrequency} onChange={(e) => setDraft({ ...draft, dataConfig: { ...draft.dataConfig, autoBackupFrequency: e.target.value as AdminSettingsState['dataConfig']['autoBackupFrequency'] } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value="Daily">Daily</option>
                    <option value="Weekly">Weekly</option>
                    <option value="Manual">Manual</option>
                  </select>
                </div>
                <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500 flex items-center gap-1"><HardDrive className="w-3 h-3" /> Last Snapshot</div>
                  <div className="font-mono font-semibold text-[#142C49] mt-0.5">{formatDateTime(draft.dataConfig.lastBackupAt)}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    exportToCsv(
                      'medinexus-network-snapshot.csv',
                      predictions.map((p) => ({
                        Hospital: p.hospital_name,
                        Medicine: p.generic_name,
                        Available: p.available_stock,
                        DailyBurn: p.avg_daily_consumption,
                        DaysLeft: p.days_of_stock_remaining ?? 'N/A',
                        Risk: p.risk_level,
                      }))
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#142C49] text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" /> Export Network Stockout CSV ({predictions.length})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportToCsv(
                      'medinexus-transfers-snapshot.csv',
                      transfers.map((t) => ({
                        Code: t.request_code,
                        Status: t.status,
                        Requested: t.requested_quantity,
                        Approved: t.approved_quantity ?? '',
                      }))
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-slate-300 text-xs font-semibold text-[#142C49]"
                >
                  <Download className="w-3.5 h-3.5" /> Export Transfers CSV ({transfers.length})
                </button>
                {isDemoMode && (
                  <button
                    type="button"
                    onClick={handleResetDemoSettings}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-[#D84F54] text-[#D84F54] text-xs font-semibold"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" /> Reset Demo Settings
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirmModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-md w-full p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#142C49]">
              <AlertTriangle className="w-4 h-4 text-[#D97736]" />
              {confirmModal.title}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{confirmModal.message}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-3 py-1.5 rounded border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmModal.onConfirm}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#087F75] text-white text-xs font-semibold"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export { DEFAULT_ADMIN_SETTINGS };
