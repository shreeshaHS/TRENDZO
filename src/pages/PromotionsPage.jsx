import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { formatDateTime, slugify } from '../lib/formatters';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Checkbox, Input, Select, Textarea } from '../components/ui/FormFields';

const EMPTY_PROMO = {
  id: null,
  name: '',
  slug: '',
  description: '',
  promotion_type: 'campaign',
  coupon_id: '',
  starts_at: '',
  ends_at: '',
  is_active: false,
};

export function PromotionsPage() {
  const { user, hasPermission } = useAuth();
  const canWrite = hasPermission('marketing.write');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_PROMO);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [{ data: promos, error: pErr }, { data: cpns, error: cErr }] = await Promise.all([
        supabase.from('promotions').select('*, coupons(code)').order('created_at', { ascending: false }),
        supabase.from('coupons').select('id, code').order('code'),
      ]);
      if (pErr) throw pErr;
      if (cErr) throw cErr;
      setRows(promos || []);
      setCoupons(cpns || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setForm(EMPTY_PROMO);
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setForm({
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description || '',
      promotion_type: row.promotion_type,
      coupon_id: row.coupon_id || '',
      starts_at: row.starts_at ? row.starts_at.slice(0, 16) : '',
      ends_at: row.ends_at ? row.ends_at.slice(0, 16) : '',
      is_active: row.is_active,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.slug.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        slug: slugify(form.slug),
        description: form.description.trim() || null,
        promotion_type: form.promotion_type,
        coupon_id: form.coupon_id || null,
        starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
        is_active: Boolean(form.is_active),
      };
      if (form.id) {
        const { error: err } = await supabase.from('promotions').update(payload).eq('id', form.id);
        if (err) throw err;
        await recordAdminActivity('promotion.updated', 'promotion', form.id, { name: payload.name });
        toast.success('Promotion updated');
      } else {
        const { data: created, error: err } = await supabase
          .from('promotions')
          .insert({ ...payload, created_by: user?.id || null })
          .select('id')
          .single();
        if (err) throw err;
        await recordAdminActivity('promotion.created', 'promotion', created.id, { name: payload.name });
        toast.success('Promotion created');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error('Failed to save promotion', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Promotion',
      render: (r) => (
        <div>
          <p className="font-semibold text-textPrimary">{r.name}</p>
          <p className="text-xs text-textMuted">/{r.slug}</p>
        </div>
      ),
    },
    {
      key: 'type',
      label: 'Type',
      render: (r) => <Badge tone="accent">{r.promotion_type.replace(/_/g, ' ')}</Badge>,
    },
    {
      key: 'coupon',
      label: 'Linked Coupon',
      render: (r) => <span className="font-mono text-xs">{r.coupons?.code || '—'}</span>,
    },
    {
      key: 'window',
      label: 'Schedule',
      render: (r) => (
        <div className="text-xs text-textMuted">
          <p>Start: {formatDateTime(r.starts_at)}</p>
          <p>End: {formatDateTime(r.ends_at)}</p>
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
      label: 'Action',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (r) =>
        canWrite ? (
          <Button variant="ghost" size="sm" onClick={() => openEdit(r)}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Promotions & Campaigns"
        subtitle="Manage scheduled campaigns, flash-sale windows, and limited-time offer records."
        breadcrumbs={[{ label: 'Marketing & Content' }, { label: 'Promotions' }]}
        actions={
          canWrite && (
            <Button onClick={openCreate}>
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> New Promotion
              </span>
            </Button>
          )
        }
      />

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={loadData}
        emptyTitle="No promotions created"
        emptyDescription="Create campaigns or scheduled promotional windows."
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Promotion' : 'Create Promotion'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="promo-form" loading={saving}>
              Save Promotion
            </Button>
          </>
        }
      >
        <form id="promo-form" onSubmit={handleSave} className="space-y-4">
          <Input
            id="pr-name"
            label="Promotion Name"
            required
            value={form.name}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                name: e.target.value,
                slug: p.id ? p.slug : slugify(e.target.value),
              }))
            }
          />
          <Input
            id="pr-slug"
            label="Slug"
            required
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
          />
          <Select
            id="pr-type"
            label="Promotion Type"
            value={form.promotion_type}
            onChange={(e) => setForm({ ...form, promotion_type: e.target.value })}
          >
            <option value="campaign">Campaign</option>
            <option value="flash_sale">Flash Sale</option>
            <option value="limited_time">Limited-Time Offer</option>
            <option value="bundle">Bundle</option>
          </Select>
          <Select
            id="pr-coupon"
            label="Linked Coupon (optional)"
            value={form.coupon_id}
            onChange={(e) => setForm({ ...form, coupon_id: e.target.value })}
          >
            <option value="">None</option>
            {coupons.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </Select>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="pr-start"
              type="datetime-local"
              label="Starts At"
              value={form.starts_at}
              onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
            />
            <Input
              id="pr-end"
              type="datetime-local"
              label="Ends At"
              value={form.ends_at}
              onChange={(e) => setForm({ ...form, ends_at: e.target.value })}
            />
          </div>
          <Textarea
            id="pr-desc"
            label="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <Checkbox
            id="pr-active"
            label="Active"
            checked={form.is_active}
            onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
          />
        </form>
      </Modal>
    </div>
  );
}
