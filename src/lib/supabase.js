import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env';

export const supabase = env.isConfigured
  ? createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/**
 * Isolated non-persisted Supabase Auth client used by Admins when creating
 * a new staff account so the Admin's own active browser session is preserved.
 */
export function createEphemeralAuthClient() {
  if (!env.isConfigured) return null;
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
      storageKey: 'trenzo-ephemeral-provision',
    },
  });
}

/**
 * Normalizes Supabase / PostgreSQL errors into concise user-safe messages.
 */
export function getErrorMessage(error, fallback = 'An unexpected error occurred.') {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  if (error.code === '23505') return 'A record with this unique value (such as slug, SKU, or code) already exists.';
  if (error.code === '23503') return 'This record is referenced by other data and cannot be removed.';
  if (error.code === '42501') return 'Permission denied by database security policy.';
  return error.message || fallback;
}
