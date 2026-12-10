import React, { useMemo, useState } from 'react';
import { AlertTriangle, Bell, Check, Megaphone, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { formatDateTime } from '@/utils/formatters';

export const NotificationsPage: React.FC<{ isAdminScope?: boolean; showBroadcastComposer?: boolean }> = ({
  isAdminScope = false,
  showBroadcastComposer = false,
}) => {
  const { user } = useAuth();
  const {
    notifications,
    hospitals,
    markNotificationRead,
    acknowledgeNotification,
    sendBroadcastNotification,
  } = useData();

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<'critical' | 'high' | 'medium' | 'low'>('high');
  const [targetHospitalId, setTargetHospitalId] = useState<string>('ALL');
  const [selectedFacilityIds, setSelectedFacilityIds] = useState<string[]>([]);
  const [sentBanner, setSentBanner] = useState(false);

  const actor = {
    id: user?.id ?? 'usr',
    name: user?.full_name ?? 'Admin',
    role: user?.role ?? 'central_admin',
    hospitalId: user?.hospital_id ?? null,
  };

  const scoped = useMemo(() => {
    if (isAdminScope) return notifications;
    return notifications.filter(
      (n) => n.target_hospital_id === user?.hospital_id || n.target_hospital_id === null
    );
  }, [notifications, isAdminScope, user?.hospital_id]);

  const handleBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    sendBroadcastNotification(
      {
        title,
        message,
        priority,
        targetHospitalId:
          targetHospitalId === 'ALL' ||
          targetHospitalId === 'HOSPITALS_ONLY' ||
          targetHospitalId === 'CLINICS_ONLY' ||
          targetHospitalId === 'SELECTED'
            ? null
            : targetHospitalId,
        targetFacilityType:
          targetHospitalId === 'HOSPITALS_ONLY'
            ? 'hospital'
            : targetHospitalId === 'CLINICS_ONLY'
            ? 'clinic'
            : 'all',
        targetHospitalIds: targetHospitalId === 'SELECTED' ? selectedFacilityIds : undefined,
      },
      actor
    );
    setTitle('');
    setMessage('');
    setSelectedFacilityIds([]);
    setSentBanner(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#142C49]">
          {showBroadcastComposer ? 'Network Communication & Broadcasts' : 'Notifications & Alerts'}
        </h2>
        <p className="text-xs text-slate-500">
          Automatic clinical/supply alerts and manual network-wide directives with acknowledgement tracking
        </p>
      </div>

      {showBroadcastComposer && (
        <form onSubmit={handleBroadcast} className="bg-white border border-slate-200 rounded-md p-5 shadow-card space-y-3 text-sm">
          <div className="flex items-center gap-2 font-bold text-[#142C49]">
            <Megaphone className="w-4 h-4 text-[#087F75]" />
            Dispatch Manual Network Notification
          </div>
          {sentBanner && (
            <div className="p-2.5 rounded bg-[#EAF4F2] text-xs font-semibold text-[#087F75]">
              Broadcast notification dispatched and logged in Audit Trail.
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Target Recipient</label>
              <select
                value={targetHospitalId}
                onChange={(e) => setTargetHospitalId(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-xs"
              >
                <option value="ALL">All Participating Facilities</option>
                <option value="HOSPITALS_ONLY">Hospitals Only</option>
                <option value="CLINICS_ONLY">Clinics Only</option>
                <option value="SELECTED">Selected Facilities (Multi-Select)</option>
                {hospitals
                  .filter((h) => h.status === 'active')
                  .map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.facility_type === 'clinic' ? 'Clinic' : 'Hospital'})
                    </option>
                  ))}
              </select>
              {targetHospitalId === 'SELECTED' && (
                <div className="mt-2 p-2 border border-slate-200 rounded bg-slate-50 max-h-28 overflow-y-auto space-y-1">
                  {hospitals
                    .filter((h) => h.status === 'active')
                    .map((h) => (
                      <label key={h.id} className="flex items-center gap-2 text-[11px] text-slate-700">
                        <input
                          type="checkbox"
                          checked={selectedFacilityIds.includes(h.id)}
                          onChange={(e) =>
                            setSelectedFacilityIds((prev) =>
                              e.target.checked ? [...prev, h.id] : prev.filter((x) => x !== h.id)
                            )
                          }
                        />
                        <span>{h.name} ({h.facility_type === 'clinic' ? 'Clinic' : 'Hospital'})</span>
                      </label>
                    ))}
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as typeof priority)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-xs"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Subject</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Regional Monsoon Cold-Chain Protocol Advisory"
              className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Message</label>
            <textarea
              required
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded text-xs"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#142C49] text-white text-xs font-semibold"
          >
            <Send className="w-3.5 h-3.5" /> Send Directive
          </button>
        </form>
      )}

      <div className="space-y-2.5">
        {scoped.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-md p-8 text-center shadow-card">
            <Bell className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            <div className="text-sm font-semibold text-[#142C49]">No Active Notifications or Alerts</div>
            <p className="text-xs text-slate-500 mt-1">
              {isAdminScope
                ? 'Automatic network alerts and manual directives will appear here when triggered.'
                : 'Clinical supply alerts, transfer updates, and network directives for your facility will appear here.'}
            </p>
          </div>
        )}
        {scoped.map((n) => (
          <div
            key={n.id}
            className={`bg-white border rounded-md p-4 shadow-card flex flex-wrap items-start justify-between gap-3 ${
              !n.is_read ? 'border-l-4 border-l-[#087F75] border-slate-200' : 'border-slate-200 opacity-85'
            }`}
          >
            <div className="space-y-1 max-w-3xl">
              <div className="flex items-center gap-2">
                <Bell className="w-3.5 h-3.5 text-[#087F75]" />
                <span className="font-bold text-sm text-[#142C49]">{n.title}</span>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold uppercase text-slate-700">
                  {n.priority}
                </span>
                <span className="text-[11px] text-slate-400">{formatDateTime(n.created_at)}</span>
              </div>
              <p className="text-xs text-slate-600">{n.message}</p>
              <div className="text-[11px] text-slate-400">
                Source: {n.created_by}
                {n.is_acknowledged && ` • Acknowledged by ${n.acknowledged_by}`}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!n.is_read && (
                <button
                  onClick={() => markNotificationRead(n.id)}
                  className="px-2.5 py-1 rounded border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Mark Read
                </button>
              )}
              {!n.is_acknowledged && (
                <button
                  onClick={() => acknowledgeNotification(n.id, user?.full_name ?? 'User')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#087F75] text-white text-xs font-semibold"
                >
                  <Check className="w-3.5 h-3.5" /> Acknowledge
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const AuditDataQualityPage: React.FC<{ isAdminScope?: boolean }> = ({ isAdminScope = false }) => {
  const { user } = useAuth();
  const { auditLogs, batches, hospitals, medicines, predictions } = useData();
  const hospitalId = user?.hospital_id ?? 'hosp-a';

  const dataQualityIssues = useMemo(() => {
    const issues: { severity: 'high' | 'medium'; hospital: string; item: string; issue: string }[] = [];
    for (const b of batches) {
      if (!isAdminScope && b.hospital_id !== hospitalId) continue;
      const hosp = hospitals.find((h) => h.id === b.hospital_id)?.name ?? b.hospital_id;
      const med = medicines.find((m) => m.id === b.medicine_id)?.generic_name ?? b.medicine_id;
      if (!b.batch_number) {
        issues.push({ severity: 'high', hospital: hosp, item: med, issue: 'Missing batch number on active stock record.' });
      }
      if (!b.expiry_date) {
        issues.push({ severity: 'high', hospital: hosp, item: med, issue: 'Missing expiry date.' });
      }
    }
    for (const p of predictions) {
      if (!isAdminScope && p.hospital_id !== hospitalId) continue;
      if (p.has_unusual_consumption) {
        issues.push({
          severity: 'medium',
          hospital: p.hospital_name,
          item: p.generic_name,
          issue: `Unusual consumption spike (7d avg ${p.recent_7d_avg}/d vs 30d ${p.historical_30d_avg}/d).`,
        });
      }
    }
    return issues;
  }, [batches, predictions, isAdminScope, hospitalId, hospitals, medicines]);

  const scopedLogs = useMemo(
    () =>
      isAdminScope
        ? auditLogs
        : auditLogs.filter((l) => l.hospital_id === hospitalId || l.hospital_id === null),
    [auditLogs, isAdminScope, hospitalId]
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#142C49]">
          {isAdminScope ? 'Data Quality & Immutable Audit Trail' : 'Activity History & Data Quality'}
        </h2>
        <p className="text-xs text-slate-500">
          Automated detection of missing batch/expiry metadata and tamper-evident audit logs
        </p>
      </div>

      {/* Data Quality Alerts */}
      <div className="bg-white border border-slate-200 rounded-md p-5 shadow-card space-y-3">
        <div className="flex items-center gap-2 font-bold text-sm text-[#142C49]">
          <AlertTriangle className="w-4 h-4 text-[#D97736]" />
          Detected Data Quality &amp; Anomaly Flags ({dataQualityIssues.length})
        </div>
        <div className="grid md:grid-cols-2 gap-2.5">
          {dataQualityIssues.map((dq, i) => (
            <div key={i} className="p-3 rounded border border-[#D97736]/30 bg-[#FEF3EB]/50 text-xs">
              <div className="font-bold text-[#142C49]">
                {dq.item} — <span className="text-slate-600 font-medium">{dq.hospital}</span>
              </div>
              <div className="text-[#D97736] mt-0.5">{dq.issue}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Logs */}
      <div className="bg-white border border-slate-200 rounded-md shadow-card overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-[#142C49] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#087F75]" />
          Immutable Audit Log ({scopedLogs.length} entries)
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <th className="py-2.5 px-4">Timestamp</th>
              <th className="py-2.5 px-3">Actor</th>
              <th className="py-2.5 px-3">Action</th>
              <th className="py-2.5 px-3">Entity</th>
              <th className="py-2.5 px-3">Prev → New</th>
              <th className="py-2.5 px-4">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {scopedLogs.map((log) => (
              <tr key={log.id}>
                <td className="py-2.5 px-4 whitespace-nowrap text-slate-500">{formatDateTime(log.created_at)}</td>
                <td className="py-2.5 px-3 font-medium text-[#142C49]">{log.user_name}</td>
                <td className="py-2.5 px-3 font-mono font-semibold">{log.action}</td>
                <td className="py-2.5 px-3 font-mono">{log.entity_id}</td>
                <td className="py-2.5 px-3 font-mono text-slate-600">
                  {log.previous_value} → {log.new_value}
                </td>
                <td className="py-2.5 px-4 text-slate-600">{log.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
