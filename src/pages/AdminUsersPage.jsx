import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Info,
  UserPlus,
} from 'lucide-react';
import { getAuthRedirectUrl } from '../config/env';
import { createEphemeralAuthClient, supabase, getErrorMessage } from '../lib/supabase';
import { ADMIN_ROLE_CODES } from '../lib/rbac';
import { recordAdminActivity } from '../lib/audit';
import { formatDate, formatDateTime } from '../lib/formatters';
import { buildStaffCredentialsInvite, generateTemporaryPassword } from '../lib/validators';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge, statusToTone } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Checkbox, Input, Select } from '../components/ui/FormFields';

export function AdminUsersPage() {
  const { user, isSuperAdmin, hasPermission, requestPasswordReset } = useAuth();
  const canManageStaff = isSuperAdmin || hasPermission('staff_admin.write');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState('all');

  const [editTarget, setEditTarget] = useState(null);
  const [selectedRole, setSelectedRole] = useState('customer');
  const [roleActive, setRoleActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    role_code: 'support_staff',
  });
  const [showTempPassword, setShowTempPassword] = useState(false);
  const [issuedCredentials, setIssuedCredentials] = useState(null);
  const [copiedCredentials, setCopiedCredentials] = useState(false);

  const [profileTarget, setProfileTarget] = useState(null);
  const [profileForm, setProfileForm] = useState({ full_name: '', phone: '', is_active: true });

  const [overrideTarget, setOverrideTarget] = useState(null);
  const [userOverrides, setUserOverrides] = useState({});

  const [activityTarget, setActivityTarget] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [assignedTasks, setAssignedTasks] = useState([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [usersRes, rolesRes, permsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select(
            'id, email, full_name, phone, is_active, created_at, user_roles!user_roles_user_id_fkey(is_active, roles(id, code, name, is_admin_tier))'
          )
          .order('created_at', { ascending: false }),
        supabase.from('roles').select('*').order('is_admin_tier', { ascending: false }).order('name'),
        supabase.from('permissions').select('*').order('module').order('code'),
      ]);
      if (usersRes.error) throw usersRes.error;
      if (rolesRes.error) throw rolesRes.error;
      if (permsRes.error) throw permsRes.error;

      setRows(usersRes.data || []);
      setRoles(rolesRes.data || []);
      setPermissions(permsRes.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = rows.filter((u) => {
    const ur = Array.isArray(u.user_roles) ? u.user_roles[0] : u.user_roles;
    const code = ur?.roles?.code || 'customer';
    const isAdmin = ADMIN_ROLE_CODES.includes(code);
    const isStaff = !isAdmin && code !== 'customer' && code !== 'seller';

    if (tierFilter === 'admin' && !isAdmin) return false;
    if (tierFilter === 'staff' && !isStaff) return false;
    if (tierFilter === 'customer' && code !== 'customer') return false;

    const q = search.trim().toLowerCase();
    if (!q) return true;
    return u.email.toLowerCase().includes(q) || (u.full_name || '').toLowerCase().includes(q);
  });

  const openRoleModal = (row) => {
    const ur = Array.isArray(row.user_roles) ? row.user_roles[0] : row.user_roles;
    setEditTarget(row);
    setSelectedRole(ur?.roles?.code || 'customer');
    setRoleActive(ur ? ur.is_active : true);
  };

  const handleAssignRole = async (e) => {
    e.preventDefault();
    if (!editTarget || !canManageStaff) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.rpc('assign_user_role', {
        p_target_user_id: editTarget.id,
        p_role_code: selectedRole,
        p_is_active: roleActive,
      });
      if (err) throw err;
      toast.success('Role updated', `${editTarget.email} is now assigned "${selectedRole}".`);
      setEditTarget(null);
      loadData();
    } catch (err) {
      toast.error('Role assignment failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openProfileModal = (row) => {
    setProfileTarget(row);
    setProfileForm({
      full_name: row.full_name || '',
      phone: row.phone || '',
      is_active: row.is_active !== false,
    });
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!profileTarget) return;
    setSaving(true);
    try {
      const { error: err } = await supabase
        .from('profiles')
        .update({
          full_name: profileForm.full_name.trim(),
          phone: profileForm.phone.trim() || null,
          is_active: Boolean(profileForm.is_active),
        })
        .eq('id', profileTarget.id);
      if (err) throw err;
      await recordAdminActivity('staff_profile.updated', 'profile', profileTarget.id, {
        is_active: Boolean(profileForm.is_active),
      });
      toast.success('User details updated');
      setProfileTarget(null);
      loadData();
    } catch (err) {
      toast.error('Update failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openOverridesModal = async (row) => {
    setOverrideTarget(row);
    setUserOverrides({});
    try {
      const { data, error: err } = await supabase
        .from('user_permission_overrides')
        .select('permission_id, effect')
        .eq('user_id', row.id);
      if (err) throw err;
      const map = {};
      for (const item of data || []) {
        map[item.permission_id] = item.effect;
      }
      setUserOverrides(map);
    } catch (err) {
      toast.error('Unable to load overrides', getErrorMessage(err));
    }
  };

  const handleSetOverride = async (permissionId, nextEffect) => {
    if (!overrideTarget) return;
    try {
      if (!nextEffect) {
        const { error: err } = await supabase
          .from('user_permission_overrides')
          .delete()
          .match({ user_id: overrideTarget.id, permission_id: permissionId });
        if (err) throw err;
        setUserOverrides((p) => {
          const copy = { ...p };
          delete copy[permissionId];
          return copy;
        });
      } else {
        const { error: err } = await supabase.from('user_permission_overrides').upsert(
          {
            user_id: overrideTarget.id,
            permission_id: permissionId,
            effect: nextEffect,
            granted_by: user?.id || null,
          },
          { onConflict: 'user_id,permission_id' }
        );
        if (err) throw err;
        setUserOverrides((p) => ({ ...p, [permissionId]: nextEffect }));
      }
      await recordAdminActivity('user_permission_override.updated', 'profile', overrideTarget.id, {
        permission_id: permissionId,
        effect: nextEffect || 'inherit',
      });
      toast.success('Permission override saved');
    } catch (err) {
      toast.error('Override update failed', getErrorMessage(err));
    }
  };

  const openActivityModal = async (row) => {
    setActivityTarget(row);
    setLoadingActivity(true);
    try {
      const [logsRes, tasksRes] = await Promise.all([
        supabase
          .from('audit_logs')
          .select('id, action, entity_type, entity_id, created_at')
          .eq('actor_id', row.id)
          .order('created_at', { ascending: false })
          .limit(15),
        supabase
          .from('staff_tasks')
          .select('id, title, priority, status, due_at')
          .eq('assigned_to', row.id)
          .order('created_at', { ascending: false })
          .limit(10),
      ]);
      setActivityLogs(logsRes.data || []);
      setAssignedTasks(tasksRes.data || []);
    } finally {
      setLoadingActivity(false);
    }
  };

  const handleSendPasswordReset = async (email) => {
    try {
      await requestPasswordReset(email, '/staff/login');
      await recordAdminActivity('staff.password_reset_sent', 'profile', email);
      toast.success('Password reset email triggered', `Sent to ${email}`);
    } catch (err) {
      toast.error('Reset email failed', getErrorMessage(err));
    }
  };

  const columns = [
    {
      key: 'email',
      label: 'User / Staff Member',
      render: (r) => (
        <div>
          <p className="font-semibold text-textPrimary">
            {r.full_name || 'Unnamed User'}{' '}
            {r.id === user?.id && <Badge tone="info">You</Badge>}
          </p>
          <p className="text-xs text-textMuted">{r.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Primary Role',
      render: (r) => {
        const ur = Array.isArray(r.user_roles) ? r.user_roles[0] : r.user_roles;
        const code = ur?.roles?.code || 'unassigned';
        return <Badge tone={statusToTone(code)}>{ur?.roles?.name || code}</Badge>;
      },
    },
    {
      key: 'status',
      label: 'Account & Role',
      render: (r) => {
        const ur = Array.isArray(r.user_roles) ? r.user_roles[0] : r.user_roles;
        const active = r.is_active !== false && (ur ? ur.is_active : false);
        return <Badge tone={active ? 'success' : 'danger'}>{active ? 'Active' : 'Suspended'}</Badge>;
      },
    },
    {
      key: 'created_at',
      label: 'Created',
      render: (r) => <span className="text-xs text-textSecondary">{formatDate(r.created_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Staff & Access Controls',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (r) => {
        const ur = Array.isArray(r.user_roles) ? r.user_roles[0] : r.user_roles;
        const targetIsAdmin = ADMIN_ROLE_CODES.includes(ur?.roles?.code);
        const canEditTarget = isSuperAdmin || (canManageStaff && !targetIsAdmin);

        return (
          <div className="inline-flex flex-wrap justify-end gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => openActivityModal(r)}
              title="View staff activity & tasks"
            >
              <Eye className="h-3.5 w-3.5" />
            </Button>
            {canEditTarget && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => openProfileModal(r)}
                  title="Edit details / suspend"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => openOverridesModal(r)}
                  title="Individual permission overrides"
                >
                  <KeyRound className="h-3.5 w-3.5 text-accent" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleSendPasswordReset(r.email)}
                  title="Send password reset email"
                >
                  <Mail className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="secondary" onClick={() => openRoleModal(r)}>
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5" /> Role
                  </span>
                </Button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  const assignableRoles = roles.filter((role) =>
    isSuperAdmin ? role.code !== 'seller' : !role.is_admin_tier && role.code !== 'seller'
  );

  const staffCreateRoles = assignableRoles.filter((role) => role.code !== 'customer');

  const openCreateModal = () => {
    const defaultRole =
      staffCreateRoles.find((r) => r.code === 'operations_manager')?.code ||
      staffCreateRoles[0]?.code ||
      'support_staff';
    setShowTempPassword(true);
    setCreateForm({
      full_name: '',
      email: '',
      phone: '',
      password: generateTemporaryPassword(12),
      role_code: defaultRole,
    });
    setCreateOpen(true);
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    if (!canManageStaff) return;

    const email = createForm.email.trim().toLowerCase();
    const fullName = createForm.full_name.trim();
    const phone = createForm.phone.trim();
    const password = createForm.password;

    if (!fullName || !email || password.length < 8) {
      toast.error(
        'Invalid details',
        'Full name, email, and a temporary password of at least 8 characters are required.'
      );
      return;
    }

    const provisionClient = createEphemeralAuthClient();
    if (!provisionClient) {
      toast.error('Configuration missing', 'Supabase client is not configured.');
      return;
    }

    setSaving(true);
    try {
      const { data: signUpData, error: signUpErr } = await provisionClient.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            must_change_password: true,
          },
          emailRedirectTo: getAuthRedirectUrl('/auth/callback?next=/staff/login'),
        },
      });
      if (signUpErr) throw signUpErr;

      const createdUser = signUpData?.user;
      if (!createdUser?.id) {
        throw new Error('User could not be created in Supabase Auth.');
      }
      if (Array.isArray(createdUser.identities) && createdUser.identities.length === 0) {
        throw new Error('An account with this email already exists. Use Role Assignment instead.');
      }

      const { error: roleErr } = await supabase.rpc('assign_user_role', {
        p_target_user_id: createdUser.id,
        p_role_code: createForm.role_code,
        p_is_active: true,
      });
      if (roleErr) throw roleErr;

      if (phone || fullName) {
        await supabase
          .from('profiles')
          .update({
            full_name: fullName,
            phone: phone || null,
          })
          .eq('id', createdUser.id);
      }

      await recordAdminActivity('staff_account.created', 'profile', createdUser.id, {
        email,
        role_code: createForm.role_code,
        must_change_password: true,
      });

      const assignedRoleObj = roles.find((r) => r.code === createForm.role_code);
      setCopiedCredentials(false);
      setIssuedCredentials({
        email,
        fullName,
        roleName: assignedRoleObj?.name || createForm.role_code,
        tempPassword: password,
        needsEmailConfirmation: !signUpData.session,
      });

      toast.success(
        'Staff account created',
        `Temporary password ready to send to ${email}.`
      );
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      toast.error('Unable to create account', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Admin & Staff Account Management"
        subtitle="Central authority for staff account provisioning, role assignment, individual permission overrides, suspension, and activity monitoring."
        breadcrumbs={[{ label: 'Administration' }, { label: 'Users & Staff' }]}
        actions={
          canManageStaff && (
            <Button onClick={openCreateModal}>
              <span className="inline-flex items-center gap-1.5">
                <UserPlus className="h-4 w-4" /> Create Staff Account
              </span>
            </Button>
          )
        }
      />

      <div className="mb-6 flex items-start gap-3 rounded-xl border border-info/40 bg-info/10 p-4 text-xs text-textSecondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" />
        <p>
          <strong>Provisioning staff securely:</strong> Use <strong>Create Staff Account</strong>{' '}
          above to register a new employee login and assign their Staff role immediately (without
          service-role keys in the browser), or assign roles to existing accounts below. Staff sign
          in at <code className="text-textPrimary">/staff/login</code>. Only Super Admins can assign
          Admin/Super Admin roles.
        </p>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadData}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search user name or email..."
        hasActiveFilters={Boolean(search) || tierFilter !== 'all'}
        onResetFilters={() => {
          setSearch('');
          setTierFilter('all');
        }}
        filters={
          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
            aria-label="Filter by account tier"
            className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
          >
            <option value="all">All Accounts</option>
            <option value="staff">Staff Roles Only</option>
            <option value="admin">Admin Tier Only</option>
            <option value="customer">Customers Only</option>
          </select>
        }
        emptyTitle="No user accounts found"
      />

      {/* Create Staff Account Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Staff Account"
        subtitle="Creates the login account in Supabase Auth and immediately assigns the selected role."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="create-staff-form" loading={saving}>
              Create & Assign Role
            </Button>
          </>
        }
      >
        <form id="create-staff-form" onSubmit={handleCreateStaff} className="space-y-4">
          <Input
            id="cs-name"
            label="Full Name"
            required
            value={createForm.full_name}
            onChange={(e) => setCreateForm({ ...createForm, full_name: e.target.value })}
            placeholder="e.g. Aarav Verma"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="cs-email"
              type="email"
              label="Work Email"
              required
              value={createForm.email}
              onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
              placeholder="staff@trendzo.in"
            />
            <Input
              id="cs-phone"
              label="Phone (Optional)"
              value={createForm.phone}
              onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
              placeholder="+91 98XXXXXXXX"
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cs-password"
                className="text-xs font-semibold uppercase tracking-wide text-textSecondary"
              >
                Temporary Password <span className="text-danger">*</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowTempPassword((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-textSecondary hover:text-textPrimary"
                >
                  {showTempPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showTempPassword ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCreateForm((prev) => ({
                      ...prev,
                      password: generateTemporaryPassword(12),
                    }))
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Generate New
                </button>
              </div>
            </div>
            <Input
              id="cs-password"
              type={showTempPassword ? 'text' : 'password'}
              required
              minLength={8}
              helper="Minimum 8 characters. Staff must sign in with this temporary password and set their own password before accessing the Staff Panel."
              value={createForm.password}
              onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
              placeholder="Minimum 8 characters"
            />
          </div>
          <Select
            id="cs-role"
            label="Assign Primary Role"
            value={createForm.role_code}
            onChange={(e) => setCreateForm({ ...createForm, role_code: e.target.value })}
          >
            {(staffCreateRoles.length > 0 ? staffCreateRoles : assignableRoles).map((role) => (
              <option key={role.id} value={role.code}>
                {role.name} ({role.is_admin_tier ? 'Admin Tier' : 'Staff Tier'})
              </option>
            ))}
          </Select>
        </form>
      </Modal>

      {/* Issued Temporary Password Modal */}
      {(() => {
        const invite = issuedCredentials
          ? buildStaffCredentialsInvite({
              email: issuedCredentials.email,
              fullName: issuedCredentials.fullName,
              roleName: issuedCredentials.roleName,
              tempPassword: issuedCredentials.tempPassword,
              loginUrl: getAuthRedirectUrl('/staff/login'),
            })
          : null;

        return (
          <Modal
            open={Boolean(issuedCredentials)}
            onClose={() => setIssuedCredentials(null)}
            title="Send Temporary Password to Staff"
            subtitle="Share these first-login credentials securely. Staff will be required to change their password after signing in."
            footer={
              <>
                <Button
                  variant="secondary"
                  onClick={async () => {
                    if (!invite?.body) return;
                    try {
                      await navigator.clipboard.writeText(invite.body);
                      setCopiedCredentials(true);
                      toast.success('Credentials copied to clipboard');
                    } catch {
                      toast.error('Clipboard unavailable', 'Copy the temporary password manually above.');
                    }
                  }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {copiedCredentials ? (
                      <CheckCircle2 className="h-4 w-4 text-success" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    {copiedCredentials ? 'Copied' : 'Copy Credentials'}
                  </span>
                </Button>
                {invite && (
                  <a
                    href={invite.mailtoUrl}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-semibold text-white transition hover:opacity-90"
                  >
                    <Mail className="h-4 w-4" />
                    Send Temporary Password Email
                  </a>
                )}
                <Button variant="secondary" onClick={() => setIssuedCredentials(null)}>
                  Done
                </Button>
              </>
            }
          >
            {issuedCredentials && (
              <div className="space-y-4">
                <div className="rounded-xl border border-success/40 bg-success/10 p-3.5 text-xs text-success">
                  <p className="font-semibold">
                    Staff account created for {issuedCredentials.fullName} ({issuedCredentials.roleName})
                  </p>
                  <p className="mt-1">
                    {issuedCredentials.needsEmailConfirmation
                      ? 'Supabase sent a verification email. Once verified, they can sign in at /staff/login using this temporary password.'
                      : 'Account is active immediately for sign-in at /staff/login.'}
                  </p>
                </div>

                <div className="space-y-2 rounded-xl border border-border bg-surface2 p-4 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-textMuted">Staff Email</span>
                    <span className="font-mono font-semibold text-textPrimary">
                      {issuedCredentials.email}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-textMuted">Temporary Password</span>
                    <span className="rounded bg-surface1 px-2 py-1 font-mono text-sm font-bold text-accent">
                      {issuedCredentials.tempPassword}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-textMuted">Staff Login URL</span>
                    <span className="font-mono text-textSecondary">
                      {getAuthRedirectUrl('/staff/login')}
                    </span>
                  </div>
                </div>

                <p className="text-[11px] leading-relaxed text-textMuted">
                  When the staff member signs in with this temporary password, TRENDZO will verify it
                  and require them to choose and save a personal password before accessing any staff tools.
                </p>
              </div>
            )}
          </Modal>
        );
      })()}

      {/* Role Assignment Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Assign Role — ${editTarget?.email || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="role-assign-form" loading={saving}>
              Save Role Assignment
            </Button>
          </>
        }
      >
        <form id="role-assign-form" onSubmit={handleAssignRole} className="space-y-4">
          <Select
            id="ur-role"
            label="Primary Role"
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value)}
          >
            {assignableRoles.map((role) => (
              <option key={role.id} value={role.code}>
                {role.name} ({role.is_admin_tier ? 'Admin Tier' : role.is_staff_tier ? 'Staff Tier' : 'Customer'})
              </option>
            ))}
          </Select>
          <Checkbox
            id="ur-active"
            label="Role Assignment Active"
            description="Uncheck to revoke panel login privileges for this role."
            checked={roleActive}
            onChange={(e) => setRoleActive(e.target.checked)}
          />
        </form>
      </Modal>

      {/* Edit Profile & Status Modal */}
      <Modal
        open={Boolean(profileTarget)}
        onClose={() => setProfileTarget(null)}
        title={`Edit User — ${profileTarget?.email || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setProfileTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="staff-profile-form" loading={saving}>
              Save Details
            </Button>
          </>
        }
      >
        <form id="staff-profile-form" onSubmit={handleSaveProfile} className="space-y-4">
          <Input
            id="sp-name"
            label="Full Name"
            value={profileForm.full_name}
            onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
          />
          <Input
            id="sp-phone"
            label="Phone"
            value={profileForm.phone}
            onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
          />
          <Checkbox
            id="sp-active"
            label="Account Active"
            description="Uncheck to suspend account access across all portals."
            checked={profileForm.is_active}
            onChange={(e) => setProfileForm({ ...profileForm, is_active: e.target.checked })}
          />
        </form>
      </Modal>

      {/* Individual Permission Overrides Modal */}
      <Modal
        open={Boolean(overrideTarget)}
        onClose={() => setOverrideTarget(null)}
        title={`Individual Permission Overrides — ${overrideTarget?.email || ''}`}
        subtitle="Deny always overrides Grant and Role defaults."
        maxWidth="max-w-2xl"
      >
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-border">
          {permissions.map((perm) => {
            const currentEffect = userOverrides[perm.id] || '';
            const lockedForNonSuper =
              !isSuperAdmin &&
              ['admin_users.read', 'admin_users.write', 'staff_admin.write', 'settings.write'].includes(
                perm.code
              );
            return (
              <div key={perm.id} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-mono text-xs font-semibold text-textPrimary">{perm.code}</p>
                  <p className="text-[11px] text-textMuted">{perm.description}</p>
                </div>
                <select
                  value={currentEffect}
                  disabled={lockedForNonSuper}
                  aria-label={`Override for ${perm.code}`}
                  onChange={(e) => handleSetOverride(perm.id, e.target.value)}
                  className="h-8 rounded-lg border border-border bg-surface2 px-2.5 text-xs text-textPrimary disabled:opacity-50"
                >
                  <option value="">Inherit from Role</option>
                  <option value="grant">Explicit Grant</option>
                  <option value="deny">Explicit Deny</option>
                </select>
              </div>
            );
          })}
        </div>
      </Modal>

      {/* Staff Activity & Assigned Tasks Modal */}
      <Modal
        open={Boolean(activityTarget)}
        onClose={() => setActivityTarget(null)}
        title={`Monitoring — ${activityTarget?.full_name || activityTarget?.email || ''}`}
        maxWidth="max-w-2xl"
      >
        {loadingActivity ? (
          <p className="text-xs text-textMuted">Loading activity and tasks...</p>
        ) : (
          <div className="space-y-5">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-textMuted">
                Assigned Tasks ({assignedTasks.length})
              </h4>
              {assignedTasks.length === 0 ? (
                <p className="mt-1 text-xs text-textMuted">No tasks assigned.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {assignedTasks.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between rounded-lg border border-border bg-surface2 px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-textPrimary">{t.title}</span>
                      <Badge tone={statusToTone(t.status)}>{t.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-textMuted">
                Recent Audit Activity ({activityLogs.length})
              </h4>
              {activityLogs.length === 0 ? (
                <p className="mt-1 text-xs text-textMuted">No recorded actions yet.</p>
              ) : (
                <ul className="mt-2 divide-y divide-border text-xs">
                  {activityLogs.map((log) => (
                    <li key={log.id} className="flex items-center justify-between py-2">
                      <span className="font-mono text-accent">{log.action}</span>
                      <span className="text-textMuted">{formatDateTime(log.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
