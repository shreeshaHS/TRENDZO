import { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, UserCheck } from 'lucide-react';
import { getAuthRedirectUrl } from '../../config/env';
import { supabase, getErrorMessage } from '../../lib/supabase';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../layouts/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input, Select } from '../../components/ui/FormFields';

export function StaffProfilePage() {
  const {
    user,
    profile,
    roleCode,
    roleName,
    permissions,
    overrides,
    isAccountActive,
    updateCustomerProfile,
  } = useAuth();
  const toast = useToast();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('en');
  const [preferredTheme, setPreferredTheme] = useState('dark');
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  useEffect(() => {
    setFullName(profile?.full_name || '');
    setPhone(profile?.phone || '');
    setPreferredLanguage(profile?.preferred_language || 'en');
    setPreferredTheme(profile?.preferred_theme || 'dark');
  }, [profile]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error('Full name is required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        preferred_language: preferredLanguage,
        preferred_theme: preferredTheme,
      };
      if (typeof updateCustomerProfile === 'function') {
        const res = await updateCustomerProfile(payload);
        if (res?.error) throw res.error;
      } else {
        const { error: err } = await supabase.from('profiles').update(payload).eq('id', user.id);
        if (err) throw err;
      }
      toast.success('Profile preferences updated');
    } catch (err) {
      toast.error('Update failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setSendingReset(true);
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: getAuthRedirectUrl('/auth/callback?type=recovery&next=/staff/login'),
      });
      if (err) throw err;
      toast.success('Password reset email sent', `Check ${user.email} for reset instructions.`);
    } catch (err) {
      toast.error('Unable to send reset email', getErrorMessage(err));
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Profile & Access"
        subtitle="Manage your personal display settings and inspect your active RBAC permissions."
        breadcrumbs={[{ label: 'Profile' }]}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Personal Information" className="lg:col-span-2">
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="staff-profile-name"
                label="Full Name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
              <Input
                id="staff-profile-email"
                label="Work Email (Read-only)"
                value={user?.email || profile?.email || ''}
                disabled
              />
              <Input
                id="staff-profile-phone"
                label="Contact Phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
              />
              <Select
                id="staff-profile-language"
                label="Preferred Language"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
              >
                <option value="en">English</option>
                <option value="hi">Hindi</option>
              </Select>
              <Select
                id="staff-profile-theme"
                label="Workspace Theme Preference"
                value={preferredTheme}
                onChange={(e) => setPreferredTheme(e.target.value)}
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </Select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={sendingReset}
                onClick={handlePasswordReset}
              >
                <KeyRound className="mr-1.5 inline h-3.5 w-3.5" />
                Send Password Reset Email
              </Button>
              <Button type="submit" loading={saving}>
                Save Preferences
              </Button>
            </div>
          </form>
        </Card>

        <Card title="Role & Security Scope">
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between rounded-lg border border-border bg-surface2 p-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-accent" />
                <span className="font-medium text-textPrimary">Assigned Role</span>
              </div>
              <Badge tone="accent">{roleName || roleCode || 'Staff'}</Badge>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-surface2 p-3">
              <span className="font-medium text-textPrimary">Account Status</span>
              <Badge tone={isAccountActive ? 'success' : 'danger'}>
                {isAccountActive ? 'Active' : 'Suspended'}
              </Badge>
            </div>

            <div>
              <p className="mb-2 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-textMuted">
                <ShieldCheck className="h-3.5 w-3.5 text-success" />
                Effective Permissions ({permissions.length})
              </p>
              <div className="flex max-h-52 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border bg-surface2 p-2.5">
                {permissions.length === 0 ? (
                  <span className="text-textMuted">No permissions granted.</span>
                ) : (
                  permissions.map((perm) => (
                    <span
                      key={perm}
                      className="rounded border border-border bg-surface1 px-2 py-0.5 font-mono text-[11px] text-textSecondary"
                    >
                      {perm}
                    </span>
                  ))
                )}
              </div>
            </div>

            {overrides?.length > 0 && (
              <div>
                <p className="mb-1.5 font-semibold uppercase tracking-wider text-textMuted">
                  Individual Overrides ({overrides.length})
                </p>
                <div className="space-y-1">
                  {overrides.map((ov) => (
                    <div
                      key={ov.id || ov.permission_code}
                      className="flex items-center justify-between rounded border border-border bg-surface2 px-2.5 py-1.5"
                    >
                      <span className="font-mono text-[11px] text-textPrimary">
                        {ov.permission_code || ov.permissions?.code}
                      </span>
                      <Badge tone={ov.effect === 'deny' ? 'danger' : 'success'}>{ov.effect}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
