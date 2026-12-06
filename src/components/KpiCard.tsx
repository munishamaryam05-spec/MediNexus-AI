import React from 'react';
import { LucideIcon } from 'lucide-react';

interface KpiCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  tone?: 'navy' | 'teal' | 'amber' | 'red';
  onClick?: () => void;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'navy',
  onClick,
}) => {
  const toneStyles = {
    navy: { bar: 'border-t-[#142C49]', iconBg: 'bg-slate-100 text-[#142C49]' },
    teal: { bar: 'border-t-[#087F75]', iconBg: 'bg-[#EAF4F2] text-[#087F75]' },
    amber: { bar: 'border-t-[#D97736]', iconBg: 'bg-[#FEF3EB] text-[#D97736]' },
    red: { bar: 'border-t-[#D84F54]', iconBg: 'bg-[#FDECEC] text-[#D84F54]' },
  }[tone];

  return (
    <div
      onClick={onClick}
      className={`bg-white border border-slate-200 border-t-2 ${toneStyles.bar} rounded-md p-4 shadow-card ${
        onClick ? 'cursor-pointer hover:border-slate-300 transition-colors' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
          <p className="mt-1.5 text-2xl font-bold text-[#142C49] tabular-nums">{value}</p>
          {subtext && <p className="mt-1 text-xs text-slate-500">{subtext}</p>}
        </div>
        <div className={`p-2 rounded ${toneStyles.iconBg}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
};
