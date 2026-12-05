import { useCallback, useEffect, useState } from 'react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { ErrorBanner, LoadingSkeleton } from '../components/ui/StateViews';
import { Checkbox, Input, Select, Textarea } from '../components/ui/FormFields';

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'kn', label: 'Kannada (ಕನ್ನಡ)' },
];

export function WebsiteSettingsPage() {
  const { user, hasPermission } = useAuth();
  const canWrite = hasPermission('settings.write');
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [settingId, setSettingId] = useState(null);

  const [form, setForm] = useState({
    site_name: 'Trenzo',
    tagline: 'Everything You Need, All in One Place.',
    default_theme: 'dark',
    default_currency: 'INR',
    enabled_languages: ['en', 'hi', 'kn'],
    support_email: '',
    support_phone: '',
    platform_legal_name: '',
    platform_gstin: '',
    platform_address: '',
    announcement_text: '',
    announcement_active: false,
    default_low_stock_threshold: 5,
  });

  const loadSettings = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('website_settings')
        .select('*')
        .eq('setting_key', 'global')
        .maybeSingle();
      if (err) throw err;
      if (data) {
        setSettingId(data.id);
        setForm({
          site_name: data.site_name || 'Trenzo',
          tagline: data.tagline || '',
          default_theme: data.default_theme || 'dark',
          default_currency: data.default_currency || 'INR',
          enabled_languages: data.enabled_languages || ['en', 'hi', 'kn'],
          support_email: data.support_email || '',
          support_phone: data.support_phone || '',
          platform_legal_name: data.platform_legal_name || '',
          platform_gstin: data.platform_gstin || '',
          platform_address: data.platform_address || '',
          announcement_text: data.announcement_text || '',
          announcement_active: Boolean(data.announcement_active),
          default_low_stock_threshold: data.default_low_stock_threshold ?? 5,
        });
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const toggleLang = (code) => {
    setForm((prev) => {
      const exists = prev.enabled_languages.includes(code);
      if (exists && prev.enabled_languages.length === 1) return prev;
      return {
        ...prev,
        enabled_languages: exists
          ? prev.enabled_languages.filter((l) => l !== code)
          : [...prev.enabled_languages, code],
      };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canWrite) return;
    setSaving(true);
    try {
      const payload = {
        setting_key: 'global',
        site_name: form.site_name.trim(),
        tagline: form.tagline.trim(),
        default_theme: form.default_theme,
        default_currency: form.default_currency.trim().toUpperCase() || 'INR',
        enabled_languages: form.enabled_languages,
        support_email: form.support_email.trim() || null,
        support_phone: form.support_phone.trim() || null,
        platform_legal_name: form.platform_legal_name.trim() || null,
        platform_gstin: form.platform_gstin.trim().toUpperCase() || null,
        platform_address: form.platform_address.trim() || null,
        announcement_text: form.announcement_text.trim() || null,
        announcement_active: Boolean(form.announcement_active),
        default_low_stock_threshold: Math.max(0, Number(form.default_low_stock_threshold) || 0),
        updated_by: user?.id || null,
      };

      if (settingId) {
        const { error: err } = await supabase
          .from('website_settings')
          .update(payload)
          .eq('id', settingId);
        if (err) throw err;
      } else {
        const { error: err } = await supabase.from('website_settings').insert(payload);
        if (err) throw err;
      }
      await recordAdminActivity('website_settings.updated', 'website_settings', 'global', {
        site_name: payload.site_name,
        default_theme: payload.default_theme,
      });
      toast.success('Website settings saved');
      loadSettings();
    } catch (err) {
      toast.error('Failed to save settings', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Website & Platform Settings"
        subtitle="Controlled platform identity, language availability, support contacts, and legal GST details."
        breadcrumbs={[{ label: 'Website' }, { label: 'Website Settings' }]}
      />

      {error ? (
        <ErrorBanner message={error} onRetry={loadSettings} />
      ) : loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          <Card
            title="Brand, Theme & Languages"
            action={
              canWrite && (
                <Button type="submit" loading={saving}>
                  Save Settings
                </Button>
              )
            }
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                id="ws-name"
                label="Site Name"
                required
                disabled={!canWrite}
                value={form.site_name}
                onChange={(e) => setForm({ ...form, site_name: e.target.value })}
              />
              <Input
                id="ws-tagline"
                label="Tagline"
                disabled={!canWrite}
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              />
              <Select
                id="ws-theme"
                label="Default Theme"
                disabled={!canWrite}
                value={form.default_theme}
                onChange={(e) => setForm({ ...form, default_theme: e.target.value })}
              >
                <option value="dark">Dark (Graphite + Orange)</option>
                <option value="light">Light</option>
              </Select>
              <Input
                id="ws-threshold"
                type="number"
                min="0"
                label="Default Low-Stock Alert Threshold"
                disabled={!canWrite}
                value={form.default_low_stock_threshold}
                onChange={(e) => setForm({ ...form, default_low_stock_threshold: e.target.value })}
              />
            </div>

            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-textSecondary">
                Enabled Storefront Languages
              </p>
              <div className="flex flex-wrap gap-4">
                {LANGUAGES.map((lang) => (
                  <Checkbox
                    key={lang.code}
                    id={`lang-${lang.code}`}
                    label={lang.label}
                    disabled={!canWrite}
                    checked={form.enabled_languages.includes(lang.code)}
                    onChange={() => toggleLang(lang.code)}
                  />
                ))}
              </div>
            </div>
          </Card>

          <Card title="Support Contacts, Legal GST Identity & Announcement Strip">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                id="ws-email"
                type="email"
                label="Support Email"
                disabled={!canWrite}
                value={form.support_email}
                onChange={(e) => setForm({ ...form, support_email: e.target.value })}
              />
              <Input
                id="ws-phone"
                label="Support Phone"
                disabled={!canWrite}
                value={form.support_phone}
                onChange={(e) => setForm({ ...form, support_phone: e.target.value })}
              />
              <Input
                id="ws-legal"
                label="Registered Legal Entity Name"
                disabled={!canWrite}
                value={form.platform_legal_name}
                onChange={(e) => setForm({ ...form, platform_legal_name: e.target.value })}
              />
              <Input
                id="ws-gstin"
                label="Platform GSTIN"
                disabled={!canWrite}
                value={form.platform_gstin}
                onChange={(e) => setForm({ ...form, platform_gstin: e.target.value })}
              />
              <div className="sm:col-span-2">
                <Textarea
                  id="ws-addr"
                  label="Registered Business Address"
                  rows={2}
                  disabled={!canWrite}
                  value={form.platform_address}
                  onChange={(e) => setForm({ ...form, platform_address: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  id="ws-notice"
                  label="Top Announcement Strip Notice (plain text only)"
                  disabled={!canWrite}
                  value={form.announcement_text}
                  onChange={(e) => setForm({ ...form, announcement_text: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <Checkbox
                  id="ws-notice-active"
                  label="Enable Announcement Strip"
                  disabled={!canWrite}
                  checked={form.announcement_active}
                  onChange={(e) => setForm({ ...form, announcement_active: e.target.checked })}
                />
              </div>
            </div>
          </Card>
        </form>
      )}
    </div>
  );
}
