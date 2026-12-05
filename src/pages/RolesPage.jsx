import { useCallback, useEffect, useState } from 'react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { Card } from '../components/ui/Card';
import { Badge, statusToTone } from '../components/ui/Badge';
import { ErrorBanner, LoadingSkeleton } from '../components/ui/StateViews';

export function RolesPage() {
  const { isSuperAdmin } = useAuth();
  const toast = useToast();

  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [rolePermSet, setRolePermSet] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [{ data: rRows, error: rErr }, { data: pRows, error: pErr }, { data: rpRows, error: rpErr }] =
        await Promise.all([
          supabase.from('roles').select('*').order('is_admin_tier', { ascending: false }).order('name'),
          supabase.from('permissions').select('*').order('module').order('code'),
          supabase.from('role_permissions').select('role_id, permission_id'),
        ]);
      if (rErr) throw rErr;
      if (pErr) throw pErr;
      if (rpErr) throw rpErr;

      setRoles(rRows || []);
      setPermissions(pRows || []);
      setRolePermSet(new Set((rpRows || []).map((x) => `${x.role_id}:${x.permission_id}`)));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const togglePermission = async (role, perm) => {
    if (!isSuperAdmin || role.code === 'super_admin') return;
    const key = `${role.id}:${perm.id}`;
    const has = rolePermSet.has(key);
    try {
      if (has) {
        const { error: err } = await supabase
          .from('role_permissions')
          .delete()
          .match({ role_id: role.id, permission_id: perm.id });
        if (err) throw err;
      } else {
        const { error: err } = await supabase
          .from('role_permissions')
          .insert({ role_id: role.id, permission_id: perm.id });
        if (err) throw err;
      }
      await recordAdminActivity('role_permission.toggled', 'role', role.code, {
        permission: perm.code,
        granted: !has,
      });
      toast.success('Permission updated');
      loadData();
    } catch (err) {
      toast.error('Permission update failed', getErrorMessage(err));
    }
  };

  const configurableRoles = roles.filter(
    (r) => r.is_admin_tier || r.is_staff_tier || ['support_staff', 'delivery_staff'].includes(r.code)
  );

  return (
    <div>
      <PageHeader
        title="Roles & Permissions Matrix"
        subtitle="Manage permissions across Admin-tier and operational Staff-tier roles. Only Super Admins can modify the matrix."
        breadcrumbs={[{ label: 'Administration' }, { label: 'Roles & Permissions' }]}
      />

      {error ? (
        <ErrorBanner message={error} onRetry={loadData} />
      ) : loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {roles.map((role) => (
              <Card key={role.id}>
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-textPrimary">{role.name}</p>
                  <Badge tone={statusToTone(role.code)}>{role.code}</Badge>
                </div>
                <p className="mt-1.5 text-xs text-textSecondary">{role.description}</p>
              </Card>
            ))}
          </div>

          <Card title="Admin & Staff Permission Matrix">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase text-textMuted">
                    <th className="py-2.5 pr-4">Permission</th>
                    <th className="py-2.5 pr-4">Module</th>
                    {configurableRoles.map((r) => (
                      <th key={r.id} className="px-3 py-2.5 text-center whitespace-nowrap">
                        {r.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {permissions.map((perm) => (
                    <tr key={perm.id} className="hover:bg-surface2/40">
                      <td className="py-2.5 pr-4">
                        <p className="font-mono text-xs font-semibold text-textPrimary">{perm.code}</p>
                        <p className="text-xs text-textMuted">{perm.description}</p>
                      </td>
                      <td className="py-2.5 pr-4 text-xs uppercase text-textSecondary">{perm.module}</td>
                      {configurableRoles.map((role) => {
                        const granted = rolePermSet.has(`${role.id}:${perm.id}`);
                        const locked = !isSuperAdmin || role.code === 'super_admin';
                        return (
                          <td key={role.id} className="px-3 py-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={granted}
                              disabled={locked}
                              aria-label={`${role.name} ${perm.code}`}
                              onChange={() => togglePermission(role, perm)}
                              className="h-4 w-4 accent-accent disabled:cursor-not-allowed disabled:opacity-60"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
