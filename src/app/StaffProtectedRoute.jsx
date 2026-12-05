import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert, Database, LogOut } from 'lucide-react';
import { env } from '../config/env';
import { useAuth } from '../hooks/useAuth';
import { TemporaryPasswordGateScreen } from '../components/auth/TemporaryPasswordChangeForm';
import { Button } from '../components/ui/Button';
import { TrenzoLogo } from '../components/ui/TrenzoLogo';

export function StaffProtectedRoute({ children, requiredPermission = null }) {
  const {
    user,
    loading,
    isAuthorizedStaff,
    isAccountActive,
    mustChangePassword,
    hasPermission,
    authError,
    signOut,
    roleCode,
  } = useAuth();
  const location = useLocation();

  if (!env.isConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-6">
        <div className="w-full max-w-lg rounded-2xl border border-border bg-surface1 p-6 shadow-xl">
          <TrenzoLogo subtitle="Staff Operations" />
          <div className="mt-5 flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
            <div>
              <h1 className="text-lg font-bold text-textPrimary">Supabase Configuration Required</h1>
              <p className="mt-1 text-sm text-textSecondary">
                Configure <code className="rounded bg-surface2 px-1.5 py-0.5">.env.local</code> and
                execute Phase 1–3 SQL setup scripts in Supabase SQL Editor.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-bg gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-border border-t-accent" />
        <p className="text-sm text-textSecondary">Verifying staff session and permissions...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/staff/login" state={{ from: location }} replace />;
  }

  if (authError || !isAccountActive || !isAuthorizedStaff) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-6">
        <div className="w-full max-w-md rounded-2xl border border-danger/40 bg-surface1 p-6 text-center shadow-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-danger/15 text-danger">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-textPrimary">
            {!isAccountActive ? 'Staff Account Suspended' : 'Staff Access Denied'}
          </h1>
          <p className="mt-2 text-sm text-textSecondary">
            {authError ||
              (!isAccountActive
                ? `Your account (${user.email}) is currently inactive or suspended. Contact an Administrator.`
                : `Your account (${user.email}) resolved to role "${roleCode || 'customer'}", which is not authorized for the Staff Panel. If you already assigned a Staff role in Admin → Users & Staff, ensure database_phase3_migration.sql has been executed in Supabase SQL Editor.`)}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button variant="secondary" onClick={signOut}>
              <span className="inline-flex items-center gap-2">
                <LogOut className="h-4 w-4" /> Sign out
              </span>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (mustChangePassword) {
    return (
      <TemporaryPasswordGateScreen
        subtitle="Staff Security Setup"
        portalLabel="Staff Workspace"
        description="First-time staff accounts must verify their temporary password and save a new personal password."
      />
    );
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return (
      <div className="rounded-2xl border border-warning/40 bg-surface1 p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-warning" />
        <h2 className="mt-3 text-lg font-bold text-textPrimary">Module Restricted</h2>
        <p className="mt-1 text-sm text-textSecondary">
          Your role and permission overrides do not include{' '}
          <code className="rounded bg-surface2 px-1.5 py-0.5 font-mono text-xs">
            {requiredPermission}
          </code>
          .
        </p>
      </div>
    );
  }

  return children;
}
