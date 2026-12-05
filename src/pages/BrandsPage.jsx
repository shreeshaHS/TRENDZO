import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Archive, Upload } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { slugify } from '../lib/formatters';
import { uploadPublicAsset, deleteStorageObject } from '../lib/storage';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Checkbox, Input, Textarea } from '../components/ui/FormFields';

const EMPTY_BRAND = {
  id: null,
  name: '',
  slug: '',
  description: '',
  logo_bucket: null,
  logo_path: null,
  logo_url: '',
  is_active: true,
};

export function BrandsPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('catalog.write');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [productCounts, setProductCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_BRAND);
  const [logoFile, setLogoFile] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [{ data: brandRows, error: bErr }, { data: prodRows, error: pErr }] = await Promise.all([
        supabase.from('brands').select('*').eq('is_archived', false).order('name'),
        supabase.from('products').select('brand_id').eq('is_archived', false),
      ]);
      if (bErr) throw bErr;
      if (pErr) throw pErr;

      const counts = {};
      for (const p of prodRows || []) {
        if (p.brand_id) counts[p.brand_id] = (counts[p.brand_id] || 0) + 1;
      }
      setRows(brandRows || []);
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((b) => b.name.toLowerCase().includes(q) || b.slug.toLowerCase().includes(q));
  }, [rows, search]);

  const pageSize = 10;
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setForm(EMPTY_BRAND);
    setLogoFile(null);
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setForm({
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description || '',
      logo_bucket: row.logo_bucket,
      logo_path: row.logo_path,
      logo_url: row.logo_url || '',
      is_active: row.is_active,
    });
    setLogoFile(null);
    setFormErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.name.trim()) errs.name = 'Brand name is required.';
    if (!form.slug.trim()) errs.slug = 'Unique slug is required.';
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      let logoData = {
        logo_bucket: form.logo_bucket,
        logo_path: form.logo_path,
        logo_url: form.logo_url || null,
      };

      if (logoFile) {
        const brandSlug = slugify(form.slug || form.name) || 'brand';
        const uploaded = await uploadPublicAsset({
          bucket: 'trenzo-brands',
          folder: `brands/${brandSlug}`,
          file: logoFile,
        });
        if (form.logo_bucket && form.logo_path) {
          await deleteStorageObject(form.logo_bucket, form.logo_path);
        }
        logoData = {
          logo_bucket: uploaded.bucket,
          logo_path: uploaded.path,
          logo_url: uploaded.publicUrl,
        };
      }

      const payload = {
        name: form.name.trim(),
        slug: slugify(form.slug),
        description: form.description.trim() || null,
        ...logoData,
        is_active: Boolean(form.is_active),
      };

      if (form.id) {
        const { error: err } = await supabase.from('brands').update(payload).eq('id', form.id);
        if (err) throw err;
        await recordAdminActivity('brand.updated', 'brand', form.id, { name: payload.name });
        toast.success('Brand updated');
      } else {
        const { data: created, error: err } = await supabase
          .from('brands')
          .insert(payload)
          .select('id')
          .single();
        if (err) throw err;
        await recordAdminActivity('brand.created', 'brand', created.id, { name: payload.name });
        toast.success('Brand created');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error('Failed to save brand', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    setSaving(true);
    try {
      const { error: err } = await supabase
        .from('brands')
        .update({ is_archived: true, is_active: false })
        .eq('id', archiveTarget.id);
      if (err) throw err;
      await recordAdminActivity('brand.archived', 'brand', archiveTarget.id, {
        name: archiveTarget.name,
      });
      toast.success('Brand archived');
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
      label: 'Brand',
      render: (r) => (
        <div className="flex items-center gap-3">
          {r.logo_url ? (
            <img
              src={r.logo_url}
              alt={r.name}
              className="h-9 w-9 rounded-lg border border-border bg-white object-contain p-1"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface2 text-xs font-bold text-textMuted">
              {r.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <p className="font-semibold text-textPrimary">{r.name}</p>
            <p className="text-xs text-textMuted">/{r.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'products',
      label: 'Linked Products',
      render: (r) => <span className="tabular-nums text-textSecondary">{productCounts[r.id] || 0}</span>,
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
            <Button variant="ghost" size="sm" onClick={() => setArchiveTarget(r)} aria-label={`Archive ${r.name}`}>
              <Archive className="h-3.5 w-3.5 text-danger" />
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Brand Management"
        subtitle="Manage product brands/manufacturers separately from sellers and suppliers."
        breadcrumbs={[{ label: 'Catalog' }, { label: 'Brands' }]}
        actions={
          canWrite && (
            <Button onClick={openCreate}>
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> Add Brand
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
        searchPlaceholder="Search brand name or slug..."
        page={page}
        pageSize={pageSize}
        totalCount={filtered.length}
        onPageChange={setPage}
        hasActiveFilters={Boolean(search)}
        onResetFilters={() => setSearch('')}
        emptyTitle="No brands yet"
        emptyDescription="Add product brands to associate them with catalog listings."
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Brand' : 'Add Brand'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="brand-form" loading={saving}>
              {form.id ? 'Save Brand' : 'Create Brand'}
            </Button>
          </>
        }
      >
        <form id="brand-form" onSubmit={handleSave} className="space-y-4">
          <Input
            id="brand-name"
            label="Brand Name"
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
            id="brand-slug"
            label="Unique Slug"
            required
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
            error={formErrors.slug}
          />
          <Textarea
            id="brand-desc"
            label="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-textSecondary">
              Brand Logo (PNG/JPG/WebP/SVG, max 2 MB)
            </label>
            <div className="mt-1.5 flex items-center gap-3">
              {form.logo_url && (
                <img
                  src={form.logo_url}
                  alt="Current brand logo"
                  className="h-10 w-10 rounded-lg border border-border bg-white object-contain p-1"
                />
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface2 px-3 py-2 text-xs font-medium text-textPrimary hover:bg-surface3">
                <Upload className="h-4 w-4 text-accent" />
                <span>{logoFile ? logoFile.name : 'Choose logo file'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="sr-only"
                  onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>
          <Checkbox
            id="brand-active"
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
        title="Archive Brand"
        confirmLabel="Archive Brand"
        message={`Archive "${archiveTarget?.name}"? Existing products referencing this brand will retain their historical link.`}
      />
    </div>
  );
}
