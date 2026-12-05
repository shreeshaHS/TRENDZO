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
  isConfigured: !isPlaceholderUrl && !isPlaceholderKey,
};
