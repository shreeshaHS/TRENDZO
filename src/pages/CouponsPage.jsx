import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { formatDateTime, formatINR } from '../lib/formatters';
import { validateCouponInput } from '../lib/validators';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Checkbox, Input, Select, Textarea } from '../components/ui/FormFields';

const EMPTY_COUPON = {
  id: null,
  code: '',
  description: '',
  discount_type: 'percentage',
  discount_value: '',
  max_discount_amount: '',
  min_order_amount: '',
  usage_limit_total: '',
  usage_limit_per_customer: '',
  valid_from: '',
  valid_until: '',
  is_active: true,
};

export function CouponsPage() {
  const { user, hasPermission } = useAuth();
  const canWrite = hasPermission('marketing.write');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_COUPON);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('coupons')
        .select('*')
        .order('created_at', { ascending: false });
      if (err) throw err;
      setRows(data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (c) => c.code.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q)
    );
  }, [rows, search]);

  const pageSize = 10;
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setForm(EMPTY_COUPON);
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setForm({
      id: row.id,
      code: row.code,
      description: row.description || '',
      discount_type: row.discount_type,
      discount_value: row.discount_value,
      max_discount_amount: row.max_discount_amount ?? '',
      min_order_amount: row.min_order_amount ?? '',
      usage_limit_total: row.usage_limit_total ?? '',
      usage_limit_per_customer: row.usage_limit_per_customer ?? '',
      valid_from: row.valid_from ? row.valid_from.slice(0, 16) : '',
      valid_until: row.valid_until ? row.valid_until.slice(0, 16) : '',
      is_active: row.is_active,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const errs = validateCouponInput(form);
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        description: form.description.trim() || null,
        discount_type: form.discount_type,
        discount_value: Number(form.discount_value),
        max_discount_amount: form.max_discount_amount !== '' ? Number(form.max_discount_amount) : null,
        min_order_amount: form.min_order_amount !== '' ? Number(form.min_order_amount) : null,
        usage_limit_total: form.usage_limit_total !== '' ? Number(form.usage_limit_total) : null,
        usage_limit_per_customer:
          form.usage_limit_per_customer !== '' ? Number(form.usage_limit_per_customer) : null,
        valid_from: form.valid_from ? new Date(form.valid_from).toISOString() : null,
        valid_until: form.valid_until ? new Date(form.valid_until).toISOString() : null,
        is_active: Boolean(form.is_active),
      };

      if (form.id) {
        const { error: err } = await supabase.from('coupons').update(payload).eq('id', form.id);
        if (err) throw err;
        await recordAdminActivity('coupon.updated', 'coupon', form.id, { code: payload.code });
        toast.success('Coupon updated');
      } else {
        const { data: created, error: err } = await supabase
          .from('coupons')
          .insert({ ...payload, created_by: user?.id || null })
          .select('id')
          .single();
        if (err) throw err;
        await recordAdminActivity('coupon.created', 'coupon', created.id, { code: payload.code });
        toast.success('Coupon created');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error('Failed to save coupon', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'code',
      label: 'Coupon Code',
      render: (r) => (
        <div>
          <p className="font-mono font-bold text-accent">{r.code}</p>
          <p className="text-xs text-textMuted">{r.description || '—'}</p>
        </div>
      ),
    },
    {
      key: 'discount',
      label: 'Discount',
      render: (r) => (
        <span className="font-semibold tabular-nums">
          {r.discount_type === 'percentage' ? `${r.discount_value}%` : formatINR(r.discount_value)}
        </span>
      ),
    },
    {
      key: 'usage',
      label: 'Usage',
      render: (r) => (
        <span className="tabular-nums text-xs text-textSecondary">
          {r.used_count} / {r.usage_limit_total ?? '∞'}
        </span>
      ),
    },
    {
      key: 'validity',
      label: 'Validity',
      render: (r) => (
        <div className="text-xs text-textMuted">
          <p>From: {r.valid_from ? formatDateTime(r.valid_from) : 'Immediate'}</p>
          <p>Until: {r.valid_until ? formatDateTime(r.valid_until) : 'No expiry'}</p>
        </div>
      ),
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (r) => (
        <Badge tone={r.is_active ? 'success' : 'neutral'}>{r.is_active ? 'Active' : 'Inactive'}</Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (r) =>
        canWrite ? (
          <Button variant="ghost" size="sm" onClick={() => openEdit(r)} aria-label={`Edit ${r.code}`}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Coupon Management"
        subtitle="Configure discount coupons. Automatic coupon triggers and stacking rules remain pending owner approval."
        breadcrumbs={[{ label: 'Marketing & Content' }, { label: 'Coupons' }]}
        actions={
          canWrite && (
            <Button onClick={openCreate}>
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> Create Coupon
              </span>
            </Button>
          )
        }
      />

      <DataTable
        columns={columns}
        rows={paged}
        loading={loading}
        error={error}
        onRetry={loadData}
        searchValue={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search coupon code..."
        page={page}
        pageSize={pageSize}
        totalCount={filtered.length}
        onPageChange={setPage}
        hasActiveFilters={Boolean(search)}
        onResetFilters={() => setSearch('')}
        emptyTitle="No coupons configured"
        emptyDescription="Create a coupon code with explicit percentage or fixed INR discount rules."
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Coupon' : 'Create Coupon'}
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="coupon-form" loading={saving}>
              Save Coupon
            </Button>
          </>
        }
      >
        <form id="coupon-form" onSubmit={handleSave} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="cp-code"
            label="Coupon Code"
            required
            placeholder="WELCOME10"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
            error={formErrors.code}
          />
          <Select
            id="cp-type"
            label="Discount Type"
            value={form.discount_type}
            onChange={(e) => setForm({ ...form, discount_type: e.target.value })}
          >
            <option value="percentage">Percentage (%)</option>
            <option value="fixed_amount">Fixed Amount (INR)</option>
          </Select>
          <Input
            id="cp-val"
            type="number"
            step="0.01"
            label="Discount Value"
            required
            value={form.discount_value}
            onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
            error={formErrors.discount_value}
          />
          <Input
            id="cp-max"
            type="number"
            step="0.01"
            label="Max Discount Cap (INR, optional)"
            value={form.max_discount_amount}
            onChange={(e) => setForm({ ...form, max_discount_amount: e.target.value })}
          />
          <Input
            id="cp-min"
            type="number"
            step="0.01"
            label="Minimum Order Value (INR, optional)"
            value={form.min_order_amount}
            onChange={(e) => setForm({ ...form, min_order_amount: e.target.value })}
          />
          <Input
            id="cp-limit"
            type="number"
            label="Total Usage Limit (optional)"
            value={form.usage_limit_total}
            onChange={(e) => setForm({ ...form, usage_limit_total: e.target.value })}
          />
          <Input
            id="cp-from"
            type="datetime-local"
            label="Valid From"
            value={form.valid_from}
            onChange={(e) => setForm({ ...form, valid_from: e.target.value })}
          />
          <Input
            id="cp-until"
            type="datetime-local"
            label="Valid Until"
            value={form.valid_until}
            onChange={(e) => setForm({ ...form, valid_until: e.target.value })}
            error={formErrors.valid_until}
          />
          <div className="sm:col-span-2">
            <Textarea
              id="cp-desc"
              label="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <Checkbox
              id="cp-active"
              label="Active"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
