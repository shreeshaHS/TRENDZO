import { useCallback, useEffect, useState } from 'react';
import { Plus, Info, Upload, Search } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { formatINR } from '../lib/formatters';
import { parsePincodeCsv } from '../lib/pincodeDelivery';
import { validatePincode } from '../lib/validators';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/StateViews';
import { Checkbox, Input, Select } from '../components/ui/FormFields';

export function ShippingSettingsPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('shipping.write');
  const canWriteSettings = hasPermission('settings.write');
  const toast = useToast();

  const [zones, setZones] = useState([]);
  const [rules, setRules] = useState([]);
  const [pincodes, setPincodes] = useState([]);
  const [totalPincodesCount, setTotalPincodesCount] = useState(0);
  const [globalCodEnabled, setGlobalCodEnabled] = useState(true);
  const [pinSearch, setPinSearch] = useState('');
  const [pinFilter, setPinFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvPreview, setCsvPreview] = useState(null);
  const [csvParsing, setCsvParsing] = useState(false);
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvProgress, setCsvProgress] = useState({ done: 0, total: 0 });

  const [zoneModalOpen, setZoneModalOpen] = useState(false);
  const [zoneForm, setZoneForm] = useState({ name: '', description: '', states: '' });

  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    zone_id: '',
    name: '',
    rule_type: 'custom_pending',
    min_order_value: '',
    max_order_value: '',
    charge_amount: '',
    estimated_days_min: '',
    estimated_days_max: '',
    first_order_free_enabled: false,
    is_active: false,
  });

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinForm, setPinForm] = useState({
    pincode: '',
    city: '',
    state: '',
    zone_id: '',
    is_serviceable: true,
    is_cod_available: true,
    estimated_days: '',
  });
  const [pinError, setPinError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      let pinQuery = supabase
        .from('serviceable_pincodes')
        .select('*, shipping_zones(name)', { count: 'exact' })
        .order('pincode')
        .limit(100);

      const cleanSearch = pinSearch.trim();
      if (cleanSearch) {
        pinQuery = pinQuery.or(
          `pincode.ilike.%${cleanSearch}%,city.ilike.%${cleanSearch}%,state.ilike.%${cleanSearch}%`
        );
      }
      if (pinFilter === 'serviceable') {
        pinQuery = pinQuery.eq('is_serviceable', true);
      } else if (pinFilter === 'blocked') {
        pinQuery = pinQuery.eq('is_serviceable', false);
      }

      const [zRes, rRes, pRes, sRes] = await Promise.all([
        supabase.from('shipping_zones').select('*').order('name'),
        supabase.from('shipping_rules').select('*, shipping_zones(name)').order('created_at', { ascending: false }),
        pinQuery,
        supabase.from('storefront_settings').select('cod_enabled').eq('setting_key', 'global').maybeSingle(),
      ]);
      if (zRes.error) throw zRes.error;
      if (rRes.error) throw rRes.error;
      if (pRes.error) throw pRes.error;
      setZones(zRes.data || []);
      setRules(rRes.data || []);
      setPincodes(pRes.data || []);
      setTotalPincodesCount(pRes.count ?? (pRes.data || []).length);
      if (sRes.data && typeof sRes.data.cod_enabled === 'boolean') {
        setGlobalCodEnabled(sRes.data.cod_enabled);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [pinSearch, pinFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveZone = async (e) => {
    e.preventDefault();
    if (!zoneForm.name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: zoneForm.name.trim(),
        description: zoneForm.description.trim() || null,
        states: zoneForm.states
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const { error: err } = await supabase.from('shipping_zones').insert(payload);
      if (err) throw err;
      await recordAdminActivity('shipping_zone.created', 'shipping_zone', payload.name);
      toast.success('Shipping zone added');
      setZoneModalOpen(false);
      setZoneForm({ name: '', description: '', states: '' });
      loadData();
    } catch (err) {
      toast.error('Failed to add zone', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRule = async (e) => {
    e.preventDefault();
    if (!ruleForm.name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        zone_id: ruleForm.zone_id || null,
        name: ruleForm.name.trim(),
        rule_type: ruleForm.rule_type,
        min_order_value: ruleForm.min_order_value !== '' ? Number(ruleForm.min_order_value) : null,
        max_order_value: ruleForm.max_order_value !== '' ? Number(ruleForm.max_order_value) : null,
        charge_amount: ruleForm.charge_amount !== '' ? Number(ruleForm.charge_amount) : null,
        estimated_days_min:
          ruleForm.estimated_days_min !== '' ? Number(ruleForm.estimated_days_min) : null,
        estimated_days_max:
          ruleForm.estimated_days_max !== '' ? Number(ruleForm.estimated_days_max) : null,
        first_order_free_enabled: Boolean(ruleForm.first_order_free_enabled),
        is_active: Boolean(ruleForm.is_active),
      };
      const { error: err } = await supabase.from('shipping_rules').insert(payload);
      if (err) throw err;
      await recordAdminActivity('shipping_rule.created', 'shipping_rule', payload.name);
      toast.success('Shipping rule added');
      setRuleForm({
        zone_id: '',
        name: '',
        rule_type: 'custom_pending',
        min_order_value: '',
        max_order_value: '',
        charge_amount: '',
        estimated_days_min: '',
        estimated_days_max: '',
        first_order_free_enabled: false,
        is_active: false,
      });
      setRuleModalOpen(false);
      loadData();
    } catch (err) {
      toast.error('Failed to add rule', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSavePincode = async (e) => {
    e.preventDefault();
    if (!validatePincode(pinForm.pincode)) {
      setPinError('Enter a valid 6-digit Indian pincode.');
      return;
    }
    setPinError('');
    setSaving(true);
    try {
      const payload = {
        pincode: pinForm.pincode.trim(),
        city: pinForm.city.trim() || null,
        state: pinForm.state.trim() || null,
        zone_id: pinForm.zone_id || null,
        is_serviceable: Boolean(pinForm.is_serviceable),
        is_cod_available: Boolean(pinForm.is_cod_available),
        estimated_days: pinForm.estimated_days !== '' ? Number(pinForm.estimated_days) : null,
      };
      const { error: err } = await supabase.from('serviceable_pincodes').insert(payload);
      if (err) throw err;
      await recordAdminActivity('pincode.added', 'serviceable_pincode', payload.pincode);
      toast.success('Pincode added');
      setPinModalOpen(false);
      setPinForm({
        pincode: '',
        city: '',
        state: '',
        zone_id: '',
        is_serviceable: true,
        is_cod_available: true,
        estimated_days: '',
      });
      loadData();
    } catch (err) {
      toast.error('Failed to save pincode', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleRuleActive = async (rule) => {
    if (!canWrite) return;
    setSaving(true);
    try {
      const next = !rule.is_active;
      const { error: err } = await supabase
        .from('shipping_rules')
        .update({ is_active: next })
        .eq('id', rule.id);
      if (err) throw err;
      await recordAdminActivity('shipping_rule.toggled', 'shipping_rule', rule.id, { is_active: next });
      toast.success('Shipping rule updated');
      loadData();
    } catch (err) {
      toast.error('Failed to update rule', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const togglePincodeField = async (pin, field) => {
    if (!canWrite) return;
    setSaving(true);
    try {
      const next = !pin[field];
      const { error: err } = await supabase
        .from('serviceable_pincodes')
        .update({ [field]: next })
        .eq('id', pin.id);
      if (err) throw err;
      await recordAdminActivity('pincode.updated', 'serviceable_pincode', pin.pincode, { [field]: next });
      toast.success(`Updated ${pin.pincode}`);
      loadData();
    } catch (err) {
      toast.error('Failed to update pincode', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleGlobalCod = async () => {
    if (!canWriteSettings || !supabase) return;
    setSaving(true);
    try {
      const next = !globalCodEnabled;
      const { error: err } = await supabase
        .from('website_settings')
        .update({ cod_enabled: next })
        .eq('setting_key', 'global');
      if (err) throw err;
      setGlobalCodEnabled(next);
      await recordAdminActivity('settings.cod_toggled', 'website_settings', 'global', { cod_enabled: next });
      toast.success(next ? 'Cash on Delivery enabled globally' : 'Cash on Delivery disabled globally');
    } catch (err) {
      toast.error('Failed to update global COD setting', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleEnableCodAllServiceable = async () => {
    if (!canWrite || !supabase) return;
    setSaving(true);
    try {
      const { error: err } = await supabase
        .from('serviceable_pincodes')
        .update({ is_cod_available: true })
        .eq('is_serviceable', true)
        .eq('is_cod_available', false);
      if (err) throw err;
      await recordAdminActivity('pincode.bulk_cod_enabled', 'serviceable_pincode', 'all_serviceable');
      toast.success('COD enabled', 'Cash on Delivery is now enabled for all serviceable pincodes.');
      loadData();
    } catch (err) {
      toast.error('Failed to enable COD across pincodes', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCsvFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvParsing(true);
    setCsvPreview(null);
    try {
      const text = await file.text();
      const parsed = parsePincodeCsv(text, zones);
      if (parsed.rows.length === 0) {
        toast.error('No valid pincodes found', 'Make sure the CSV has a "pincode" column with 6-digit codes.');
      } else {
        setCsvPreview({ fileName: file.name, ...parsed });
      }
    } catch (err) {
      toast.error('Could not parse CSV', getErrorMessage(err));
    } finally {
      setCsvParsing(false);
    }
  };

  const handleBulkImportCsv = async () => {
    if (!csvPreview?.rows?.length || !supabase) return;
    setCsvImporting(true);
    const total = csvPreview.rows.length;
    setCsvProgress({ done: 0, total });
    const BATCH_SIZE = 1000;
    try {
      for (let i = 0; i < total; i += BATCH_SIZE) {
        const chunk = csvPreview.rows.slice(i, i + BATCH_SIZE);
        const { error: rpcErr } = await supabase.rpc('upsert_serviceable_pincodes_batch', {
          p_rows: chunk,
        });
        if (rpcErr) throw rpcErr;
        setCsvProgress({ done: Math.min(total, i + chunk.length), total });
      }
      await recordAdminActivity('pincode.bulk_imported', 'serviceable_pincode', csvPreview.fileName, {
        total_unique: total,
        serviceable: csvPreview.serviceableCount,
        blocked: csvPreview.blockedCount,
      });
      toast.success('Pincodes imported', `Upserted ${total.toLocaleString()} unique Indian pincodes.`);
      setCsvModalOpen(false);
      setCsvPreview(null);
      loadData();
    } catch (err) {
      toast.error('Bulk import failed', getErrorMessage(err));
    } finally {
      setCsvImporting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Shipping & Serviceability Settings"
        subtitle="Configure regional delivery zones, charge rules, free-delivery thresholds, COD eligibility, and pincode ETAs."
        breadcrumbs={[{ label: 'Finance & Shipping' }, { label: 'Shipping Settings' }]}
        actions={
          canWrite && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => setZoneModalOpen(true)}>
                + Delivery Zone
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setRuleModalOpen(true)}>
                + Shipping Rule
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setCsvPreview(null);
                  setCsvProgress({ done: 0, total: 0 });
                  setCsvModalOpen(true);
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Upload className="h-4 w-4" /> Import Pincode CSV
                </span>
              </Button>
              <Button size="sm" onClick={() => setPinModalOpen(true)}>
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="h-4 w-4" /> Add Pincode
                </span>
              </Button>
            </div>
          )
        }
      />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-info/40 bg-info/10 p-4 text-xs text-textSecondary">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" />
          <div>
            <p>
              Shipping charges, free-delivery rules, and COD availability configured here are enforced
              authoritatively by PostgreSQL during checkout.
            </p>
            <p className="mt-1 font-medium text-textPrimary">
              Storefront Cash on Delivery (COD):{' '}
              <span className={globalCodEnabled ? 'text-success' : 'text-danger'}>
                {globalCodEnabled ? 'Enabled Globally' : 'Disabled Globally'}
              </span>
            </p>
          </div>
        </div>
        {canWriteSettings && (
          <Button
            size="sm"
            variant={globalCodEnabled ? 'secondary' : 'primary'}
            disabled={saving}
            onClick={handleToggleGlobalCod}
          >
            {globalCodEnabled ? 'Turn Off Global COD' : 'Enable Global COD'}
          </Button>
        )}
      </div>

      {error ? (
        <ErrorBanner message={error} onRetry={loadData} />
      ) : loading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title="Delivery Zones">
              {zones.length === 0 ? (
                <EmptyState title="No delivery zones" description="Add regional delivery zones." />
              ) : (
                <ul className="divide-y divide-border">
                  {zones.map((z) => (
                    <li key={z.id} className="py-3">
                      <p className="font-semibold text-textPrimary">{z.name}</p>
                      <p className="text-xs text-textMuted">
                        {(z.states || []).length > 0 ? z.states.join(', ') : z.description || 'No states listed'}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Shipping Charge Rules">
              {rules.length === 0 ? (
                <EmptyState title="No shipping rules" description="Configure shipping charge rules." />
              ) : (
                <ul className="divide-y divide-border">
                  {rules.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-2 py-3">
                      <div>
                        <p className="font-semibold text-textPrimary">{r.name}</p>
                        <p className="text-xs text-textMuted">
                          {r.shipping_zones?.name || 'All Zones'} ·{' '}
                          {r.charge_amount != null ? formatINR(r.charge_amount) : 'Pending formula'}
                          {(r.estimated_days_min != null || r.estimated_days_max != null) &&
                            ` · ${
                              r.estimated_days_min != null && r.estimated_days_max != null && r.estimated_days_min !== r.estimated_days_max
                                ? `${r.estimated_days_min}–${r.estimated_days_max} days`
                                : `${r.estimated_days_min ?? r.estimated_days_max} day(s)`
                            }`}
                          {r.first_order_free_enabled ? ' · 1st Order Free' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={r.is_active ? 'success' : 'warning'}>
                          {r.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                        {canWrite && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={saving}
                            onClick={() => toggleRuleActive(r)}
                          >
                            {r.is_active ? 'Disable' : 'Enable'}
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card
            title={`Serviceable Pincodes & Overrides (${totalPincodesCount.toLocaleString()} matching · up to 100 shown)`}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-textMuted" />
                  <input
                    type="search"
                    value={pinSearch}
                    onChange={(e) => setPinSearch(e.target.value)}
                    placeholder="Search pincode, city, state..."
                    className="h-8 w-48 rounded-lg border border-border bg-surface1 pl-8 pr-2.5 text-xs text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
                  />
                </div>
                <select
                  aria-label="Filter pincodes"
                  value={pinFilter}
                  onChange={(e) => setPinFilter(e.target.value)}
                  className="h-8 rounded-lg border border-border bg-surface1 px-2 text-xs text-textPrimary focus:border-accent focus:outline-none"
                >
                  <option value="all">All Pincodes</option>
                  <option value="serviceable">Serviceable Only</option>
                  <option value="blocked">Blocked Only</option>
                </select>
                {canWrite && totalPincodesCount > 0 && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={saving}
                    onClick={handleEnableCodAllServiceable}
                  >
                    Enable COD (All Serviceable)
                  </Button>
                )}
              </div>
            }
          >
            {pincodes.length === 0 ? (
              <EmptyState
                title={pinSearch ? 'No matching pincodes' : 'No custom pincode overrides yet'}
                description={
                  pinSearch
                    ? 'Try another 6-digit pincode, city, or state.'
                    : 'All valid Indian pincodes (1xxxxx–8xxxxx) automatically resolve via Postal Prefix Zones, or import your India Post pincode.csv.'
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {pincodes.map((p) => (
                  <div key={p.id} className="rounded-lg border border-border bg-surface2 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-bold text-textPrimary">{p.pincode}</span>
                      <Badge tone={p.is_serviceable ? 'success' : 'danger'}>
                        {p.is_serviceable ? 'Serviceable' : 'Blocked'}
                      </Badge>
                    </div>
                    <p className="mt-1 text-textSecondary">
                      {[p.city, p.state].filter(Boolean).join(', ') || '—'}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2 text-textMuted">
                      <span className={p.is_cod_available ? 'font-semibold text-success' : 'font-semibold text-warning'}>
                        COD: {p.is_cod_available ? 'Enabled' : 'Off'}
                      </span>
                      <span>
                        {p.estimated_days != null ? `${p.estimated_days}d est.` : 'ETA auto'}
                      </span>
                    </div>
                    {canWrite && (
                      <div className="mt-2 flex gap-3 border-t border-border pt-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => togglePincodeField(p, 'is_serviceable')}
                          className="text-[11px] font-semibold text-accent hover:underline"
                        >
                          {p.is_serviceable ? 'Block Pincode' : 'Enable Pincode'}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => togglePincodeField(p, 'is_cod_available')}
                          className="text-[11px] font-semibold text-textSecondary hover:text-textPrimary hover:underline"
                        >
                          {p.is_cod_available ? 'Turn Off COD' : 'Enable COD'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      <Modal
        open={zoneModalOpen}
        onClose={() => setZoneModalOpen(false)}
        title="Add Delivery Zone"
        footer={
          <>
            <Button variant="secondary" onClick={() => setZoneModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="zone-form" loading={saving}>
              Save Zone
            </Button>
          </>
        }
      >
        <form id="zone-form" onSubmit={handleSaveZone} className="space-y-4">
          <Input
            id="zn-name"
            label="Zone Name"
            required
            placeholder="e.g. South India Metro"
            value={zoneForm.name}
            onChange={(e) => setZoneForm({ ...zoneForm, name: e.target.value })}
          />
          <Input
            id="zn-states"
            label="States (comma-separated)"
            placeholder="Karnataka, Tamil Nadu, Kerala"
            value={zoneForm.states}
            onChange={(e) => setZoneForm({ ...zoneForm, states: e.target.value })}
          />
          <Input
            id="zn-desc"
            label="Description"
            value={zoneForm.description}
            onChange={(e) => setZoneForm({ ...zoneForm, description: e.target.value })}
          />
        </form>
      </Modal>

      <Modal
        open={ruleModalOpen}
        onClose={() => setRuleModalOpen(false)}
        title="Add Shipping Rule"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRuleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="rule-form" loading={saving}>
              Save Rule
            </Button>
          </>
        }
      >
        <form id="rule-form" onSubmit={handleSaveRule} className="space-y-4">
          <Input
            id="rl-name"
            label="Rule Name"
            required
            value={ruleForm.name}
            onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
          />
          <Select
            id="rl-zone"
            label="Zone (optional)"
            value={ruleForm.zone_id}
            onChange={(e) => setRuleForm({ ...ruleForm, zone_id: e.target.value })}
          >
            <option value="">All Zones</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </Select>
          <Select
            id="rl-type"
            label="Rule Type"
            value={ruleForm.rule_type}
            onChange={(e) => setRuleForm({ ...ruleForm, rule_type: e.target.value })}
          >
            <option value="custom_pending">Pending Approval</option>
            <option value="flat">Flat Charge</option>
            <option value="order_value_slab">Order-Value Slab</option>
            <option value="pincode_zone">Pincode Zone</option>
          </Select>
          <div className="grid grid-cols-2 gap-4">
            <Input
              id="rl-min"
              type="number"
              step="0.01"
              label="Min Order Value (INR)"
              value={ruleForm.min_order_value}
              onChange={(e) => setRuleForm({ ...ruleForm, min_order_value: e.target.value })}
            />
            <Input
              id="rl-max"
              type="number"
              step="0.01"
              label="Max Order Value (INR)"
              value={ruleForm.max_order_value}
              onChange={(e) => setRuleForm({ ...ruleForm, max_order_value: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              id="rl-charge"
              type="number"
              step="0.01"
              label="Charge (INR)"
              value={ruleForm.charge_amount}
              onChange={(e) => setRuleForm({ ...ruleForm, charge_amount: e.target.value })}
            />
            <Input
              id="rl-days-min"
              type="number"
              min="0"
              label="Min Days"
              value={ruleForm.estimated_days_min}
              onChange={(e) => setRuleForm({ ...ruleForm, estimated_days_min: e.target.value })}
            />
            <Input
              id="rl-days-max"
              type="number"
              min="0"
              label="Max Days"
              value={ruleForm.estimated_days_max}
              onChange={(e) => setRuleForm({ ...ruleForm, estimated_days_max: e.target.value })}
            />
          </div>
          <Checkbox
            id="rl-first"
            label="Eligible for first-order free delivery"
            checked={ruleForm.first_order_free_enabled}
            onChange={(e) => setRuleForm({ ...ruleForm, first_order_free_enabled: e.target.checked })}
          />
          <Checkbox
            id="rl-active"
            label="Active"
            checked={ruleForm.is_active}
            onChange={(e) => setRuleForm({ ...ruleForm, is_active: e.target.checked })}
          />
        </form>
      </Modal>

      <Modal
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title="Add Serviceable Pincode"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPinModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="pin-form" loading={saving}>
              Add Pincode
            </Button>
          </>
        }
      >
        <form id="pin-form" onSubmit={handleSavePincode} className="space-y-4">
          <Input
            id="pn-code"
            label="6-Digit Pincode"
            required
            maxLength={6}
            value={pinForm.pincode}
            onChange={(e) => setPinForm({ ...pinForm, pincode: e.target.value })}
            error={pinError}
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              id="pn-city"
              label="City"
              value={pinForm.city}
              onChange={(e) => setPinForm({ ...pinForm, city: e.target.value })}
            />
            <Input
              id="pn-state"
              label="State"
              value={pinForm.state}
              onChange={(e) => setPinForm({ ...pinForm, state: e.target.value })}
            />
          </div>
          <Select
            id="pn-zone"
            label="Delivery Zone (optional)"
            value={pinForm.zone_id}
            onChange={(e) => setPinForm({ ...pinForm, zone_id: e.target.value })}
          >
            <option value="">Auto-detect by Pincode Prefix</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </Select>
          <Input
            id="pn-eta"
            type="number"
            min="0"
            label="Estimated Delivery Days"
            value={pinForm.estimated_days}
            onChange={(e) => setPinForm({ ...pinForm, estimated_days: e.target.value })}
          />
          <Checkbox
            id="pn-svc"
            label="Serviceable"
            checked={pinForm.is_serviceable}
            onChange={(e) => setPinForm({ ...pinForm, is_serviceable: e.target.checked })}
          />
          <Checkbox
            id="pn-cod"
            label="COD Available"
            checked={pinForm.is_cod_available}
            onChange={(e) => setPinForm({ ...pinForm, is_cod_available: e.target.checked })}
          />
        </form>
      </Modal>

      <Modal
        open={csvModalOpen}
        onClose={() => !csvImporting && setCsvModalOpen(false)}
        title="Bulk Import Pincode Directory (CSV)"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={csvImporting}
              onClick={() => setCsvModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={!csvPreview?.rows?.length || csvParsing}
              loading={csvImporting}
              onClick={handleBulkImportCsv}
            >
              Import {csvPreview?.rows?.length ? `${csvPreview.rows.length.toLocaleString()} Pincodes` : ''}
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-xs text-textSecondary">
          <p>
            Select an India Post CSV (<code className="text-textPrimary">pincode.csv</code>) or a
            custom CSV with a <code className="text-textPrimary">pincode</code> column. Duplicate
            post offices per pincode are automatically merged, zones and distance-based ETAs from
            Mumbai are calculated, and existing rows are safely updated.
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={csvParsing || csvImporting}
            onChange={handleCsvFileChange}
            className="block w-full rounded-lg border border-border bg-surface1 p-2 text-xs text-textPrimary file:mr-3 file:rounded-md file:border-0 file:bg-accent/15 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-accent"
          />
          {csvParsing && <p className="text-accent">Parsing CSV file in browser...</p>}
          {csvPreview && (
            <div className="space-y-2 rounded-lg border border-border bg-surface2 p-3">
              <p className="font-semibold text-textPrimary">{csvPreview.fileName}</p>
              <div className="grid grid-cols-2 gap-2">
                <span>CSV Rows Scanned: {csvPreview.totalCsvRows.toLocaleString()}</span>
                <span>Unique 6-Digit Pincodes: {csvPreview.rows.length.toLocaleString()}</span>
                <span className="text-success">
                  Serviceable: {csvPreview.serviceableCount.toLocaleString()}
                </span>
                <span className="text-danger">
                  Blocked (Non-Delivery): {csvPreview.blockedCount.toLocaleString()}
                </span>
              </div>
              {csvImporting && (
                <div className="space-y-1 pt-2">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface1">
                    <div
                      className="h-full bg-accent transition-all"
                      style={{
                        width: `${csvProgress.total > 0 ? Math.round((csvProgress.done / csvProgress.total) * 100) : 0}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-textMuted">
                    Imported {csvProgress.done.toLocaleString()} / {csvProgress.total.toLocaleString()} pincodes...
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
