import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/FormFields';
import { TrenzoLogo } from '../components/ui/TrenzoLogo';

export function AuthCallbackPage() {
  const { user, loading: authLoading, isStaffTier, isAuthorizedStaff, isAuthorizedAdmin, refreshAuth } =
    useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [status, setStatus] = useState('verifying'); // verifying | recovery | verified | error
  const [message, setMessage] = useState('Completing verification...');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);

  useEffect(() => {
    let active = true;

    async function processCallback() {
      if (!supabase) {
        if (active) {
          setStatus('error');
          setMessage('Supabase client is not configured.');
        }
        return;
      }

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

      try {
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else {
          await supabase.auth.getSession();
        }

        if (refreshAuth) {
          await refreshAuth();
        }

        if (!active) return;

        if (type === 'recovery') {
          setStatus('recovery');
          setMessage('Set a new password for your TRENZO account.');
        } else {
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
    };
  }, [location.search, location.hash, refreshAuth]);

  const searchParams = new URLSearchParams(location.search);
  const nextParam = searchParams.get('next');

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
    if (newPassword.length < 8) {
      setMessage('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage('Passwords do not match.');
      return;
    }
    setUpdatingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setStatus('verified');
      setMessage('Password updated successfully! Redirecting to your account...');
    } catch (err) {
      setStatus('error');
      setMessage(getErrorMessage(err));
    } finally {
      setUpdatingPassword(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface1 p-6 shadow-2xl sm:p-8">
        <TrenzoLogo subtitle="Account Verification" />

        {status === 'verifying' && (
          <div className="mt-6 flex flex-col items-center py-6 text-center">
            <Loader2 className="h-9 w-9 animate-spin text-accent" />
            <h1 className="mt-4 font-display text-lg font-bold text-textPrimary">Verifying Email...</h1>
            <p className="mt-1 text-xs text-textSecondary">{message}</p>
          </div>
        )}

        {status === 'verified' && (
          <div className="mt-6 flex flex-col items-center py-4 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-display text-xl font-bold text-textPrimary">
              Verification Complete
            </h1>
            <p className="mt-1 text-xs text-textSecondary">{message}</p>
            <div className="mt-6 flex w-full flex-col gap-2">
              <Button className="w-full" onClick={() => navigate(destinationPath, { replace: true })}>
                Continue to TRENZO →
              </Button>
            </div>
          </div>
        )}

        {status === 'recovery' && (
          <div className="mt-6">
            <div className="flex items-center gap-2 text-accent">
              <KeyRound className="h-5 w-5" />
              <h1 className="font-display text-lg font-bold text-textPrimary">Reset Password</h1>
            </div>
            <p className="mt-1 text-xs text-textSecondary">{message}</p>

            <form onSubmit={handlePasswordUpdate} className="mt-5 space-y-4">
              <Input
                id="recovery-pass"
                type="password"
                label="New Password (min 8 chars)"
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
              Verification Failed
            </h1>
            <p className="mt-1 text-xs text-textSecondary">{message}</p>
            <div className="mt-6 flex w-full gap-2">
              <Link to="/login" className="flex-1">
                <Button variant="secondary" className="w-full">
                  Customer Login
                </Button>
              </Link>
              <Link to="/staff/login" className="flex-1">
                <Button className="w-full">Staff Login</Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
