import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export function getServiceSupabase() {
  const url = Deno.env.get('SUPABASE_URL') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !serviceKey) {
    throw new Error('Supabase server environment variables are missing.');
  }
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function requireAuthenticatedUser(req: Request) {
  const url = Deno.env.get('SUPABASE_URL') || '';
  const anonKey =
    Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || '';
  const authHeader = req.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new Error('Missing authorization token.');
  }

  const serviceClient = getServiceSupabase();
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();

  if (anonKey) {
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await userClient.auth.getUser();
    if (error || !data?.user) {
      throw new Error('Invalid or expired user session.');
    }
    return { user: data.user, userClient, serviceClient };
  }

  const { data, error } = await serviceClient.auth.getUser(jwt);
  if (error || !data?.user) {
    throw new Error('Invalid or expired user session.');
  }
  const userClient = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '', {
    global: { headers: { Authorization: authHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return { user: data.user, userClient, serviceClient };
}

export async function requireAdminPermission(
  serviceClient: ReturnType<typeof createClient>,
  userId: string,
  requiredPermission: string
) {
  const { data: roleRow, error: roleErr } = await serviceClient
    .from('user_roles')
    .select('is_active, roles(id, code, is_admin_tier)')
    .eq('user_id', userId)
    .maybeSingle();

  if (roleErr || !roleRow?.is_active || !roleRow?.roles?.is_admin_tier) {
    throw new Error('Forbidden: administrator privileges required.');
  }

  if (roleRow.roles.code === 'super_admin') {
    return roleRow.roles;
  }

  const { data: perms } = await serviceClient
    .from('role_permissions')
    .select('permissions(code)')
    .eq('role_id', roleRow.roles.id);

  const { data: overrides } = await serviceClient
    .from('user_permission_overrides')
    .select('effect, permissions(code)')
    .eq('user_id', userId);

  const effective = new Set((perms || []).map((p: any) => p.permissions?.code).filter(Boolean));
  for (const ov of overrides || []) {
    const code = (ov as any).permissions?.code;
    if (!code) continue;
    if ((ov as any).effect === 'deny') effective.delete(code);
    if ((ov as any).effect === 'grant') effective.add(code);
  }

  if (!effective.has(requiredPermission)) {
    throw new Error(`Forbidden: missing permission "${requiredPermission}".`);
  }
  return roleRow.roles;
}
