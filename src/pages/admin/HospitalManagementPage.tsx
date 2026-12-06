import React, { useState } from 'react';
import { Building2, CheckCircle2, PauseCircle, PlayCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { formatDateTime } from '@/utils/formatters';

export const HospitalManagementPage: React.FC = () => {
  const { user } = useAuth();
  const { hospitals, setHospitalStatus } = useData();
  const [feedback, setFeedback] = useState<string | null>(null);

  const actor = {
    id: user?.id ?? 'usr-admin-1',
    name: user?.full_name ?? 'Central Admin',
    role: user?.role ?? 'central_admin',
    hospitalId: null,
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#142C49]">Hospital Management &amp; Onboarding</h2>
        <p className="text-xs text-slate-500">
          Approve pending hospital registration requests, activate nodes, or suspend non-compliant facilities
        </p>
      </div>

      {feedback && (
        <div className="p-3 rounded bg-[#EAF4F2] border border-[#087F75]/30 text-xs font-semibold text-[#087F75]">
          {feedback}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <th className="py-3 px-4">Hospital &amp; Code</th>
              <th className="py-3 px-3">Location</th>
              <th className="py-3 px-3">License</th>
              <th className="py-3 px-3 text-right">Beds / ICU</th>
              <th className="py-3 px-3">Last Sync</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-4 text-right">Governance Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {hospitals.map((h) => (
              <tr key={h.id}>
                <td className="py-3 px-4">
                  <div className="font-bold text-[#142C49] flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#087F75]" />
                    {h.name}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">{h.code} • {h.contact_email}</div>
                </td>
                <td className="py-3 px-3">{h.city}, {h.state}</td>
                <td className="py-3 px-3 font-mono">{h.license_number}</td>
                <td className="py-3 px-3 text-right font-mono">{h.bed_capacity} / {h.icu_beds}</td>
                <td className="py-3 px-3 text-slate-500">{formatDateTime(h.last_sync_at)}</td>
                <td className="py-3 px-3">
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-semibold uppercase ${
                      h.status === 'active'
                        ? 'bg-[#EAF4F2] text-[#087F75] border-[#087F75]/30'
                        : h.status === 'pending'
                        ? 'bg-[#FEF3EB] text-[#D97736] border-[#D97736]/30'
                        : 'bg-[#FDECEC] text-[#D84F54] border-[#D84F54]/30'
                    }`}
                  >
                    {h.status}
                  </span>
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                  {h.status === 'pending' && (
                    <button
                      onClick={() => {
                        setHospitalStatus(h.id, 'active', 'License and cold-chain credentials verified by Central Admin.', actor);
                        setFeedback(`Approved and activated ${h.name}.`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#087F75] text-white font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Activate
                    </button>
                  )}
                  {h.status === 'active' && (
                    <button
                      onClick={() => {
                        setHospitalStatus(h.id, 'suspended', 'Temporary administrative suspension for audit.', actor);
                        setFeedback(`Suspended ${h.name}.`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#D84F54] text-[#D84F54] font-semibold"
                    >
                      <PauseCircle className="w-3.5 h-3.5" /> Suspend
                    </button>
                  )}
                  {h.status === 'suspended' && (
                    <button
                      onClick={() => {
                        setHospitalStatus(h.id, 'active', 'Re-activated following compliance clearance.', actor);
                        setFeedback(`Re-activated ${h.name}.`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#142C49] text-white font-semibold"
                    >
                      <PlayCircle className="w-3.5 h-3.5" /> Re-activate
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
