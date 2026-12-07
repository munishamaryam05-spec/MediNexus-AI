import React, { createContext, useContext, useEffect, useState } from 'react';
import { Profile, UserRole } from '@/types';
import { DATA_MODE, supabase } from '@/integrations/supabase/client';
import { SEED_PROFILES } from '@/data/seedData';

interface AuthContextValue {
  user: Profile | null;
  loading: boolean;
  isDemoMode: boolean;
  signInHospital: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signInDemoUser: (profileId: string) => void;
  signInAdmin: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;
  updatePersonalProfile: (updates: { full_name: string; phone?: string; department?: string }) => Promise<{ ok: boolean; error?: string }>;
  changePassword: (newPassword: string) => Promise<{ ok: boolean; message: string }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const SESSION_KEY = 'medinexus_session_user_id';
const DEMO_PROFILE_PREFIX = 'medinexus_demo_profile_';

function applyDemoProfileOverride(profile: Profile | null): Profile | null {
  if (!profile) return null;
  try {
    const raw = localStorage.getItem(`${DEMO_PROFILE_PREFIX}${profile.id}`);
    if (!raw) return profile;
    const ov = JSON.parse(raw) as Partial<Pick<Profile, 'full_name' | 'phone' | 'department'>>;
    return {
      ...profile,
      full_name: ov.full_name ?? profile.full_name,
      phone: ov.phone ?? profile.phone,
      department: ov.department ?? profile.department,
    };
  } catch {
    return profile;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      if (DATA_MODE === 'supabase' && supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.user) {
          const { data: profileData } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', data.session.user.id)
            .single();
          if (profileData && (profileData as Profile).is_active !== false) {
            setUser(profileData as Profile);
          } else {
            await supabase.auth.signOut();
            setUser(null);
          }
        }
        setLoading(false);
        return;
      }

      const savedId = sessionStorage.getItem(SESSION_KEY);
      if (savedId) {
        const found = SEED_PROFILES.find((p) => p.id === savedId && p.is_active) ?? null;
        setUser(applyDemoProfileOverride(found));
      }
      setLoading(false);
    };
    init();

    if (DATA_MODE === 'supabase' && supabase) {
      const sb = supabase;
      const { data: authSub } = sb.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_OUT' || !session?.user) {
          setUser(null);
          return;
        }
        const { data: profileData } = await sb
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .single();
        if (profileData && (profileData as Profile).is_active !== false) {
          setUser(profileData as Profile);
        } else {
          await sb.auth.signOut();
          setUser(null);
        }
      });
      return () => authSub.subscription.unsubscribe();
    }
  }, []);

  const signInHospital = async (email: string, password: string) => {
    if (DATA_MODE === 'supabase' && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) {
        return { ok: false, error: error?.message ?? 'Invalid credentials.' };
      }
      const { data: profileData, error: profErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();
      if (profErr || !profileData) {
        await supabase.auth.signOut();
        return { ok: false, error: 'Profile record not found.' };
      }
      if ((profileData as Profile).is_active === false) {
        await supabase.auth.signOut();
        return { ok: false, error: 'Account is suspended or deactivated. Contact your administrator.' };
      }
      if ((profileData as Profile).role === 'central_admin') {
        await supabase.auth.signOut();
        return { ok: false, error: 'Use the private Central Network Administrator portal.' };
      }
      setUser(profileData as Profile);
      return { ok: true };
    }

    // Demo mode authentication
    if (!password || password.length < 4) {
      return { ok: false, error: 'Please enter your password (min 4 characters in demo mode).' };
    }
    const found = SEED_PROFILES.find(
      (p) => p.email.toLowerCase() === email.trim().toLowerCase() && p.role !== 'central_admin'
    );
    if (!found) {
      return { ok: false, error: 'Hospital account not found. Try a demo hospital account below.' };
    }
    if (found.is_active === false) {
      return { ok: false, error: 'Account is deactivated.' };
    }
    sessionStorage.setItem(SESSION_KEY, found.id);
    setUser(found);
    return { ok: true };
  };

  const signInDemoUser = (profileId: string) => {
    const found = SEED_PROFILES.find((p) => p.id === profileId && p.is_active !== false);
    if (found) {
      sessionStorage.setItem(SESSION_KEY, found.id);
      setUser(found);
    }
  };

  const signInAdmin = async (email: string, password: string) => {
    if (DATA_MODE === 'supabase' && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) {
        return { ok: false, error: error?.message ?? 'Authentication failed.' };
      }
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();
      if (!profileData || (profileData as Profile).role !== 'central_admin' || (profileData as Profile).is_active === false) {
        await supabase.auth.signOut();
        return { ok: false, error: 'Access denied: Active Central Network Administrator privileges required.' };
      }
      setUser(profileData as Profile);
      return { ok: true };
    }

    if (!password || password.length < 4) {
      return { ok: false, error: 'Enter administrator passphrase.' };
    }
    const found = SEED_PROFILES.find(
      (p) => p.email.toLowerCase() === email.trim().toLowerCase() && p.role === 'central_admin'
    );
    if (!found) {
      return { ok: false, error: 'Invalid Central Network Administrator credentials.' };
    }
    sessionStorage.setItem(SESSION_KEY, found.id);
    setUser(found);
    return { ok: true };
  };

  const requestPasswordReset = async (email: string) => {
    if (DATA_MODE === 'supabase' && supabase) {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) return { ok: false, message: error.message };
      return { ok: true, message: 'Password reset link dispatched to your registered email.' };
    }
    return {
      ok: true,
      message: `Simulation mode: Password reset instructions logged for ${email}.`,
    };
  };

  const updatePersonalProfile = async (updates: {
    full_name: string;
    phone?: string;
    department?: string;
  }) => {
    if (!user) return { ok: false, error: 'No active session.' };
    if (DATA_MODE === 'supabase' && supabase) {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: updates.full_name,
          phone: updates.phone ?? null,
          department: updates.department ?? null,
        })
        .eq('id', user.id);
      if (error) return { ok: false, error: error.message };
      setUser({ ...user, ...updates });
      return { ok: true };
    }

    localStorage.setItem(`${DEMO_PROFILE_PREFIX}${user.id}`, JSON.stringify(updates));
    setUser({ ...user, ...updates });
    return { ok: true };
  };

  const changePassword = async (newPassword: string) => {
    if (DATA_MODE === 'supabase' && supabase) {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) return { ok: false, message: error.message };
      return { ok: true, message: 'Password updated successfully.' };
    }
    return {
      ok: false,
      message: 'Password changes are disabled in Demo Mode because no live authentication provider is connected.',
    };
  };

  const signOut = async () => {
    if (DATA_MODE === 'supabase' && supabase) {
      await supabase.auth.signOut();
    }
    sessionStorage.removeItem(SESSION_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoMode: DATA_MODE === 'demo',
        signInHospital,
        signInDemoUser,
        signInAdmin,
        requestPasswordReset,
        updatePersonalProfile,
        changePassword,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function getHomeRouteForRole(role: UserRole): string {
  return role === 'central_admin' ? '/admin/overview' : '/hospital/overview';
}
