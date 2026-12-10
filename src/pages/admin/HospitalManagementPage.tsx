import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  Eye,
  LayoutGrid,
  List,
  MessageSquareWarning,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { Hospital, HospitalStatus } from '@/types';
import { formatDateTime } from '@/utils/formatters';

function getStatusBadgeClasses(status: HospitalStatus): string {
  switch (status) {
    case 'active':
    case 'approved':
      return 'bg-[#EAF4F2] text-[#087F75] border-[#087F75]/30';
    case 'pending':
    case 'under_review':
    case 'info_required':
      return 'bg-[#FEF3EB] text-[#D97736] border-[#D97736]/30';
    case 'suspended':
    case 'rejected':
    default:
      return 'bg-[#FDECEC] text-[#D84F54] border-[#D84F54]/30';
  }
}

export const HospitalManagementPage: React.FC = () => {
  const { user } = useAuth();
  const {
    hospitals,
    batches,
    predictions,
    expiryRisks,
    transfers,
    profiles,
    setHospitalStatus,
    retryFacilityAdminInvite,
    registerHospitalRequest,
    assignFacilityAdmin,
  } = useData();

  const [tab, setTab] = useState<'directory' | 'approvals' | 'register'>('directory');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'hospital' | 'clinic'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [pharmacyFilter, setPharmacyFilter] = useState<'all' | 'yes' | 'no'>('all');
  const [participationFilter, setParticipationFilter] = useState<'all' | 'participating' | 'profile_only'>('all');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [inviteNotice, setInviteNotice] = useState<{ tone: 'success' | 'warning'; text: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittingStatus, setSubmittingStatus] = useState(false);
  const [retryingInviteId, setRetryingInviteId] = useState<string | null>(null);

  // Facility Profile & Admin Assignment Modal
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');

  // Confirmation Dialog for Approval / Rejection / Additional Info / Suspension / Reactivation
  const [confirmAction, setConfirmAction] = useState<{
    facility: Hospital;
    nextStatus: HospitalStatus;
    label: string;
  } | null>(null);
  const [remarks, setRemarks] = useState('');

  // Admin Register Facility Form
  const [newFac, setNewFac] = useState({
    facility_type: 'clinic' as 'hospital' | 'clinic',
    name: '',
    code: '',
    license_number: '',
    address: '',
    city: '',
    state: '',
    country: 'India',
    region: 'West',
    contact_email: '',
    contact_phone: '',
    admin_name: '',
    admin_email: '',
    admin_phone: '',
    bed_capacity: 200,
    icu_beds: 25,
    hospital_type: 'Multispeciality Hospital',
    clinic_category: 'Primary & Urgent Care Clinic',
    consultation_facilities: 'Outpatient Consultation Rooms',
    available_services: 'Outpatient Consultation, Dispensary',
    has_pharmacy: true,
    notes: '',
  });

  const actor = {
    id: user?.id ?? 'usr-admin-1',
    name: user?.full_name ?? 'Central Admin',
    role: user?.role ?? 'central_admin',
    hospitalId: null,
  };

  // Strict separated Hospital vs Clinic metrics (never double-counted)
  const metrics = useMemo(() => {
    const hospList = hospitals.filter((h) => (h.facility_type ?? 'hospital') === 'hospital');
    const clinicList = hospitals.filter((h) => h.facility_type === 'clinic');
    return {
      totalParticipating: hospitals.filter((h) => h.status === 'active' || h.status === 'approved').length,
      activeHospitals: hospList.filter((h) => h.status === 'active' || h.status === 'approved').length,
      activeClinics: clinicList.filter((h) => h.status === 'active' || h.status === 'approved').length,
      pendingHospitals: hospList.filter((h) => ['pending', 'under_review', 'info_required'].includes(h.status)).length,
      pendingClinics: clinicList.filter((h) => ['pending', 'under_review', 'info_required'].includes(h.status)).length,
      suspended: hospitals.filter((h) => h.status === 'suspended').length,
      rejected: hospitals.filter((h) => h.status === 'rejected').length,
    };
  }, [hospitals]);

  const cities = useMemo(() => Array.from(new Set(hospitals.map((h) => h.city))).sort(), [hospitals]);
  const states = useMemo(() => Array.from(new Set(hospitals.map((h) => h.state))).sort(), [hospitals]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hospitals.filter((h) => {
      const ft = h.facility_type ?? 'hospital';
      if (typeFilter !== 'all' && ft !== typeFilter) return false;
      if (statusFilter !== 'all' && h.status !== statusFilter) return false;
      if (cityFilter !== 'all' && h.city !== cityFilter) return false;
      if (stateFilter !== 'all' && h.state !== stateFilter) return false;
      const hasPharm = h.has_pharmacy !== false;
      if (pharmacyFilter === 'yes' && !hasPharm) return false;
      if (pharmacyFilter === 'no' && hasPharm) return false;
      const participating = h.shared_inventory_enabled !== false && hasPharm;
      if (participationFilter === 'participating' && !participating) return false;
      if (participationFilter === 'profile_only' && participating) return false;
      if (!q) return true;
      return (
        h.name.toLowerCase().includes(q) ||
        h.code.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        h.license_number.toLowerCase().includes(q) ||
        (h.clinic_category ?? '').toLowerCase().includes(q) ||
        (h.hospital_type ?? '').toLowerCase().includes(q)
      );
    });
  }, [hospitals, search, typeFilter, statusFilter, cityFilter, stateFilter, pharmacyFilter, participationFilter]);

  const approvalQueue = useMemo(
    () =>
      hospitals.filter((h) =>
        ['pending', 'under_review', 'info_required', 'suspended', 'rejected'].includes(h.status)
      ),
    [hospitals]
  );

  const selectedFacility = hospitals.find((h) => h.id === selectedFacilityId) ?? null;

  const handleConfirmStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmAction) return;
    if (!remarks.trim()) {
      setErrorMsg('Please provide remarks or a reason for audit logging.');
      return;
    }
    setErrorMsg(null);
    setFeedback(null);
    setInviteNotice(null);
    setSubmittingStatus(true);
    try {
      const res = await setHospitalStatus(confirmAction.facility.id, confirmAction.nextStatus, remarks.trim(), actor);
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Failed to update facility status.');
        return;
      }
      const nextStatusLabel = (res.status ?? confirmAction.nextStatus).toUpperCase();
      const appStatusSuffix = res.applicationStatus ? ` (Application: ${res.applicationStatus.toUpperCase()})` : '';
      setFeedback(
        `${confirmAction.facility.name} updated from ${confirmAction.facility.status.toUpperCase()} to ${nextStatusLabel}${appStatusSuffix}.`
      );
      if (res.invitationStatus && res.invitationStatus !== 'not_applicable') {
        setInviteNotice({
          tone: res.invitationStatus === 'failed' ? 'warning' : 'success',
          text:
            res.invitationStatus === 'failed'
              ? `Invitation Status: FAILED — ${res.invitationMessage || 'First-admin email invitation could not be sent.'} (Facility approval remains active.)`
              : `Invitation Status: ${res.invitationStatus.toUpperCase()} — ${res.invitationMessage || 'Administrator invitation processed.'}`,
        });
      }
      setConfirmAction(null);
      setRemarks('');
    } finally {
      setSubmittingStatus(false);
    }
  };

  const handleRetryInvite = async (h: Hospital) => {
    setErrorMsg(null);
    setInviteNotice(null);
    setRetryingInviteId(h.id);
    try {
      const res = await retryFacilityAdminInvite(h.id);
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Failed to retry administrator invitation.');
        return;
      }
      setInviteNotice({
        tone: res.invitationStatus === 'failed' ? 'warning' : 'success',
        text:
          res.invitationStatus === 'failed'
            ? `Invitation Status (${h.code}): FAILED — ${res.invitationMessage || 'SMTP/email delivery failed.'}`
            : `Invitation Status (${h.code}): ${(res.invitationStatus ?? 'sent').toUpperCase()} — ${res.invitationMessage || 'Administrator invited.'}`,
      });
    } finally {
      setRetryingInviteId(null);
    }
  };

  const renderInvitationBadge = (h: Hospital) => {
    const inv = h.invitation_status;
    if (!inv) return <span className="text-[11px] text-slate-400">—</span>;
    const classes =
      inv === 'sent' || inv === 'already_registered'
        ? 'bg-[#EAF4F2] text-[#087F75] border-[#087F75]/30'
        : inv === 'failed'
          ? 'bg-[#FEF3EB] text-[#D97736] border-[#D97736]/30'
          : inv === 'not_applicable'
            ? 'bg-slate-100 text-slate-500 border-slate-300'
            : 'bg-slate-50 text-slate-600 border-slate-200';
    const label =
      inv === 'sent'
        ? 'INVITE SENT'
        : inv === 'already_registered'
          ? 'ADMIN LINKED'
          : inv === 'failed'
            ? 'INVITE FAILED'
            : inv === 'not_applicable'
              ? 'N/A'
              : 'PENDING INVITE';
    return (
      <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold uppercase whitespace-nowrap ${classes}`}>
        {label}
      </span>
    );
  };

  const handleAdminRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = registerHospitalRequest({
      facility_type: newFac.facility_type,
      name: newFac.name,
      code: newFac.code,
      license_number: newFac.license_number,
      address: newFac.address,
      city: newFac.city,
      state: newFac.state,
      country: newFac.country,
      region: newFac.region,
      contact_email: newFac.contact_email,
      contact_phone: newFac.contact_phone,
      admin_name: newFac.admin_name,
      admin_email: newFac.admin_email,
      admin_phone: newFac.admin_phone,
      bed_capacity: newFac.facility_type === 'hospital' ? newFac.bed_capacity : 0,
      icu_beds: newFac.facility_type === 'hospital' ? newFac.icu_beds : 0,
      hospital_type: newFac.facility_type === 'hospital' ? newFac.hospital_type : undefined,
      clinic_category: newFac.facility_type === 'clinic' ? newFac.clinic_category : undefined,
      consultation_facilities: newFac.facility_type === 'clinic' ? newFac.consultation_facilities : undefined,
      available_services: newFac.available_services.split(',').map((s) => s.trim()).filter(Boolean),
      has_pharmacy: newFac.has_pharmacy,
      notes: newFac.notes,
    });
    if (!res.ok || !res.hospital) {
      setErrorMsg(res.error ?? 'Failed to register facility.');
      return;
    }
    setFeedback(
      `Registered ${res.hospital.facility_type} "${res.hospital.name}" (${res.hospital.code}) as Pending Verification.`
    );
    setTab('approvals');
  };

  const openProfile = (h: Hospital) => {
    setSelectedFacilityId(h.id);
    setAdminName(h.admin_name ?? '');
    setAdminEmail(h.admin_email ?? '');
    setAdminPhone(h.admin_phone ?? '');
    setErrorMsg(null);
  };

  const handleAssignAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFacility) return;
    setErrorMsg(null);
    const res = assignFacilityAdmin(
      selectedFacility.id,
      { adminName, adminEmail, adminPhone, active: true },
      actor
    );
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Unable to assign administrator.');
      return;
    }
    setFeedback(`Assigned facility-scoped administrator ${adminName} (${adminEmail}) to ${selectedFacility.name}.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#142C49]">Hospital &amp; Clinic Network Management</h2>
          <p className="text-xs text-slate-500">
            Central facility directory, onboarding approvals, pharmacy eligibility, and facility-scoped administrator governance
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(['directory', 'approvals', 'register'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded text-xs font-semibold border transition-colors ${
                tab === t
                  ? 'bg-[#142C49] text-white border-[#142C49]'
                  : 'bg-white text-[#142C49] border-slate-300 hover:border-[#087F75]'
              }`}
            >
              {t === 'directory'
                ? 'Facility Directory'
                : t === 'approvals'
                ? `Approval Centre (${approvalQueue.length})`
                : '+ Register Facility'}
            </button>
          ))}
        </div>
      </div>

      {/* Separated Hospital & Clinic Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Active Facilities', value: metrics.totalParticipating, tone: 'text-[#142C49]' },
          { label: 'Active Hospitals', value: metrics.activeHospitals, tone: 'text-[#087F75]' },
          { label: 'Active Clinics', value: metrics.activeClinics, tone: 'text-[#087F75]' },
          { label: 'Pending Hospitals', value: metrics.pendingHospitals, tone: 'text-[#D97736]' },
          { label: 'Pending Clinics', value: metrics.pendingClinics, tone: 'text-[#D97736]' },
          { label: 'Suspended', value: metrics.suspended, tone: 'text-[#D84F54]' },
          { label: 'Rejected', value: metrics.rejected, tone: 'text-slate-600' },
        ].map((card) => (
          <div key={card.label} className="bg-white border border-slate-200 rounded-md p-3 shadow-card">
            <div className="text-[11px] text-slate-500 font-medium">{card.label}</div>
            <div className={`text-xl font-bold font-mono mt-0.5 ${card.tone}`}>{card.value}</div>
          </div>
        ))}
      </div>

      {feedback && (
        <div className="p-3 rounded bg-[#EAF4F2] border border-[#087F75]/30 text-xs font-semibold text-[#087F75]">
          {feedback}
        </div>
      )}
      {inviteNotice && (
        <div
          className={`p-3 rounded border text-xs font-semibold ${
            inviteNotice.tone === 'warning'
              ? 'bg-[#FEF3EB] border-[#D97736]/30 text-[#D97736]'
              : 'bg-[#EAF4F2] border-[#087F75]/30 text-[#087F75]'
          }`}
        >
          {inviteNotice.text}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded bg-red-50 border border-red-200 text-xs font-semibold text-[#D84F54]">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: FACILITY DIRECTORY */}
      {tab === 'directory' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="bg-white border border-slate-200 rounded-md p-4 shadow-card grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5 items-center text-xs">
            <div className="col-span-2 relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, code, city, license..."
                className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)} className="px-2.5 py-1.5 border border-slate-300 rounded bg-white">
              <option value="all">All Types</option>
              <option value="hospital">Hospitals</option>
              <option value="clinic">Clinics</option>
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-2.5 py-1.5 border border-slate-300 rounded bg-white">
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="under_review">Under Review</option>
              <option value="info_required">Info Required</option>
              <option value="suspended">Suspended</option>
              <option value="rejected">Rejected</option>
            </select>
            <select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className="px-2.5 py-1.5 border border-slate-300 rounded bg-white">
              <option value="all">All Cities</option>
              {cities.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} className="px-2.5 py-1.5 border border-slate-300 rounded bg-white">
              <option value="all">All States</option>
              {states.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <div className="flex items-center justify-between gap-2">
              <select value={pharmacyFilter} onChange={(e) => setPharmacyFilter(e.target.value as typeof pharmacyFilter)} className="flex-1 px-2 py-1.5 border border-slate-300 rounded bg-white">
                <option value="all">Pharmacy: All</option>
                <option value="yes">Has Pharmacy</option>
                <option value="no">No Pharmacy</option>
              </select>
              <div className="inline-flex border border-slate-300 rounded overflow-hidden">
                <button type="button" onClick={() => setViewMode('table')} className={`p-1.5 ${viewMode === 'table' ? 'bg-[#142C49] text-white' : 'bg-white text-slate-600'}`} title="Table view">
                  <List className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => setViewMode('cards')} className={`p-1.5 ${viewMode === 'cards' ? 'bg-[#142C49] text-white' : 'bg-white text-slate-600'}`} title="Card view">
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="col-span-2 md:col-span-4 lg:col-span-7 flex flex-wrap items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
              <span>Showing {filtered.length} of {hospitals.length} facilities</span>
              <div className="flex items-center gap-2">
                <span>Participation:</span>
                <select value={participationFilter} onChange={(e) => setParticipationFilter(e.target.value as typeof participationFilter)} className="px-2 py-0.5 border border-slate-300 rounded bg-white">
                  <option value="all">All</option>
                  <option value="participating">Shared Inventory Enabled</option>
                  <option value="profile_only">Profile Only (No Inventory)</option>
                </select>
              </div>
            </div>
          </div>

          {viewMode === 'table' ? (
            <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                    <th className="py-3 px-4">Facility &amp; Type</th>
                    <th className="py-3 px-3">Location</th>
                    <th className="py-3 px-3">License</th>
                    <th className="py-3 px-3">Pharmacy &amp; Capacity</th>
                    <th className="py-3 px-3">Last Sync</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Invitation</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.map((h) => {
                    const isClinic = h.facility_type === 'clinic';
                    const hasPharm = h.has_pharmacy !== false;
                    return (
                      <tr key={h.id}>
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#142C49] flex items-center gap-1.5">
                            {isClinic ? (
                              <Stethoscope className="w-3.5 h-3.5 text-[#087F75]" />
                            ) : (
                              <Building2 className="w-3.5 h-3.5 text-[#142C49]" />
                            )}
                            <span>{h.name}</span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold uppercase text-slate-600">
                              {isClinic ? 'Clinic' : 'Hospital'}
                            </span>
                            {h.is_demo_record && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-700">
                                DEMO
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {h.code} • {h.contact_email}
                          </div>
                        </td>
                        <td className="py-3 px-3">{h.city}, {h.state}</td>
                        <td className="py-3 px-3 font-mono">{h.license_number}</td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-[#142C49]">
                            {hasPharm ? 'Authorized Pharmacy' : 'No Pharmacy (Profile Only)'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {isClinic
                              ? h.clinic_category ?? 'Outpatient Clinic'
                              : `${h.bed_capacity} beds / ${h.icu_beds} ICU`}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-500">{formatDateTime(h.last_sync_at)}</td>
                        <td className="py-3 px-3">
                          <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold uppercase ${getStatusBadgeClasses(h.status)}`}>
                            {h.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            {renderInvitationBadge(h)}
                            {h.status === 'active' && h.invitation_status === 'failed' && (
                              <button
                                type="button"
                                disabled={retryingInviteId === h.id}
                                onClick={() => void handleRetryInvite(h)}
                                className="px-2 py-0.5 rounded border border-[#D97736] text-[#D97736] hover:bg-[#FEF3EB] text-[10px] font-semibold disabled:opacity-50"
                              >
                                {retryingInviteId === h.id ? 'Retrying...' : 'Retry Invite'}
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => openProfile(h)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 hover:border-[#087F75] text-[#142C49] font-semibold"
                          >
                            <Eye className="w-3.5 h-3.5" /> Profile
                          </button>
                          {['pending', 'under_review', 'info_required'].includes(h.status) && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmAction({ facility: h, nextStatus: 'active', label: 'Approve & Activate Facility' });
                                  setRemarks('License, credentials, and network compliance verified by Central Admin.');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#087F75] text-white font-semibold"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmAction({ facility: h, nextStatus: 'rejected', label: 'Reject Application' });
                                  setRemarks('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#D84F54] text-[#D84F54] font-semibold"
                              >
                                <XCircle className="w-3.5 h-3.5" /> Reject
                              </button>
                            </>
                          )}
                          {h.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmAction({ facility: h, nextStatus: 'suspended', label: 'Suspend Facility' });
                                setRemarks('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#D84F54] text-[#D84F54] font-semibold"
                            >
                              <PauseCircle className="w-3.5 h-3.5" /> Suspend
                            </button>
                          )}
                          {h.status === 'suspended' && (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmAction({ facility: h, nextStatus: 'active', label: 'Reactivate Facility' });
                                setRemarks('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#142C49] text-white font-semibold"
                            >
                              <PlayCircle className="w-3.5 h-3.5" /> Reactivate
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((h) => {
                const isClinic = h.facility_type === 'clinic';
                return (
                  <div key={h.id} className="bg-white border border-slate-200 rounded-md p-4 shadow-card flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-[#087F75]">
                            {isClinic ? 'Clinic' : 'Hospital'} {h.is_demo_record ? '• DEMO' : ''}
                          </span>
                          <h3 className="text-sm font-bold text-[#142C49]">{h.name}</h3>
                          <div className="text-[11px] font-mono text-slate-500">{h.code} • {h.license_number}</div>
                        </div>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold uppercase ${getStatusBadgeClasses(h.status)}`}>
                          {h.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        {h.city}, {h.state} • {h.has_pharmacy !== false ? 'Pharmacy Enabled' : 'No Pharmacy'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openProfile(h)}
                      className="w-full py-1.5 rounded border border-slate-300 hover:border-[#087F75] text-xs font-semibold text-[#142C49]"
                    >
                      Open Facility Profile
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FACILITY APPROVAL CENTRE */}
      {tab === 'approvals' && (
        <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2 text-sm font-bold text-[#142C49]">
            <ClipboardList className="w-4 h-4 text-[#087F75]" />
            Facility Approval &amp; Governance Queue
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <th className="py-3 px-4">Application &amp; Facility</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Registration &amp; Admin</th>
                <th className="py-3 px-3">Submitted</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Verification Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {approvalQueue.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    All facilities are active. No pending, suspended, or rejected applications in queue.
                  </td>
                </tr>
              ) : (
                approvalQueue.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 px-4">
                      <div className="font-bold text-[#142C49]">{h.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {h.application_id ?? h.code} • {h.city}, {h.state}
                      </div>
                    </td>
                    <td className="py-3 px-3 uppercase font-semibold">{h.facility_type === 'clinic' ? 'CLINIC' : 'HOSPITAL'}</td>
                    <td className="py-3 px-3">
                      <div className="font-mono text-[11px]">{h.license_number}</div>
                      <div className="text-[11px] text-slate-500">{h.admin_name ?? h.contact_email}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-500">{h.participating_since}</td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold uppercase ${getStatusBadgeClasses(h.status)}`}>
                        {h.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openProfile(h)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 text-[#142C49] font-semibold"
                      >
                        <Eye className="w-3 h-3" /> View
                      </button>
                      {['pending', 'under_review', 'info_required'].includes(h.status) && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmAction({ facility: h, nextStatus: 'active', label: 'Approve & Activate Facility' });
                              setRemarks('License, credentials, and network compliance verified by Central Admin.');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#087F75] text-white font-semibold"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmAction({ facility: h, nextStatus: 'info_required', label: 'Request Additional Information' });
                              setRemarks('');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-400 text-amber-700 font-semibold"
                          >
                            <MessageSquareWarning className="w-3 h-3" /> Request Info
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmAction({ facility: h, nextStatus: 'rejected', label: 'Reject Application' });
                              setRemarks('');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D84F54] text-[#D84F54] font-semibold"
                          >
                            <XCircle className="w-3 h-3" /> Reject
                          </button>
                        </>
                      )}
                      {h.status === 'suspended' && (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmAction({ facility: h, nextStatus: 'active', label: 'Reactivate Facility' });
                            setRemarks('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#142C49] text-white font-semibold"
                        >
                          <PlayCircle className="w-3 h-3" /> Reactivate
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: REGISTER FACILITY (CENTRAL ADMIN) */}
      {tab === 'register' && (
        <form onSubmit={handleAdminRegisterSubmit} className="bg-white border border-slate-200 rounded-md p-5 shadow-card space-y-4 text-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-[#142C49]">
            <Plus className="w-4 h-4 text-[#087F75]" />
            Register Participating Hospital or Clinic
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Facility Type</label>
              <select
                value={newFac.facility_type}
                onChange={(e) => setNewFac({ ...newFac, facility_type: e.target.value as 'hospital' | 'clinic' })}
                className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white"
              >
                <option value="hospital">Hospital</option>
                <option value="clinic">Clinic</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Official Facility Name *</label>
              <input required value={newFac.name} onChange={(e) => setNewFac({ ...newFac, name: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Facility Code *</label>
              <input required value={newFac.code} onChange={(e) => setNewFac({ ...newFac, code: e.target.value.toUpperCase() })} className="w-full px-3 py-1.5 border border-slate-300 rounded font-mono" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">License / Registration No. *</label>
              <input required value={newFac.license_number} onChange={(e) => setNewFac({ ...newFac, license_number: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Official Email *</label>
              <input type="email" required value={newFac.contact_email} onChange={(e) => setNewFac({ ...newFac, contact_email: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Contact Number *</label>
              <input required value={newFac.contact_phone} onChange={(e) => setNewFac({ ...newFac, contact_phone: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Address</label>
              <input value={newFac.address} onChange={(e) => setNewFac({ ...newFac, address: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">City *</label>
              <input required value={newFac.city} onChange={(e) => setNewFac({ ...newFac, city: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">State *</label>
              <input required value={newFac.state} onChange={(e) => setNewFac({ ...newFac, state: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Facility Admin Name</label>
              <input value={newFac.admin_name} onChange={(e) => setNewFac({ ...newFac, admin_name: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Facility Admin Email</label>
              <input type="email" value={newFac.admin_email} onChange={(e) => setNewFac({ ...newFac, admin_email: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
            </div>

            {newFac.facility_type === 'hospital' ? (
              <>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Total Bed Capacity *</label>
                  <input type="number" min={1} required value={newFac.bed_capacity} onChange={(e) => setNewFac({ ...newFac, bed_capacity: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">ICU Beds *</label>
                  <input type="number" min={0} required value={newFac.icu_beds} onChange={(e) => setNewFac({ ...newFac, icu_beds: Number(e.target.value) })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Hospital Type</label>
                  <input value={newFac.hospital_type} onChange={(e) => setNewFac({ ...newFac, hospital_type: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Clinic Category / Speciality *</label>
                  <input required value={newFac.clinic_category} onChange={(e) => setNewFac({ ...newFac, clinic_category: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Consultation Facilities</label>
                  <input value={newFac.consultation_facilities} onChange={(e) => setNewFac({ ...newFac, consultation_facilities: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Available Services</label>
                  <input value={newFac.available_services} onChange={(e) => setNewFac({ ...newFac, available_services: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded" />
                </div>
              </>
            )}
          </div>

          <label className="inline-flex items-center gap-2 font-medium text-slate-700">
            <input type="checkbox" checked={newFac.has_pharmacy} onChange={(e) => setNewFac({ ...newFac, has_pharmacy: e.target.checked })} />
            Facility has an authorized on-site pharmacy / dispensary (eligible for shared inventory &amp; transfers)
          </label>

          <div className="flex justify-end">
            <button type="submit" className="px-4 py-2 rounded bg-[#087F75] text-white font-semibold">
              Submit Facility Registration
            </button>
          </div>
        </form>
      )}

      {/* CONFIRMATION DIALOG */}
      {confirmAction && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleConfirmStatusChange} className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-[#142C49]">Confirm: {confirmAction.label}</h3>
            <p className="text-slate-600">
              Facility: <strong>{confirmAction.facility.name}</strong> ({confirmAction.facility.code})
              <br />
              Transition: <span className="font-mono uppercase">{confirmAction.facility.status}</span> →{' '}
              <span className="font-mono uppercase font-bold">{confirmAction.nextStatus}</span>
            </p>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Audit Remarks / Reason *</label>
              <textarea
                required
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Enter verification notes, suspension cause, or missing document details..."
                className="w-full px-3 py-2 border border-slate-300 rounded"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={submittingStatus}
                onClick={() => setConfirmAction(null)}
                className="px-3 py-1.5 rounded border border-slate-300 text-slate-700 font-semibold disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingStatus}
                className="px-3 py-1.5 rounded bg-[#142C49] text-white font-semibold disabled:opacity-60"
              >
                {submittingStatus ? 'Processing...' : <>Confirm &amp; Log Audit</>}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FACILITY PROFILE MODAL */}
      {selectedFacility && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-3xl w-full p-5 max-h-[90vh] overflow-y-auto space-y-4 text-xs">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase text-[#087F75]">
                  {selectedFacility.facility_type === 'clinic' ? 'Clinic Profile' : 'Hospital Profile'} • {selectedFacility.code}
                </div>
                <h3 className="text-lg font-bold text-[#142C49]">{selectedFacility.name}</h3>
              </div>
              <button type="button" onClick={() => setSelectedFacilityId(null)} className="px-2.5 py-1 rounded border border-slate-300 text-slate-600 font-semibold">
                Close
              </button>
            </div>

            {/* General & Operational Information */}
            <div className="grid md:grid-cols-2 gap-4">
              <div className="p-3.5 rounded bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-bold text-[#142C49]">General Information</div>
                <div><strong>Facility ID:</strong> <span className="font-mono">{selectedFacility.id}</span></div>
                <div><strong>Type:</strong> <span className="uppercase font-semibold">{selectedFacility.facility_type === 'clinic' ? 'CLINIC' : 'HOSPITAL'}</span></div>
                <div><strong>Approval Status:</strong> <span className="uppercase">{selectedFacility.status}</span>{selectedFacility.application_status ? ` (Application: ${selectedFacility.application_status.toUpperCase()})` : ''}</div>
                <div className="flex items-center gap-1.5"><strong>Invitation Status:</strong> {renderInvitationBadge(selectedFacility)}</div>
                <div><strong>License:</strong> <span className="font-mono">{selectedFacility.license_number}</span></div>
                <div><strong>Address:</strong> {selectedFacility.address ? `${selectedFacility.address}, ` : ''}{selectedFacility.city}, {selectedFacility.state}, {selectedFacility.country ?? 'India'}</div>
                <div><strong>Contact:</strong> {selectedFacility.contact_email} • {selectedFacility.contact_phone}</div>
                <div><strong>Administrator:</strong> {selectedFacility.admin_name ?? 'Unassigned'} ({selectedFacility.admin_email ?? 'N/A'})</div>
              </div>

              <div className="p-3.5 rounded bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-bold text-[#142C49]">Operational &amp; Network Participation</div>
                <div><strong>Status:</strong> <span className="uppercase font-semibold">{selectedFacility.status.replace(/_/g, ' ')}</span></div>
                {selectedFacility.facility_type === 'clinic' ? (
                  <>
                    <div><strong>Category:</strong> {selectedFacility.clinic_category ?? 'General Clinic'}</div>
                    <div><strong>Consultation:</strong> {selectedFacility.consultation_facilities ?? 'Outpatient'}</div>
                  </>
                ) : (
                  <div><strong>Capacity:</strong> {selectedFacility.bed_capacity} beds / {selectedFacility.icu_beds} ICU beds</div>
                )}
                <div><strong>Pharmacy Availability:</strong> {selectedFacility.has_pharmacy !== false ? 'Authorized Pharmacy' : 'No Pharmacy (Profile Only)'}</div>
                <div><strong>Shared Inventory &amp; Transfers:</strong> {selectedFacility.has_pharmacy !== false && selectedFacility.transfer_participation_enabled !== false ? 'Enabled' : 'Disabled'}</div>
                <div><strong>Participating Since:</strong> {selectedFacility.participating_since}</div>
                <div><strong>Last Network Sync:</strong> {formatDateTime(selectedFacility.last_sync_at)}</div>
              </div>
            </div>

            {/* Facility Inventory & Risk Summary */}
            {(() => {
              const hasPharm = selectedFacility.has_pharmacy !== false;
              const facBatches = batches.filter((b) => b.hospital_id === selectedFacility.id);
              const facMeds = new Set(facBatches.map((b) => b.medicine_id)).size;
              const facCrit = predictions.filter((p) => p.hospital_id === selectedFacility.id && p.risk_level === 'critical').length;
              const facExp = expiryRisks.filter((e) => e.hospital_id === selectedFacility.id && e.bucket !== 'safe').length;
              const facTransfers = transfers.filter(
                (t) =>
                  (t.requesting_hospital_id === selectedFacility.id || t.source_hospital_id === selectedFacility.id) &&
                  !['received', 'cancelled', 'source_rejected', 'admin_rejected'].includes(t.status)
              ).length;

              return (
                <div className="p-3.5 rounded border border-slate-200 space-y-2">
                  <div className="font-bold text-[#142C49] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#087F75]" />
                    Facility Supply Overview
                  </div>
                  {!hasPharm ? (
                    <p className="text-slate-600">
                      This clinic does not operate an authorized on-site pharmacy. No medicine inventory or transfer records are maintained, and it is excluded from donor network searches.
                    </p>
                  ) : (
                    <div className="grid grid-cols-5 gap-2 text-center">
                      <div className="p-2 rounded bg-slate-50"><div className="text-[10px] text-slate-500">Medicines</div><div className="font-bold font-mono">{facMeds}</div></div>
                      <div className="p-2 rounded bg-slate-50"><div className="text-[10px] text-slate-500">Batches</div><div className="font-bold font-mono">{facBatches.length}</div></div>
                      <div className="p-2 rounded bg-slate-50"><div className="text-[10px] text-slate-500">Critical</div><div className="font-bold font-mono text-[#D84F54]">{facCrit}</div></div>
                      <div className="p-2 rounded bg-slate-50"><div className="text-[10px] text-slate-500">Near-Expiry</div><div className="font-bold font-mono text-[#D97736]">{facExp}</div></div>
                      <div className="p-2 rounded bg-slate-50"><div className="text-[10px] text-slate-500">Pending Transfers</div><div className="font-bold font-mono">{facTransfers}</div></div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Facility Administrator Assignment & Membership */}
            <form onSubmit={handleAssignAdmin} className="p-3.5 rounded border border-slate-200 space-y-3">
              <div className="font-bold text-[#142C49] flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-[#087F75]" />
                Facility-Scoped Administrator Assignment
              </div>
              <div className="grid sm:grid-cols-3 gap-2">
                <input required value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="Administrator Name" className="px-2.5 py-1.5 border border-slate-300 rounded" />
                <input type="email" required value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="Administrator Email" className="px-2.5 py-1.5 border border-slate-300 rounded" />
                <input value={adminPhone} onChange={(e) => setAdminPhone(e.target.value)} placeholder="Phone (optional)" className="px-2.5 py-1.5 border border-slate-300 rounded" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  Assigned users receive facility-scoped access (`hospital_admin`) only — never Central Admin permissions.
                  Active facility users: {profiles.filter((p) => p.hospital_id === selectedFacility.id && p.is_active).length}
                </span>
                <button type="submit" className="px-3 py-1.5 rounded bg-[#087F75] text-white font-semibold">
                  Assign / Update Facility Admin
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
