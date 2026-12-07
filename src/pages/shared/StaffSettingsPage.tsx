import React, { useState } from 'react';
import { Settings, Shield, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { CriticalityBadge } from '@/components/StatusBadge';
import { AdminSettingsHub } from '@/components/AdminSettingsHub';
import { HospitalSettingsHub } from '@/components/HospitalSettingsHub';
import { ClinicalCriticality } from '@/types';
import { getRoleLabel } from '@/utils/formatters';

export const StaffManagementPage: React.FC = () => {
  const { user } = useAuth();
  const { profiles } = useData();
  const hospitalId = user?.hospital_id ?? 'hosp-a';
  const staff = profiles.filter((p) => p.hospital_id === hospitalId);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#142C49]">Hospital Staff Management</h2>
        <p className="text-xs text-slate-500">Authorised pharmacy, inventory, and procurement personnel for your hospital</p>
      </div>
      <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <th className="py-3 px-4">Name</th>
              <th className="py-3 px-3">Role</th>
              <th className="py-3 px-3">Department</th>
              <th className="py-3 px-3">Email</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {staff.map((s) => (
              <tr key={s.id}>
                <td className="py-3 px-4 font-semibold text-[#142C49] flex items-center gap-2">
                  <Users className="w-3.5 h-3.5 text-[#087F75]" /> {s.full_name}
                </td>
                <td className="py-3 px-3">{getRoleLabel(s.role)}</td>
                <td className="py-3 px-3 text-slate-600">{s.department}</td>
                <td className="py-3 px-3 font-mono text-slate-600">{s.email}</td>
                <td className="py-3 px-4">
                  <span className="px-2 py-0.5 rounded bg-[#EAF4F2] text-[#087F75] font-semibold">Active</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const MedicineCriticalityMatrix: React.FC<{
  onSaved?: (message: string) => void;
}> = ({ onSaved }) => {
  const { user } = useAuth();
  const { medicines, updateMedicineCriticality } = useData();
  const [localSavedMsg, setLocalSavedMsg] = useState<string | null>(null);

  const actor = {
    id: user?.id ?? 'usr',
    name: user?.full_name ?? 'User',
    role: user?.role ?? 'hospital_admin',
    hospitalId: user?.hospital_id ?? null,
  };

  return (
    <div className="space-y-4">
      {!onSaved && localSavedMsg && (
        <div className="p-3 rounded bg-[#EAF4F2] text-xs font-semibold text-[#087F75]">{localSavedMsg}</div>
      )}
      <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-[#142C49] flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#142C49]" />
          Configurable Medicine Criticality Matrix
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <th className="py-2.5 px-4">Medicine</th>
              <th className="py-2.5 px-3">WHO Essential</th>
              <th className="py-2.5 px-3">Current Classification</th>
              <th className="py-2.5 px-4">Update Classification</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {medicines.slice(0, 12).map((m) => (
              <tr key={m.id}>
                <td className="py-2.5 px-4 font-semibold text-[#142C49]">
                  {m.generic_name} ({m.strength})
                </td>
                <td className="py-2.5 px-3">{m.is_essential_who ? 'Yes (Verified)' : 'No'}</td>
                <td className="py-2.5 px-3">
                  <CriticalityBadge level={m.clinical_criticality} />
                </td>
                <td className="py-2.5 px-4">
                  <select
                    value={m.clinical_criticality}
                    onChange={(e) => {
                      updateMedicineCriticality(m.id, e.target.value as ClinicalCriticality, actor);
                      const msg = `Updated clinical criticality for ${m.generic_name} and logged in Audit Trail.`;
                      if (onSaved) onSaved(msg);
                      else setLocalSavedMsg(msg);
                    }}
                    className="px-2.5 py-1 border border-slate-300 rounded bg-white text-xs"
                  >
                    <option value="life_saving">Life-Saving</option>
                    <option value="essential">WHO Essential</option>
                    <option value="high_priority">High Priority</option>
                    <option value="standard">Standard</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const HospitalMedicineCriticalityPage: React.FC = () => {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#142C49] flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#087F75]" />
          Medicine Criticality
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Manage the clinical importance and priority classification of medicines to support hospital inventory monitoring and shortage prioritisation.
        </p>
      </div>
      <MedicineCriticalityMatrix />
    </div>
  );
};

export const SettingsCriticalityPage: React.FC<{ isAdminScope?: boolean }> = ({ isAdminScope = false }) => {
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      {isAdminScope ? (
        <>
          <div>
            <h2 className="text-xl font-bold text-[#142C49] flex items-center gap-2">
              <Settings className="w-5 h-5 text-[#087F75]" />
              Network Settings &amp; Medicine Criticality
            </h2>
            <p className="text-xs text-slate-500">
              Configure clinical criticality classifications separately from stockout probability.
            </p>
          </div>
          {savedMsg && (
            <div className="p-3 rounded bg-[#EAF4F2] text-xs font-semibold text-[#087F75]">{savedMsg}</div>
          )}
          <AdminSettingsHub criticalityMatrix={<MedicineCriticalityMatrix onSaved={setSavedMsg} />} />
        </>
      ) : (
        <HospitalSettingsHub />
      )}
    </div>
  );
};
