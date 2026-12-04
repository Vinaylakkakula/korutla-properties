/**
 * Supabase client — official @supabase/supabase-js SDK.
 *
 * Configuration comes ONLY from environment variables (see .env.example):
 *   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
 * There is deliberately no fallback project and no demo mode. If the variables are
 * missing the app shows a configuration screen instead of pretending to work.
 * Never put the service-role key in frontend code.
 */
import { createClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured = (): boolean =>
  rawUrl.startsWith('http') &&
  rawKey.length > 20 &&
  !rawUrl.includes('your-project-id') &&
  !rawKey.includes('your-anon');

// createClient throws on an empty URL, so use inert placeholders when unconfigured.
// No request is ever made in that case: <ConfigGate> blocks the app first.
export const supabase = createClient(
  isSupabaseConfigured() ? rawUrl : 'https://not-configured.invalid',
  isSupabaseConfigured() ? rawKey : 'not-configured',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'korutla-properties-auth',
    },
  }
);

/** Turn any Supabase/PostgREST/network failure into a readable Error. */
export function toError(error: unknown, fallback = 'Something went wrong. Please try again.'): Error {
  if (error instanceof Error) return error;
  if (error && typeof error === 'object') {
    const e = error as { message?: string; details?: string; hint?: string };
    return new Error(e.message || e.details || e.hint || fallback);
  }
  return new Error(fallback);
}

/** Throw if a Supabase response contains an error; otherwise return its data. */
export function unwrap<T>(res: { data: T | null; error: unknown }): T {
  if (res.error) throw toError(res.error);
  return res.data as T;
}
