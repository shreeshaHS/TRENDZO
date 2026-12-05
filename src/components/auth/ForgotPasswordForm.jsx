import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { env } from '../../config/env';
import { useAuth } from '../../hooks/useAuth';
import { getErrorMessage } from '../../lib/supabase';
import { isValidEmail } from '../../lib/validators';
import { Button } from '../ui/Button';
import { Input } from '../ui/FormFields';

/**
 * Reusable password-reset email request form shared across Customer, Staff, and Admin portals.
 */
export function ForgotPasswordForm({
  initialEmail = '',
  emailInputId = 'forgot-password-email',
  emailLabel = 'Email Address',
  emailPlaceholder = 'you@example.com',
  nextPath = '/login',
  submitLabel = 'Send Reset Link',
  onBack,
  backTo,
  backLabel = 'Back to Sign In',
}) {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState(initialEmail);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const trimmed = email.trim();
    if (!isValidEmail(trimmed)) {
      setError('Enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordReset(trimmed, nextPath);
      setSentTo(trimmed);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to send password reset email right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger/10 p-3 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {sentTo && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-success/40 bg-success/10 p-3 text-xs text-success"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            If an account exists for <strong>{sentTo}</strong>, a password reset link has been sent.
            Check your inbox and spam folder to choose a new password.
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id={emailInputId}
          type="email"
          label={emailLabel}
          required
          autoComplete="email"
          placeholder={emailPlaceholder}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={!env.isConfigured || submitting}
        />
        <Button type="submit" loading={submitting} disabled={!env.isConfigured} className="w-full">
          <span className="inline-flex items-center gap-2">
            <Mail className="h-4 w-4" /> {sentTo ? 'Resend Reset Link' : submitLabel}
          </span>
        </Button>
      </form>

      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-accent hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {backLabel}
        </button>
      ) : backTo ? (
        <div className="text-center">
          <Link
            to={backTo}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {backLabel}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
