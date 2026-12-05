import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Pencil, Archive } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { calculateDiscountPercent, formatINR } from '../lib/formatters';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge, statusToTone } from '../components/ui/Badge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

export function ProductsPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('catalog.write');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortField, setSortField] = useState('updated_at');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);

  const [archiveTarget, setArchiveTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [{ data: prodRows, error: pErr }, { data: catRows, error: cErr }] = await Promise.all([
        supabase
          .from('products')
          .select(
            'id, title, slug, sku, mrp, selling_price, status, is_platform_owned, updated_at, category_id, categories!products_category_id_fkey(name), brands(name), product_variants(id), product_images(public_url, is_primary)'
          )
          .eq('is_archived', false)
          .order('updated_at', { ascending: false }),
        supabase
          .from('categories')
          .select('id, name')
          .is('parent_id', null)
          .eq('is_archived', false)
          .order('display_order'),
      ]);
      if (pErr) throw pErr;
      if (cErr) throw cErr;
      setRows(prodRows || []);
      setCategories(catRows || []);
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
    const list = rows.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && p.category_id !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortField === 'selling_price') {
        return (Number(a.selling_price) - Number(b.selling_price)) * dir;
      }
      if (sortField === 'title') {
        return a.title.localeCompare(b.title) * dir;
      }
      return (new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime()) * dir;
    });
  }, [rows, search, statusFilter, categoryFilter, sortField, sortDir]);

  const pageSize = 10;
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleSortChange = (field) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    setSaving(true);
    try {
      const { error: err } = await supabase
        .from('products')
        .update({ is_archived: true, status: 'archived' })
        .eq('id', archiveTarget.id);
      if (err) throw err;
      await recordAdminActivity('product.archived', 'product', archiveTarget.id, {
        title: archiveTarget.title,
      });
      toast.success('Product archived');
      setArchiveTarget(null);
      loadData();
    } catch (err) {
      toast.error('Archive failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'title',
      label: 'Product',
      sortKey: 'title',
      render: (r) => {
        const primaryImg =
          r.product_images?.find((i) => i.is_primary)?.public_url ||
          r.product_images?.[0]?.public_url;
        return (
          <div className="flex items-center gap-3">
            {primaryImg ? (
              <img
                src={primaryImg}
                alt={r.title}
                className="h-10 w-10 rounded-lg border border-border bg-surface2 object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface2 text-[10px] font-semibold text-textMuted">
                IMG
              </div>
            )}
            <div className="min-w-0">
              <Link
                to={`/admin/products/${r.id}`}
                className="block max-w-[240px] truncate font-semibold text-textPrimary hover:text-accent"
              >
                {r.title}
              </Link>
              <p className="text-xs text-textMuted">
                SKU: {r.sku || '—'} · {(r.product_variants || []).length} variant(s)
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'category',
      label: 'Category & Brand',
      render: (r) => (
        <div className="text-xs">
          <p className="text-textPrimary">{r.categories?.name || '—'}</p>
          <p className="text-textMuted">{r.brands?.name || 'Unbranded'}</p>
        </div>
      ),
    },
    {
      key: 'selling_price',
      label: 'Pricing (INR)',
      sortKey: 'selling_price',
      render: (r) => {
        const pct = calculateDiscountPercent(r.mrp, r.selling_price);
        return (
          <div className="tabular-nums">
            <p className="font-semibold text-textPrimary">{formatINR(r.selling_price)}</p>
            {pct > 0 && (
              <p className="text-xs text-textMuted">
                <span className="line-through">{formatINR(r.mrp)}</span>{' '}
                <span className="text-success">({pct}% off)</span>
              </p>
            )}
          </div>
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
      label: 'Actions',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <Link to={`/admin/products/${r.id}`}>
            <Button variant="ghost" size="sm" aria-label={`Edit ${r.title}`}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </Link>
          {canWrite && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setArchiveTarget(r)}
              aria-label={`Archive ${r.title}`}
            >
              <Archive className="h-3.5 w-3.5 text-danger" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Products"
        subtitle="Manage catalog listings, pricing, images, and normalized product variants."
        breadcrumbs={[{ label: 'Catalog' }, { label: 'Products' }]}
        actions={
          canWrite && (
            <Link to="/admin/products/new">
              <Button>
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="h-4 w-4" /> Add Product
                </span>
              </Button>
            </Link>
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
        searchPlaceholder="Search title, SKU, or slug..."
        sortField={sortField}
        sortDirection={sortDir}
        onSortChange={handleSortChange}
        page={page}
        pageSize={pageSize}
        totalCount={filtered.length}
        onPageChange={setPage}
        hasActiveFilters={Boolean(search) || statusFilter !== 'all' || categoryFilter !== 'all'}
        onResetFilters={() => {
          setSearch('');
          setStatusFilter('all');
          setCategoryFilter('all');
          setPage(1);
        }}
        filters={
          <>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by category"
              className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by status"
              className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
            >
              <option value="all">All Statuses</option>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </>
        }
        emptyTitle="No products found"
        emptyDescription="Add your first product to start configuring variants, images, and stock."
        emptyAction={
          canWrite && (
            <Link to="/admin/products/new">
              <Button size="sm">Create Product</Button>
            </Link>
          )
        }
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleArchive}
        loading={saving}
        title="Archive Product"
        confirmLabel="Archive Product"
        message={`Archive "${archiveTarget?.title}"? Historical orders referencing this product remain intact.`}
      />
    </div>
  );
}
