import { ClinicalCriticality, RiskLevel, TransferStatus, UserRole } from '@/types';

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-IN').format(Math.round(value));
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'N/A';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'N/A';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function daysBetween(fromIso: string, toIso: string): number {
  const from = new Date(fromIso);
  const to = new Date(toIso);
  const diffMs = to.getTime() - from.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function addDaysIso(baseDate: Date, days: number): string {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export function getRoleLabel(role: UserRole): string {
  const labels: Record<UserRole, string> = {
    central_admin: 'Central Network Administrator',
    hospital_admin: 'Hospital Administrator',
    pharmacist: 'Hospital Pharmacist',
    inventory_manager: 'Inventory Manager',
    procurement_officer: 'Procurement Officer',
  };
  return labels[role];
}

export function getRiskBadgeClasses(risk: RiskLevel): string {
  switch (risk) {
    case 'critical':
      return 'bg-[#FDECEC] text-[#D84F54] border-[#D84F54]/30';
    case 'high':
      return 'bg-[#FEF3EB] text-[#D97736] border-[#D97736]/30';
    case 'moderate':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'low':
      return 'bg-[#EAF4F2] text-[#087F75] border-[#087F75]/30';
  }
}

export function getCriticalityLabel(c: ClinicalCriticality): string {
  const map: Record<ClinicalCriticality, string> = {
    life_saving: 'Life-Saving',
    essential: 'WHO Essential',
    high_priority: 'High Priority',
    standard: 'Standard',
  };
  return map[c];
}

export function getTransferStatusLabel(status: TransferStatus): string {
  const map: Record<TransferStatus, string> = {
    requested: 'Requested',
    source_approved: 'Source Approved',
    source_rejected: 'Source Rejected',
    admin_approved: 'Admin Approved',
    admin_rejected: 'Admin Rejected',
    reserved: 'Stock Reserved',
    dispatched: 'In Transit (Dispatched)',
    received: 'Received & Reconciled',
    cancelled: 'Cancelled',
  };
  return map[status];
}

export function exportToCsv(filename: string, rows: Record<string, unknown>[]): void {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((h) => {
          const val = row[h] ?? '';
          const escaped = String(val).replace(/"/g, '""');
          return `"${escaped}"`;
        })
        .join(',')
    ),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
