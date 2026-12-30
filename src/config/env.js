const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL?.trim() || '').replace(/\/+$/, '');
const supabaseKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ||
  '';
const rawAppUrl =
  import.meta.env.VITE_APP_URL?.trim() ||
  import.meta.env.VITE_SITE_URL?.trim() ||
  '';
const normalizedAppUrl = rawAppUrl.replace(/\/+$/, '');

const isPlaceholderUrl =
  !supabaseUrl ||
  supabaseUrl.includes('your-project-ref') ||
  !/^https?:\/\/.+/.test(supabaseUrl);

const isPlaceholderKey =
  !supabaseKey ||
  supabaseKey === 'your-supabase-anon-key' ||
  supabaseKey === 'your-supabase-publishable-key';

export const env = {
  supabaseUrl,
  supabaseAnonKey: supabaseKey,
  supabasePublishableKey: supabaseKey,
  appUrl: normalizedAppUrl,
  siteUrl: normalizedAppUrl,
  functionsBaseUrl: supabaseUrl ? `${supabaseUrl}/functions/v1` : '',
  isConfigured: !isPlaceholderUrl && !isPlaceholderKey,
};

/**
 * Resolves a normalized absolute URL for the deployed TRENDZO app using VITE_APP_URL
 * (with active browser origin fallback for local development).
 */
export function getAppUrl(path = '') {
  const base = (
    env.appUrl ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '')
  ).replace(/\/+$/, '');
  if (!path) return base;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return base ? `${base}${cleanPath}` : cleanPath;
}

/**
 * Builds an absolute redirect URL for Supabase Auth emails (verification & password reset).
 */
export function getAuthRedirectUrl(path = '/auth/callback') {
  return getAppUrl(path);
}
