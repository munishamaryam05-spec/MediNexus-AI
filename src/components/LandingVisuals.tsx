import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Barcode,
  Bot,
  Building2,
  CalendarClock,
  CheckCircle2,
  FlaskConical,
  Globe,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Truck,
} from 'lucide-react';

export const HeroCommandIllustration: React.FC = () => {
  return (
    <div className="bg-[#0E1F35] border border-white/15 rounded-md p-5 shadow-elevated text-white space-y-4">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#087F75]" />
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#EAF4F2]">
            MediNexus Command Topology
          </span>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-slate-300">
          Illustrative Model
        </span>
      </div>

      {/* Custom SVG Network Graph */}
      <div className="relative bg-[#101923] border border-white/10 rounded p-3">
        <svg viewBox="0 0 460 250" className="w-full h-auto" role="img" aria-label="MediNexus AI Hospital Network Diagram">
          {/* Animated Flow Lines */}
          <line x1="230" y1="125" x2="88" y2="58" stroke="#D84F54" strokeWidth="1.8" className="animate-nexus-flow" />
          <line x1="230" y1="125" x2="372" y2="58" stroke="#087F75" strokeWidth="2.2" className="animate-nexus-flow" />
          <line x1="230" y1="125" x2="88" y2="195" stroke="#087F75" strokeWidth="1.5" strokeOpacity="0.6" strokeDasharray="4 4" />
          <line x1="230" y1="125" x2="372" y2="195" stroke="#D97736" strokeWidth="1.5" strokeDasharray="4 4" />
          {/* Direct Safe Redistribution Corridor B -> A */}
          <path d="M 330 48 Q 230 10 130 48" fill="none" stroke="#26A69A" strokeWidth="2" className="animate-nexus-flow" />

          {/* Central Hub */}
          <rect x="172" y="96" width="116" height="58" rx="4" fill="#142C49" stroke="#087F75" strokeWidth="2" />
          <text x="230" y="121" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">
            MediNexus AI
          </text>
          <text x="230" y="138" textAnchor="middle" fill="#EAF4F2" fontSize="9" fontFamily="monospace">
            RESCUE &amp; FEFO HUB
          </text>

          {/* Hospital A (Shortage) */}
          <rect x="16" y="24" width="136" height="58" rx="4" fill="#1C2938" stroke="#D84F54" strokeWidth="1.5" />
          <text x="28" y="45" fill="#F1F5F9" fontSize="10" fontWeight="700">
            Hospital A (ICU)
          </text>
          <text x="28" y="61" fill="#F87171" fontSize="9" fontFamily="monospace">
            SHORTAGE ALERT • ~2d
          </text>
          <text x="28" y="74" fill="#A7B4C3" fontSize="8">
            Batch Check Active
          </text>

          {/* Hospital B (Surplus Donor) */}
          <rect x="308" y="24" width="136" height="58" rx="4" fill="#1C2938" stroke="#087F75" strokeWidth="1.5" />
          <text x="320" y="45" fill="#F1F5F9" fontSize="10" fontWeight="700">
            Hospital B (Donor)
          </text>
          <text x="320" y="61" fill="#5EEAD4" fontSize="9" fontFamily="monospace">
            SAFE SURPLUS VERIFIED
          </text>
          <text x="320" y="74" fill="#A7B4C3" fontSize="8">
            Safety Floor Protected
          </text>

          {/* Hospital C (Cold Chain) */}
          <rect x="16" y="168" width="136" height="56" rx="4" fill="#1C2938" stroke="#344456" strokeWidth="1.2" />
          <text x="28" y="189" fill="#F1F5F9" fontSize="10" fontWeight="600">
            Hospital C
          </text>
          <text x="28" y="205" fill="#A7B4C3" fontSize="9" fontFamily="monospace">
            COLD-CHAIN READY
          </text>

          {/* Hospital D (FEFO Expiry Watch) */}
          <rect x="308" y="168" width="136" height="56" rx="4" fill="#1C2938" stroke="#D97736" strokeWidth="1.2" />
          <text x="320" y="189" fill="#F1F5F9" fontSize="10" fontWeight="600">
            Hospital D
          </text>
          <text x="320" y="205" fill="#FBBF24" fontSize="9" fontFamily="monospace">
            FEFO EXPIRY WATCH
          </text>
        </svg>
      </div>

      {/* Bottom Telemetry Strip */}
      <div className="grid grid-cols-3 gap-2 text-[11px]">
        <div className="p-2.5 rounded bg-white/5 border border-white/10">
          <div className="text-slate-400">Stockout Engine</div>
          <div className="font-semibold text-white mt-0.5">Deterministic Burn</div>
        </div>
        <div className="p-2.5 rounded bg-white/5 border border-white/10">
          <div className="text-slate-400">Transfer Guard</div>
          <div className="font-semibold text-[#5EEAD4] mt-0.5">Safety Stock + 7d</div>
        </div>
        <div className="p-2.5 rounded bg-white/5 border border-white/10">
          <div className="text-slate-400">Approval Rule</div>
          <div className="font-semibold text-white mt-0.5">Human Confirmed</div>
        </div>
      </div>
    </div>
  );
};

const SHOWCASE_TABS = [
  {
    key: 'overview',
    label: 'Hospital Overview',
    icon: Activity,
    title: 'Hospital Overview & Action Required Today',
    summary: 'Real-time clinical pharmacy readiness, out-of-stock alerts, delayed POs, and pending transfers in one view.',
    highlights: ['Action Required Today Panel', 'Lowest Days Remaining Chart', 'Incoming & Outgoing Queue'],
  },
  {
    key: 'stockout',
    label: 'Stockout Intelligence',
    icon: ShieldAlert,
    title: 'Explainable Stockout Intelligence',
    summary: 'Deterministic Days Remaining = Available ÷ Weighted Burn with "Why is this medicine at risk?" factor breakdown.',
    highlights: ['3 / 7 / 15 / 30 Day Horizons', 'Unusual Consumption Spike Flag', 'Insufficient Data Guard (<3d)'],
  },
  {
    key: 'inventory',
    label: 'Global Inventory',
    icon: Globe,
    title: 'Global Medicine Inventory',
    summary: 'Network-wide visibility across participating hospitals with clinical criticality and safety-stock floors.',
    highlights: ['Role-Isolated Hospital Workspaces', 'Central Network Visibility', 'CSV Governance Exports'],
  },
  {
    key: 'rescue',
    label: 'AI Network Rescue Centre',
    icon: Bot,
    title: 'AI Network Rescue Centre',
    summary: 'Scores feasible donor transfers vs. emergency supplier POs without breaching donor hospital safety stock.',
    highlights: ['Transparent Rescue Scoring', 'Side-by-Side Trade-Offs', 'Human-Approved Initiation'],
  },
  {
    key: 'traceability',
    label: 'Batch Traceability & Recall',
    icon: Barcode,
    title: 'Batch Traceability & Recall',
    summary: 'GS1 DataMatrix / manual barcode parsing, batch movement ledger, and instant recall quarantine blocking.',
    highlights: ['GTIN / Batch / Expiry / Serial', 'Auto-Quarantine Recalled Lots', 'Recall Alert Dispatch'],
  },
  {
    key: 'twin',
    label: 'Network Digital Twin',
    icon: FlaskConical,
    title: 'Advanced Network Digital Twin',
    summary: 'Non-destructive multi-hospital stress testing for demand surges, supplier failures, and near-expiry accumulation.',
    highlights: ['7 Multi-Hospital Presets', 'Before vs. After Comparison', 'Zero Impact on Live Stock'],
  },
] as const;

export const ProductShowcaseSection: React.FC = () => {
  const [activeKey, setActiveKey] = useState<string>(SHOWCASE_TABS[0].key);
  const current = SHOWCASE_TABS.find((t) => t.key === activeKey) ?? SHOWCASE_TABS[0];
  const Icon = current.icon;

  return (
    <div className="bg-white border border-slate-200 rounded-md shadow-elevated overflow-hidden">
      {/* Tab Strip */}
      <div className="bg-[#F4F6F9] border-b border-slate-200 p-2 flex flex-wrap gap-1.5">
        {SHOWCASE_TABS.map((tab) => {
          const TabIcon = tab.icon;
          const active = tab.key === activeKey;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveKey(tab.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold transition-colors ${
                active ? 'bg-[#142C49] text-white' : 'bg-white text-slate-700 hover:bg-[#EAF4F2] hover:text-[#142C49] border border-slate-200'
              }`}
            >
              <TabIcon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Browser-like Workspace Frame */}
      <div className="p-6 grid lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-5 space-y-4">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#EAF4F2] text-[#087F75] text-xs font-semibold">
            <Icon className="w-4 h-4" />
            Implemented Module Preview
          </div>
          <h3 className="text-xl font-bold text-[#142C49]">{current.title}</h3>
          <p className="text-sm text-slate-600 leading-relaxed">{current.summary}</p>
          <ul className="space-y-2 text-xs font-medium text-[#142C49]">
            {current.highlights.map((h) => (
              <li key={h} className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#087F75] shrink-0" />
                {h}
              </li>
            ))}
          </ul>
        </div>

        {/* Representative UI Mockup */}
        <div className="lg:col-span-7 bg-[#F4F6F9] border border-slate-200 rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D84F54]/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#D97736]/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#087F75]/70" />
              <span className="ml-2 text-[11px] font-mono text-slate-500">
                medinexus.ai / {current.key}
              </span>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
              Representative View
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {current.highlights.map((h, i) => (
              <div key={h} className="bg-white border border-slate-200 border-t-2 border-t-[#087F75] rounded p-3">
                <div className="text-[10px] uppercase text-slate-400 font-semibold">Module {i + 1}</div>
                <div className="text-xs font-bold text-[#142C49] mt-1">{h}</div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#142C49]">
              <span>{current.label} — Deterministic Data Pipeline</span>
              <span className="text-[11px] font-mono text-[#087F75]">RLS &amp; AUDIT PROTECTED</span>
            </div>
            <div className="h-2 bg-[#EAF4F2] rounded overflow-hidden">
              <div className="h-full w-3/4 bg-[#087F75]" />
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-500 pt-1">
              <div className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#142C49]" /> Multi-Hospital Scoped
              </div>
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#087F75]" /> Human Confirmation Gate
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const RESCUE_WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Shortage Detected',
    desc: 'Hospital pharmacy stock falls below safety floor or supplier lead time.',
    icon: AlertTriangle,
    tone: 'text-[#D84F54] bg-[#FDECEC] border-[#D84F54]/30',
  },
  {
    step: '02',
    title: 'Donor Hospitals Discovered',
    desc: 'AI searches verified batches across active partner hospitals.',
    icon: Building2,
    tone: 'text-[#142C49] bg-slate-100 border-slate-300',
  },
  {
    step: '03',
    title: 'Safe Transferable Qty Calculated',
    desc: 'Protects donor safety stock + 7-day demand buffer and valid FEFO expiry.',
    icon: Layers,
    tone: 'text-[#087F75] bg-[#EAF4F2] border-[#087F75]/30',
  },
  {
    step: '04',
    title: 'Options Compared',
    desc: 'Evaluates inter-hospital transfer speed vs. external supplier procurement.',
    icon: Truck,
    tone: 'text-[#D97736] bg-[#FEF3EB] border-[#D97736]/30',
  },
  {
    step: '05',
    title: 'Human-Approved Transfer',
    desc: 'Authorized staff submit, approve, reserve, dispatch, and reconcile receipt.',
    icon: CheckCircle2,
    tone: 'text-[#087F75] bg-[#EAF4F2] border-[#087F75]/30',
  },
];

export const AiRescueWorkflowVisual: React.FC = () => {
  const [activeStep, setActiveStep] = useState(0);

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-5 gap-3">
        {RESCUE_WORKFLOW_STEPS.map((item, idx) => {
          const Icon = item.icon;
          const active = idx === activeStep;
          return (
            <button
              key={item.step}
              type="button"
              onClick={() => setActiveStep(idx)}
              className={`text-left p-4 rounded-md border transition-all flex flex-col justify-between gap-3 ${
                active
                  ? 'bg-white border-[#087F75] ring-2 ring-[#087F75]/25 shadow-card'
                  : 'bg-white/80 border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`p-2 rounded border ${item.tone}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <span className="font-mono text-xs font-bold text-slate-400">{item.step}</span>
              </div>
              <div>
                <div className="text-sm font-bold text-[#142C49] flex items-center justify-between gap-1">
                  <span>{item.title}</span>
                  {idx < RESCUE_WORKFLOW_STEPS.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-[#087F75] hidden md:inline shrink-0" />
                  )}
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="bg-[#142C49] text-white rounded-md p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <CalendarClock className="w-4 h-4 text-[#EAF4F2]" />
          <span>
            <strong>Active Stage ({RESCUE_WORKFLOW_STEPS[activeStep].step}):</strong>{' '}
            {RESCUE_WORKFLOW_STEPS[activeStep].title} — {RESCUE_WORKFLOW_STEPS[activeStep].desc}
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#EAF4F2] bg-white/10 px-2.5 py-1 rounded">
          Zero Auto-Execution • Audit Logged
        </span>
      </div>
    </div>
  );
};
