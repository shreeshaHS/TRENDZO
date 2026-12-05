import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
import { supabase, getErrorMessage } from '../../lib/supabase';
import { formatINR } from '../../lib/formatters';
import { recordAdminActivity } from '../../lib/audit';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../layouts/PageHeader';
import { DataTable } from '../../components/ui/DataTable';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/FormFields';

export function StaffProductsPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('catalog.write');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ summary: '', status: 'active' });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      // Never selects supplier costs or procurement tables
      const { data, error: err } = await supabase
        .from('products')
        .select(
          'id, title, sku, summary, selling_price, mrp, status, categories!products_category_id_fkey(name), brands(name), product_variants(id, sku, variant_name, inventory_balances(quantity_on_hand, reserved_quantity))'
        )
        .eq('is_archived', false)
        .order('title');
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
      (p) => p.title.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q)
    );
  }, [rows, search]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editTarget || !canWrite) return;
    setSaving(true);
    try {
      const { error: err } = await supabase
        .from('products')
        .update({ summary: editForm.summary.trim() || null, status: editForm.status })
        .eq('id', editTarget.id);
      if (err) throw err;
      await recordAdminActivity('staff_product.updated', 'product', editTarget.id, {
        status: editForm.status,
      });
      toast.success('Product updated');
      setEditTarget(null);
      loadData();
    } catch (err) {
      toast.error('Update failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'title',
      label: 'Product',
      render: (r) => (
        <div>
          <p className="font-semibold text-textPrimary">{r.title}</p>
          <p className="text-xs text-textMuted font-mono">SKU: {r.sku || '—'}</p>
        </div>
      ),
    },
    {
      key: 'cat',
      label: 'Category & Brand',
      render: (r) => (
        <span className="text-xs text-textSecondary">
          {r.categories?.name || '—'} · {r.brands?.name || 'Generic'}
        </span>
      ),
    },
    {
      key: 'price',
      label: 'Selling Price',
      render: (r) => <span className="font-semibold tabular-nums">{formatINR(r.selling_price)}</span>,
    },
    {
      key: 'stock',
      label: 'Total Stock',
      render: (r) => {
        const total = (r.product_variants || []).reduce(
          (sum, v) =>
            sum +
            (v.inventory_balances || []).reduce(
              (s, b) => s + Math.max(0, Number(b.quantity_on_hand || 0) - Number(b.reserved_quantity || 0)),
              0
            ),
          0
        );
        return (
          <Badge tone={total > 0 ? 'success' : 'danger'}>
            {total} avail ({(r.product_variants || []).length} var)
          </Badge>
        );
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <Badge tone={statusToTone(r.status)}>{r.status}</Badge>,
    },
    {
      key: 'actions',
      label: 'Action',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (r) =>
        canWrite ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setEditTarget(r);
              setEditForm({ summary: r.summary || '', status: r.status });
            }}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Product Catalog & Availability"
        subtitle="View products, variants, and availability. Editing requires explicit catalog.write permission."
      />

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadData}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search product title or SKU..."
        emptyTitle="No products found"
      />

      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Update Product — ${editTarget?.title || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="sp-edit-form" loading={saving}>
              Save
            </Button>
          </>
        }
      >
        <form id="sp-edit-form" onSubmit={handleSave} className="space-y-4">
          <Input
            id="spe-summary"
            label="Short Summary"
            value={editForm.summary}
            onChange={(e) => setEditForm({ ...editForm, summary: e.target.value })}
          />
          <Select
            id="spe-status"
            label="Catalog Status"
            value={editForm.status}
            onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
          >
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </form>
      </Modal>
    </div>
  );
}
