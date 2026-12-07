import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCircle2,
  Edit3,
  Lock,
  Palette,
  Save,
  Sliders,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import {
  HospitalUserSettings,
  InterfaceDensity,
  SidebarPreference,
  WorkspaceTheme,
  applyHospitalThemeToDocument,
  loadHospitalUserSettings,
  saveHospitalUserSettings,
} from '@/services/hospitalSettingsStore';
import { formatDateTime, getRoleLabel } from '@/utils/formatters';

type SectionKey =
  | 'personal'
  | 'hospital'
  | 'appearance'
  | 'notifications'
  | 'operational'
  | 'security';

const SECTIONS: { key: SectionKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'personal', label: 'Personal Information', icon: User },
  { key: 'hospital', label: 'Hospital Information', icon: Building2 },
  { key: 'appearance', label: 'Appearance & Theme', icon: Palette },
  { key: 'notifications', label: 'Notification Preferences', icon: Bell },
  { key: 'operational', label: 'Operational Preferences', icon: Sliders },
  { key: 'security', label: 'Security & Account', icon: Lock },
];

export const HospitalSettingsHub: React.FC = () => {
  const { user, isDemoMode, updatePersonalProfile, changePassword } = useAuth();
  const { hospitals, profiles, updateHospitalProfile, sendBroadcastNotification } = useData();

  const userId = user?.id ?? 'guest';
  const hospitalId = user?.hospital_id ?? null;
  const displayHospitalId = hospitalId ?? 'hosp-a';
  const hospital = hospitals.find((h) => h.id === displayHospitalId);
  const hospitalAdminProfile = profiles.find(
    (p) => p.hospital_id === displayHospitalId && p.role === 'hospital_admin'
  );
  const canEditHospital = user?.role === 'hospital_admin' || user?.role === 'central_admin';

  const [settings, setSettings] = useState<HospitalUserSettings>(() =>
    loadHospitalUserSettings(userId, hospitalId)
  );
  const [draft, setDraft] = useState<HospitalUserSettings>(() =>
    loadHospitalUserSettings(userId, hospitalId)
  );

  useEffect(() => {
    const loaded = loadHospitalUserSettings(userId, hospitalId);
    setSettings(loaded);
    setDraft(loaded);
  }, [userId, hospitalId]);

  // Personal fields synced with AuthContext user
  const [personalDraft, setPersonalDraft] = useState({
    full_name: user?.full_name ?? '',
    phone: user?.phone ?? '',
    department: user?.department ?? '',
  });

  // Hospital fields synced with DataContext hospital
  const [hospitalDraft, setHospitalDraft] = useState({
    contact_phone: hospital?.contact_phone ?? '',
    contact_email: hospital?.contact_email ?? '',
    bed_capacity: hospital?.bed_capacity ?? 0,
    icu_beds: hospital?.icu_beds ?? 0,
    notes: hospital?.notes ?? '',
  });

  const [activeSection, setActiveSection] = useState<SectionKey>('personal');
  const [isEditing, setIsEditing] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [unsavedModal, setUnsavedModal] = useState<SectionKey | null>(null);

  // Correction request modal for non-admin hospital staff
  const [showCorrectionModal, setShowCorrectionModal] = useState(false);
  const [correctionText, setCorrectionText] = useState('');

  // Password change state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const startEdit = () => {
    setDraft(settings);
    setPersonalDraft({
      full_name: user?.full_name ?? '',
      phone: user?.phone ?? '',
      department: user?.department ?? '',
    });
    setHospitalDraft({
      contact_phone: hospital?.contact_phone ?? '',
      contact_email: hospital?.contact_email ?? '',
      bed_capacity: hospital?.bed_capacity ?? 0,
      icu_beds: hospital?.icu_beds ?? 0,
      notes: hospital?.notes ?? '',
    });
    setIsEditing(true);
    setBanner(null);
  };

  const handleCancel = () => {
    setDraft(settings);
    setIsEditing(false);
    setBanner(null);
  };

  const handleSelectSection = (key: SectionKey) => {
    if (isEditing) {
      setUnsavedModal(key);
      return;
    }
    setActiveSection(key);
    setBanner(null);
  };

  const handleSave = async () => {
    setBanner(null);

    if (activeSection === 'personal') {
      if (!personalDraft.full_name.trim()) {
        setBanner({ type: 'error', text: 'Full name is required.' });
        return;
      }
      const res = await updatePersonalProfile({
        full_name: personalDraft.full_name.trim(),
        phone: personalDraft.phone.trim(),
        department: personalDraft.department.trim(),
      });
      if (!res.ok) {
        setBanner({ type: 'error', text: res.error ?? 'Failed to update personal profile.' });
        return;
      }
      saveHospitalUserSettings(userId, hospitalId, draft);
      setSettings(draft);
      setIsEditing(false);
      setBanner({ type: 'success', text: 'Personal profile updated and reflected in the sidebar.' });
      return;
    }

    if (activeSection === 'hospital') {
      if (!canEditHospital || !hospital) {
        setBanner({ type: 'error', text: 'You do not have permission to edit official hospital details.' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(hospitalDraft.contact_email)) {
        setBanner({ type: 'error', text: 'Please enter a valid official hospital email.' });
        return;
      }
      if (hospitalDraft.bed_capacity < 1 || hospitalDraft.icu_beds < 0 || hospitalDraft.icu_beds > hospitalDraft.bed_capacity) {
        setBanner({ type: 'error', text: 'Bed capacity must be positive and ICU beds cannot exceed total beds.' });
        return;
      }
      const res = updateHospitalProfile(
        hospital.id,
        hospitalDraft,
        {
          id: user?.id ?? 'usr',
          name: user?.full_name ?? 'Hospital Admin',
          role: user?.role ?? 'hospital_admin',
          hospitalId,
        }
      );
      if (!res.ok) {
        setBanner({ type: 'error', text: res.error ?? 'Update failed.' });
        return;
      }
      setIsEditing(false);
      setBanner({ type: 'success', text: 'Hospital profile updated and logged in Audit Trail.' });
      return;
    }

    // Appearance, Notifications, Operational, Security
    if (activeSection === 'operational' && (draft.operational.lowStockDisplayThresholdPct < 5 || draft.operational.lowStockDisplayThresholdPct > 90)) {
      setBanner({ type: 'error', text: 'Low-stock display threshold must be between 5% and 90%.' });
      return;
    }

    saveHospitalUserSettings(userId, hospitalId, draft);
    applyHospitalThemeToDocument(draft.appearance.theme);
    setSettings(draft);
    setIsEditing(false);
    setBanner({
      type: 'success',
      text: isDemoMode
        ? 'Preferences saved locally and persisted across browser refresh.'
        : 'Preferences saved.',
    });
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    if (newPassword.length < 8) {
      setPasswordMsg({ type: 'error', text: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    const res = await changePassword(newPassword);
    setPasswordMsg({ type: res.ok ? 'success' : 'error', text: res.message });
    if (res.ok) {
      setNewPassword('');
      setConfirmPassword('');
    }
  };

  const handleCorrectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctionText.trim()) return;
    sendBroadcastNotification(
      {
        title: `Hospital Info Correction Request — ${hospital?.name}`,
        message: correctionText.trim(),
        priority: 'medium',
        targetHospitalId: null,
      },
      {
        id: user?.id ?? 'usr',
        name: user?.full_name ?? 'Staff',
        role: user?.role ?? 'pharmacist',
        hospitalId,
      }
    );
    setCorrectionText('');
    setShowCorrectionModal(false);
    setBanner({ type: 'success', text: 'Correction request submitted to Hospital & Central Administrators.' });
  };

  const disabledInput = !isEditing;

  const renderControls = (allowEdit: boolean) => {
    if (!allowEdit) return null;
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
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold"
            >
              <Save className="w-3.5 h-3.5" /> Save Changes
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={startEdit}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#142C49] hover:bg-[#1E3F66] text-white text-xs font-semibold"
          >
            <Edit3 className="w-3.5 h-3.5" /> Edit
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#142C49]">Hospital Settings &amp; Personal Preferences</h2>
          <p className="text-xs text-slate-500">
            Manage your profile, hospital details, workspace theme, alert channels, security, and medicine criticality.
          </p>
        </div>
        {isDemoMode && (
          <span className="px-2.5 py-1 rounded bg-[#FEF3EB] border border-[#D97736]/30 text-[11px] font-semibold text-[#D97736]">
            Demo Mode • Preferences Saved Locally
          </span>
        )}
      </div>

      {banner && (
        <div
          className={`p-3 rounded border text-xs font-semibold flex items-center justify-between ${
            banner.type === 'success'
              ? 'bg-[#EAF4F2] border-[#087F75]/30 text-[#087F75]'
              : 'bg-[#FDECEC] border-[#D84F54]/30 text-[#D84F54]'
          }`}
        >
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)} className="underline">Dismiss</button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left Settings Nav */}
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
                  active ? 'bg-[#087F75] text-white' : 'text-slate-700 hover:bg-[#EAF4F2]/60 hover:text-[#142C49]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Area */}
        <div className="lg:col-span-9 bg-white border border-slate-200 rounded-md shadow-card p-5 space-y-5">
          {/* 1. Personal Information */}
          {activeSection === 'personal' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#142C49]">Personal Information</h3>
                  <p className="text-xs text-slate-500">Role and assigned hospital are protected by system governance.</p>
                </div>
                {renderControls(true)}
              </div>
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-[#087F75] text-white flex items-center justify-center font-bold text-lg shrink-0">
                  {(isEditing ? personalDraft.full_name : user?.full_name ?? 'U')
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div className="text-xs space-y-1">
                  <div className="font-bold text-sm text-[#142C49]">{user?.full_name}</div>
                  <div className="text-slate-500">{user ? getRoleLabel(user.role) : ''} • {hospital?.name}</div>
                  <span className="inline-block px-2 py-0.5 rounded bg-[#EAF4F2] text-[#087F75] font-semibold">
                    {user?.is_active ? 'Active Account' : 'Inactive'}
                  </span>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Full Name</label>
                  <input disabled={disabledInput} value={isEditing ? personalDraft.full_name : user?.full_name ?? ''} onChange={(e) => setPersonalDraft({ ...personalDraft, full_name: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Designation</label>
                  <input disabled={disabledInput} value={draft.personal.designation} onChange={(e) => setDraft({ ...draft, personal: { ...draft.personal, designation: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Department</label>
                  <input disabled={disabledInput} value={isEditing ? personalDraft.department : user?.department ?? ''} onChange={(e) => setPersonalDraft({ ...personalDraft, department: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Phone Number</label>
                  <input disabled={disabledInput} value={isEditing ? personalDraft.phone : user?.phone ?? ''} onChange={(e) => setPersonalDraft({ ...personalDraft, phone: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Email Address (Verified)</label>
                  <input disabled value={user?.email ?? ''} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-slate-50 text-slate-500" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Staff Identification Number</label>
                  <input disabled={disabledInput} value={draft.personal.staffId} onChange={(e) => setDraft({ ...draft, personal: { ...draft.personal, staffId: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Assigned Hospital (Protected)</label>
                  <input disabled value={hospital?.name ?? ''} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-slate-50 text-slate-500" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Assigned Role (Protected)</label>
                  <input disabled value={user ? getRoleLabel(user.role) : ''} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-slate-50 text-slate-500" />
                </div>
              </div>
            </>
          )}

          {/* 2. Hospital Information */}
          {activeSection === 'hospital' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#142C49]">Hospital Information</h3>
                  <p className="text-xs text-slate-500">
                    {canEditHospital
                      ? 'Hospital Administrators may update permitted facility contact and capacity details.'
                      : 'Read-only for pharmacy, inventory, and procurement staff.'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {!canEditHospital && (
                    <button
                      type="button"
                      onClick={() => setShowCorrectionModal(true)}
                      className="px-3 py-1.5 rounded border border-slate-300 text-xs font-semibold text-[#142C49] hover:bg-slate-50"
                    >
                      Request Correction
                    </button>
                  )}
                  {renderControls(canEditHospital)}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Official Hospital Name</label>
                  <input disabled value={hospital?.name ?? ''} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Hospital Identification Code</label>
                  <input disabled value={hospital?.code ?? ''} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-slate-50 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">License / Registration</label>
                  <input disabled value={hospital?.license_number ?? ''} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-slate-50 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Hospital Type &amp; Status</label>
                  <input disabled value={`Tertiary Multispecialty • ${(hospital?.status ?? 'active').toUpperCase()}`} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">City, State, Country</label>
                  <input disabled value={`${hospital?.city ?? ''}, ${hospital?.state ?? ''}, India`} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Hospital Administrator</label>
                  <input disabled value={hospitalAdminProfile?.full_name ?? 'Assigned Administrator'} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Official Phone</label>
                  <input disabled={disabledInput || !canEditHospital} value={isEditing ? hospitalDraft.contact_phone : hospital?.contact_phone ?? ''} onChange={(e) => setHospitalDraft({ ...hospitalDraft, contact_phone: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Official Email</label>
                  <input disabled={disabledInput || !canEditHospital} value={isEditing ? hospitalDraft.contact_email : hospital?.contact_email ?? ''} onChange={(e) => setHospitalDraft({ ...hospitalDraft, contact_email: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Total Bed Capacity</label>
                  <input type="number" disabled={disabledInput || !canEditHospital} value={isEditing ? hospitalDraft.bed_capacity : hospital?.bed_capacity ?? 0} onChange={(e) => setHospitalDraft({ ...hospitalDraft, bed_capacity: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">ICU Bed Capacity</label>
                  <input type="number" disabled={disabledInput || !canEditHospital} value={isEditing ? hospitalDraft.icu_beds : hospital?.icu_beds ?? 0} onChange={(e) => setHospitalDraft({ ...hospitalDraft, icu_beds: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
              </div>
            </>
          )}

          {/* 3. Appearance & Theme */}
          {activeSection === 'appearance' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#142C49]">Appearance &amp; Theme</h3>
                  <p className="text-xs text-slate-500">Applies immediately across the Hospital Workspace and persists across refresh.</p>
                </div>
                {renderControls(true)}
              </div>
              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Workspace Theme</label>
                  <select disabled={disabledInput} value={draft.appearance.theme} onChange={(e) => setDraft({ ...draft, appearance: { ...draft.appearance, theme: e.target.value as WorkspaceTheme } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value="light">Light Theme (MediNexus Clinical)</option>
                    <option value="dark">Dark Theme (Low-Glare Night)</option>
                    <option value="system">System Default</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Interface Density</label>
                  <select disabled={disabledInput} value={draft.appearance.density} onChange={(e) => setDraft({ ...draft, appearance: { ...draft.appearance, density: e.target.value as InterfaceDensity } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value="comfortable">Comfortable</option>
                    <option value="compact">Compact</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Sidebar Preference</label>
                  <select disabled={disabledInput} value={draft.appearance.sidebar} onChange={(e) => setDraft({ ...draft, appearance: { ...draft.appearance, sidebar: e.target.value as SidebarPreference } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value="expanded">Expanded (Labels Visible)</option>
                    <option value="collapsed">Collapsed (Icon Rail)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Date Format</label>
                  <select disabled={disabledInput} value={draft.appearance.dateFormat} onChange={(e) => setDraft({ ...draft, appearance: { ...draft.appearance, dateFormat: e.target.value as HospitalUserSettings['appearance']['dateFormat'] } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value="DD MMM YYYY">DD MMM YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Timezone</label>
                  <select disabled={disabledInput} value={draft.appearance.timezone} onChange={(e) => setDraft({ ...draft, appearance: { ...draft.appearance, timezone: e.target.value } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value="Asia/Kolkata (IST)">Asia/Kolkata (IST)</option>
                    <option value="UTC">UTC</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {/* 4. Notification Preferences */}
          {activeSection === 'notifications' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#142C49]">Notification Preferences</h3>
                  <p className="text-xs text-slate-500">Preserves existing automatic alert generation and delivery.</p>
                </div>
                {renderControls(true)}
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                {[
                  { key: 'lowStockAlerts', label: 'Low Stock Alerts' },
                  { key: 'predictedStockoutAlerts', label: 'Predicted Stockout Alerts' },
                  { key: 'criticalShortageAlerts', label: 'Critical Medicine Shortage Alerts' },
                  { key: 'expiryNotifications', label: 'Expiry Notifications' },
                  { key: 'unusualConsumptionAlerts', label: 'Unusual Consumption Alerts' },
                  { key: 'incomingTransferNotifications', label: 'Incoming Transfer Notifications' },
                  { key: 'outgoingTransferNotifications', label: 'Outgoing Transfer Notifications' },
                  { key: 'procurementNotifications', label: 'Procurement Notifications' },
                  { key: 'supplierDeliveryDelays', label: 'Supplier Delivery Delays' },
                  { key: 'generalSystemNotifications', label: 'General System Notifications' },
                ].map((item) => (
                  <label key={item.key} className="flex items-center gap-2 p-2.5 rounded border border-slate-200 bg-slate-50/70 font-medium">
                    <input
                      type="checkbox"
                      disabled={disabledInput}
                      checked={Boolean(draft.notifications[item.key as keyof typeof draft.notifications])}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          notifications: { ...draft.notifications, [item.key]: e.target.checked },
                        })
                      }
                    />
                    {item.label}
                  </label>
                ))}
              </div>
              <div className="pt-2 border-t border-slate-200 flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-2 font-semibold">
                  <input type="checkbox" disabled={disabledInput} checked={draft.notifications.inAppEnabled} onChange={(e) => setDraft({ ...draft, notifications: { ...draft.notifications, inAppEnabled: e.target.checked } })} />
                  In-App Alerts Enabled
                </label>
                <label className="flex items-center gap-2 font-semibold">
                  <input type="checkbox" disabled={disabledInput} checked={draft.notifications.emailEnabled} onChange={(e) => setDraft({ ...draft, notifications: { ...draft.notifications, emailEnabled: e.target.checked } })} />
                  Email Alerts (requires live mail provider)
                </label>
              </div>
            </>
          )}

          {/* 5. Operational Preferences */}
          {activeSection === 'operational' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#142C49]">Operational Display Preferences</h3>
                  <p className="text-xs text-slate-500">
                    Display &amp; reporting defaults only — does not override central network rules or alter the prediction engine.
                  </p>
                </div>
                {renderControls(true)}
              </div>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Preferred Stockout Warning Horizon</label>
                  <select disabled={disabledInput} value={draft.operational.preferredStockoutWarningDays} onChange={(e) => setDraft({ ...draft, operational: { ...draft.operational, preferredStockoutWarningDays: Number(e.target.value) as 3 | 7 | 15 | 30 } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value={3}>3 Days (Critical)</option>
                    <option value={7}>7 Days (High)</option>
                    <option value={15}>15 Days (Moderate)</option>
                    <option value={30}>30 Days (Planning)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Low-Stock Display Threshold (%)</label>
                  <input type="number" min={5} max={90} disabled={disabledInput} value={draft.operational.lowStockDisplayThresholdPct} onChange={(e) => setDraft({ ...draft, operational: { ...draft.operational, lowStockDisplayThresholdPct: Number(e.target.value) } })} className="w-full px-3 py-1.5 border border-slate-300 rounded disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Preferred Expiry Warning Period</label>
                  <select disabled={disabledInput} value={draft.operational.preferredExpiryWarningDays} onChange={(e) => setDraft({ ...draft, operational: { ...draft.operational, preferredExpiryWarningDays: Number(e.target.value) as 7 | 30 | 60 | 90 } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value={7}>7 Days</option>
                    <option value={30}>30 Days</option>
                    <option value={60}>60 Days</option>
                    <option value={90}>90 Days</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Consumption Reporting Period</label>
                  <select disabled={disabledInput} value={draft.operational.consumptionReportingPeriod} onChange={(e) => setDraft({ ...draft, operational: { ...draft.operational, consumptionReportingPeriod: e.target.value as '7d' | '14d' | '30d' | '90d' } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value="7d">Last 7 Days</option>
                    <option value="14d">Last 14 Days</option>
                    <option value="30d">Last 30 Days</option>
                    <option value="90d">Last 90 Days</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Inventory Reporting Preference</label>
                  <select disabled={disabledInput} value={draft.operational.inventoryReportingFormat} onChange={(e) => setDraft({ ...draft, operational: { ...draft.operational, inventoryReportingFormat: e.target.value as 'Batch-Wise' | 'Medicine-Summary' } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value="Batch-Wise">Batch-Wise FEFO</option>
                    <option value="Medicine-Summary">Medicine-Level Summary</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Default Dashboard Date Range</label>
                  <select disabled={disabledInput} value={draft.operational.defaultDashboardDateRange} onChange={(e) => setDraft({ ...draft, operational: { ...draft.operational, defaultDashboardDateRange: e.target.value as '7d' | '30d' | '90d' } })} className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-50">
                    <option value="7d">7 Days</option>
                    <option value="30d">30 Days</option>
                    <option value="90d">90 Days</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {/* 6. Security & Account */}
          {activeSection === 'security' && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#142C49]">Security &amp; Account</h3>
                  <p className="text-xs text-slate-500">Session status, security alerts, and authentication-backed password update.</p>
                </div>
                {renderControls(true)}
              </div>
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Account Email</div>
                  <div className="font-mono font-bold text-[#142C49] mt-0.5 truncate">{user?.email}</div>
                </div>
                <div className="p-3 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Session Timestamp</div>
                  <div className="font-mono font-semibold text-[#142C49] mt-0.5">{formatDateTime(settings.security.lastLoginAt)}</div>
                </div>
                <div className="p-3 rounded bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Account Status</div>
                  <div className="font-bold text-[#087F75] mt-0.5">{user?.is_active ? 'Active & Verified' : 'Suspended'}</div>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input type="checkbox" disabled={disabledInput} checked={draft.security.securityAlertsEnabled} onChange={(e) => setDraft({ ...draft, security: { ...draft.security, securityAlertsEnabled: e.target.checked } })} />
                Receive security &amp; sign-in anomaly alerts
              </label>

              <form onSubmit={handlePasswordSubmit} className="pt-3 border-t border-slate-200 space-y-3 max-w-md text-xs">
                <div className="font-bold text-[#142C49]">Change Password</div>
                {isDemoMode && (
                  <div className="p-2.5 rounded bg-[#FEF3EB] border border-[#D97736]/30 text-[#D97736]">
                    Demo Mode active: Password changes require a live Supabase Authentication session and are not simulated.
                  </div>
                )}
                {passwordMsg && (
                  <div className={`p-2.5 rounded border ${passwordMsg.type === 'success' ? 'bg-[#EAF4F2] text-[#087F75] border-[#087F75]/30' : 'bg-[#FDECEC] text-[#D84F54] border-[#D84F54]/30'}`}>
                    {passwordMsg.text}
                  </div>
                )}
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">New Password</label>
                  <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3 py-1.5 border border-slate-300 rounded" placeholder="Min 8 characters" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Confirm New Password</label>
                  <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
                </div>
                <button type="submit" className="px-3.5 py-1.5 rounded bg-[#142C49] text-white font-semibold">
                  Update Password
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Unsaved Changes Warning Modal */}
      {unsavedModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-md w-full p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#142C49]">
              <AlertTriangle className="w-4 h-4 text-[#D97736]" /> Unsaved Changes
            </div>
            <p className="text-xs text-slate-600">
              You have unsaved edits in the current section. Discard changes and switch sections?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setUnsavedModal(null)} className="px-3 py-1.5 rounded border border-slate-300 text-xs font-semibold">
                Stay Here
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft(settings);
                  setIsEditing(false);
                  setActiveSection(unsavedModal);
                  setUnsavedModal(null);
                }}
                className="px-3 py-1.5 rounded bg-[#D84F54] text-white text-xs font-semibold"
              >
                Discard &amp; Switch
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Correction Request Modal for Non-Admin Staff */}
      {showCorrectionModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCorrectionSubmit} className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-[#142C49]">Request Hospital Information Correction</h3>
            <textarea
              required
              rows={3}
              value={correctionText}
              onChange={(e) => setCorrectionText(e.target.value)}
              placeholder="Describe the field and verified correction needed..."
              className="w-full px-3 py-2 border border-slate-300 rounded"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCorrectionModal(false)} className="px-3 py-1.5 rounded border border-slate-300 font-semibold">
                Cancel
              </button>
              <button type="submit" className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#087F75] text-white font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" /> Submit Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
