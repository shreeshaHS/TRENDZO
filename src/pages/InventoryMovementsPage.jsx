import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { formatDateTime } from '../lib/formatters';
import { PageHeader } from '../layouts/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

export function InventoryMovementsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [page, setPage] = useState(1);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('inventory_movements')
        .select(
          '*, product_variants(sku, variant_name, products(title)), profiles(email, full_name)'
        )
        .order('created_at', { ascending: false })
        .limit(250);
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
    return rows.filter((m) => {
      if (typeFilter !== 'all' && m.movement_type !== typeFilter) return false;
      if (!q) return true;
      return (
        (m.product_variants?.sku || '').toLowerCase().includes(q) ||
        (m.product_variants?.products?.title || '').toLowerCase().includes(q) ||
        (m.reason || '').toLowerCase().includes(q)
      );
    });
  }, [rows, search, typeFilter]);

  const pageSize = 15;
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const columns = [
    {
      key: 'created_at',
      label: 'Timestamp',
      render: (r) => <span className="text-xs text-textSecondary">{formatDateTime(r.created_at)}</span>,
    },
    {
      key: 'variant',
      label: 'SKU / Product',
      render: (r) => (
        <div>
          <p className="text-sm font-semibold text-textPrimary">
            {r.product_variants?.products?.title || 'Variant'}
          </p>
          <p className="text-xs text-textMuted font-mono">
            {r.product_variants?.sku} · {r.product_variants?.variant_name}
          </p>
        </div>
      ),
    },
    {
      key: 'movement_type',
      label: 'Type',
      render: (r) => <Badge tone="neutral">{r.movement_type.replace(/_/g, ' ')}</Badge>,
    },
    {
      key: 'delta',
      label: 'Change',
      render: (r) => (
        <span
          className={`font-bold tabular-nums ${
            r.quantity_delta > 0 ? 'text-success' : 'text-danger'
          }`}
        >
          {r.quantity_delta > 0 ? `+${r.quantity_delta}` : r.quantity_delta}
        </span>
      ),
    },
    {
      key: 'balance',
      label: 'Before → After',
      render: (r) => (
        <span className="tabular-nums text-xs text-textSecondary">
          {r.balance_before} → <strong className="text-textPrimary">{r.balance_after}</strong>
        </span>
      ),
    },
    {
      key: 'reason',
      label: 'Reason & Actor',
      render: (r) => (
        <div className="max-w-xs text-xs">
          <p className="text-textPrimary">{r.reason}</p>
          <p className="text-textMuted">{r.profiles?.email || 'System'}</p>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Stock Movement Ledger"
        subtitle="Immutable chronological audit of every inventory balance change."
        breadcrumbs={[
          { label: 'Inventory', to: '/admin/inventory' },
          { label: 'Movements' },
        ]}
        actions={
          <Link to="/admin/inventory">
            <Button variant="secondary" size="sm">
              <span className="inline-flex items-center gap-1.5">
                <ArrowLeft className="h-4 w-4" /> Stock Overview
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
        searchPlaceholder="Search SKU, product, or reason..."
        page={page}
        pageSize={pageSize}
        totalCount={filtered.length}
        onPageChange={setPage}
        hasActiveFilters={Boolean(search) || typeFilter !== 'all'}
        onResetFilters={() => {
          setSearch('');
          setTypeFilter('all');
        }}
        filters={
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by movement type"
            className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
          >
            <option value="all">All Movement Types</option>
            <option value="initial_stock">Initial Stock</option>
            <option value="restock">Restock</option>
            <option value="manual_adjustment">Manual Adjustment</option>
            <option value="return_restock">Return Restock</option>
            <option value="damage_writeoff">Damage Writeoff</option>
          </select>
        }
        emptyTitle="No stock movements yet"
        emptyDescription="Every stock adjustment from the Stock Overview screen writes an immutable entry here."
      />
    </div>
  );
}
