import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Archive } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { slugify } from '../lib/formatters';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Checkbox, Input, Select, Textarea } from '../components/ui/FormFields';

const EMPTY_FORM = {
  id: null,
  parent_id: '',
  name: '',
  slug: '',
  description: '',
  display_order: 0,
  is_active: true,
};

export function CategoriesPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('catalog.write');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [productCounts, setProductCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [parentFilter, setParentFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [{ data: catData, error: catErr }, { data: prodData, error: prodErr }] =
        await Promise.all([
          supabase
            .from('categories')
            .select('*')
            .eq('is_archived', false)
            .order('display_order', { ascending: true })
            .order('name', { ascending: true }),
          supabase.from('products').select('category_id, subcategory_id').eq('is_archived', false),
        ]);
      if (catErr) throw catErr;
      if (prodErr) throw prodErr;

      const counts = {};
      for (const p of prodData || []) {
        if (p.category_id) counts[p.category_id] = (counts[p.category_id] || 0) + 1;
        if (p.subcategory_id) counts[p.subcategory_id] = (counts[p.subcategory_id] || 0) + 1;
      }

      setRows(catData || []);
      setProductCounts(counts);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rootCategories = useMemo(() => rows.filter((r) => !r.parent_id), [rows]);
  const categoryMap = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, r])), [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (parentFilter === 'root' && r.parent_id) return false;
      if (parentFilter === 'sub' && !r.parent_id) return false;
      if (parentFilter !== 'all' && parentFilter !== 'root' && parentFilter !== 'sub' && r.parent_id !== parentFilter) {
        return false;
      }
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || r.slug.toLowerCase().includes(q);
    });
  }, [rows, search, parentFilter]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setForm({
      id: row.id,
      parent_id: row.parent_id || '',
      name: row.name,
      slug: row.slug,
      description: row.description || '',
      display_order: row.display_order ?? 0,
      is_active: row.is_active,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.name.trim()) errs.name = 'Category name is required.';
    if (!form.slug.trim()) errs.slug = 'Unique slug is required.';
    if (form.id && form.parent_id === form.id) errs.parent_id = 'Category cannot be its own parent.';
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const payload = {
        parent_id: form.parent_id || null,
        name: form.name.trim(),
        slug: slugify(form.slug),
        description: form.description.trim() || null,
        display_order: Number(form.display_order) || 0,
        is_active: Boolean(form.is_active),
      };

      if (form.id) {
        const { error: updErr } = await supabase.from('categories').update(payload).eq('id', form.id);
        if (updErr) throw updErr;
        await recordAdminActivity('category.updated', 'category', form.id, { name: payload.name });
        toast.success('Category updated');
      } else {
        const { data: created, error: insErr } = await supabase
          .from('categories')
          .insert(payload)
          .select('id')
          .single();
        if (insErr) throw insErr;
        await recordAdminActivity('category.created', 'category', created.id, { name: payload.name });
        toast.success('Category created');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error('Unable to save category', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    const hasChildren = rows.some((r) => r.parent_id === archiveTarget.id);
    if (hasChildren) {
      toast.error('Cannot archive', 'Remove or archive child subcategories first.');
      setArchiveTarget(null);
      return;
    }
    if ((productCounts[archiveTarget.id] || 0) > 0) {
      toast.error('Cannot archive', 'This category is referenced by active products.');
      setArchiveTarget(null);
      return;
    }

    setSaving(true);
    try {
      const { error: err } = await supabase
        .from('categories')
        .update({ is_archived: true, is_active: false })
        .eq('id', archiveTarget.id);
      if (err) throw err;
      await recordAdminActivity('category.archived', 'category', archiveTarget.id, {
        name: archiveTarget.name,
      });
      toast.success('Category archived');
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
      key: 'name',
      label: 'Category',
      render: (r) => (
        <div>
          <p className="font-semibold text-textPrimary">{r.name}</p>
          <p className="text-xs text-textMuted">/{r.slug}</p>
        </div>
      ),
    },
    {
      key: 'parent_id',
      label: 'Type / Parent',
      render: (r) =>
        r.parent_id ? (
          <Badge tone="info">Sub of {categoryMap[r.parent_id]?.name || 'Parent'}</Badge>
        ) : (
          <Badge tone="accent">Main Category</Badge>
        ),
    },
    {
      key: 'products',
      label: 'Products',
      render: (r) => <span className="tabular-nums text-textSecondary">{productCounts[r.id] || 0}</span>,
    },
    {
      key: 'display_order',
      label: 'Order',
      render: (r) => <span className="tabular-nums text-textSecondary">{r.display_order}</span>,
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
          <div className="inline-flex items-center gap-1.5">
            <Button variant="ghost" size="sm" onClick={() => openEdit(r)} aria-label={`Edit ${r.name}`}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setArchiveTarget(r)}
              aria-label={`Archive ${r.name}`}
            >
              <Archive className="h-3.5 w-3.5 text-danger" />
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Categories & Subcategories"
        subtitle="Manage the 7 main marketplace categories and their subcategories."
        breadcrumbs={[{ label: 'Catalog' }, { label: 'Categories' }]}
        actions={
          canWrite && (
            <Button onClick={openCreate}>
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> New Category
              </span>
            </Button>
          )
        }
      />

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadData}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search category name or slug..."
        hasActiveFilters={Boolean(search) || parentFilter !== 'all'}
        onResetFilters={() => {
          setSearch('');
          setParentFilter('all');
        }}
        filters={
          <select
            value={parentFilter}
            onChange={(e) => setParentFilter(e.target.value)}
            aria-label="Filter by hierarchy"
            className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
          >
            <option value="all">All Levels</option>
            <option value="root">Main Categories Only</option>
            <option value="sub">Subcategories Only</option>
            {rootCategories.map((c) => (
              <option key={c.id} value={c.id}>
                Children of {c.name}
              </option>
            ))}
          </select>
        }
        emptyTitle="No categories found"
        emptyDescription="Run database_setup.sql to seed the 7 root categories or create one above."
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Category' : 'Create Category / Subcategory'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="category-form" loading={saving}>
              {form.id ? 'Save Changes' : 'Create Category'}
            </Button>
          </>
        }
      >
        <form id="category-form" onSubmit={handleSave} className="space-y-4">
          <Select
            id="cat-parent"
            label="Parent Category (leave empty for Main Category)"
            value={form.parent_id}
            onChange={(e) => setForm({ ...form, parent_id: e.target.value })}
            error={formErrors.parent_id}
          >
            <option value="">None (Main Category)</option>
            {rootCategories
              .filter((c) => c.id !== form.id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </Select>

          <Input
            id="cat-name"
            label="Name"
            required
            value={form.name}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                name: e.target.value,
                slug: prev.id ? prev.slug : slugify(e.target.value),
              }))
            }
            error={formErrors.name}
          />
          <Input
            id="cat-slug"
            label="Unique Slug"
            required
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
            error={formErrors.slug}
          />
          <Textarea
            id="cat-desc"
            label="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <Input
            id="cat-order"
            type="number"
            label="Display Order"
            value={form.display_order}
            onChange={(e) => setForm({ ...form, display_order: e.target.value })}
          />
          <Checkbox
            id="cat-active"
            label="Active"
            checked={form.is_active}
            onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleArchive}
        loading={saving}
        title="Archive Category"
        confirmLabel="Archive"
        message={`Archive "${archiveTarget?.name}"? Categories with active products or subcategories cannot be archived.`}
      />
    </div>
  );
}
