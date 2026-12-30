import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert, Database, LogOut } from 'lucide-react';
import { env } from '../config/env';
import { useAuth } from '../hooks/useAuth';
import { TemporaryPasswordGateScreen } from '../components/auth/TemporaryPasswordChangeForm';
import { Button } from '../components/ui/Button';
import { TrenzoLogo } from '../components/ui/TrenzoLogo';

export function ProtectedRoute({ children, requiredPermission = null, requireSuperAdmin = false }) {
  const {
    user,
    loading,
    isAuthorizedAdmin,
    isSuperAdmin,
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
          <TrenzoLogo />
          <div className="mt-5 flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
            <div>
              <h1 className="text-lg font-bold text-textPrimary">Supabase Configuration Required</h1>
              <p className="mt-1 text-sm text-textSecondary">
                Copy <code className="rounded bg-surface2 px-1.5 py-0.5">.env.example</code> to{' '}
                <code className="rounded bg-surface2 px-1.5 py-0.5">.env.local</code>, add your{' '}
                <code className="rounded bg-surface2 px-1.5 py-0.5">VITE_SUPABASE_URL</code> and{' '}
                <code className="rounded bg-surface2 px-1.5 py-0.5">VITE_SUPABASE_PUBLISHABLE_KEY</code>,
                and run <code className="rounded bg-surface2 px-1.5 py-0.5">database_setup.sql</code> in
                Supabase SQL Editor.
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
        <p className="text-sm text-textSecondary">Verifying admin session and permissions...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  if (authError || !isAuthorizedAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-6">
        <div className="w-full max-w-md rounded-2xl border border-danger/40 bg-surface1 p-6 text-center shadow-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-danger/15 text-danger">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-textPrimary">Admin Access Denied</h1>
          <p className="mt-2 text-sm text-textSecondary">
            {authError ||
              `Your account (${user.email}) has role "${roleCode || 'none'}", which is not authorized for the Trendzo Admin Panel.`}
          </p>
          <p className="mt-2 text-xs text-textMuted">
            Admin privileges can only be assigned by a Super Admin or via initial Supabase setup.
          </p>
          <div className="mt-5 flex justify-center">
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
        subtitle="Admin Security Setup"
        portalLabel="Admin Panel"
        description="Verify your temporary password and set a permanent password to access the Admin Panel."
      />
    );
  }

  if ((requireSuperAdmin && !isSuperAdmin) || (requiredPermission && !hasPermission(requiredPermission))) {
    return (
      <div className="rounded-2xl border border-warning/40 bg-surface1 p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-warning" />
        <h2 className="mt-3 text-lg font-bold text-textPrimary">Insufficient Permissions</h2>
        <p className="mt-1 text-sm text-textSecondary">
          Your role does not grant permission to access this module
          {requireSuperAdmin ? ' (Super Admin required).' : ` (${requiredPermission}).`}
        </p>
      </div>
    );
  }

  return children;
}
