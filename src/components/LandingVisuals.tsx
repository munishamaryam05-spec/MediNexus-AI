import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Barcode,
  Bot,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  Globe,
  Layers,
  Maximize2,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Truck,
  X,
} from 'lucide-react';

export const HeroCommandIllustration: React.FC = () => {
  return (
    <div
      className="relative rounded-[20px] border border-white/20 p-5 sm:p-6 text-white space-y-5 shadow-[0_18px_45px_rgba(8,20,38,0.38)]"
      style={{
        background:
          'radial-gradient(circle at 50% 45%, rgba(234, 244, 242, 0.16) 0%, rgba(27, 55, 89, 0.92) 55%, rgba(20, 44, 73, 0.96) 100%)',
      }}
    >
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#4FD1C5]" />
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-white/95 font-semibold">
            MediNexus Command Topology
          </span>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-[6px] bg-white/10 border border-white/15 text-[#EAF4F2]">
          Illustrative Model
        </span>
      </div>

      <div className="relative">
        <svg viewBox="0 0 480 280" className="w-full h-auto overflow-visible" role="img" aria-label="MediNexus AI Hospital Network Diagram">
          <defs>
            <radialGradient id="nexusCenterGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#EAF4F2" stopOpacity="0.34" />
              <stop offset="45%" stopColor="#26A69A" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#087F75" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Cool white/teal radial illumination behind central node */}
          <circle cx="240" cy="140" r="96" fill="url(#nexusCenterGlow)" />

          {/* Brighter curved connecting pathways */}
          <path d="M 184 128 Q 140 96 104 82" fill="none" stroke="#F87171" strokeWidth="2.1" className="animate-nexus-flow" />
          <path d="M 296 128 Q 340 96 376 82" fill="none" stroke="#5EEAD4" strokeWidth="2.4" className="animate-nexus-flow" />
          <path d="M 184 152 Q 140 184 104 198" fill="none" stroke="#93C5FD" strokeWidth="1.7" strokeOpacity="0.8" strokeDasharray="4 5" />
          <path d="M 296 152 Q 340 184 376 198" fill="none" stroke="#FBBF24" strokeWidth="1.8" strokeOpacity="0.85" strokeDasharray="4 5" />
          <path d="M 326 42 Q 240 4 154 42" fill="none" stroke="#5EEAD4" strokeWidth="2.2" className="animate-nexus-flow" />

          {/* Central MediNexus AI Hub (Visual Focus) */}
          <rect x="172" y="104" width="136" height="72" rx="14" fill="#142C49" stroke="#EAF4F2" strokeOpacity="0.75" strokeWidth="2" />
          <text x="240" y="135" textAnchor="middle" fill="#FFFFFF" fontSize="13.5" fontWeight="700">
            MediNexus AI
          </text>
          <text x="240" y="155" textAnchor="middle" fill="#5EEAD4" fontSize="9.5" fontFamily="monospace" letterSpacing="0.8">
            RESCUE &amp; FEFO HUB
          </text>

          {/* Hospital A (Shortage Alert) */}
          <rect x="10" y="18" width="146" height="68" rx="14" fill="#1E3552" stroke="#F87171" strokeWidth="1.6" />
          <text x="24" y="41" fill="#FFFFFF" fontSize="11" fontWeight="700">Hospital A (ICU)</text>
          <text x="24" y="58" fill="#FCA5A5" fontSize="9" fontFamily="monospace" fontWeight="600">SHORTAGE ALERT • ~2d</text>
          <text x="24" y="73" fill="#CBD5E1" fontSize="8.5">Batch Check Active</text>

          {/* Hospital B (Donor Hospital) */}
          <rect x="324" y="18" width="146" height="68" rx="14" fill="#1E3552" stroke="#5EEAD4" strokeWidth="1.6" />
          <text x="338" y="41" fill="#FFFFFF" fontSize="11" fontWeight="700">Hospital B (Donor)</text>
          <text x="338" y="58" fill="#5EEAD4" fontSize="9" fontFamily="monospace" fontWeight="600">SAFE SURPLUS VERIFIED</text>
          <text x="338" y="73" fill="#CBD5E1" fontSize="8.5">Safety Floor Protected</text>

          {/* Hospital C (Cold Chain) */}
          <rect x="10" y="194" width="146" height="64" rx="14" fill="#1E3552" stroke="#93C5FD" strokeOpacity="0.6" strokeWidth="1.4" />
          <text x="24" y="218" fill="#FFFFFF" fontSize="11" fontWeight="600">Hospital C</text>
          <text x="24" y="236" fill="#BAE6FD" fontSize="9" fontFamily="monospace">COLD-CHAIN READY</text>

          {/* Hospital D (FEFO Expiry Watch) */}
          <rect x="324" y="194" width="146" height="64" rx="14" fill="#1E3552" stroke="#FBBF24" strokeOpacity="0.75" strokeWidth="1.4" />
          <text x="338" y="218" fill="#FFFFFF" fontSize="11" fontWeight="600">Hospital D</text>
          <text x="338" y="236" fill="#FDE68A" fontSize="9" fontFamily="monospace">FEFO EXPIRY WATCH</text>
        </svg>
      </div>

      <div className="pt-3 border-t border-white/15 grid grid-cols-3 gap-4 text-[11px] px-1">
        <div>
          <div className="text-slate-300">Stockout Engine</div>
          <div className="font-semibold text-white mt-0.5">Deterministic Burn</div>
        </div>
        <div>
          <div className="text-slate-300">Transfer Safety Guard</div>
          <div className="font-semibold text-[#5EEAD4] mt-0.5">Safety Stock + 7d</div>
        </div>
        <div>
          <div className="text-slate-300">Approval Rule</div>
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
    routeHint: '/hospital/overview',
  },
  {
    key: 'stockout',
    label: 'Stockout Intelligence',
    icon: ShieldAlert,
    title: 'Explainable Stockout Intelligence',
    summary: 'Deterministic Days Remaining = Available ÷ Weighted Burn with "Why is this medicine at risk?" factor breakdown.',
    highlights: ['3 / 7 / 15 / 30 Day Horizons', 'Unusual Consumption Spike Flag', 'Insufficient Data Guard (<3d)'],
    routeHint: '/hospital/stockout',
  },
  {
    key: 'inventory',
    label: 'Global Inventory',
    icon: Globe,
    title: 'Global Medicine Inventory',
    summary: 'Network-wide visibility across participating hospitals with clinical criticality and safety-stock floors.',
    highlights: ['Role-Isolated Hospital Workspaces', 'Central Network Visibility', 'CSV Governance Exports'],
    routeHint: '/admin/inventory',
  },
  {
    key: 'rescue',
    label: 'AI Network Rescue Centre',
    icon: Bot,
    title: 'AI Network Rescue Centre',
    summary: 'Scores feasible donor transfers vs. emergency supplier POs without breaching donor hospital safety stock.',
    highlights: ['Transparent Rescue Scoring', 'Side-by-Side Trade-Offs', 'Human-Approved Initiation'],
    routeHint: '/admin/network-rescue',
  },
  {
    key: 'traceability',
    label: 'Batch Traceability & Recall',
    icon: Barcode,
    title: 'Batch Traceability & Recall',
    summary: 'GS1 DataMatrix / manual barcode parsing, batch movement ledger, and instant recall quarantine blocking.',
    highlights: ['GTIN / Batch / Expiry / Serial', 'Auto-Quarantine Recalled Lots', 'Recall Alert Dispatch'],
    routeHint: '/hospital/inventory',
  },
  {
    key: 'twin',
    label: 'Network Digital Twin',
    icon: FlaskConical,
    title: 'Advanced Network Digital Twin',
    summary: 'Non-destructive multi-hospital stress testing for demand surges, supplier failures, and near-expiry accumulation.',
    highlights: ['7 Multi-Hospital Presets', 'Before vs. After Comparison', 'Zero Impact on Live Stock'],
    routeHint: '/admin/simulation',
  },
] as const;

export const ProductShowcaseSection: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const current = SHOWCASE_TABS[activeIndex];
  const Icon = current.icon;

  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') setActiveIndex((i) => (i + 1) % SHOWCASE_TABS.length);
      if (e.key === 'ArrowLeft') setActiveIndex((i) => (i - 1 + SHOWCASE_TABS.length) % SHOWCASE_TABS.length);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [lightboxOpen]);

  return (
    <div className="space-y-6">
      {/* Tab Strip */}
      <div className="flex flex-wrap gap-2">
        {SHOWCASE_TABS.map((tab, idx) => {
          const TabIcon = tab.icon;
          const active = idx === activeIndex;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F75] ${
                active
                  ? 'bg-[#142C49] text-white shadow-[0_4px_12px_rgba(20,44,73,0.14)]'
                  : 'bg-white text-slate-700 hover:bg-[#EAF4F2] hover:text-[#142C49] border border-[#DCE6EC]'
              }`}
            >
              <TabIcon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Asymmetric Showcase Composition */}
      <div className="grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-5 space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EAF4F2] text-[#087F75] text-xs font-semibold">
            <Icon className="w-4 h-4" />
            Implemented Module Preview
          </div>
          <h3 className="font-display text-2xl font-bold text-[#142C49]">{current.title}</h3>
          <p className="text-[15px] text-slate-600 leading-relaxed">{current.summary}</p>
          <ul className="space-y-2.5 text-xs font-medium text-[#142C49]">
            {current.highlights.map((h) => (
              <li key={h} className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#087F75] shrink-0" />
                {h}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#142C49] hover:bg-[#1E3F66] text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F75]"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Open Enlarged Preview
          </button>
        </div>

        {/* Clickable Preview Trigger */}
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label={`Open enlarged preview for ${current.title}`}
          className="lg:col-span-7 group text-left bg-white border border-[#DCE6EC] hover:border-[#087F75] rounded-[18px] p-5 space-y-4 shadow-[0_8px_24px_rgba(20,44,73,0.08)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_14px_32px_rgba(20,44,73,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F75]"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D84F54]/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#D97736]/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#087F75]/70" />
              <span className="ml-2 text-[11px] font-mono text-slate-500">
                medinexus.ai{current.routeHint}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#087F75] group-hover:underline">
              <Maximize2 className="w-3 h-3" /> Expand Preview
            </span>
          </div>

          <div className="grid sm:grid-cols-3 gap-3 transition-transform duration-200 group-hover:scale-[1.01]">
            {current.highlights.map((h, i) => (
              <div key={h} className="bg-white border border-slate-200 border-t-2 border-t-[#087F75] rounded-lg p-3.5">
                <div className="text-[10px] uppercase text-slate-400 font-semibold">Module 0{i + 1}</div>
                <div className="text-xs font-bold text-[#142C49] mt-1">{h}</div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#142C49]">
              <span>{current.label} — Deterministic Data Pipeline</span>
              <span className="text-[11px] font-mono text-[#087F75]">RLS &amp; AUDIT PROTECTED</span>
            </div>
            <div className="h-2 bg-[#EAF4F2] rounded overflow-hidden">
              <div className="h-full w-3/4 bg-[#087F75]" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#142C49]" /> Multi-Hospital Scoped
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#087F75]" /> Human Confirmation Gate
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* Product Preview Lightbox Modal */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0E1F35]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={current.title}
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-elevated max-w-4xl w-full p-6 space-y-5 animate-nexus-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase text-[#087F75] font-bold">
                  <Icon className="w-3.5 h-3.5" /> {current.label} ({activeIndex + 1} / {SHOWCASE_TABS.length})
                </div>
                <h3 className="font-display text-xl font-bold text-[#142C49] mt-1">{current.title}</h3>
                <p className="text-xs text-slate-600 mt-1">{current.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close preview"
                className="p-2 rounded-full border border-slate-200 text-slate-500 hover:text-[#142C49] hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Enlarged Representative Preview */}
            <div className="bg-[#F4F6F9] border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between text-xs font-mono text-slate-500">
                <span>Route: {current.routeHint}</span>
                <span className="text-[#087F75] font-semibold">Representative Workspace View</span>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                {current.highlights.map((h, i) => (
                  <div key={h} className="bg-white border border-slate-200 border-t-2 border-t-[#087F75] rounded-lg p-4">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Capability 0{i + 1}</div>
                    <div className="text-sm font-bold text-[#142C49] mt-1">{h}</div>
                  </div>
                ))}
              </div>
              <div className="bg-[#142C49] text-white rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span>Backed by deterministic calculations, RLS isolation, and immutable audit logging.</span>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#087F75] hover:bg-[#06665E] text-white font-semibold"
                >
                  Open in Hospital Workspace <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Previous / Next Controls */}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setActiveIndex((i) => (i - 1 + SHOWCASE_TABS.length) % SHOWCASE_TABS.length)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-[#142C49]"
              >
                <ChevronLeft className="w-4 h-4" /> Previous
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((i) => (i + 1) % SHOWCASE_TABS.length)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#142C49] hover:bg-[#1E3F66] text-white text-xs font-semibold"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const RESCUE_WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Shortage Detected',
    desc: 'Hospital pharmacy stock falls below safety floor or supplier lead time.',
    visualSummary: 'Hospital A (ICU) triggers a critical shortage alert (~2 days remaining, illustrative).',
    highlightLeft: 'Hospital A • Shortage Alert',
    highlightRight: 'Lead Time: 5d > 2d Left',
    icon: AlertTriangle,
    tone: 'text-[#D84F54] bg-[#FDECEC] border-[#D84F54]/30',
  },
  {
    step: '02',
    title: 'Donor Hospitals Discovered',
    desc: 'AI searches verified batches across active partner hospitals.',
    visualSummary: 'Network search scans non-expired, non-quarantined batches across partner hospitals.',
    highlightLeft: 'Hospital B • Verified Stock',
    highlightRight: 'FEFO Batches Validated',
    icon: Building2,
    tone: 'text-[#142C49] bg-slate-100 border-slate-300',
  },
  {
    step: '03',
    title: 'Safe Transferable Qty Calculated',
    desc: 'Protects donor safety stock + 7-day demand buffer and valid FEFO expiry.',
    visualSummary: 'Donor safety floor + 7-day burn buffer are deducted before calculating feasible transfer quantity.',
    highlightLeft: 'Donor Safety Stock Protected',
    highlightRight: 'Feasible Qty Computed',
    icon: Layers,
    tone: 'text-[#087F75] bg-[#EAF4F2] border-[#087F75]/30',
  },
  {
    step: '04',
    title: 'Options Compared',
    desc: 'Evaluates inter-hospital transfer speed vs. external supplier procurement.',
    visualSummary: 'Side-by-side comparison weighs ~24h inter-hospital transfer against multi-day supplier lead time.',
    highlightLeft: 'Redistribution vs. Supplier PO',
    highlightRight: 'Transparent Rescue Score',
    icon: Truck,
    tone: 'text-[#D97736] bg-[#FEF3EB] border-[#D97736]/30',
  },
  {
    step: '05',
    title: 'Human-Approved Transfer',
    desc: 'Authorized staff submit, approve, reserve, dispatch, and reconcile receipt.',
    visualSummary: 'Source hospital approves & reserves batch; Central Admin clears emergency corridor; destination confirms receipt.',
    highlightLeft: 'Human Confirmation Gate',
    highlightRight: 'Atomic Inventory & Audit',
    icon: CheckCircle2,
    tone: 'text-[#087F75] bg-[#EAF4F2] border-[#087F75]/30',
  },
];

export const AiRescueWorkflowVisual: React.FC = () => {
  const [activeStep, setActiveStep] = useState(0);
  const current = RESCUE_WORKFLOW_STEPS[activeStep];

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
              className={`text-left p-4 rounded-[16px] border transition-all flex flex-col justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F75] ${
                active
                  ? 'bg-white border-[#5EEAD4] ring-2 ring-[#26A69A]/30 shadow-[0_10px_28px_rgba(8,20,38,0.28)] -translate-y-0.5'
                  : 'bg-[#1B3759]/85 border-white/15 text-white hover:bg-[#1E3F66] hover:-translate-y-0.5'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`p-2 rounded-[8px] border ${item.tone}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <span className={`font-mono text-xs font-bold ${active ? 'text-[#087F75]' : 'text-slate-300'}`}>{item.step}</span>
              </div>
              <div>
                <div className={`text-sm font-bold flex items-center justify-between gap-1 ${active ? 'text-[#142C49]' : 'text-white'}`}>
                  <span>{item.title}</span>
                  {idx < RESCUE_WORKFLOW_STEPS.length - 1 && (
                    <ArrowRight className={`w-3.5 h-3.5 hidden md:inline shrink-0 ${active ? 'text-[#087F75]' : 'text-[#5EEAD4]'}`} />
                  )}
                </div>
                <p className={`text-xs mt-1 leading-relaxed ${active ? 'text-slate-600' : 'text-slate-300'}`}>{item.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Expanded Visual Stage Explanation */}
      <div className="bg-[#1B3759]/90 border border-white/15 text-white rounded-[18px] p-6 grid lg:grid-cols-12 gap-6 items-center shadow-[0_12px_32px_rgba(8,20,38,0.28)]">
        <div className="lg:col-span-7 space-y-2">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[#4FD1C5]">
            <span>Stage {current.step} of 05</span>
            <span>•</span>
            <span>Illustrative Rescue Sequence</span>
          </div>
          <h3 className="font-display text-xl font-bold">{current.title}</h3>
          <p className="text-sm text-slate-300 leading-relaxed">{current.visualSummary}</p>
        </div>

        <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col gap-3 items-stretch sm:items-center lg:items-end justify-between">
          <div className="flex items-center gap-2 text-xs bg-white/10 border border-white/15 rounded-lg px-3.5 py-2.5 w-full justify-between">
            <span className="font-semibold text-[#EAF4F2]">{current.highlightLeft}</span>
            <ArrowRight className="w-4 h-4 text-[#4FD1C5] shrink-0" />
            <span className="font-mono text-[#5EEAD4]">{current.highlightRight}</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveStep((s) => (s + 1) % RESCUE_WORKFLOW_STEPS.length)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold transition-colors shrink-0"
          >
            {activeStep < RESCUE_WORKFLOW_STEPS.length - 1 ? 'Reveal Next Stage' : 'Restart Sequence'}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface FeatureDetail {
  id: string;
  title: string;
  shortDesc: string;
  whatItDoes: string;
  capabilities: string[];
  workflow: [string, string, string];
  icon: React.ComponentType<{ className?: string }>;
  featured?: boolean;
}

const FEATURES_LIST: FeatureDetail[] = [
  {
    id: 'stockout',
    title: 'Predictive Stockout Intelligence',
    shortDesc: 'Deterministic burn-rate and lead-time risk horizons across 3, 7, 15, and 30 days.',
    whatItDoes: 'Continuously evaluates usable on-hand stock (excluding reserved, damaged, quarantined, and expired batches) against weighted 7-day/30-day consumption and supplier lead times.',
    capabilities: ['Days of Stock Remaining formula', '3 / 7 / 15 / 30-day risk horizons', 'Insufficient-data guard (<3 days)'],
    workflow: ['Compute daily burn', 'Compare vs. lead time', 'Trigger actionable risk alert'],
    icon: ShieldAlert,
    featured: true,
  },
  {
    id: 'redistribution',
    title: 'Hospital-to-Hospital Redistribution',
    shortDesc: 'Atomic reserve, dispatch, and receipt lifecycle protecting donor hospital safety stock.',
    whatItDoes: 'Coordinates safe inter-hospital transfers with source approval, Central Admin clearance when required, batch reservation, dispatch, and destination receipt.',
    capabilities: ['Protects safety stock + 7d buffer', 'Prevents negative stock & duplicates', 'Atomic movement & audit logging'],
    workflow: ['Submit request', 'Source & Admin approve', 'Dispatch & reconcile receipt'],
    icon: ArrowUpRight,
    featured: true,
  },
  {
    id: 'explainable-ai',
    title: 'Explainable AI Recommendations',
    shortDesc: 'Grounded factors citing verified inventory only.',
    whatItDoes: 'Explains why each medicine is at risk using verified consumption spikes, safety-stock breaches, and delayed POs—never inventing quantities.',
    capabilities: ['Why is this medicine at risk? panel', 'Hospital & Admin AI assistants', 'Human confirmation required'],
    workflow: ['Read verified stock', 'Identify donor surplus', 'Propose confirmed transfer'],
    icon: Bot,
  },
  {
    id: 'criticality',
    title: 'Medicine Criticality',
    shortDesc: 'Configurable WHO Essential & Life-Saving tiers.',
    whatItDoes: 'Separates clinical importance (Life-Saving, WHO Essential, High Priority, Standard) from stockout probability.',
    capabilities: ['Dedicated Hospital page', 'Configurable matrix', 'Audit-logged updates'],
    workflow: ['Review medicine catalog', 'Assign clinical tier', 'Prioritize rescue queues'],
    icon: ShieldCheck,
  },
  {
    id: 'traceability',
    title: 'Medicine Batch Traceability',
    shortDesc: 'GS1 barcode parsing and recall quarantine blocking.',
    whatItDoes: 'Parses GTIN, batch, expiry, and serial identifiers and allows authorized staff to quarantine or recall affected lots.',
    capabilities: ['GS1 DataMatrix & manual entry', 'Full batch movement ledger', 'Blocks recalled stock transfers'],
    workflow: ['Scan or enter batch', 'Inspect hospital holdings', 'Quarantine & notify'],
    icon: Barcode,
  },
  {
    id: 'expiry',
    title: 'Expiry & FEFO Protection',
    shortDesc: '7/30/60/90-day tracking and expired lot blocks.',
    whatItDoes: 'Ranks batches by First-Expiry-First-Out (FEFO) and prevents expired or quarantined stock from ever being redistributed.',
    capabilities: ['5 expiry risk buckets', 'Value-at-risk calculation', 'Safe near-expiry routing'],
    workflow: ['Rank batches FEFO', 'Flag <90d stock', 'Route to high-burn wards'],
    icon: CalendarClock,
  },
  {
    id: 'supplier-warning',
    title: 'Supplier Early Warning',
    shortDesc: 'Delivery delay trends and single-source risk flags.',
    whatItDoes: 'Tracks delayed purchase orders, SLA performance, and medicines dependent on a single supplier.',
    capabilities: ['Delay trend detection', 'On-time SLA monitoring', 'Alternative supplier lookup'],
    workflow: ['Monitor active POs', 'Flag SLA deterioration', 'Surface backup suppliers'],
    icon: Truck,
  },
  {
    id: 'digital-twin',
    title: 'Network Digital Twin',
    shortDesc: 'Non-destructive multi-hospital stress simulations.',
    whatItDoes: 'Simulates 30%/50% demand surges, supplier failures, and seasonal spikes without touching real inventory.',
    capabilities: ['7 preset network scenarios', 'Before vs. After comparison', 'Clearly labeled SIMULATED'],
    workflow: ['Select stress preset', 'Adjust surge & delay', 'Inspect exposed nodes'],
    icon: FlaskConical,
  },
  {
    id: 'procurement',
    title: 'Procurement Intelligence',
    shortDesc: 'Prioritizes safe redistribution before new POs.',
    whatItDoes: 'Checks whether network surplus can cover a shortage before recommending an external supplier purchase order.',
    capabilities: ['Network-first sourcing check', 'Supplier price comparison', 'Authorized PO approval gate'],
    workflow: ['Check network surplus', 'Compare supplier offers', 'Draft PO for approval'],
    icon: ShoppingCart,
  },
  {
    id: 'audit',
    title: 'Audit & Accountability',
    shortDesc: 'Append-only audit trail and data quality checks.',
    whatItDoes: 'Records every sensitive inventory, transfer, recall, and governance action and flags missing batch metadata.',
    capabilities: ['Immutable audit_logs', 'Missing batch/expiry detection', 'CSV governance exports'],
    workflow: ['Capture actor & reason', 'Detect data gaps', 'Export compliance logs'],
    icon: Activity,
  },
];

export const FeatureHighlightsSection: React.FC = () => {
  const [selectedFeature, setSelectedFeature] = useState<FeatureDetail | null>(null);

  useEffect(() => {
    if (!selectedFeature) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedFeature(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [selectedFeature]);

  const featured = FEATURES_LIST.filter((f) => f.featured);
  const supporting = FEATURES_LIST.filter((f) => !f.featured);

  return (
    <div className="space-y-6">
      {/* 2 Large Featured Editorial Blocks */}
      <div className="grid lg:grid-cols-2 gap-5">
        {featured.map((f) => {
          const Icon = f.icon;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setSelectedFeature(f)}
              className="group text-left bg-[#142C49] text-white rounded-[18px] border border-white/15 p-6 sm:p-7 shadow-[0_10px_28px_rgba(20,44,73,0.16)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_16px_36px_rgba(20,44,73,0.24)] flex flex-col justify-between gap-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F75]"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="w-11 h-11 rounded-lg bg-[#087F75]/25 border border-[#087F75] text-[#4FD1C5] flex items-center justify-center transition-transform duration-200 group-hover:scale-110">
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#5EEAD4]">
                  Core Pillar
                </span>
              </div>
              <div>
                <h3 className="font-display text-xl font-bold">{f.title}</h3>
                <p className="text-sm text-slate-300 mt-2 leading-relaxed">{f.shortDesc}</p>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#4FD1C5] group-hover:translate-x-1 transition-transform">
                Explore Feature <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* 8 Supporting Interactive Capabilities */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {supporting.map((f) => {
          const Icon = f.icon;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setSelectedFeature(f)}
              className="group text-left bg-[#F1F6F9] hover:bg-white border border-[#DCE6EC] hover:border-[#087F75]/60 rounded-[16px] p-5 shadow-[0_4px_14px_rgba(20,44,73,0.05)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_10px_24px_rgba(20,44,73,0.10)] flex flex-col justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F75]"
            >
              <div className="space-y-3">
                <div className="w-9 h-9 rounded-lg bg-[#EAF4F2] text-[#087F75] flex items-center justify-center transition-transform duration-200 group-hover:scale-110">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#142C49]">{f.title}</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{f.shortDesc}</p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#087F75] group-hover:translate-x-0.5 transition-transform">
                Explore Feature <ArrowRight className="w-3 h-3" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Expanded Feature Detail Modal */}
      {selectedFeature && (
        <div
          className="fixed inset-0 z-50 bg-[#0E1F35]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={selectedFeature.title}
          onClick={() => setSelectedFeature(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-elevated max-w-2xl w-full p-6 space-y-5 animate-nexus-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#EAF4F2] text-[#087F75] flex items-center justify-center shrink-0">
                  <selectedFeature.icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#087F75] font-bold">
                    MediNexus AI Capability
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#142C49]">{selectedFeature.title}</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFeature(null)}
                aria-label="Close feature details"
                className="p-2 rounded-full border border-slate-200 text-slate-500 hover:text-[#142C49] hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">{selectedFeature.whatItDoes}</p>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="bg-[#F4F6F9] rounded-lg p-4 space-y-2">
                <div className="text-xs font-bold text-[#142C49] uppercase">Main Functionality</div>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {selectedFeature.capabilities.map((cap) => (
                    <li key={cap} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#087F75] shrink-0" />
                      {cap}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#EAF4F2]/60 border border-[#087F75]/25 rounded-lg p-4 space-y-2">
                <div className="text-xs font-bold text-[#087F75] uppercase">Example Workflow</div>
                <ol className="space-y-1.5 text-xs text-[#142C49]">
                  {selectedFeature.workflow.map((step, i) => (
                    <li key={step} className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-[#142C49] text-white text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                        {i + 1}
                      </span>
                      <span className="font-medium">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setSelectedFeature(null)}
                className="px-4 py-2 rounded-full border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#087F75] hover:bg-[#06665E] text-white text-xs font-semibold"
              >
                Sign In to Hospital Workspace <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
