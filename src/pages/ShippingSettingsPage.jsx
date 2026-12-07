import { useCallback, useEffect, useState } from 'react';
import { Plus, Info } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { formatINR } from '../lib/formatters';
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
  const toast = useToast();

  const [zones, setZones] = useState([]);
  const [rules, setRules] = useState([]);
  const [pincodes, setPincodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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
    is_cod_available: false,
    estimated_days: '',
  });
  const [pinError, setPinError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [zRes, rRes, pRes] = await Promise.all([
        supabase.from('shipping_zones').select('*').order('name'),
        supabase.from('shipping_rules').select('*, shipping_zones(name)').order('created_at', { ascending: false }),
        supabase.from('serviceable_pincodes').select('*, shipping_zones(name)').order('pincode').limit(100),
      ]);
      if (zRes.error) throw zRes.error;
      if (rRes.error) throw rRes.error;
      if (pRes.error) throw pRes.error;
      setZones(zRes.data || []);
      setRules(rRes.data || []);
      setPincodes(pRes.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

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
        is_cod_available: false,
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
              <Button size="sm" onClick={() => setPinModalOpen(true)}>
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="h-4 w-4" /> Add Pincode
                </span>
              </Button>
            </div>
          )
        }
      />

      <div className="mb-6 flex items-start gap-3 rounded-xl border border-info/40 bg-info/10 p-4 text-xs text-textSecondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" />
        <p>
          Shipping charges, free-delivery rules, and COD availability configured here are enforced
          authoritatively by PostgreSQL during checkout. Shipping GST settings are managed in
          Website &amp; Business Settings.
        </p>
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

          <Card title="Serviceable Pincodes (up to 100 displayed)">
            {pincodes.length === 0 ? (
              <EmptyState
                title="No pincodes configured"
                description="Add serviceable 6-digit Indian pincodes."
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
                    <p className="mt-0.5 text-textMuted">
                      COD: {p.is_cod_available ? 'Yes' : 'No'} ·{' '}
                      {p.estimated_days != null ? `${p.estimated_days}d est.` : 'ETA unset'}
                    </p>
                    {canWrite && (
                      <div className="mt-2 flex gap-2 border-t border-border pt-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => togglePincodeField(p, 'is_serviceable')}
                          className="text-[11px] font-semibold text-accent hover:underline"
                        >
                          {p.is_serviceable ? 'Block' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => togglePincodeField(p, 'is_cod_available')}
                          className="text-[11px] font-semibold text-textSecondary hover:text-textPrimary hover:underline"
                        >
                          {p.is_cod_available ? 'Disable COD' : 'Enable COD'}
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
    </div>
  );
}
