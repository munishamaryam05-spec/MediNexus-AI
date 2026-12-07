import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Barcode,
  Bot,
  Building2,
  CalendarClock,
  CheckCircle2,
  FlaskConical,
  Mail,
  MapPin,
  Phone,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import {
  AiRescueWorkflowVisual,
  HeroCommandIllustration,
  ProductShowcaseSection,
} from '@/components/LandingVisuals';

export const LandingPage: React.FC = () => {
  const { registerHospitalRequest } = useData();
  const [showRegister, setShowRegister] = useState(false);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    code: '',
    city: '',
    state: '',
    region: 'West',
    bed_capacity: 250,
    icu_beds: 30,
    contact_email: '',
    contact_phone: '',
    license_number: '',
  });

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const hosp = registerHospitalRequest(form);
    setSubmittedCode(hosp.code);
    setForm({
      name: '',
      code: '',
      city: '',
      state: '',
      region: 'West',
      bed_capacity: 250,
      icu_beds: 30,
      contact_email: '',
      contact_phone: '',
      license_number: '',
    });
  };

  const openOnboarding = () => {
    setSubmittedCode(null);
    setShowRegister(true);
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-[#142C49] flex flex-col">
      {/* Sticky Navigation Bar — Hospital Sign In ONLY (no public Admin login) */}
      <header className="bg-white/95 backdrop-blur border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-[#142C49] flex items-center justify-center text-white font-bold text-base">
              M
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg tracking-tight text-[#142C49]">MediNexus AI</span>
              <span className="hidden sm:inline-block text-[11px] font-semibold text-[#087F75] bg-[#EAF4F2] px-2 py-0.5 rounded border border-[#087F75]/20">
                Clinical Supply Network
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#about" className="hover:text-[#142C49] transition-colors">About</a>
            <a href="#capabilities" className="hover:text-[#142C49] transition-colors">Capabilities</a>
            <a href="#contact" className="hover:text-[#142C49] transition-colors">Contact</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={openOnboarding}
              className="hidden sm:inline-flex items-center px-3.5 py-2 rounded border border-slate-300 bg-white hover:bg-[#EAF4F2]/60 text-xs font-semibold text-[#142C49] transition-colors"
            >
              Register Hospital
            </button>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#087F75] hover:bg-[#06665E] text-white text-sm font-semibold transition-colors"
            >
              Hospital Sign In
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* 1. Asymmetric Hero Section */}
      <section className="bg-[#142C49] text-white border-b border-[#0E1F35]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-[#087F75]/25 border border-[#087F75] text-xs font-semibold tracking-wider uppercase text-[#EAF4F2]">
              Intelligent Clinical Supply Network
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.12]">
              Every Hospital Connected. Every Critical Medicine Within Reach.
            </h1>

            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              MediNexus AI predicts medicine shortages, discovers safe surplus across participating hospitals and coordinates intelligent redistribution before patients are affected.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-3 rounded bg-[#087F75] hover:bg-[#06665E] text-white font-semibold text-sm transition-colors"
              >
                Hospital Sign In
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={openOnboarding}
                className="inline-flex items-center gap-2 px-5 py-3 rounded border border-white/25 hover:bg-white/10 text-white font-semibold text-sm transition-colors"
              >
                Request Hospital Onboarding
              </button>
            </div>

            {/* Trust / Technology Indicator Row (Actual Implemented Capabilities) */}
            <div className="pt-4 border-t border-white/15 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {[
                { label: 'Deterministic Forecast', sub: 'Burn & Lead Time' },
                { label: 'FEFO Protection', sub: 'Expiry Guarded' },
                { label: 'Safety-Stock Floor', sub: 'Donor Protected' },
                { label: 'Row-Level Isolation', sub: 'Audit Logged' },
              ].map((item) => (
                <div key={item.label}>
                  <div className="font-semibold text-[#EAF4F2]">{item.label}</div>
                  <div className="text-[11px] text-slate-400">{item.sub}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeroCommandIllustration />
          </div>
        </div>
      </section>

      {/* 2. Network Visualisation Section */}
      <section id="about" className="bg-white border-b border-slate-200 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#087F75]">
                Multi-Hospital Coordination Architecture
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#142C49] mt-1">
                From Isolated Pharmacies to a Coordinated Supply Network
              </h2>
            </div>
            <span className="text-xs font-mono px-2.5 py-1 rounded bg-[#F4F6F9] border border-slate-200 text-slate-600">
              Illustrative Network Demonstration (Not a Live Map)
            </span>
          </div>

          <div className="bg-[#F4F6F9] border border-slate-200 rounded-md p-6 grid md:grid-cols-3 gap-6 items-center">
            {/* Donor Node */}
            <div className="bg-white border border-slate-200 border-l-4 border-l-[#087F75] rounded p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#087F75] uppercase">
                <span>Participating Donor Node</span>
                <span>Surplus Verified</span>
              </div>
              <div className="font-bold text-sm text-[#142C49]">Partner Hospital Pharmacy</div>
              <p className="text-xs text-slate-600">
                Holds valid non-expired stock above its safety stock + 7-day demand buffer.
              </p>
            </div>

            {/* Central Intelligence */}
            <div className="bg-[#142C49] text-white rounded p-5 text-center space-y-2 relative">
              <div className="text-[11px] font-mono uppercase text-[#EAF4F2]">Central Network Intelligence</div>
              <div className="font-bold text-base">Safe Transferable Calculation</div>
              <div className="flex items-center justify-center gap-2 text-xs text-slate-300">
                <span>Source Approval</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#087F75]" />
                <span>Dispatch</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#087F75]" />
                <span>Receipt</span>
              </div>
            </div>

            {/* Receiving Node */}
            <div className="bg-white border border-slate-200 border-l-4 border-l-[#D84F54] rounded p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#D84F54] uppercase">
                <span>Shortage Alert Node</span>
                <span>Rescue Target</span>
              </div>
              <div className="font-bold text-sm text-[#142C49]">Hospital Experiencing Shortage</div>
              <p className="text-xs text-slate-600">
                Receives verified batch stock before clinical stockout occurs, with full audit trail.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Core Platform Workflow: PREDICT -> DISCOVER -> REDISTRIBUTE -> PREVENT */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
        <div className="max-w-2xl">
          <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#087F75]">
            Core Clinical Supply Loop
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#142C49] mt-1">
            PREDICT → DISCOVER → REDISTRIBUTE → PREVENT
          </h2>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* PREDICT */}
          <div className="bg-white border border-slate-200 rounded-md p-6 shadow-card grid sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-5 bg-[#142C49] text-white rounded p-4 space-y-2">
              <div className="text-[10px] font-mono uppercase text-[#EAF4F2]">01 • PREDICT</div>
              <div className="flex items-end gap-1.5 h-14 pt-2">
                <div className="flex-1 bg-[#087F75] h-12 rounded-t" />
                <div className="flex-1 bg-[#087F75] h-10 rounded-t" />
                <div className="flex-1 bg-[#D97736] h-6 rounded-t" />
                <div className="flex-1 bg-[#D84F54] h-3 rounded-t" />
              </div>
              <div className="text-[11px] font-mono text-[#F87171]">Alert: ≤3d Remaining</div>
            </div>
            <div className="sm:col-span-7 space-y-2">
              <h3 className="text-lg font-bold text-[#142C49]">PREDICT</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Predict upcoming medicine shortages using consumption trends, available stock and supplier lead times.
              </p>
            </div>
          </div>

          {/* DISCOVER */}
          <div className="bg-white border border-slate-200 rounded-md p-6 shadow-card grid sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-5 bg-[#EAF4F2] border border-[#087F75]/30 rounded p-4 space-y-2">
              <div className="text-[10px] font-mono uppercase text-[#087F75] font-bold">02 • DISCOVER</div>
              <div className="space-y-1.5 text-[11px]">
                <div className="bg-white px-2 py-1 rounded border border-slate-200 flex justify-between">
                  <span>Hospital B</span>
                  <span className="font-mono font-bold text-[#087F75]">Surplus</span>
                </div>
                <div className="bg-white px-2 py-1 rounded border border-slate-200 flex justify-between">
                  <span>Safety Floor</span>
                  <span className="font-mono text-slate-500">Protected</span>
                </div>
              </div>
            </div>
            <div className="sm:col-span-7 space-y-2">
              <h3 className="text-lg font-bold text-[#142C49]">DISCOVER</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Discover potential surplus stock across the hospital network without compromising donor hospital safety.
              </p>
            </div>
          </div>

          {/* REDISTRIBUTE */}
          <div className="bg-white border border-slate-200 rounded-md p-6 shadow-card grid sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-5 bg-[#F4F6F9] border border-slate-200 rounded p-4 space-y-2">
              <div className="text-[10px] font-mono uppercase text-[#142C49] font-bold">03 • REDISTRIBUTE</div>
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="px-2 py-1 rounded bg-white border border-slate-200">Source</span>
                <ArrowRight className="w-4 h-4 text-[#087F75]" />
                <span className="px-2 py-1 rounded bg-[#087F75] text-white">Receipt</span>
              </div>
              <div className="text-[10px] font-mono text-slate-500">Reserve → Dispatch → Reconcile</div>
            </div>
            <div className="sm:col-span-7 space-y-2">
              <h3 className="text-lg font-bold text-[#142C49]">REDISTRIBUTE</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Coordinate human-approved, safe hospital-to-hospital medicine redistribution.
              </p>
            </div>
          </div>

          {/* PREVENT */}
          <div className="bg-white border border-slate-200 rounded-md p-6 shadow-card grid sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-5 bg-[#FEF3EB] border border-[#D97736]/30 rounded p-4 space-y-2">
              <div className="text-[10px] font-mono uppercase text-[#D97736] font-bold">04 • PREVENT</div>
              <div className="flex gap-1 text-[10px] font-mono">
                <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200">7d</span>
                <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200">30d</span>
                <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200">60d</span>
                <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200">90d</span>
              </div>
              <div className="text-[11px] font-semibold text-[#142C49]">FEFO Batch Priority</div>
            </div>
            <div className="sm:col-span-7 space-y-2">
              <h3 className="text-lg font-bold text-[#142C49]">PREVENT</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Identify expiry risks and support better stock utilisation through FEFO-based monitoring.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Interactive Product Showcase */}
      <section className="bg-white border-y border-slate-200 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="max-w-2xl">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#087F75]">
              Platform Workspaces
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#142C49] mt-1">
              Built for Hospital Pharmacies and Central Network Command
            </h2>
          </div>
          <ProductShowcaseSection />
        </div>
      </section>

      {/* 5. AI Network Rescue Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
        <div className="max-w-2xl">
          <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#087F75]">
            AI Network Rescue Centre
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#142C49] mt-1">
            When One Hospital Faces a Shortage, The Network Responds.
          </h2>
        </div>
        <AiRescueWorkflowVisual />
      </section>

      {/* 6. Balanced Feature Highlights Grid */}
      <section id="capabilities" className="bg-white border-y border-slate-200 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-2xl">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#087F75]">
              Platform Capabilities
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#142C49] mt-1">
              Ten Integrated Clinical Supply Safeguards
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { icon: ShieldAlert, title: 'Predictive Stockout Intelligence', desc: 'Deterministic burn-rate and lead-time risk horizons.', span: 'lg:col-span-2' },
              { icon: Bot, title: 'Explainable AI Recommendations', desc: 'Grounded factors citing verified inventory only.', span: '' },
              { icon: ShieldCheck, title: 'Medicine Criticality Monitoring', desc: 'Configurable WHO Essential & Life-Saving tiers.', span: '' },
              { icon: Barcode, title: 'Medicine Batch Traceability', desc: 'GS1 barcode parsing and recall quarantine blocking.', span: '' },
              { icon: CalendarClock, title: 'Smart Expiry & FEFO Protection', desc: '7/30/60/90-day tracking and expired lot blocks.', span: '' },
              { icon: ArrowUpRight, title: 'Hospital-to-Hospital Redistribution', desc: 'Atomic reserve, dispatch, and receipt lifecycle.', span: 'lg:col-span-2' },
              { icon: Truck, title: 'Supplier Early Warning', desc: 'Delivery delay trends and single-source risk flags.', span: '' },
              { icon: FlaskConical, title: 'Network Digital Twin', desc: 'Non-destructive multi-hospital stress simulations.', span: '' },
              { icon: ShoppingCart, title: 'Procurement Intelligence', desc: 'Prioritizes safe redistribution before new POs.', span: '' },
              { icon: Activity, title: 'Audit & Accountability', desc: 'Append-only audit trail and data quality checks.', span: '' },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className={`bg-[#F4F6F9] border border-slate-200 rounded-md p-4 hover:border-[#087F75] transition-colors ${f.span}`}
                >
                  <div className="w-8 h-8 rounded bg-white border border-slate-200 text-[#087F75] flex items-center justify-center mb-3">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-sm text-[#142C49]">{f.title}</h3>
                  <p className="text-xs text-slate-600 mt-1">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. Intended Impact Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#087F75]">
              Healthcare Resilience Goals
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#142C49] mt-1">
              Designed for Clinical Reliability &amp; Zero-Waste Stewardship
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Platform distinguishes actual recorded outcomes from modeled estimates and simulations.
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            'Prevent avoidable stock shortages',
            'Improve medicine availability',
            'Reduce medicine wastage',
            'Support responsible redistribution',
            'Strengthen hospital coordination',
          ].map((goal, idx) => (
            <div key={goal} className="bg-white border border-slate-200 border-t-2 border-t-[#087F75] rounded-md p-4 shadow-card">
              <div className="text-[11px] font-mono text-[#087F75] font-bold">GOAL 0{idx + 1}</div>
              <div className="text-sm font-bold text-[#142C49] mt-1.5">{goal}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 8. Bold Final Call to Action */}
      <section className="bg-[#142C49] text-white border-t border-[#0E1F35] py-14">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            Build a More Connected and Resilient Medicine Supply Network.
          </h2>
          <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto">
            Bring hospital pharmacies together through predictive intelligence, safe redistribution and coordinated supply management.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-5 py-3 rounded bg-[#087F75] hover:bg-[#06665E] text-white font-semibold text-sm transition-colors"
            >
              Hospital Sign In
              <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={openOnboarding}
              className="inline-flex items-center gap-2 px-5 py-3 rounded border border-white/25 hover:bg-white/10 text-white font-semibold text-sm transition-colors"
            >
              Request Hospital Onboarding
            </button>
          </div>
        </div>
      </section>

      {/* 9. Contact Footer */}
      <footer id="contact" className="bg-white border-t border-slate-200 py-10 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-3 gap-8">
          <div>
            <div className="font-bold text-base text-[#142C49] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#087F75]" /> MediNexus AI Network
            </div>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Multi-Hospital Medicine Supply, Stockout Prediction and Redistribution Network.
            </p>
          </div>
          <div className="space-y-2 text-xs text-slate-600">
            <div className="font-semibold text-[#142C49]">Network Operations Desk</div>
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#087F75]" />
              <span>support@medinexus.ai</span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-[#087F75]" />
              <span>+91-22-4890-7100 (24×7 Emergency Pharmacy Desk)</span>
            </div>
          </div>
          <div className="space-y-2 text-xs text-slate-600">
            <div className="font-semibold text-[#142C49]">Headquarters</div>
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#087F75]" />
              <span>HealthTech Innovation Corridor, Mumbai, India</span>
            </div>
            <div className="flex items-center gap-2 text-[#087F75] font-medium">
              <TrendingUp className="w-4 h-4" />
              <span>PREDICT → DISCOVER → REDISTRIBUTE → PREVENT</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Preserved Hospital Registration Request Modal */}
      {showRegister && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-lg font-bold text-[#142C49]">Hospital Network Onboarding Request</h3>
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="text-sm text-slate-500 hover:text-[#142C49]"
              >
                Close
              </button>
            </div>

            {submittedCode ? (
              <div className="py-6 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#087F75] mx-auto" />
                <div className="font-semibold text-[#142C49]">Registration Request Submitted</div>
                <p className="text-sm text-slate-600">
                  Hospital code <span className="font-mono font-semibold">{submittedCode}</span> is now pending
                  Central Network Administrator verification and activation.
                </p>
                <button
                  type="button"
                  onClick={() => setShowRegister(false)}
                  className="mt-2 px-4 py-2 rounded bg-[#142C49] text-white text-sm font-semibold"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Hospital Name</label>
                    <input
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                      placeholder="e.g. Sahyadri Medical Centre"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Hospital Code</label>
                    <input
                      required
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                      placeholder="PUN-SMC-07"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">License Number</label>
                    <input
                      required
                      value={form.license_number}
                      onChange={(e) => setForm({ ...form, license_number: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                      placeholder="MH-HOSP-2025-1102"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">City</label>
                    <input
                      required
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">State</label>
                    <input
                      required
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Official Email</label>
                    <input
                      type="email"
                      required
                      value={form.contact_email}
                      onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
                    <input
                      required
                      value={form.contact_phone}
                      onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                    />
                  </div>
                </div>
                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRegister(false)}
                    className="px-4 py-2 rounded border border-slate-300 text-slate-700 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded bg-[#087F75] text-white font-semibold"
                  >
                    Submit Onboarding Request
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
