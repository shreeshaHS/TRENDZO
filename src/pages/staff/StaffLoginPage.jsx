import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AlertCircle, Lock, Moon, Sun } from 'lucide-react';
import { env } from '../../config/env';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { ForgotPasswordForm } from '../../components/auth/ForgotPasswordForm';
import { TemporaryPasswordChangeForm } from '../../components/auth/TemporaryPasswordChangeForm';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/FormFields';
import { TrenzoLogo } from '../../components/ui/TrenzoLogo';

export function StaffLoginPage() {
  const { user, isAuthorizedStaff, mustChangePassword, loading, signIn } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verifiedTempPassword, setVerifiedTempPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [forgotMode, setForgotMode] = useState(false);

  const requiresTempPasswordChange = Boolean(
    !loading && user && isAuthorizedStaff && mustChangePassword
  );

  if (!loading && user && isAuthorizedStaff && !mustChangePassword) {
    const target = location.state?.from?.pathname || '/staff';
    return <Navigate to={target} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter both staff email and password.');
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
        <TrenzoLogo subtitle="Staff Operations" />

        <div className="mt-6">
          <h1 className="font-display text-xl font-bold text-textPrimary">
            {requiresTempPasswordChange
              ? 'Change Temporary Password'
              : forgotMode
              ? 'Reset Staff Password'
              : 'Staff Portal Sign In'}
          </h1>
          <p className="mt-1 text-xs text-textSecondary">
            {requiresTempPasswordChange
              ? 'Your temporary password is verified. Set and save your new password to continue.'
              : forgotMode
              ? 'Enter your staff email address to receive a secure password reset link.'
              : 'Authorized Trendzo employees only (Operations, Inventory, Orders, Support & Delivery).'}
          </p>
        </div>

        {requiresTempPasswordChange ? (
          <div className="mt-5">
            <TemporaryPasswordChangeForm
              verifiedTemporaryPassword={verifiedTempPassword}
              portalLabel="Staff Workspace"
            />
          </div>
        ) : forgotMode ? (
          <div className="mt-5">
            <ForgotPasswordForm
              initialEmail={email}
              emailInputId="staff-forgot-email"
              emailLabel="Staff Email"
              emailPlaceholder="staff@trendzo.example"
              nextPath="/staff/login"
              onBack={() => setForgotMode(false)}
              backLabel="Back to Staff Sign In"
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
                id="staff-email"
                type="email"
                label="Staff Email"
                autoComplete="email"
                required
                placeholder="staff@trendzo.example"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={!env.isConfigured || submitting}
              />
              <Input
                id="staff-password"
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
              <Button type="submit" loading={submitting} disabled={!env.isConfigured} className="w-full">
                <span className="inline-flex items-center gap-2">
                  <Lock className="h-4 w-4" /> Sign In to Staff Workspace
                </span>
              </Button>
            </form>
          </>
        )}

        <div className="mt-6 border-t border-border pt-4 text-[11px] leading-relaxed text-textMuted">
          Staff accounts and permissions are provisioned centrally by Trendzo Administrators.
          Customer accounts cannot access staff operations.
        </div>
      </div>
    </div>
  );
}
