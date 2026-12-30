import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Copy, Globe, RefreshCw, ShieldCheck } from 'lucide-react';
import { env, getAppUrl } from '../config/env';
import { fetchGatewayHealth } from '../lib/razorpay';
import { supabase, getErrorMessage } from '../lib/supabase';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { ErrorBanner, LoadingSkeleton } from '../components/ui/StateViews';
import { Checkbox, Input, Select, Textarea } from '../components/ui/FormFields';

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'kn', label: 'Kannada (ಕನ್ನಡ)' },
];

const PAYMENT_METHOD_OPTIONS = [
  { code: 'upi', label: 'UPI (GPay / PhonePe / BHIM)' },
  { code: 'qr_code', label: 'UPI QR Code (Scan & Pay)' },
  { code: 'card', label: 'Debit & Credit Cards' },
  { code: 'netbanking', label: 'NetBanking' },
  { code: 'wallet', label: 'Wallets' },
];

export function WebsiteSettingsPage() {
  const { user, hasPermission } = useAuth();
  const canWrite = hasPermission('settings.write');
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [gatewayHealth, setGatewayHealth] = useState(null);
  const [error, setError] = useState(null);
  const [settingId, setSettingId] = useState(null);

  const [form, setForm] = useState({
    site_name: 'TRENDZO',
    tagline: 'Everything You Need, All in One Place.',
    default_theme: 'dark',
    default_currency: 'INR',
    enabled_languages: ['en', 'hi', 'kn'],
    support_email: '',
    support_phone: '',
    platform_legal_name: '',
    platform_gstin: '',
    platform_pan: '',
    platform_state: '',
    platform_state_code: '',
    platform_address: '',
    announcement_text: '',
    announcement_active: false,
    default_low_stock_threshold: 5,
    gst_pricing_mode: 'inclusive',
    shipping_tax_enabled: false,
    shipping_gst_rate: 18,
    shipping_sac_code: '996812',
    invoice_prefix: 'TRZ',
    invoice_next_seq: 1,
    invoice_fy_aware: true,
    invoice_generation_event: 'payment_confirmed',
    invoice_terms: '',
    razorpay_enabled: true,
    razorpay_mode: 'test',
    razorpay_key_id_public: '',
    razorpay_secret_configured: false,
    razorpay_webhook_configured: false,
    cod_enabled: true,
    auto_confirm_paid_orders: true,
    supported_payment_methods: ['upi', 'card', 'netbanking', 'wallet'],
    smtp_provider: 'custom',
    smtp_host: '',
    smtp_port: 587,
    smtp_sender_name: 'TRENDZO',
    smtp_sender_email: '',
    smtp_secret_configured: false,
    notify_order_confirmation: true,
    notify_payment_confirmation: true,
    notify_payment_failed: true,
    notify_refund_status: true,
    notify_invoice_ready: true,
    returns_enabled: true,
    return_window_days: 7,
    refund_processing_days: 5,
    return_policy_summary:
      'Eligible delivered items can be returned within the active return window in unused original condition with intact packaging, tags, and accessories.',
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
        setForm((prev) => ({
          ...prev,
          site_name: data.site_name || 'TRENDZO',
          tagline: data.tagline || '',
          default_theme: data.default_theme || 'dark',
          default_currency: data.default_currency || 'INR',
          enabled_languages: data.enabled_languages || ['en', 'hi', 'kn'],
          support_email: data.support_email || '',
          support_phone: data.support_phone || '',
          platform_legal_name: data.platform_legal_name || '',
          platform_gstin: data.platform_gstin || '',
          platform_pan: data.platform_pan || '',
          platform_state: data.platform_state || '',
          platform_state_code: data.platform_state_code || '',
          platform_address: data.platform_address || '',
          announcement_text: data.announcement_text || '',
          announcement_active: Boolean(data.announcement_active),
          default_low_stock_threshold: data.default_low_stock_threshold ?? 5,
          gst_pricing_mode: data.gst_pricing_mode || 'inclusive',
          shipping_tax_enabled: Boolean(data.shipping_tax_enabled),
          shipping_gst_rate: data.shipping_gst_rate ?? 18,
          shipping_sac_code: data.shipping_sac_code || '996812',
          invoice_prefix: data.invoice_prefix || 'TRZ',
          invoice_next_seq: data.invoice_next_seq ?? 1,
          invoice_fy_aware: data.invoice_fy_aware !== false,
          invoice_generation_event: data.invoice_generation_event || 'payment_confirmed',
          invoice_terms: data.invoice_terms || '',
          razorpay_enabled: data.razorpay_enabled !== false,
          razorpay_mode: data.razorpay_mode || 'test',
          razorpay_key_id_public: data.razorpay_key_id_public || '',
          razorpay_secret_configured: Boolean(data.razorpay_secret_configured),
          razorpay_webhook_configured: Boolean(data.razorpay_webhook_configured),
          cod_enabled: data.cod_enabled !== false,
          auto_confirm_paid_orders: data.auto_confirm_paid_orders !== false,
          supported_payment_methods: data.supported_payment_methods || [
            'upi',
            'card',
            'netbanking',
            'wallet',
          ],
          smtp_provider: data.smtp_provider || 'custom',
          smtp_host: data.smtp_host || '',
          smtp_port: data.smtp_port ?? 587,
          smtp_sender_name: data.smtp_sender_name || 'TRENDZO',
          smtp_sender_email: data.smtp_sender_email || '',
          smtp_secret_configured: Boolean(data.smtp_secret_configured),
          notify_order_confirmation: data.notify_order_confirmation !== false,
          notify_payment_confirmation: data.notify_payment_confirmation !== false,
          notify_payment_failed: data.notify_payment_failed !== false,
          notify_refund_status: data.notify_refund_status !== false,
          notify_invoice_ready: data.notify_invoice_ready !== false,
          returns_enabled: data.returns_enabled !== false,
          return_window_days: data.return_window_days ?? 7,
          refund_processing_days: data.refund_processing_days ?? 5,
          return_policy_summary:
            data.return_policy_summary ||
            'Eligible delivered items can be returned within the active return window in unused original condition with intact packaging, tags, and accessories.',
        }));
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

  const toggleArrayValue = (key, code) => {
    setForm((prev) => {
      const list = prev[key] || [];
      const exists = list.includes(code);
      if (exists && list.length === 1 && key === 'enabled_languages') return prev;
      return {
        ...prev,
        [key]: exists ? list.filter((x) => x !== code) : [...list, code],
      };
    });
  };

  const handleCheckGatewayHealth = async () => {
    setCheckingHealth(true);
    try {
      const health = await fetchGatewayHealth();
      setGatewayHealth(health);
      toast.success('Backend health verified');
      loadSettings();
    } catch (err) {
      toast.error('Edge Function unreachable', getErrorMessage(err));
    } finally {
      setCheckingHealth(false);
    }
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
        platform_pan: form.platform_pan.trim().toUpperCase() || null,
        platform_state: form.platform_state.trim() || null,
        platform_state_code: form.platform_state_code.trim() || null,
        platform_address: form.platform_address.trim() || null,
        announcement_text: form.announcement_text.trim() || null,
        announcement_active: Boolean(form.announcement_active),
        default_low_stock_threshold: Math.max(0, Number(form.default_low_stock_threshold) || 0),
        gst_pricing_mode: form.gst_pricing_mode,
        shipping_tax_enabled: Boolean(form.shipping_tax_enabled),
        shipping_gst_rate: Math.max(0, Math.min(100, Number(form.shipping_gst_rate) || 0)),
        shipping_sac_code: form.shipping_sac_code.trim() || '996812',
        invoice_prefix: form.invoice_prefix.trim().toUpperCase() || 'TRZ',
        invoice_next_seq: Math.max(1, Number(form.invoice_next_seq) || 1),
        invoice_fy_aware: Boolean(form.invoice_fy_aware),
        invoice_generation_event: form.invoice_generation_event,
        invoice_terms: form.invoice_terms.trim() || null,
        razorpay_enabled: Boolean(form.razorpay_enabled),
        razorpay_mode: form.razorpay_mode,
        razorpay_key_id_public: form.razorpay_key_id_public.trim() || null,
        cod_enabled: Boolean(form.cod_enabled),
        auto_confirm_paid_orders: Boolean(form.auto_confirm_paid_orders),
        supported_payment_methods: form.supported_payment_methods,
        smtp_provider: form.smtp_provider.trim() || 'custom',
        smtp_host: form.smtp_host.trim() || null,
        smtp_port: Math.max(1, Number(form.smtp_port) || 587),
        smtp_sender_name: form.smtp_sender_name.trim() || 'TRENDZO',
        smtp_sender_email: form.smtp_sender_email.trim() || null,
        notify_order_confirmation: Boolean(form.notify_order_confirmation),
        notify_payment_confirmation: Boolean(form.notify_payment_confirmation),
        notify_payment_failed: Boolean(form.notify_payment_failed),
        notify_refund_status: Boolean(form.notify_refund_status),
        notify_invoice_ready: Boolean(form.notify_invoice_ready),
        returns_enabled: Boolean(form.returns_enabled),
        return_window_days: Math.max(0, Math.min(90, Number(form.return_window_days) || 0)),
        refund_processing_days: Math.max(1, Math.min(30, Number(form.refund_processing_days) || 5)),
        return_policy_summary: form.return_policy_summary.trim() || null,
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
        gst_pricing_mode: payload.gst_pricing_mode,
        razorpay_mode: payload.razorpay_mode,
      });
      toast.success('Business & website settings saved');
      loadSettings();
    } catch (err) {
      toast.error('Failed to save settings', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const webhookEndpointUrl = env.functionsBaseUrl
    ? `${env.functionsBaseUrl}/razorpay-webhook`
    : 'Configure VITE_SUPABASE_URL first';

  return (
    <div>
      <PageHeader
        title="Website, Business, Gateway & Email Settings"
        subtitle="Central platform identity, GST/invoice workflow, Razorpay/COD toggles, SMTP configuration, and production diagnostics."
        breadcrumbs={[{ label: 'Website' }, { label: 'Website Settings' }]}
        actions={
          canWrite && (
            <Button type="submit" form="ws-settings-form" loading={saving}>
              Save All Settings
            </Button>
          )
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={loadSettings} />
      ) : loading ? (
        <LoadingSkeleton rows={8} />
      ) : (
        <form id="ws-settings-form" onSubmit={handleSave} className="space-y-6">
          <Card title="Brand, Theme & Languages">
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
                    onChange={() => toggleArrayValue('enabled_languages', lang.code)}
                  />
                ))}
              </div>
            </div>
          </Card>

          <Card title="Business Profile & Registered GST Identity">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                placeholder="Enter verified GSTIN"
                value={form.platform_gstin}
                onChange={(e) => setForm({ ...form, platform_gstin: e.target.value })}
              />
              <Input
                id="ws-pan"
                label="Business PAN (optional)"
                disabled={!canWrite}
                value={form.platform_pan}
                onChange={(e) => setForm({ ...form, platform_pan: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  id="ws-state"
                  label="Registered State"
                  disabled={!canWrite}
                  placeholder="e.g. Karnataka"
                  helper="Used to determine CGST/SGST vs IGST"
                  value={form.platform_state}
                  onChange={(e) => setForm({ ...form, platform_state: e.target.value })}
                />
                <Input
                  id="ws-state-code"
                  label="State Code"
                  disabled={!canWrite}
                  placeholder="e.g. 29"
                  value={form.platform_state_code}
                  onChange={(e) => setForm({ ...form, platform_state_code: e.target.value })}
                />
              </div>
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
            </div>
          </Card>

          <Card title="GST Mode & Tax Invoice Policy">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Select
                id="ws-gst-mode"
                label="Product Pricing Tax Mode"
                disabled={!canWrite}
                value={form.gst_pricing_mode}
                onChange={(e) => setForm({ ...form, gst_pricing_mode: e.target.value })}
              >
                <option value="inclusive">GST-Inclusive (price already includes GST)</option>
                <option value="exclusive">GST-Exclusive (GST added at checkout)</option>
              </Select>
              <Select
                id="ws-inv-event"
                label="Auto-Generate Invoice On"
                disabled={!canWrite}
                value={form.invoice_generation_event}
                onChange={(e) => setForm({ ...form, invoice_generation_event: e.target.value })}
              >
                <option value="payment_confirmed">Payment Verified / COD Collected</option>
                <option value="order_dispatched">Order Dispatched / Shipped</option>
                <option value="order_delivered">Order Delivered</option>
              </Select>
              <Input
                id="ws-inv-prefix"
                label="Invoice Number Prefix"
                disabled={!canWrite}
                value={form.invoice_prefix}
                onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value })}
              />
              <Input
                id="ws-inv-seq"
                type="number"
                min="1"
                label="Next Invoice Sequence"
                disabled={!canWrite}
                value={form.invoice_next_seq}
                onChange={(e) => setForm({ ...form, invoice_next_seq: e.target.value })}
              />
              <Input
                id="ws-ship-gst"
                type="number"
                step="0.01"
                min="0"
                max="100"
                label="Shipping GST Rate %"
                disabled={!canWrite || !form.shipping_tax_enabled}
                value={form.shipping_gst_rate}
                onChange={(e) => setForm({ ...form, shipping_gst_rate: e.target.value })}
              />
              <Input
                id="ws-ship-sac"
                label="Shipping SAC Code"
                disabled={!canWrite}
                value={form.shipping_sac_code}
                onChange={(e) => setForm({ ...form, shipping_sac_code: e.target.value })}
              />
              <div className="flex flex-col gap-3 sm:col-span-3">
                <Checkbox
                  id="ws-ship-tax-enabled"
                  label="Apply GST on shipping charges"
                  disabled={!canWrite}
                  checked={form.shipping_tax_enabled}
                  onChange={(e) => setForm({ ...form, shipping_tax_enabled: e.target.checked })}
                />
                <Checkbox
                  id="ws-inv-fy"
                  label="Include Indian Financial Year in invoice numbers (e.g. TRZ/2026-27/00001)"
                  disabled={!canWrite}
                  checked={form.invoice_fy_aware}
                  onChange={(e) => setForm({ ...form, invoice_fy_aware: e.target.checked })}
                />
              </div>
              <div className="sm:col-span-3">
                <Textarea
                  id="ws-inv-terms"
                  label="Invoice Legal Declaration / Terms"
                  rows={2}
                  disabled={!canWrite}
                  value={form.invoice_terms}
                  onChange={(e) => setForm({ ...form, invoice_terms: e.target.value })}
                />
              </div>
            </div>
          </Card>

          <Card
            title="Razorpay & Cash on Delivery Configuration"
            action={<ShieldCheck className="h-4 w-4 text-accent" />}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                id="ws-rzp-mode"
                label="Razorpay Operating Mode"
                disabled={!canWrite}
                value={form.razorpay_mode}
                onChange={(e) => setForm({ ...form, razorpay_mode: e.target.value })}
              >
                <option value="test">Test Mode (Sandbox)</option>
                <option value="live">Live Production Mode</option>
              </Select>
              <Input
                id="ws-rzp-key"
                label="Public Razorpay Key ID (Optional Reference)"
                disabled={!canWrite}
                placeholder="Server Edge Function RAZORPAY_KEY_ID is authoritative"
                value={form.razorpay_key_id_public}
                onChange={(e) => setForm({ ...form, razorpay_key_id_public: e.target.value })}
              />
            </div>

            <div className="mt-4 flex flex-wrap gap-6">
              <Checkbox
                id="ws-rzp-en"
                label="Enable Razorpay Online Checkout"
                disabled={!canWrite}
                checked={form.razorpay_enabled}
                onChange={(e) => setForm({ ...form, razorpay_enabled: e.target.checked })}
              />
              <Checkbox
                id="ws-cod-en"
                label="Enable Cash on Delivery (COD)"
                disabled={!canWrite}
                checked={form.cod_enabled}
                onChange={(e) => setForm({ ...form, cod_enabled: e.target.checked })}
              />
              <Checkbox
                id="ws-auto-confirm"
                label="Auto-confirm orders after verified Razorpay payment"
                disabled={!canWrite}
                checked={form.auto_confirm_paid_orders}
                onChange={(e) => setForm({ ...form, auto_confirm_paid_orders: e.target.checked })}
              />
            </div>

            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-textSecondary">
                Enabled Razorpay Account Methods
              </p>
              <div className="flex flex-wrap gap-4">
                {PAYMENT_METHOD_OPTIONS.map((m) => (
                  <Checkbox
                    key={m.code}
                    id={`pm-${m.code}`}
                    label={m.label}
                    disabled={!canWrite}
                    checked={form.supported_payment_methods.includes(m.code)}
                    onChange={() => toggleArrayValue('supported_payment_methods', m.code)}
                  />
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface2 p-3 text-xs">
              <Badge tone={form.razorpay_secret_configured ? 'success' : 'warning'}>
                Key Secret: {form.razorpay_secret_configured ? 'Configured on Server' : 'Unverified'}
              </Badge>
              <Badge tone={form.razorpay_webhook_configured ? 'success' : 'warning'}>
                Webhook Secret: {form.razorpay_webhook_configured ? 'Configured on Server' : 'Unverified'}
              </Badge>
              <span className="text-textMuted">
                Secrets live strictly in Supabase Edge Function secrets (never returned to UI).
              </span>
            </div>
          </Card>

          <Card title="Email / SMTP & Order Notification Settings">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                id="ws-smtp-prov"
                label="SMTP Provider"
                disabled={!canWrite}
                value={form.smtp_provider}
                onChange={(e) => setForm({ ...form, smtp_provider: e.target.value })}
              />
              <Input
                id="ws-smtp-host"
                label="SMTP Host"
                disabled={!canWrite}
                placeholder="e.g. smtp.resend.com"
                value={form.smtp_host}
                onChange={(e) => setForm({ ...form, smtp_host: e.target.value })}
              />
              <Input
                id="ws-smtp-port"
                type="number"
                label="SMTP Port"
                disabled={!canWrite}
                value={form.smtp_port}
                onChange={(e) => setForm({ ...form, smtp_port: e.target.value })}
              />
              <Input
                id="ws-smtp-name"
                label="Sender Name"
                disabled={!canWrite}
                value={form.smtp_sender_name}
                onChange={(e) => setForm({ ...form, smtp_sender_name: e.target.value })}
              />
              <Input
                id="ws-smtp-email"
                type="email"
                label="Sender Email"
                disabled={!canWrite}
                value={form.smtp_sender_email}
                onChange={(e) => setForm({ ...form, smtp_sender_email: e.target.value })}
              />
              <div className="flex items-end pb-1">
                <Badge tone={form.smtp_secret_configured ? 'success' : 'warning'}>
                  SMTP Password Secret: {form.smtp_secret_configured ? 'Configured' : 'Server Unverified'}
                </Badge>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-5">
              <Checkbox
                id="ws-n-order"
                label="Order confirmation email"
                disabled={!canWrite}
                checked={form.notify_order_confirmation}
                onChange={(e) => setForm({ ...form, notify_order_confirmation: e.target.checked })}
              />
              <Checkbox
                id="ws-n-pay"
                label="Payment verified email"
                disabled={!canWrite}
                checked={form.notify_payment_confirmation}
                onChange={(e) => setForm({ ...form, notify_payment_confirmation: e.target.checked })}
              />
              <Checkbox
                id="ws-n-fail"
                label="Payment failure alert email"
                disabled={!canWrite}
                checked={form.notify_payment_failed}
                onChange={(e) => setForm({ ...form, notify_payment_failed: e.target.checked })}
              />
              <Checkbox
                id="ws-n-refund"
                label="Refund status email"
                disabled={!canWrite}
                checked={form.notify_refund_status}
                onChange={(e) => setForm({ ...form, notify_refund_status: e.target.checked })}
              />
              <Checkbox
                id="ws-n-inv"
                label="Invoice ready notice"
                disabled={!canWrite}
                checked={form.notify_invoice_ready}
                onChange={(e) => setForm({ ...form, notify_invoice_ready: e.target.checked })}
              />
            </div>
          </Card>

          <Card title="Return & Refund Policy Configuration">
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  id="ws-ret-days"
                  type="number"
                  min="0"
                  max="90"
                  label="Default Return Window (Days After Delivery)"
                  disabled={!canWrite}
                  value={form.return_window_days}
                  onChange={(e) => setForm({ ...form, return_window_days: e.target.value })}
                />
                <Input
                  id="ws-ref-days"
                  type="number"
                  min="1"
                  max="30"
                  label="Refund Processing Timeline (Business Days)"
                  disabled={!canWrite}
                  value={form.refund_processing_days}
                  onChange={(e) => setForm({ ...form, refund_processing_days: e.target.value })}
                />
              </div>
              <Textarea
                id="ws-ret-summary"
                label="Storefront Return Policy Summary"
                rows={2}
                disabled={!canWrite}
                value={form.return_policy_summary}
                onChange={(e) => setForm({ ...form, return_policy_summary: e.target.value })}
              />
              <Checkbox
                id="ws-ret-enabled"
                label="Enable Customer Self-Serve Return Requests on Delivered Orders"
                disabled={!canWrite}
                checked={form.returns_enabled}
                onChange={(e) => setForm({ ...form, returns_enabled: e.target.checked })}
              />
            </div>
          </Card>

          <Card title="Announcement Banner">
            <div className="space-y-4">
              <Input
                id="ws-notice"
                label="Top Announcement Strip Notice (plain text only)"
                disabled={!canWrite}
                value={form.announcement_text}
                onChange={(e) => setForm({ ...form, announcement_text: e.target.value })}
              />
              <Checkbox
                id="ws-notice-active"
                label="Enable Announcement Strip"
                disabled={!canWrite}
                checked={form.announcement_active}
                onChange={(e) => setForm({ ...form, announcement_active: e.target.checked })}
              />
            </div>
          </Card>

          <Card
            title="Production Domain, Webhook & Edge Function Readiness"
            action={
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={checkingHealth}
                onClick={handleCheckGatewayHealth}
              >
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw className="h-3.5 w-3.5" /> Check Backend Health
                </span>
              </Button>
            }
          >
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface2 p-3">
                <span className="inline-flex items-center gap-1.5 text-textSecondary">
                  <Globe className="h-4 w-4 text-accent" /> Canonical Public URL (`VITE_APP_URL`)
                </span>
                <span className="font-mono font-semibold text-textPrimary">{getAppUrl() || 'Unset'}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface2 p-3">
                <span className="text-textSecondary">Razorpay Webhook Endpoint URL</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-textPrimary">{webhookEndpointUrl}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(webhookEndpointUrl);
                      toast.success('Webhook URL copied');
                    }}
                    className="rounded border border-border px-2 py-1 text-[11px] hover:border-accent"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {gatewayHealth && (
                <div className="grid grid-cols-1 gap-2 rounded-lg border border-success/40 bg-success/10 p-3 sm:grid-cols-2">
                  <p className="inline-flex items-center gap-1.5 text-success">
                    <CheckCircle2 className="h-4 w-4" /> Gateway Mode: {gatewayHealth.mode}
                  </p>
                  <p className="text-textSecondary">
                    Allowed Origins: {(gatewayHealth.allowedOrigins || []).join(', ')}
                  </p>
                </div>
              )}
            </div>
          </Card>
        </form>
      )}
    </div>
  );
}
