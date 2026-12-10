import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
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
import {
  AiRescueWorkflowVisual,
  FeatureHighlightsSection,
  HeroCommandIllustration,
  ProductShowcaseSection,
} from '@/components/LandingVisuals';

export const LandingPage: React.FC = () => {
  const { submitHospitalOnboarding } = useData();
  const [showRegister, setShowRegister] = useState(false);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [regError, setRegError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    facility_type: 'hospital' as 'hospital' | 'clinic',
    name: '',
    code: '',
    address: '',
    city: '',
    state: '',
    country: 'India',
    region: 'West',
    bed_capacity: 250,
    icu_beds: 30,
    hospital_type: 'Multispeciality Hospital',
    available_departments: 'Emergency, ICU, General Medicine, Pharmacy',
    has_pharmacy: true,
    clinic_category: 'Primary & Urgent Care Clinic',
    consultation_facilities: 'Outpatient Consultation Suites',
    available_services: 'General Consultation, Immunization, Dispensary',
    contact_email: '',
    contact_phone: '',
    license_number: '',
    admin_name: '',
    admin_email: '',
    admin_phone: '',
    notes: '',
  });

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setSubmitting(true);
    try {
      const res = await submitHospitalOnboarding({
        facility_type: form.facility_type,
        name: form.name,
        code: form.code,
        address: form.address,
        city: form.city,
        state: form.state,
        country: form.country,
        region: form.region,
        bed_capacity: form.facility_type === 'hospital' ? form.bed_capacity : 0,
        icu_beds: form.facility_type === 'hospital' ? form.icu_beds : 0,
        hospital_type: form.facility_type === 'hospital' ? form.hospital_type : undefined,
        available_departments:
          form.facility_type === 'hospital'
            ? form.available_departments.split(',').map((s) => s.trim()).filter(Boolean)
            : undefined,
        has_pharmacy: form.has_pharmacy,
        clinic_category: form.facility_type === 'clinic' ? form.clinic_category : undefined,
        consultation_facilities: form.facility_type === 'clinic' ? form.consultation_facilities : undefined,
        available_services:
          form.facility_type === 'clinic'
            ? form.available_services.split(',').map((s) => s.trim()).filter(Boolean)
            : undefined,
        contact_email: form.contact_email,
        contact_phone: form.contact_phone,
        license_number: form.license_number,
        admin_name: form.admin_name,
        admin_email: form.admin_email,
        admin_phone: form.admin_phone,
        notes: form.notes,
      });
      if (!res.ok || !res.hospital) {
        setRegError(res.error ?? 'Unable to submit registration request.');
        return;
      }
      setSubmittedCode(res.hospital.code);
    } finally {
      setSubmitting(false);
    }
    setForm({
      facility_type: 'hospital',
      name: '',
      code: '',
      address: '',
      city: '',
      state: '',
      country: 'India',
      region: 'West',
      bed_capacity: 250,
      icu_beds: 30,
      hospital_type: 'Multispeciality Hospital',
      available_departments: 'Emergency, ICU, General Medicine, Pharmacy',
      has_pharmacy: true,
      clinic_category: 'Primary & Urgent Care Clinic',
      consultation_facilities: 'Outpatient Consultation Suites',
      available_services: 'General Consultation, Immunization, Dispensary',
      contact_email: '',
      contact_phone: '',
      license_number: '',
      admin_name: '',
      admin_email: '',
      admin_phone: '',
      notes: '',
    });
  };

  const openOnboarding = () => {
    setSubmittedCode(null);
    setShowRegister(true);
  };

  return (
    <div className="min-h-screen bg-[#F1F6F9] text-[#142C49] flex flex-col">
      {/* Sticky Navigation Bar — Hospital Sign In ONLY (no public Admin login) */}
      <header className="bg-white/95 backdrop-blur border-b border-[#DCE6EC] sticky top-0 z-30">
        <div className="w-[93%] max-w-[1320px] mx-auto h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-[#142C49] flex items-center justify-center text-white font-bold text-base">
              M
            </div>
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-lg tracking-tight text-[#142C49]">MediNexus AI</span>
              <span className="hidden sm:inline-block text-[11px] font-semibold text-[#087F75] bg-[#EAF4F2] px-2.5 py-0.5 rounded-[6px] border border-[#087F75]/20">
                Clinical Supply Network
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <a href="#about" className="hover:text-[#142C49] transition-colors">About</a>
            <a href="#capabilities" className="hover:text-[#142C49] transition-colors">Capabilities</a>
            <a href="#contact" className="hover:text-[#142C49] transition-colors">Contact</a>
          </nav>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={openOnboarding}
              className="hidden sm:inline-flex items-center text-xs font-semibold text-slate-600 hover:text-[#142C49] transition-colors"
            >
              Register Your Hospital
            </button>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#087F75] hover:bg-[#06665E] text-white text-xs sm:text-sm font-semibold transition-all shadow-[0_4px_12px_rgba(8,127,117,0.22)]"
            >
              Hospital Sign In
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* 1. Hero: Deep Navy */}
      <section className="bg-[#142C49] text-white overflow-hidden relative">
        <div className="w-[93%] max-w-[1320px] mx-auto py-16 sm:py-20 lg:py-24 grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-7">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono font-semibold tracking-[0.16em] uppercase text-[#5EEAD4]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#26A69A]" />
              INTELLIGENT CLINICAL SUPPLY NETWORK
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-[-0.025em] leading-[1.08] max-w-xl">
              Every Hospital
              <br />
              Connected.
              <span className="block mt-2">
                Every <span className="text-[#4FD1C5]">Critical Medicine</span>
                <br />
                Within Reach.
              </span>
            </h1>

            <p className="text-[17px] sm:text-lg text-slate-300 leading-[1.65] max-w-xl">
              MediNexus AI predicts medicine shortages, discovers safe surplus across participating hospitals and coordinates intelligent redistribution before patients are affected.
            </p>

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-[12px] bg-[#087F75] hover:bg-[#06665E] text-white font-semibold text-sm transition-all shadow-[0_8px_20px_rgba(8,127,117,0.3)]"
              >
                Hospital Sign In
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={openOnboarding}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-[10px] border border-white/20 hover:bg-white/10 text-sm font-medium text-[#EAF4F2] hover:text-white transition-colors"
              >
                Request Hospital Onboarding
                <ArrowUpRight className="w-4 h-4 text-[#4FD1C5]" />
              </button>
            </div>

            <div className="pt-5 border-t border-white/10 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
              {[
                { icon: TrendingUp, label: 'Deterministic Forecast' },
                { icon: CalendarClock, label: 'FEFO Protection' },
                { icon: ShieldCheck, label: 'Safety-Stock Floor' },
                { icon: Activity, label: 'Row-Level Isolation' },
              ].map((item, idx) => {
                const Icon = item.icon;
                return (
                  <span key={item.label} className="inline-flex items-center gap-1.5">
                    {idx > 0 && <span className="text-white/25 mr-2 hidden sm:inline">•</span>}
                    <Icon className="w-3.5 h-3.5 text-[#4FD1C5]" />
                    <span className="font-medium text-[#EAF4F2]">{item.label}</span>
                  </span>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeroCommandIllustration />
          </div>
        </div>

        {/* Subtle Curved Transition into Cool Ice Blue */}
        <div className="w-full overflow-hidden leading-none">
          <svg viewBox="0 0 1440 48" preserveAspectRatio="none" className="w-full h-8 sm:h-12 fill-[#F1F6F9]">
            <path d="M0,48 L0,16 Q720,56 1440,16 L1440,48 Z" />
          </svg>
        </div>
      </section>

      {/* 2. Network Architecture: Cool Ice Blue (#F1F6F9) */}
      <section id="about" className="bg-[#F1F6F9] py-14 sm:py-18">
        <div className="w-[93%] max-w-[1320px] mx-auto space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <span className="text-xs font-mono font-semibold uppercase tracking-[0.14em] text-[#087F75]">
                Multi-Hospital Coordination Architecture
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#142C49] mt-2 leading-tight">
                From Isolated Pharmacies to a Coordinated Supply Network
              </h2>
            </div>
            <span className="text-xs font-mono px-3 py-1 rounded-[8px] bg-white border border-[#DCE6EC] text-slate-600">
              Illustrative Network Demonstration (Not a Live Map)
            </span>
          </div>

          <div className="grid md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-4 bg-white rounded-[18px] border border-[#DCE6EC] p-6 shadow-[0_8px_24px_rgba(20,44,73,0.08)] border-l-4 border-l-[#087F75] space-y-2">
              <div className="text-[11px] font-mono font-bold text-[#087F75] uppercase">
                Participating Donor Node
              </div>
              <div className="font-display text-lg font-bold text-[#142C49]">Partner Hospital Pharmacy</div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Holds valid non-expired stock above its safety stock + 7-day demand buffer.
              </p>
            </div>

            <div className="md:col-span-4 bg-[#142C49] text-white rounded-[18px] border border-white/15 p-7 text-center space-y-3 shadow-[0_12px_32px_rgba(20,44,73,0.18)]">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#5EEAD4]">
                Central Network Intelligence
              </div>
              <div className="font-display text-xl font-bold">Safe Transferable Calculation</div>
              <div className="flex items-center justify-center gap-2 text-xs text-slate-300 pt-1">
                <span>Source Approval</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#5EEAD4]" />
                <span>Dispatch</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#5EEAD4]" />
                <span>Receipt</span>
              </div>
            </div>

            <div className="md:col-span-4 bg-white rounded-[18px] border border-[#DCE6EC] p-6 shadow-[0_8px_24px_rgba(20,44,73,0.08)] border-l-4 border-l-[#D84F54] space-y-2">
              <div className="text-[11px] font-mono font-bold text-[#D84F54] uppercase">
                Shortage Alert Node
              </div>
              <div className="font-display text-lg font-bold text-[#142C49]">Hospital Experiencing Shortage</div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Receives verified batch stock before clinical stockout occurs, with full audit trail.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Predict–Discover–Redistribute–Prevent: White (#FFFFFF) */}
      <section className="bg-white py-16">
        <div className="w-[93%] max-w-[1320px] mx-auto space-y-10">
          <div className="max-w-2xl">
            <span className="text-xs font-mono font-semibold uppercase tracking-[0.14em] text-[#087F75]">
              Core Clinical Supply Loop
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#142C49] mt-2">
              PREDICT → DISCOVER → REDISTRIBUTE → PREVENT
            </h2>
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-stretch">
            {/* PREDICT — Large Dark Forecast Visual */}
            <div className="lg:col-span-7 bg-[#142C49] text-white rounded-[18px] border border-white/15 p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-[0_12px_30px_rgba(20,44,73,0.14)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-[#5EEAD4]">01 • PREDICT</span>
                <span className="text-xs font-mono text-[#FCA5A5]">Threshold Alert: ≤3d Remaining</span>
              </div>
              <div className="flex items-end gap-3 h-28 px-2">
                {[88, 76, 62, 48, 30, 16].map((h, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <div
                      className={`w-full rounded-t-[6px] ${
                        i >= 4 ? 'bg-[#D84F54]' : i === 3 ? 'bg-[#D97736]' : 'bg-[#087F75]'
                      }`}
                      style={{ height: `${h}%` }}
                    />
                  </div>
                ))}
              </div>
              <div>
                <h3 className="font-display text-2xl font-bold">PREDICT</h3>
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                  Predict upcoming medicine shortages using consumption trends, available stock and supplier lead times.
                </p>
              </div>
            </div>

            {/* DISCOVER — Soft Mint Surplus Visual */}
            <div className="lg:col-span-5 bg-[#EAF4F2] border border-[#DCE6EC] rounded-[18px] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="text-xs font-mono uppercase tracking-wider text-[#087F75] font-bold">
                02 • DISCOVER
              </div>
              <div className="space-y-2.5">
                <div className="bg-white rounded-[10px] border border-[#DCE6EC] px-4 py-3 flex items-center justify-between shadow-sm">
                  <span className="text-xs font-semibold text-[#142C49]">Partner Hospital B</span>
                  <span className="font-mono text-xs font-bold text-[#087F75]">Safe Surplus Verified</span>
                </div>
                <div className="bg-white/85 rounded-[10px] border border-[#DCE6EC] px-4 py-3 flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">Donor Safety Stock + 7d Buffer</span>
                  <span className="font-mono text-xs text-slate-500">Protected</span>
                </div>
              </div>
              <div>
                <h3 className="font-display text-2xl font-bold text-[#142C49]">DISCOVER</h3>
                <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                  Discover potential surplus stock across the hospital network without compromising donor hospital safety.
                </p>
              </div>
            </div>

            {/* REDISTRIBUTE — Cool Ice Blue Corridor */}
            <div className="lg:col-span-5 bg-[#F1F6F9] border border-[#DCE6EC] rounded-[18px] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="text-xs font-mono uppercase tracking-wider text-[#142C49] font-bold">
                03 • REDISTRIBUTE
              </div>
              <div className="bg-white border border-[#DCE6EC] rounded-[12px] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="px-3 py-1.5 rounded-[8px] bg-[#F1F6F9] text-[#142C49]">Source</span>
                  <ArrowRight className="w-4 h-4 text-[#087F75]" />
                  <span className="px-3 py-1.5 rounded-[8px] bg-[#142C49] text-white">Dispatch</span>
                  <ArrowRight className="w-4 h-4 text-[#087F75]" />
                  <span className="px-3 py-1.5 rounded-[8px] bg-[#087F75] text-white">Receipt</span>
                </div>
              </div>
              <div>
                <h3 className="font-display text-2xl font-bold text-[#142C49]">REDISTRIBUTE</h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Coordinate human-approved, safe hospital-to-hospital medicine redistribution.
                </p>
              </div>
            </div>

            {/* PREVENT — Cool Ice Blue + FEFO Expiry Timeline */}
            <div className="lg:col-span-7 bg-[#F1F6F9] border border-[#DCE6EC] rounded-[18px] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-[#D97736] font-bold">
                  04 • PREVENT
                </span>
                <span className="text-xs font-semibold text-[#142C49]">Expired &amp; Recalled Stock Blocked</span>
              </div>
              <div className="grid grid-cols-4 gap-2.5 text-center font-mono text-xs">
                {[
                  { label: '7 Days', note: 'Local FEFO', tone: 'bg-[#FDECEC] text-[#D84F54] border-[#D84F54]/20' },
                  { label: '30 Days', note: 'Transfer Eligible', tone: 'bg-white text-[#D97736] border-[#DCE6EC]' },
                  { label: '60 Days', note: 'FEFO Priority', tone: 'bg-white text-[#142C49] border-[#DCE6EC]' },
                  { label: '90 Days', note: 'Watchlist', tone: 'bg-white text-[#087F75] border-[#DCE6EC]' },
                ].map((b) => (
                  <div key={b.label} className={`${b.tone} border rounded-[10px] p-3 shadow-sm`}>
                    <div className="font-bold">{b.label}</div>
                    <div className="text-[10px] opacity-80 mt-0.5">{b.note}</div>
                  </div>
                ))}
              </div>
              <div>
                <h3 className="font-display text-2xl font-bold text-[#142C49]">PREVENT</h3>
                <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                  Identify expiry risks and support better stock utilisation through FEFO-based monitoring.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Product Showcase: Soft Mint / Cool Ice Blue (#EAF4F2) */}
      <section className="bg-[#EAF4F2] border-y border-[#DCE6EC] py-16 sm:py-20">
        <div className="w-[93%] max-w-[1320px] mx-auto space-y-8">
          <div className="max-w-2xl">
            <span className="text-xs font-mono font-semibold uppercase tracking-[0.14em] text-[#087F75]">
              Platform Workspaces
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#142C49] mt-2">
              Built for Hospital Pharmacies and Central Network Command
            </h2>
          </div>
          <ProductShowcaseSection />
        </div>
      </section>

      {/* 5. AI Network Rescue: Deep Navy (#142C49) */}
      <section className="bg-[#142C49] text-white py-16 sm:py-20">
        <div className="w-[93%] max-w-[1320px] mx-auto space-y-8">
          <div className="max-w-2xl">
            <span className="text-xs font-mono font-semibold uppercase tracking-[0.14em] text-[#5EEAD4]">
              AI Network Rescue Centre
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white mt-2">
              When One Hospital Faces a Shortage, The Network Responds.
            </h2>
          </div>
          <AiRescueWorkflowVisual />
        </div>
      </section>

      {/* 6. Capabilities: White (#FFFFFF) */}
      <section id="capabilities" className="bg-white py-16 sm:py-20">
        <div className="w-[93%] max-w-[1320px] mx-auto space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <span className="text-xs font-mono font-semibold uppercase tracking-[0.14em] text-[#087F75]">
                Platform Capabilities
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#142C49] mt-2">
                Ten Integrated Clinical Supply Safeguards
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Click any capability to inspect its workflow and functionality.
            </span>
          </div>
          <FeatureHighlightsSection />
        </div>
      </section>

      {/* 7. Impact: Cool Ice Blue (#F1F6F9) */}
      <section className="bg-[#F1F6F9] border-t border-[#DCE6EC] py-16">
        <div className="w-[93%] max-w-[1320px] mx-auto space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <span className="text-xs font-mono font-semibold uppercase tracking-[0.14em] text-[#087F75]">
                Healthcare Resilience Goals
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#142C49] mt-2">
                Designed for Clinical Reliability &amp; Zero-Waste Stewardship
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Platform distinguishes actual recorded outcomes from modeled estimates and simulations.
            </span>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              'Prevent avoidable stock shortages',
              'Improve medicine availability',
              'Reduce medicine wastage',
              'Support responsible redistribution',
              'Strengthen hospital coordination',
            ].map((goal, idx) => (
              <div key={goal} className="bg-white rounded-[16px] border border-[#DCE6EC] p-5 shadow-[0_6px_18px_rgba(20,44,73,0.06)] border-t-2 border-t-[#087F75]">
                <div className="text-[11px] font-mono text-[#087F75] font-bold">GOAL 0{idx + 1}</div>
                <div className="text-sm font-bold text-[#142C49] mt-2">{goal}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Final CTA: Deep Navy with Teal Accents */}
      <section className="bg-[#142C49] text-white py-16 sm:py-20">
        <div className="w-[93%] max-w-[1320px] mx-auto text-center space-y-6">
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight max-w-3xl mx-auto leading-tight">
            Build a More Connected and Resilient Medicine Supply Network.
          </h2>
          <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto">
            Bring hospital pharmacies together through predictive intelligence, safe redistribution and coordinated supply management.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-6 pt-2">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-[12px] bg-[#087F75] hover:bg-[#06665E] text-white font-semibold text-sm transition-all shadow-[0_8px_20px_rgba(8,127,117,0.3)]"
            >
              Hospital Sign In
              <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={openOnboarding}
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-[10px] border border-white/20 hover:bg-white/10 text-sm font-medium text-[#EAF4F2] hover:text-white transition-colors"
            >
              Request Hospital Onboarding
              <ArrowUpRight className="w-4 h-4 text-[#4FD1C5]" />
            </button>
          </div>
        </div>
      </section>

      {/* 9. Contact Footer: White (#FFFFFF) */}
      <footer id="contact" className="bg-white border-t border-[#DCE6EC] py-10 mt-auto">
        <div className="w-[93%] max-w-[1320px] mx-auto grid md:grid-cols-3 gap-8">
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
          <div className="bg-white rounded-xl border border-slate-200 shadow-elevated max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto animate-nexus-modal">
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
                  className="mt-2 px-4 py-2 rounded-full bg-[#142C49] text-white text-sm font-semibold"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3 text-sm">
                {regError && (
                  <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700">
                    {regError}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Facility Type</label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['hospital', 'clinic'] as const).map((ft) => (
                        <button
                          key={ft}
                          type="button"
                          onClick={() => setForm({ ...form, facility_type: ft })}
                          className={`py-2 px-3 rounded border text-xs font-semibold capitalize ${
                            form.facility_type === ft
                              ? 'bg-[#142C49] text-white border-[#142C49]'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {ft}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Official {form.facility_type === 'clinic' ? 'Clinic' : 'Hospital'} Name
                    </label>
                    <input
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                      placeholder={form.facility_type === 'clinic' ? 'e.g. Sahyadri Community Clinic' : 'e.g. Sahyadri Medical Centre'}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Facility Code</label>
                    <input
                      required
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                      placeholder={form.facility_type === 'clinic' ? 'PUN-SCC-01' : 'PUN-SMC-07'}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Registration / License Number</label>
                    <input
                      required
                      value={form.license_number}
                      onChange={(e) => setForm({ ...form, license_number: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                      placeholder="MH-FAC-2025-1102"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
                    <input
                      required
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                      placeholder="Street address"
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
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Country</label>
                    <input
                      required
                      value={form.country}
                      onChange={(e) => setForm({ ...form, country: e.target.value })}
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
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Number</label>
                    <input
                      required
                      value={form.contact_phone}
                      onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Facility Administrator Name</label>
                    <input
                      required
                      value={form.admin_name}
                      onChange={(e) => setForm({ ...form, admin_name: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Administrator Email</label>
                    <input
                      type="email"
                      required
                      value={form.admin_email}
                      onChange={(e) => setForm({ ...form, admin_email: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Administrator Contact</label>
                    <input
                      required
                      value={form.admin_phone}
                      onChange={(e) => setForm({ ...form, admin_phone: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                    />
                  </div>

                  {form.facility_type === 'hospital' ? (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Total Bed Capacity</label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={form.bed_capacity}
                          onChange={(e) => setForm({ ...form, bed_capacity: Number(e.target.value) })}
                          className="w-full px-3 py-2 border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">ICU Bed Capacity</label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={form.icu_beds}
                          onChange={(e) => setForm({ ...form, icu_beds: Number(e.target.value) })}
                          className="w-full px-3 py-2 border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Hospital Type</label>
                        <input
                          required
                          value={form.hospital_type}
                          onChange={(e) => setForm({ ...form, hospital_type: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Available Departments</label>
                        <input
                          value={form.available_departments}
                          onChange={(e) => setForm({ ...form, available_departments: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Clinic Category / Speciality</label>
                        <input
                          required
                          value={form.clinic_category}
                          onChange={(e) => setForm({ ...form, clinic_category: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Consultation Facilities</label>
                        <input
                          required
                          value={form.consultation_facilities}
                          onChange={(e) => setForm({ ...form, consultation_facilities: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Available Services</label>
                        <input
                          value={form.available_services}
                          onChange={(e) => setForm({ ...form, available_services: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-300 rounded"
                        />
                      </div>
                    </>
                  )}

                  <div className="col-span-2 flex items-center gap-2 pt-1">
                    <input
                      id="onboard-has-pharmacy"
                      type="checkbox"
                      checked={form.has_pharmacy}
                      onChange={(e) => setForm({ ...form, has_pharmacy: e.target.checked })}
                    />
                    <label htmlFor="onboard-has-pharmacy" className="text-xs font-medium text-slate-700">
                      Facility operates an authorized on-site pharmacy / dispensary
                    </label>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
                    <textarea
                      rows={2}
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded"
                      placeholder="Brief overview of facility capabilities..."
                    />
                  </div>
                </div>
                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRegister(false)}
                    className="px-4 py-2 rounded-full border border-slate-300 text-slate-700 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-full bg-[#087F75] text-white font-semibold disabled:opacity-60"
                  >
                    {submitting ? 'Submitting...' : 'Submit Onboarding Request'}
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
