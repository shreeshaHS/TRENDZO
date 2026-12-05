import { supabase } from './supabase';

/**
 * Records an immutable audit event via the database's SECURITY DEFINER RPC.
 */
export async function recordAdminActivity(action, entityType, entityId = null, metadata = {}) {
  if (!supabase) return;
  const { error } = await supabase.rpc('log_admin_activity', {
    p_action: action,
    p_entity_type: entityType,
    p_entity_id: entityId ? String(entityId) : null,
    p_metadata: metadata,
  });
  if (error) {
    console.warn('Audit log write skipped/failed:', error.message);
  }
}
