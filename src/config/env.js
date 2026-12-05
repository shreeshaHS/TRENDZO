const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const supabaseKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ||
  '';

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
  siteUrl: import.meta.env.VITE_SITE_URL?.trim() || '',
  isConfigured: !isPlaceholderUrl && !isPlaceholderKey,
};

/**
 * Builds an absolute redirect URL for Supabase Auth emails (verification & password reset)
 * using VITE_SITE_URL if provided, otherwise the active browser origin (e.g. Vercel or localhost).
 */
export function getAuthRedirectUrl(path = '/auth/callback') {
  const base = (
    env.siteUrl ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '')
  ).replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return base ? `${base}${cleanPath}` : cleanPath;
}
