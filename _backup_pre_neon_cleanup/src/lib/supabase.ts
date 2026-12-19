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

const rawViteUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const rawRuntimeUrl = (runtimeConfig.supabaseUrl || '').trim();
const fallbackUrl = 'https://kgtkzaiygqcjoupvdvdx.supabase.co';

export const SUPABASE_PROJECT_URL = (
  rawRuntimeUrl ||
  rawViteUrl ||
  fallbackUrl
).replace(/\/+$/, '');

const rawVitePubKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
const rawViteAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
const rawRuntimeKey = (runtimeConfig.supabasePublishableKey || '').trim();

const SUPABASE_PUBLIC_KEY = (
  rawRuntimeKey ||
  rawVitePubKey ||
  rawViteAnonKey ||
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

function getSafeProjectHost(urlStr: string): string {
  try {
    return new URL(urlStr).host;
  } catch {
    return 'invalid-url';
  }
}

export const supabaseAuthDiagnostics = {
  projectHost: getSafeProjectHost(SUPABASE_PROJECT_URL),
  urlSource: rawRuntimeUrl ? 'runtime_config' : rawViteUrl ? 'vite_env' : 'default_fallback',
  keySource: rawRuntimeKey
    ? 'runtime_config'
    : rawVitePubKey
    ? 'vite_publishable'
    : rawViteAnonKey
    ? 'vite_anon'
    : 'missing',
  keyFormat: !SUPABASE_PUBLIC_KEY
    ? 'missing'
    : SUPABASE_PUBLIC_KEY.startsWith('sb_publishable_')
    ? 'publishable'
    : SUPABASE_PUBLIC_KEY.startsWith('eyJ')
    ? 'jwt_anon'
    : 'other',
  configured: isSupabaseClientConfigured,
} as const;

export const supabase: SupabaseClient | null = isSupabaseClientConfigured
  ? createClient(SUPABASE_PROJECT_URL, SUPABASE_PUBLIC_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
