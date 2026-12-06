import React from 'react';
import { ClinicalCriticality, RiskLevel, TransferStatus } from '@/types';
import { getCriticalityLabel, getRiskBadgeClasses, getTransferStatusLabel } from '@/utils/formatters';

export const RiskBadge: React.FC<{ risk: RiskLevel }> = ({ risk }) => (
  <span className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold rounded border uppercase tracking-wide ${getRiskBadgeClasses(risk)}`}>
    {risk}
  </span>
);

export const CriticalityBadge: React.FC<{ level: ClinicalCriticality }> = ({ level }) => {
  const styles: Record<ClinicalCriticality, string> = {
    life_saving: 'bg-[#142C49] text-white border-[#142C49]',
    essential: 'bg-[#EAF4F2] text-[#087F75] border-[#087F75]/30',
    high_priority: 'bg-[#FEF3EB] text-[#D97736] border-[#D97736]/30',
    standard: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border ${styles[level]}`}>
      {getCriticalityLabel(level)}
    </span>
  );
};

export const TransferStatusBadge: React.FC<{ status: TransferStatus }> = ({ status }) => {
  const styles: Record<TransferStatus, string> = {
    requested: 'bg-blue-50 text-blue-700 border-blue-200',
    source_approved: 'bg-amber-50 text-amber-700 border-amber-200',
    source_rejected: 'bg-[#FDECEC] text-[#D84F54] border-[#D84F54]/30',
    admin_approved: 'bg-teal-50 text-[#087F75] border-[#087F75]/30',
    admin_rejected: 'bg-[#FDECEC] text-[#D84F54] border-[#D84F54]/30',
    reserved: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dispatched: 'bg-[#FEF3EB] text-[#D97736] border-[#D97736]/30',
    received: 'bg-[#EAF4F2] text-[#087F75] border-[#087F75]/30',
    cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border ${styles[status]}`}>
      {getTransferStatusLabel(status)}
    </span>
  );
};
