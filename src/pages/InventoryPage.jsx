import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, SlidersHorizontal } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { validateStockAdjustment } from '../lib/validators';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Input, Select, Textarea } from '../components/ui/FormFields';

const MOVEMENT_TYPES = [
  'initial_stock',
  'restock',
  'manual_adjustment',
  'return_restock',
  'damage_writeoff',
];

export function InventoryPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('inventory.write');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [defaultLocation, setDefaultLocation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustForm, setAdjustForm] = useState({
    quantity_delta: '',
    movement_type: 'restock',
    reason: '',
    low_stock_threshold: 5,
  });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [{ data: variantsData, error: vErr }, { data: locData, error: lErr }] = await Promise.all([
        supabase
          .from('product_variants')
          .select(
            'id, sku, variant_name, is_active, products!inner(id, title, is_archived), inventory_balances(id, quantity_on_hand, reserved_quantity, low_stock_threshold, location_id)'
          )
          .eq('is_archived', false)
          .eq('products.is_archived', false)
          .order('created_at', { ascending: false }),
        supabase.from('inventory_locations').select('*').eq('is_default', true).maybeSingle(),
      ]);
      if (vErr) throw vErr;
      if (lErr) throw lErr;

      const normalized = (variantsData || []).map((v) => {
        const bal = v.inventory_balances?.[0] || {
          id: null,
          quantity_on_hand: 0,
          reserved_quantity: 0,
          low_stock_threshold: 5,
        };
        return {
          ...v,
          product_title: v.products?.title || 'Unknown Product',
          quantity_on_hand: bal.quantity_on_hand ?? 0,
          reserved_quantity: bal.reserved_quantity ?? 0,
          low_stock_threshold: bal.low_stock_threshold ?? 5,
          balance_id: bal.id,
        };
      });

      setRows(normalized);
      setDefaultLocation(locData);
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
    return rows.filter((r) => {
      const isOut = r.quantity_on_hand === 0;
      const isLow = r.quantity_on_hand <= r.low_stock_threshold;
      if (stockFilter === 'low' && !isLow) return false;
      if (stockFilter === 'out' && !isOut) return false;
      if (!q) return true;
      return (
        r.product_title.toLowerCase().includes(q) ||
        r.variant_name.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q)
      );
    });
  }, [rows, search, stockFilter]);

  const pageSize = 10;
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openAdjust = (row) => {
    setAdjustTarget(row);
    setAdjustForm({
      quantity_delta: '',
      movement_type: row.quantity_on_hand === 0 ? 'initial_stock' : 'restock',
      reason: '',
      low_stock_threshold: row.low_stock_threshold ?? 5,
    });
    setFormErrors({});
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustTarget) return;

    const hasDelta = adjustForm.quantity_delta !== '';
    const errs = hasDelta
      ? validateStockAdjustment(
          adjustForm.quantity_delta,
          adjustForm.reason,
          adjustTarget.quantity_on_hand,
          adjustTarget.reserved_quantity
        )
      : {};
    if (!hasDelta && Number(adjustForm.low_stock_threshold) === adjustTarget.low_stock_threshold) {
      errs.quantity_delta = 'Enter a stock adjustment or update the low-stock threshold.';
    }
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      let balanceId = adjustTarget.balance_id;
      if (hasDelta) {
        const { data: rpcRes, error: rpcErr } = await supabase.rpc('adjust_inventory_stock', {
          p_variant_id: adjustTarget.id,
          p_quantity_delta: Number(adjustForm.quantity_delta),
          p_movement_type: adjustForm.movement_type,
          p_reason: adjustForm.reason.trim(),
          p_location_id: defaultLocation?.id || null,
        });
        if (rpcErr) throw rpcErr;
        balanceId = rpcRes?.id || balanceId;
      }

      if (balanceId && Number(adjustForm.low_stock_threshold) !== adjustTarget.low_stock_threshold) {
        const { error: thrErr } = await supabase
          .from('inventory_balances')
          .update({ low_stock_threshold: Math.max(0, Number(adjustForm.low_stock_threshold)) })
          .eq('id', balanceId);
        if (thrErr) throw thrErr;
      }

      toast.success('Inventory updated');
      setAdjustTarget(null);
      loadData();
    } catch (err) {
      toast.error('Inventory update failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'product',
      label: 'Product & Variant',
      render: (r) => (
        <div>
          <p className="font-semibold text-textPrimary">{r.product_title}</p>
          <p className="text-xs text-textMuted">
            {r.variant_name} · <span className="font-mono">{r.sku}</span>
          </p>
        </div>
      ),
    },
    {
      key: 'quantity_on_hand',
      label: 'On Hand',
      render: (r) => (
        <span className="font-display text-base font-bold tabular-nums text-textPrimary">
          {r.quantity_on_hand}
        </span>
      ),
    },
    {
      key: 'reserved',
      label: 'Reserved',
      render: (r) => <span className="tabular-nums text-textSecondary">{r.reserved_quantity}</span>,
    },
    {
      key: 'threshold',
      label: 'Alert Threshold',
      render: (r) => <span className="tabular-nums text-textMuted">≤ {r.low_stock_threshold}</span>,
    },
    {
      key: 'status',
      label: 'Stock Status',
      render: (r) => {
        if (r.quantity_on_hand === 0) return <Badge tone="danger">Out of Stock</Badge>;
        if (r.quantity_on_hand <= r.low_stock_threshold) return <Badge tone="warning">Low Stock</Badge>;
        return <Badge tone="success">In Stock</Badge>;
      },
    },
    {
      key: 'actions',
      label: 'Action',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (r) =>
        canWrite ? (
          <Button size="sm" variant="secondary" onClick={() => openAdjust(r)}>
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5" /> Adjust
            </span>
          </Button>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Inventory & Stock Overview"
        subtitle={`Tracked per product variant at ${defaultLocation?.name || 'Primary Warehouse'} (negative stock blocked).`}
        breadcrumbs={[{ label: 'Inventory' }, { label: 'Stock Overview' }]}
        actions={
          <Link to="/admin/inventory/movements">
            <Button variant="secondary" size="sm">
              <span className="inline-flex items-center gap-1.5">
                <ArrowLeftRight className="h-4 w-4" /> Movement Ledger
              </span>
            </Button>
          </Link>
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
        searchPlaceholder="Search product, variant, or SKU..."
        page={page}
        pageSize={pageSize}
        totalCount={filtered.length}
        onPageChange={setPage}
        hasActiveFilters={Boolean(search) || stockFilter !== 'all'}
        onResetFilters={() => {
          setSearch('');
          setStockFilter('all');
        }}
        filters={
          <select
            value={stockFilter}
            onChange={(e) => {
              setStockFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by stock state"
            className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
          >
            <option value="all">All Stock Levels</option>
            <option value="low">Low Stock Only</option>
            <option value="out">Out of Stock Only</option>
          </select>
        }
        emptyTitle="No variants found"
        emptyDescription="Add product variants first to track their stock balances."
      />

      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Adjust Stock — ${adjustTarget?.sku || ''}`}
        subtitle={`Current on-hand: ${adjustTarget?.quantity_on_hand ?? 0} units`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdjustTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="adjust-form" loading={saving}>
              Apply Adjustment
            </Button>
          </>
        }
      >
        <form id="adjust-form" onSubmit={handleAdjustSubmit} className="space-y-4">
          <Select
            id="adj-type"
            label="Movement Type"
            value={adjustForm.movement_type}
            onChange={(e) => setAdjustForm({ ...adjustForm, movement_type: e.target.value })}
          >
            {MOVEMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.replace(/_/g, ' ')}
              </option>
            ))}
          </Select>

          <Input
            id="adj-delta"
            type="number"
            label="Quantity Change (+ to add, - to deduct)"
            placeholder="e.g. 25 or -3"
            value={adjustForm.quantity_delta}
            onChange={(e) => setAdjustForm({ ...adjustForm, quantity_delta: e.target.value })}
            error={formErrors.quantity_delta}
          />

          <Textarea
            id="adj-reason"
            label="Reason (recorded in immutable ledger)"
            required={adjustForm.quantity_delta !== ''}
            placeholder="e.g. Initial supplier batch received / Damaged unit writeoff"
            value={adjustForm.reason}
            onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
            error={formErrors.reason}
          />

          <Input
            id="adj-threshold"
            type="number"
            min="0"
            label="Low-Stock Alert Threshold"
            value={adjustForm.low_stock_threshold}
            onChange={(e) => setAdjustForm({ ...adjustForm, low_stock_threshold: e.target.value })}
          />
        </form>
      </Modal>
    </div>
  );
}
