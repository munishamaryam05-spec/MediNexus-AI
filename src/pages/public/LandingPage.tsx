import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bot,
  Building2,
  CalendarClock,
  CheckCircle2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useData } from '@/contexts/DataContext';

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

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-[#142C49] flex flex-col">
      {/* Top Navbar — Hospital Sign In ONLY */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-[#142C49] flex items-center justify-center text-white font-bold text-base">
              M
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-[#142C49]">MediNexus AI</span>
              <span className="hidden sm:inline-block ml-2 text-xs font-medium text-[#087F75] bg-[#EAF4F2] px-2 py-0.5 rounded">
                Clinical Supply Network
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#about" className="hover:text-[#142C49]">About</a>
            <a href="#features" className="hover:text-[#142C49]">Capabilities</a>
            <a href="#contact" className="hover:text-[#142C49]">Contact</a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setSubmittedCode(null);
                setShowRegister(true);
              }}
              className="hidden sm:inline-flex items-center px-3.5 py-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142C49] transition-colors"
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

      {/* Hero Section */}
      <section className="bg-[#142C49] text-white border-b border-[#0E1F35]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-22 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-white/10 border border-white/15 text-xs font-semibold tracking-wider uppercase text-[#EAF4F2] mb-5">
              PREDICT → DISCOVER → REDISTRIBUTE → PREVENT
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight">
              Intelligent Multi-Hospital Medicine Supply &amp; Stockout Prevention Network
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              MediNexus AI connects hospital pharmacies to predict critical medicine shortages days before they occur,
              discover verified surplus across partner institutions, and coordinate safe FEFO redistribution.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-3 rounded bg-[#087F75] hover:bg-[#06665E] text-white font-semibold text-sm transition-colors"
              >
                Hospital Sign In
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                onClick={() => {
                  setSubmittedCode(null);
                  setShowRegister(true);
                }}
                className="inline-flex items-center gap-2 px-5 py-3 rounded border border-white/25 hover:bg-white/10 text-white font-semibold text-sm transition-colors"
              >
                Request Hospital Onboarding
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-[#0E1F35] border border-white/15 rounded-md p-6 shadow-elevated space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#EAF4F2]">
                  Core Clinical Supply Loop
                </span>
                <span className="text-[11px] font-mono text-emerald-300">ZERO-WASTE PROTOCOL</span>
              </div>
              {[
                { step: '01 PREDICT', title: 'Deterministic Stockout Engine', desc: 'Tracks daily burn, 7d/30d trends, lead times & safety floors.' },
                { step: '02 DISCOVER', title: 'Verified Network Search', desc: 'AI Assistant surfaces surplus at partner hospitals without risking their safety stock.' },
                { step: '03 REDISTRIBUTE', title: 'Atomic Transfer Workflow', desc: 'Source approval, central clearance, stock reservation, dispatch & receipt.' },
                { step: '04 PREVENT', title: 'FEFO Expiry Protection', desc: 'Blocks expired/quarantined batches and routes near-expiry stock to high-burn wards.' },
              ].map((item) => (
                <div key={item.step} className="flex items-start gap-3">
                  <span className="px-2 py-0.5 rounded bg-[#087F75]/30 border border-[#087F75] text-[11px] font-mono font-semibold text-[#EAF4F2] shrink-0">
                    {item.step}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-white">{item.title}</div>
                    <div className="text-xs text-slate-300 mt-0.5">{item.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* About & Features */}
      <section id="about" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="max-w-3xl">
          <h2 className="text-2xl font-bold text-[#142C49]">About MediNexus AI</h2>
          <p className="mt-3 text-slate-600 leading-relaxed">
            Hospital pharmacies often face simultaneous crises: life-saving drugs running out in one ICU while identical
            batches sit near expiry in a neighboring facility. MediNexus AI provides role-isolated hospital workspaces
            governed by strict row-level security, deterministic forecasting, and verified AI decision support.
          </p>
        </div>

        <div id="features" className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            {
              icon: Activity,
              title: 'Stockout Intelligence',
              desc: 'Calculates Days of Stock Remaining, detects unusual consumption spikes, and flags insufficient data honestly.',
            },
            {
              icon: CalendarClock,
              title: 'FEFO Expiry Management',
              desc: 'Tracks batches across 7, 30, 60, and 90-day windows and prevents redistribution of expired or quarantined stock.',
            },
            {
              icon: Bot,
              title: 'Grounded AI Assistants',
              desc: 'Role-aware Hospital & Network AI assistants that only cite verified inventory quantities and never auto-approve transfers.',
            },
            {
              icon: Building2,
              title: 'Isolated Hospital Workspaces',
              desc: 'Every hospital manages its own master inventory, batches, consumption, staff, and procurement independently.',
            },
            {
              icon: TrendingUp,
              title: 'Demand & Procurement Intelligence',
              desc: 'Prioritizes safe inter-hospital redistribution before recommending new supplier purchase orders.',
            },
            {
              icon: ShieldCheck,
              title: 'Immutable Audit & Data Quality',
              desc: 'Detects missing batch numbers or stale records and logs every sensitive action with actor, timestamp, and reason.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div key={feat.title} className="bg-white border border-slate-200 rounded-md p-5 shadow-card">
                <div className="w-9 h-9 rounded bg-[#EAF4F2] text-[#087F75] flex items-center justify-center mb-3">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-semibold text-base text-[#142C49]">{feat.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="bg-white border-t border-slate-200 py-12 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-3 gap-8">
          <div>
            <div className="font-bold text-lg text-[#142C49]">MediNexus AI Network</div>
            <p className="mt-2 text-sm text-slate-600">
              National Healthcare Supply Resilience &amp; Pharmacy Coordination Platform.
            </p>
          </div>
          <div className="space-y-2 text-sm text-slate-600">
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
          <div className="space-y-2 text-sm text-slate-600">
            <div className="font-semibold text-[#142C49]">Headquarters</div>
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#087F75]" />
              <span>HealthTech Innovation Corridor, Mumbai, India</span>
            </div>
          </div>
        </div>
      </section>

      {/* Hospital Registration Request Modal */}
      {showRegister && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md border border-slate-200 shadow-elevated max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-lg font-bold text-[#142C49]">Hospital Network Onboarding Request</h3>
              <button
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
