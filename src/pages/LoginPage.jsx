import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Lock, Moon, Sun, AlertCircle } from 'lucide-react';
import { env } from '../config/env';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { ForgotPasswordForm } from '../components/auth/ForgotPasswordForm';
import { TemporaryPasswordChangeForm } from '../components/auth/TemporaryPasswordChangeForm';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/FormFields';
import { TrenzoLogo } from '../components/ui/TrenzoLogo';
import goldLogo from '../assets/trenzo-gold-logo.png';

export function LoginPage() {
  const { user, isAuthorizedAdmin, mustChangePassword, loading, signIn } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verifiedTempPassword, setVerifiedTempPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [forgotMode, setForgotMode] = useState(false);

  const requiresTempPasswordChange = Boolean(
    !loading && user && isAuthorizedAdmin && mustChangePassword
  );

  if (!loading && user && isAuthorizedAdmin && !mustChangePassword) {
    const target = location.state?.from?.pathname || '/admin';
    return <Navigate to={target} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter both email and password.');
      return;
    }
    setSubmitting(true);
    try {
      const data = await signIn(email.trim(), password);
      if (data?.user?.user_metadata?.must_change_password) {
        setVerifiedTempPassword(password);
      }
    } catch (err) {
      setVerifiedTempPassword('');
      setError(err.message || 'Sign-in failed. Verify your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-10">
      <div className="absolute right-4 top-4">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle color theme"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface1 px-3 text-xs font-medium text-textSecondary hover:bg-surface2 hover:text-textPrimary"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4 text-warning" /> : <Moon className="h-4 w-4" />}
          <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
        </button>
      </div>

      <div className="w-full max-w-md rounded-2xl border border-border bg-surface1 p-6 shadow-2xl sm:p-8">
        <div className="flex items-center justify-between">
          <TrenzoLogo />
          <div className="rounded-lg bg-white px-2 py-1 shadow-sm">
            <img src={goldLogo} alt="Trenzo" className="h-6 w-auto object-contain" />
          </div>
        </div>

        <div className="mt-6">
          <h1 className="font-display text-xl font-bold text-textPrimary">
            {requiresTempPasswordChange
              ? 'Change Temporary Password'
              : forgotMode
              ? 'Reset Admin Password'
              : 'Admin Sign In'}
          </h1>
          <p className="mt-1 text-xs text-textSecondary">
            {requiresTempPasswordChange
              ? 'Your temporary password is verified. Choose and save a permanent password to continue.'
              : forgotMode
              ? 'Enter your authorized admin email address to receive a password reset link.'
              : 'Restricted to authorized Trenzo Super Admin and Admin accounts.'}
          </p>
        </div>

        {!env.isConfigured && (
          <div className="mt-4 rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-xs text-textSecondary">
            <p className="font-semibold text-warning">Environment not configured</p>
            <p className="mt-1">
              Set <code className="rounded bg-surface2 px-1">VITE_SUPABASE_URL</code> and{' '}
              <code className="rounded bg-surface2 px-1">VITE_SUPABASE_PUBLISHABLE_KEY</code> in{' '}
              <code className="rounded bg-surface2 px-1">.env.local</code>, and execute{' '}
              <code className="rounded bg-surface2 px-1">database_setup.sql</code> in Supabase SQL
              Editor.
            </p>
          </div>
        )}

        {requiresTempPasswordChange ? (
          <div className="mt-5">
            <TemporaryPasswordChangeForm
              verifiedTemporaryPassword={verifiedTempPassword}
              portalLabel="Admin Panel"
            />
          </div>
        ) : forgotMode ? (
          <div className="mt-5">
            <ForgotPasswordForm
              initialEmail={email}
              emailInputId="admin-forgot-email"
              emailLabel="Admin Email"
              emailPlaceholder="admin@trenzo.example"
              nextPath="/admin/login"
              onBack={() => setForgotMode(false)}
              backLabel="Back to Admin Sign In"
            />
          </div>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger/10 p-3 text-xs text-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <Input
                id="admin-email"
                type="email"
                label="Admin Email"
                autoComplete="email"
                required
                placeholder="admin@trenzo.example"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={!env.isConfigured || submitting}
              />
              <Input
                id="admin-password"
                type="password"
                label="Password"
                autoComplete="current-password"
                required
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={!env.isConfigured || submitting}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setForgotMode(true);
                  }}
                  className="text-xs font-semibold text-accent hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <Button
                type="submit"
                loading={submitting}
                disabled={!env.isConfigured}
                className="w-full"
              >
                <span className="inline-flex items-center gap-2">
                  <Lock className="h-4 w-4" /> Sign In to Admin Panel
                </span>
              </Button>
            </form>
          </>
        )}

        <div className="mt-6 border-t border-border pt-4 text-[11px] leading-relaxed text-textMuted">
          Public registration cannot grant admin access. First Super Admin accounts must be
          provisioned via Supabase Dashboard Auth and linked in <code className="text-textSecondary">user_roles</code>.
        </div>
      </div>
    </div>
  );
}
