import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

/**
 * Private Central Network Administrator login portal.
 * Intentionally NOT linked from the public landing page.
 */
export const AdminLoginPage: React.FC = () => {
  const { signInAdmin, signInDemoUser, isDemoMode } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('admin@medinexus.ai');
  const [password, setPassword] = useState('nexus-admin');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await signInAdmin(email, password);
    if (!res.ok) {
      setError(res.error ?? 'Authentication failed.');
      return;
    }
    navigate('/admin/overview');
  };

  return (
    <div className="min-h-screen bg-[#0E1F35] flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-white rounded-md border border-slate-200 shadow-elevated p-6 sm:p-8">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-9 h-9 rounded bg-[#142C49] flex items-center justify-center text-white">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#142C49]">Central Network Command</h1>
            <p className="text-xs text-slate-500">Restricted Administrator Authentication</p>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded bg-[#FDECEC] border border-[#D84F54]/30 text-xs text-[#D84F54] font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Administrator Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Passphrase</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded bg-[#142C49] hover:bg-[#1E3F66] text-white font-semibold text-sm transition-colors"
          >
            Authenticate Command Session
          </button>
        </form>

        {isDemoMode && (
          <div className="mt-5 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                signInDemoUser('usr-admin-1');
                navigate('/admin/overview');
              }}
              className="w-full py-2 rounded border border-[#142C49]/30 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#142C49]"
            >
              Demo Quick Enter: Dr. Arvind Mehta (Central Network Admin)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
