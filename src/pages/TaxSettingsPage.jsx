import { useCallback, useEffect, useState } from 'react';
import { Plus, AlertCircle } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { formatDate } from '../lib/formatters';
import { validateTaxRateInput } from '../lib/validators';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/StateViews';
import { Checkbox, Input, Select, Textarea } from '../components/ui/FormFields';

export function TaxSettingsPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('tax.write');
  const toast = useToast();

  const [categories, setCategories] = useState([]);
  const [rates, setRates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState({ name: '', hsn_sac_code: '', description: '', is_active: true });

  const [rateModalOpen, setRateModalOpen] = useState(false);
  const [rateForm, setRateForm] = useState({
    tax_category_id: '',
    label: '',
    gst_percentage: '',
    cgst_percentage: '',
    sgst_percentage: '',
    igst_percentage: '',
    effective_from: new Date().toISOString().slice(0, 10),
    effective_to: '',
    is_active: true,
    notes: '',
  });
  const [rateErrors, setRateErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [{ data: catRows, error: cErr }, { data: rateRows, error: rErr }] = await Promise.all([
        supabase.from('tax_categories').select('*').order('name'),
        supabase.from('tax_rates').select('*, tax_categories(name, hsn_sac_code)').order('effective_from', { ascending: false }),
      ]);
      if (cErr) throw cErr;
      if (rErr) throw rErr;
      setCategories(catRows || []);
      setRates(rateRows || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!catForm.name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: catForm.name.trim(),
        hsn_sac_code: catForm.hsn_sac_code.trim() || null,
        description: catForm.description.trim() || null,
        is_active: Boolean(catForm.is_active),
      };
      const { data, error: err } = await supabase.from('tax_categories').insert(payload).select('id').single();
      if (err) throw err;
      await recordAdminActivity('tax_category.created', 'tax_category', data.id, { name: payload.name });
      toast.success('Tax category added');
      setCatModalOpen(false);
      setCatForm({ name: '', hsn_sac_code: '', description: '', is_active: true });
      loadData();
    } catch (err) {
      toast.error('Failed to add tax category', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRate = async (e) => {
    e.preventDefault();
    const errs = validateTaxRateInput(rateForm);
    setRateErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const payload = {
        tax_category_id: rateForm.tax_category_id,
        label: rateForm.label.trim(),
        gst_percentage: Number(rateForm.gst_percentage),
        cgst_percentage: Number(rateForm.cgst_percentage || 0),
        sgst_percentage: Number(rateForm.sgst_percentage || 0),
        igst_percentage: Number(rateForm.igst_percentage || 0),
        effective_from: rateForm.effective_from,
        effective_to: rateForm.effective_to || null,
        is_active: Boolean(rateForm.is_active),
        notes: rateForm.notes.trim() || null,
      };
      const { data, error: err } = await supabase.from('tax_rates').insert(payload).select('id').single();
      if (err) throw err;
      await recordAdminActivity('tax_rate.created', 'tax_rate', data.id, {
        label: payload.label,
        gst_percentage: payload.gst_percentage,
      });
      toast.success('Tax rate added');
      setRateModalOpen(false);
      loadData();
    } catch (err) {
      toast.error('Failed to add tax rate', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const applyGstPreset = (pct) => {
    const half = Number((pct / 2).toFixed(2));
    setRateForm((prev) => ({
      ...prev,
      label: prev.label || `GST ${pct}%`,
      gst_percentage: String(pct),
      igst_percentage: String(pct),
      cgst_percentage: String(half),
      sgst_percentage: String(half),
    }));
  };

  const toggleTaxRecord = async (table, row) => {
    if (!canWrite) return;
    setSaving(true);
    try {
      const nextVal = !row.is_active;
      const { error: err } = await supabase
        .from(table)
        .update({ is_active: nextVal })
        .eq('id', row.id);
      if (err) throw err;
      await recordAdminActivity(`${table}.toggled`, table, row.id, { is_active: nextVal });
      toast.success('Tax configuration updated');
      loadData();
    } catch (err) {
      toast.error('Update failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="GST & Tax Configuration"
        subtitle="Configurable HSN/SAC classifications and CGST/SGST/IGST rates. Historical rules remain preserved."
        breadcrumbs={[{ label: 'Finance & Shipping' }, { label: 'Tax & GST Settings' }]}
        actions={
          canWrite && (
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setCatModalOpen(true)}>
                + Tax Category / HSN
              </Button>
              <Button size="sm" onClick={() => setRateModalOpen(true)} disabled={categories.length === 0}>
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="h-4 w-4" /> Add GST Rate
                </span>
              </Button>
            </div>
          )
        }
      />

      <div className="mb-6 flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-xs text-textSecondary">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        <p>
          <strong>Compliance notice:</strong> Verify all HSN/SAC codes, applicable GST slabs
          (0%, 5%, 12%, 18%, 28%), place-of-supply treatment, and invoice declarations with a
          qualified Indian GST professional before enabling live transactions.
        </p>
      </div>

      {error ? (
        <ErrorBanner message={error} onRetry={loadData} />
      ) : loading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="Tax Categories & HSN/SAC Codes">
            {categories.length === 0 ? (
              <EmptyState
                title="No tax categories configured"
                description="Add HSN/SAC classifications explicitly approved for your product catalog."
              />
            ) : (
              <ul className="divide-y divide-border">
                {categories.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-semibold text-textPrimary">{c.name}</p>
                      <p className="text-xs text-textMuted">
                        HSN/SAC: <span className="font-mono">{c.hsn_sac_code || 'Not set'}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={c.is_active ? 'success' : 'neutral'}>
                        {c.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                      {canWrite && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={saving}
                          onClick={() => toggleTaxRecord('tax_categories', c)}
                        >
                          {c.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Effective GST Rate Rules (CGST / SGST / IGST)">
            {rates.length === 0 ? (
              <EmptyState
                title="No tax rates configured"
                description="Create a tax category first, then attach effective-dated GST rates."
              />
            ) : (
              <ul className="divide-y divide-border">
                {rates.map((r) => (
                  <li key={r.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-textPrimary">
                        {r.label} — <span className="text-accent tabular-nums">{r.gst_percentage}% GST</span>
                      </p>
                      <div className="flex items-center gap-2">
                        <Badge tone={r.is_active ? 'success' : 'neutral'}>
                          {r.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                        {canWrite && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={saving}
                            onClick={() => toggleTaxRecord('tax_rates', r)}
                          >
                            {r.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-textSecondary tabular-nums">
                      {r.tax_categories?.name} · CGST {r.cgst_percentage}% · SGST {r.sgst_percentage}% · IGST{' '}
                      {r.igst_percentage}%
                    </p>
                    <p className="mt-0.5 text-[11px] text-textMuted">
                      Effective {formatDate(r.effective_from)}
                      {r.effective_to ? ` to ${formatDate(r.effective_to)}` : ' onward'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Add Tax Category"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCatModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="tax-cat-form" loading={saving}>
              Save Category
            </Button>
          </>
        }
      >
        <form id="tax-cat-form" onSubmit={handleSaveCategory} className="space-y-4">
          <Input
            id="tc-name"
            label="Classification Label"
            required
            value={catForm.name}
            onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
          />
          <Input
            id="tc-hsn"
            label="HSN / SAC Code"
            value={catForm.hsn_sac_code}
            onChange={(e) => setCatForm({ ...catForm, hsn_sac_code: e.target.value })}
          />
          <Textarea
            id="tc-desc"
            label="Notes"
            value={catForm.description}
            onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
          />
          <Checkbox
            id="tc-active"
            label="Active"
            checked={catForm.is_active}
            onChange={(e) => setCatForm({ ...catForm, is_active: e.target.checked })}
          />
        </form>
      </Modal>

      <Modal
        open={rateModalOpen}
        onClose={() => setRateModalOpen(false)}
        title="Add Effective GST Rate"
        maxWidth="max-w-xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="tax-rate-form" loading={saving}>
              Save Rate
            </Button>
          </>
        }
      >
        <form id="tax-rate-form" onSubmit={handleSaveRate} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-textSecondary">
              Standard GST Slab Presets
            </p>
            <div className="flex flex-wrap gap-2">
              {[0, 5, 12, 18, 28].map((slab) => (
                <button
                  key={slab}
                  type="button"
                  onClick={() => applyGstPreset(slab)}
                  className="rounded-lg border border-border bg-surface2 px-3 py-1 text-xs font-semibold text-textPrimary hover:border-accent hover:text-accent"
                >
                  {slab}% GST
                </button>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2">
            <Select
              id="tr-cat"
              label="Tax Category"
              required
              value={rateForm.tax_category_id}
              onChange={(e) => setRateForm({ ...rateForm, tax_category_id: e.target.value })}
              error={rateErrors.tax_category_id}
            >
              <option value="">Select tax category...</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.hsn_sac_code ? `(${c.hsn_sac_code})` : ''}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Input
              id="tr-label"
              label="Rate Label"
              required
              value={rateForm.label}
              onChange={(e) => setRateForm({ ...rateForm, label: e.target.value })}
              error={rateErrors.label}
            />
          </div>
          <Input
            id="tr-gst"
            type="number"
            step="0.01"
            label="Total GST %"
            required
            value={rateForm.gst_percentage}
            onChange={(e) => setRateForm({ ...rateForm, gst_percentage: e.target.value })}
            error={rateErrors.gst_percentage}
          />
          <Input
            id="tr-igst"
            type="number"
            step="0.01"
            label="IGST % (Inter-state)"
            value={rateForm.igst_percentage}
            onChange={(e) => setRateForm({ ...rateForm, igst_percentage: e.target.value })}
            error={rateErrors.igst_percentage}
          />
          <Input
            id="tr-cgst"
            type="number"
            step="0.01"
            label="CGST % (Intra-state)"
            value={rateForm.cgst_percentage}
            onChange={(e) => setRateForm({ ...rateForm, cgst_percentage: e.target.value })}
            error={rateErrors.cgst_percentage}
          />
          <Input
            id="tr-sgst"
            type="number"
            step="0.01"
            label="SGST % (Intra-state)"
            value={rateForm.sgst_percentage}
            onChange={(e) => setRateForm({ ...rateForm, sgst_percentage: e.target.value })}
            error={rateErrors.sgst_percentage}
          />
          <Input
            id="tr-from"
            type="date"
            label="Effective From"
            required
            value={rateForm.effective_from}
            onChange={(e) => setRateForm({ ...rateForm, effective_from: e.target.value })}
          />
          <Input
            id="tr-to"
            type="date"
            label="Effective To (optional)"
            value={rateForm.effective_to}
            onChange={(e) => setRateForm({ ...rateForm, effective_to: e.target.value })}
            error={rateErrors.effective_to}
          />
        </form>
      </Modal>
    </div>
  );
}
