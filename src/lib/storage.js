import { supabase } from './supabase';

const BUCKET_RULES = {
  'trenzo-products': {
    maxBytes: 5 * 1024 * 1024,
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
  },
  'trenzo-brands': {
    maxBytes: 2 * 1024 * 1024,
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'],
  },
  'trenzo-banners': {
    maxBytes: 5 * 1024 * 1024,
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
  },
};

export function validateUploadFile(file, bucket) {
  const rule = BUCKET_RULES[bucket];
  if (!rule) return `Unsupported storage bucket: ${bucket}`;
  if (!file) return 'No file selected.';
  if (!rule.mimeTypes.includes(file.type)) {
    return `Unsupported file type (${file.type || 'unknown'}). Allowed: ${rule.mimeTypes.join(', ')}`;
  }
  if (file.size > rule.maxBytes) {
    const maxMb = (rule.maxBytes / (1024 * 1024)).toFixed(1);
    return `File exceeds ${maxMb} MB limit.`;
  }
  return null;
}

export async function uploadPublicAsset({ bucket, folder, file }) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const validationError = validateUploadFile(file, bucket);
  if (validationError) throw new Error(validationError);

  const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
  const objectPath = `${folder}/${Date.now()}-${crypto.randomUUID()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(objectPath, file, { contentType: file.type, upsert: false });

  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from(bucket).getPublicUrl(objectPath);
  return {
    bucket,
    path: objectPath,
    publicUrl: data.publicUrl,
    mimeType: file.type,
    fileSizeBytes: file.size,
  };
}

export async function deleteStorageObject(bucket, path) {
  if (!supabase || !bucket || !path || !bucket.startsWith('trenzo-')) {
    return { error: null };
  }
  return supabase.storage.from(bucket).remove([path]);
}
