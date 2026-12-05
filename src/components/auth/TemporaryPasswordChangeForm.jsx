import { useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { getErrorMessage } from '../../lib/supabase';
import { Button } from '../ui/Button';
import { Input } from '../ui/FormFields';
import { TrenzoLogo } from '../ui/TrenzoLogo';

/**
 * Verifies a staff/admin temporary password and requires setting a permanent password.
 */
export function TemporaryPasswordChangeForm({
  verifiedTemporaryPassword = '',
  portalLabel = 'Staff Workspace',
  onComplete,
}) {
  const { user, completeTemporaryPasswordChange, signOut } = useAuth();

  const hasVerifiedTemp = Boolean(verifiedTemporaryPassword);
  const [temporaryPassword, setTemporaryPassword] = useState(verifiedTemporaryPassword);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const activeTemp = hasVerifiedTemp ? verifiedTemporaryPassword : temporaryPassword;
    if (!activeTemp) {
      setError('Enter the temporary password provided by your administrator.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword === activeTemp) {
      setError('New password must be different from your temporary password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await completeTemporaryPasswordChange({
        temporaryPassword: activeTemp,
        newPassword,
      });
      if (onComplete) {
        onComplete();
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to update password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-xl border border-info/40 bg-info/10 p-3 text-xs text-textSecondary">
        {hasVerifiedTemp ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
        ) : (
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-info" />
        )}
        <div>
          <p className="font-semibold text-textPrimary">
            {hasVerifiedTemp
              ? 'Temporary password verified'
              : 'Temporary password verification required'}
          </p>
          <p className="mt-0.5">
            {hasVerifiedTemp
              ? `Signed in as ${user?.email}. Choose and save your new password to unlock ${portalLabel}.`
              : `Signed in as ${user?.email}. Enter the temporary password sent by your administrator to set and save your new password.`}
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger/10 p-3 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {!hasVerifiedTemp && (
          <Input
            id="temp-current-password"
            type="password"
            label="Temporary Password"
            required
            autoComplete="current-password"
            placeholder="Enter temporary password"
            value={temporaryPassword}
            onChange={(e) => setTemporaryPassword(e.target.value)}
            disabled={submitting}
          />
        )}
        <Input
          id="temp-new-password"
          type="password"
          label="New Password (min 8 chars)"
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="Create a strong password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          disabled={submitting}
        />
        <Input
          id="temp-confirm-password"
          type="password"
          label="Confirm New Password"
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="Re-enter your new password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          disabled={submitting}
        />
        <Button type="submit" loading={submitting} className="w-full">
          <span className="inline-flex items-center gap-2">
            <KeyRound className="h-4 w-4" />
            {hasVerifiedTemp ? 'Change & Save Password' : 'Verify & Save New Password'}
          </span>
        </Button>
      </form>

      <button
        type="button"
        onClick={signOut}
        disabled={submitting}
        className="inline-flex w-full items-center justify-center gap-1.5 text-xs font-medium text-textMuted hover:text-textPrimary"
      >
        <LogOut className="h-3.5 w-3.5" />
        Sign out and use a different account
      </button>
    </div>
  );
}

/**
 * Full-screen route guard displayed when an authenticated employee/admin still has a temporary password.
 */
export function TemporaryPasswordGateScreen({
  subtitle = 'Staff Security Setup',
  portalLabel = 'Staff Workspace',
  description = 'Verify your temporary password and save a permanent password to continue.',
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface1 p-6 shadow-2xl sm:p-8">
        <TrenzoLogo subtitle={subtitle} />
        <div className="mt-6">
          <h1 className="font-display text-xl font-bold text-textPrimary">
            Change Temporary Password
          </h1>
          <p className="mt-1 text-xs text-textSecondary">{description}</p>
        </div>
        <div className="mt-5">
          <TemporaryPasswordChangeForm portalLabel={portalLabel} />
        </div>
      </div>
    </div>
  );
}
