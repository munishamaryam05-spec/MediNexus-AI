import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, KeyRound, Lock, Mail } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { SEED_HOSPITALS, SEED_PROFILES } from '@/data/seedData';
import { getRoleLabel } from '@/utils/formatters';

export const HospitalLoginPage: React.FC = () => {
  const { signInHospital, signInDemoUser, requestPasswordReset, isDemoMode } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('director@metrocare.org');
  const [password, setPassword] = useState('demo1234');
  const [error, setError] = useState<string | null>(null);
  const [resetMode, setResetMode] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  const hospitalDemoAccounts = SEED_PROFILES.filter((p) => p.role !== 'central_admin');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await signInHospital(email, password);
    if (!res.ok) {
      setError(res.error ?? 'Sign in failed.');
      return;
    }
    navigate('/hospital/overview');
  };

  const handleQuickDemo = (profileId: string) => {
    signInDemoUser(profileId);
    navigate('/hospital/overview');
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await requestPasswordReset(email);
    setResetMsg(res.message);
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col justify-center py-10 px-4">
      <div className="max-w-md w-full mx-auto">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#142C49] mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to MediNexus AI
        </Link>

        <div className="bg-white border border-slate-200 rounded-md shadow-elevated p-6 sm:p-8">
          <div className="flex items-center gap-2.5 mb-2">
            <div className="w-8 h-8 rounded bg-[#087F75] flex items-center justify-center text-white font-bold">
              M
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#142C49]">Hospital Workspace Sign In</h1>
              <p className="text-xs text-slate-500">Authorised hospital pharmacy &amp; supply personnel</p>
            </div>
          </div>

          {error && (
            <div className="mt-4 p-3 rounded bg-[#FDECEC] border border-[#D84F54]/30 text-xs text-[#D84F54] font-medium">
              {error}
            </div>
          )}

          {resetMode ? (
            <form onSubmit={handleReset} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Registered Hospital Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
                />
              </div>
              {resetMsg && (
                <div className="p-3 rounded bg-[#EAF4F2] text-xs text-[#087F75] font-medium">{resetMsg}</div>
              )}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setResetMode(false);
                    setResetMsg(null);
                  }}
                  className="text-xs font-medium text-slate-600 hover:text-[#142C49]"
                >
                  Back to Sign In
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-[#142C49] text-white text-sm font-semibold"
                >
                  Send Reset Link
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Hospital Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:border-[#087F75]"
                    placeholder="name@hospital.org"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-600">Password</label>
                  <button
                    type="button"
                    onClick={() => setResetMode(true)}
                    className="text-xs font-medium text-[#087F75] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded text-sm focus:outline-none focus:border-[#087F75]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded bg-[#087F75] hover:bg-[#06665E] text-white font-semibold text-sm transition-colors"
              >
                Sign In to Hospital Workspace
              </button>
            </form>
          )}

          {isDemoMode && (
            <div className="mt-6 pt-5 border-t border-slate-200">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#142C49] mb-2.5">
                <KeyRound className="w-3.5 h-3.5 text-[#087F75]" />
                Demo Hospital Accounts (Simulated Mode)
              </div>
              <div className="space-y-1.5">
                {hospitalDemoAccounts.map((acc) => {
                  const hosp = SEED_HOSPITALS.find((h) => h.id === acc.hospital_id);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => handleQuickDemo(acc.id)}
                      className="w-full text-left px-3 py-2 rounded border border-slate-200 hover:border-[#087F75] hover:bg-[#EAF4F2]/50 transition-colors flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#142C49] truncate">
                          {acc.full_name} — {getRoleLabel(acc.role)}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 truncate">
                          <Building2 className="w-3 h-3 shrink-0" />
                          {hosp?.name}
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-[#087F75] shrink-0">Enter →</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
