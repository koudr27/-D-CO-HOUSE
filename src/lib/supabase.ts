import { createClient, type SupabaseClient } from '@supabase/supabase-js';

interface DecoPublicConfig {
  supabaseUrl?: string;
  supabasePublishableKey?: string;
}

declare global {
  interface Window {
    __DECO_PUBLIC_CONFIG__?: DecoPublicConfig;
  }
}

const runtimeConfig: DecoPublicConfig =
  typeof window !== 'undefined' && window.__DECO_PUBLIC_CONFIG__
    ? window.__DECO_PUBLIC_CONFIG__
    : {};

export const SUPABASE_PROJECT_URL = (
  import.meta.env.VITE_SUPABASE_URL ||
  runtimeConfig.supabaseUrl ||
  'https://kgtkzaiygqcjoupvdvdx.supabase.co'
).trim();

const SUPABASE_PUBLIC_KEY = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  runtimeConfig.supabasePublishableKey ||
  ''
).trim();

export const isSupabaseClientConfigured = Boolean(
  SUPABASE_PROJECT_URL && SUPABASE_PUBLIC_KEY
);

export const supabaseConfigDiagnostic = !SUPABASE_PROJECT_URL
  ? 'MISSING_URL'
  : !SUPABASE_PUBLIC_KEY
  ? 'MISSING_PUBLIC_KEY'
  : 'OK';

export const supabase: SupabaseClient | null = isSupabaseClientConfigured
  ? createClient(SUPABASE_PROJECT_URL, SUPABASE_PUBLIC_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
