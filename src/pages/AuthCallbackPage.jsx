import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { sanitizeNextPath } from '../lib/validators';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/FormFields';
import { TrenzoLogo } from '../components/ui/TrenzoLogo';

export function AuthCallbackPage() {
  const {
    user,
    loading: authLoading,
    isStaffTier,
    isAuthorizedStaff,
    isAuthorizedAdmin,
    refreshAuth,
    updatePassword,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const refreshAuthRef = useRef(refreshAuth);
  refreshAuthRef.current = refreshAuth;

  const [status, setStatus] = useState('verifying'); // verifying | recovery | verified | error
  const [callbackKind, setCallbackKind] = useState('verification'); // verification | recovery
  const [message, setMessage] = useState('Completing verification...');
  const [recoveryError, setRecoveryError] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);

  useEffect(() => {
    let active = true;

    if (!supabase) {
      setStatus('error');
      setMessage('Supabase client is not configured.');
      return () => {
        active = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setCallbackKind('recovery');
        setStatus('recovery');
        setMessage('Set a new password for your TRENDZO account.');
      }
    });

    async function processCallback() {
      const searchParams = new URLSearchParams(location.search);
      const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));

      const errDesc =
        searchParams.get('error_description') ||
        hashParams.get('error_description') ||
        searchParams.get('error') ||
        hashParams.get('error');

      if (errDesc) {
        if (active) {
          setStatus('error');
          setMessage(errDesc.replace(/\+/g, ' '));
        }
        return;
      }

      const type = searchParams.get('type') || hashParams.get('type') || '';
      const code = searchParams.get('code');
      const tokenHash = searchParams.get('token_hash');

      try {
        let activeSession = null;

        if (tokenHash && type) {
          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type,
          });
          if (error) throw error;
          activeSession = data?.session ?? null;
        } else if (code) {
          const { data: existing } = await supabase.auth.getSession();
          if (existing?.session) {
            activeSession = existing.session;
          } else {
            const { data, error } = await supabase.auth.exchangeCodeForSession(code);
            if (error) throw error;
            activeSession = data?.session ?? null;
          }
        } else {
          const { data, error } = await supabase.auth.getSession();
          if (error) throw error;
          activeSession = data?.session ?? null;
        }

        if (refreshAuthRef.current) {
          await refreshAuthRef.current();
        }

        if (!active) return;

        if (type === 'recovery') {
          if (!activeSession) {
            throw new Error('Password reset link is invalid or has expired. Please request a new one.');
          }
          setCallbackKind('recovery');
          setStatus('recovery');
          setMessage('Set a new password for your TRENDZO account.');
        } else {
          setCallbackKind('verification');
          setStatus('verified');
          setMessage('Your email has been verified successfully!');
        }
      } catch (err) {
        if (active) {
          setStatus('error');
          setMessage(getErrorMessage(err, 'Verification link is invalid or has expired.'));
        }
      }
    }

    processCallback();
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [location.search, location.hash]);

  const searchParams = new URLSearchParams(location.search);
  const nextParam = sanitizeNextPath(searchParams.get('next'), '');

  const destinationPath =
    nextParam ||
    (isStaffTier && isAuthorizedStaff
      ? '/staff'
      : isAuthorizedAdmin
      ? '/admin'
      : user
      ? '/account'
      : '/login');

  useEffect(() => {
    if (status !== 'verified' || authLoading) return;
    const timer = setTimeout(() => {
      navigate(destinationPath, { replace: true });
    }, 1500);
    return () => clearTimeout(timer);
  }, [status, authLoading, destinationPath, navigate]);

  const handlePasswordUpdate = async (e) => {
    e.preventDefault();
    setRecoveryError('');

    if (newPassword.length < 8) {
      setRecoveryError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setRecoveryError('Passwords do not match.');
      return;
    }

    setUpdatingPassword(true);
    try {
      await updatePassword(newPassword);
      setStatus('verified');
      setMessage('Your password has been updated. Redirecting you back...');
    } catch (err) {
      setRecoveryError(getErrorMessage(err, 'Unable to update password. Please request a new reset link.'));
    } finally {
      setUpdatingPassword(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface1 p-6 shadow-2xl sm:p-8">
        <TrenzoLogo subtitle={callbackKind === 'recovery' ? 'Password Recovery' : 'Account Verification'} />

        {status === 'verifying' && (
          <div className="mt-6 flex flex-col items-center py-6 text-center">
            <Loader2 className="h-9 w-9 animate-spin text-accent" />
            <h1 className="mt-4 font-display text-lg font-bold text-textPrimary">Verifying Link...</h1>
            <p className="mt-1 text-xs text-textSecondary">{message}</p>
          </div>
        )}

        {status === 'verified' && (
          <div className="mt-6 flex flex-col items-center py-4 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-display text-xl font-bold text-textPrimary">
              {callbackKind === 'recovery' ? 'Password Updated' : 'Verification Complete'}
            </h1>
            <p className="mt-1 text-xs text-textSecondary">{message}</p>
            <div className="mt-6 flex w-full flex-col gap-2">
              <Button className="w-full" onClick={() => navigate(destinationPath, { replace: true })}>
                Continue to TRENDZO →
              </Button>
            </div>
          </div>
        )}

        {status === 'recovery' && (
          <div className="mt-6">
            <div className="flex items-center gap-2 text-accent">
              <KeyRound className="h-5 w-5" />
              <h1 className="font-display text-lg font-bold text-textPrimary">Set New Password</h1>
            </div>
            <p className="mt-1 text-xs text-textSecondary">{message}</p>

            {recoveryError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger/10 p-3 text-xs text-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{recoveryError}</span>
              </div>
            )}

            <form onSubmit={handlePasswordUpdate} className="mt-5 space-y-4">
              <Input
                id="recovery-pass"
                type="password"
                label="New Password (min 8 chars)"
                autoComplete="new-password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={updatingPassword}
              />
              <Input
                id="recovery-confirm"
                type="password"
                label="Confirm New Password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={updatingPassword}
              />
              <Button type="submit" loading={updatingPassword} className="w-full">
                Update Password
              </Button>
            </form>
          </div>
        )}

        {status === 'error' && (
          <div className="mt-6 flex flex-col items-center py-4 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-danger/15 text-danger">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-display text-lg font-bold text-textPrimary">
              Link Expired or Invalid
            </h1>
            <p className="mt-1 text-xs text-textSecondary">{message}</p>
            <div className="mt-6 flex w-full flex-col gap-2">
              <Link to="/forgot-password" className="w-full">
                <Button className="w-full">Request New Reset Link</Button>
              </Link>
              <div className="flex w-full gap-2">
                <Link to="/login" className="flex-1">
                  <Button variant="secondary" className="w-full">
                    Customer Login
                  </Button>
                </Link>
                <Link to="/staff/login" className="flex-1">
                  <Button variant="secondary" className="w-full">
                    Staff Login
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
