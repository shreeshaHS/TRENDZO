import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, KeyRound, MapPin, Package, User } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { useToast } from '../../hooks/useToast';
import { getErrorMessage } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Select } from '../../components/ui/FormFields';

export function AccountPage() {
  const {
    user,
    profile,
    roleName,
    isAuthorizedAdmin,
    isAuthorizedStaff,
    updateCustomerProfile,
    requestPasswordReset,
    signOut,
  } = useAuth();
  const { setTheme } = useTheme();
  const toast = useToast();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [preferredLanguage, setPreferredLanguage] = useState(profile?.preferred_language || 'en');
  const [preferredTheme, setPreferredTheme] = useState(profile?.preferred_theme || 'dark');
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  useEffect(() => {
    setFullName(profile?.full_name || '');
    setPhone(profile?.phone || '');
    setPreferredLanguage(profile?.preferred_language || 'en');
    setPreferredTheme(profile?.preferred_theme || 'dark');
  }, [profile]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateCustomerProfile({
        full_name: fullName,
        phone,
        preferred_language: preferredLanguage,
        preferred_theme: preferredTheme,
      });
      setTheme(preferredTheme);
      toast.success('Profile updated');
    } catch (err) {
      toast.error('Failed to update profile', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1100px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-textPrimary">My Account</h1>
          <p className="mt-1 text-xs text-textMuted">{user?.email}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={signOut}>
          Sign Out
        </Button>
      </div>

      {(isAuthorizedAdmin || isAuthorizedStaff) && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-accent/40 bg-accentSoft/40 p-4">
          <div>
            <p className="text-sm font-semibold text-textPrimary">
              Employee Access Active ({roleName || 'Staff'})
            </p>
            <p className="text-xs text-textSecondary">
              You are currently viewing the Customer storefront account page. Open your role-based operations workspace below.
            </p>
          </div>
          <div className="flex gap-2">
            {isAuthorizedStaff && (
              <Link to="/staff">
                <Button size="sm">Open Staff Panel →</Button>
              </Link>
            )}
            {isAuthorizedAdmin && (
              <Link to="/admin">
                <Button size="sm" variant="secondary">Open Admin Panel →</Button>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Quick Navigation Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Link
          to="/account/orders"
          className="flex items-center gap-3 rounded-xl border border-border bg-surface1 p-4 hover:border-accent"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accentSoft text-accent">
            <Package className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-textPrimary">My Orders</p>
            <p className="text-xs text-textMuted">Order history & tracking</p>
          </div>
        </Link>
        <Link
          to="/account/addresses"
          className="flex items-center gap-3 rounded-xl border border-border bg-surface1 p-4 hover:border-accent"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accentSoft text-accent">
            <MapPin className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-textPrimary">Saved Addresses</p>
            <p className="text-xs text-textMuted">Manage delivery locations</p>
          </div>
        </Link>
        <Link
          to="/wishlist"
          className="flex items-center gap-3 rounded-xl border border-border bg-surface1 p-4 hover:border-accent"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accentSoft text-accent">
            <Heart className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-textPrimary">Wishlist</p>
            <p className="text-xs text-textMuted">Saved favorite products</p>
          </div>
        </Link>
      </div>

      <Card
        title="Personal Information & Preferences"
        action={<User className="h-4 w-4 text-textMuted" />}
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="acc-name"
            label="Full Name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          <Input
            id="acc-phone"
            label="Phone Number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Select
            id="acc-lang"
            label="Preferred Language"
            value={preferredLanguage}
            onChange={(e) => setPreferredLanguage(e.target.value)}
          >
            <option value="en">English</option>
            <option value="hi">Hindi (हिन्दी)</option>
            <option value="kn">Kannada (ಕನ್ನಡ)</option>
          </Select>
          <Select
            id="acc-theme"
            label="Preferred Theme"
            value={preferredTheme}
            onChange={(e) => setPreferredTheme(e.target.value)}
          >
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </Select>
          <div className="sm:col-span-2 pt-2">
            <Button type="submit" loading={saving}>
              Save Profile Changes
            </Button>
          </div>
        </form>
      </Card>

      <Card
        title="Password & Security"
        action={<KeyRound className="h-4 w-4 text-textMuted" />}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-textPrimary">Reset your account password</p>
            <p className="text-xs text-textSecondary">
              Receive a secure password reset link at <strong className="text-textPrimary">{user?.email}</strong>.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            loading={sendingReset}
            disabled={!user?.email}
            onClick={async () => {
              if (!user?.email) return;
              setSendingReset(true);
              try {
                await requestPasswordReset(user.email, '/account');
                toast.success('Password reset email sent', `Check ${user.email} for your reset link.`);
              } catch (err) {
                toast.error('Unable to send reset email', getErrorMessage(err));
              } finally {
                setSendingReset(false);
              }
            }}
          >
            Send Password Reset Link
          </Button>
        </div>
      </Card>
    </div>
  );
}
