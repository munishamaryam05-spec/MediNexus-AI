import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl.startsWith('http') &&
  supabaseAnonKey.length > 20
);

export const DATA_MODE: 'demo' | 'supabase' =
  import.meta.env.VITE_DATA_MODE === 'supabase' && isSupabaseConfigured ? 'supabase' : 'demo';

export const ADMIN_LOGIN_SLUG =
  (import.meta.env.VITE_ADMIN_LOGIN_SLUG as string | undefined) || '/nexus-command-portal';

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
