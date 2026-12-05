import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Upload } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { validateSafeUrl } from '../lib/validators';
import { deleteStorageObject, uploadPublicAsset } from '../lib/storage';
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

const EMPTY_BANNER = {
  id: null,
  title: '',
  subtitle: '',
  placement: 'homepage_hero',
  desktop_image_path: null,
  desktop_image_url: '',
  cta_label: '',
  cta_url: '',
  display_order: 0,
  starts_at: '',
  ends_at: '',
  is_active: false,
};

export function BannersPage() {
  const { user, hasPermission } = useAuth();
  const canWrite = hasPermission('content.write');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_BANNER);
  const [bannerFile, setBannerFile] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('banners')
        .select('*')
        .order('display_order', { ascending: true });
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

  const openCreate = () => {
    setForm(EMPTY_BANNER);
    setBannerFile(null);
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setForm({
      id: row.id,
      title: row.title,
      subtitle: row.subtitle || '',
      placement: row.placement,
      desktop_image_path: row.desktop_image_path,
      desktop_image_url: row.desktop_image_url || '',
      cta_label: row.cta_label || '',
      cta_url: row.cta_url || '',
      display_order: row.display_order ?? 0,
      starts_at: row.starts_at ? row.starts_at.slice(0, 16) : '',
      ends_at: row.ends_at ? row.ends_at.slice(0, 16) : '',
      is_active: row.is_active,
    });
    setBannerFile(null);
    setFormErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.title.trim()) errs.title = 'Banner title is required.';
    if (!validateSafeUrl(form.cta_url)) {
      errs.cta_url = 'Destination must be a safe relative path (/deals) or http(s) URL.';
    }
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      let imageFields = {
        desktop_image_bucket: 'trenzo-banners',
        desktop_image_path: form.desktop_image_path,
        desktop_image_url: form.desktop_image_url || null,
      };
      if (bannerFile) {
        const uploaded = await uploadPublicAsset({
          bucket: 'trenzo-banners',
          folder: 'desktop',
          file: bannerFile,
        });
        if (form.desktop_image_path) {
          await deleteStorageObject('trenzo-banners', form.desktop_image_path);
        }
        imageFields = {
          desktop_image_bucket: uploaded.bucket,
          desktop_image_path: uploaded.path,
          desktop_image_url: uploaded.publicUrl,
        };
      }

      const payload = {
        title: form.title.trim(),
        subtitle: form.subtitle.trim() || null,
        placement: form.placement,
        ...imageFields,
        cta_label: form.cta_label.trim() || null,
        cta_url: form.cta_url.trim() || null,
        display_order: Number(form.display_order) || 0,
        starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
        is_active: Boolean(form.is_active),
      };

      if (form.id) {
        const { error: err } = await supabase.from('banners').update(payload).eq('id', form.id);
        if (err) throw err;
        await recordAdminActivity('banner.updated', 'banner', form.id, { title: payload.title });
        toast.success('Banner updated');
      } else {
        const { data: created, error: err } = await supabase
          .from('banners')
          .insert({ ...payload, created_by: user?.id || null })
          .select('id')
          .single();
        if (err) throw err;
        await recordAdminActivity('banner.created', 'banner', created.id, { title: payload.title });
        toast.success('Banner created');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error('Failed to save banner', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.from('banners').delete().eq('id', deleteTarget.id);
      if (err) throw err;
      if (deleteTarget.desktop_image_path) {
        await deleteStorageObject('trenzo-banners', deleteTarget.desktop_image_path);
      }
      await recordAdminActivity('banner.deleted', 'banner', deleteTarget.id, {
        title: deleteTarget.title,
      });
      toast.success('Banner deleted');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error('Delete failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'title',
      label: 'Banner',
      render: (r) => (
        <div className="flex items-center gap-3">
          {r.desktop_image_url ? (
            <img
              src={r.desktop_image_url}
              alt={r.title}
              className="h-10 w-16 rounded-lg border border-border object-cover"
            />
          ) : (
            <div className="flex h-10 w-16 items-center justify-center rounded-lg border border-border bg-surface2 text-[10px] text-textMuted">
              NO IMG
            </div>
          )}
          <div>
            <p className="font-semibold text-textPrimary">{r.title}</p>
            <p className="text-xs text-textMuted">{r.cta_url || 'No destination URL'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'placement',
      label: 'Placement',
      render: (r) => <Badge tone="info">{r.placement.replace(/_/g, ' ')}</Badge>,
    },
    {
      key: 'display_order',
      label: 'Order',
      render: (r) => <span className="tabular-nums">{r.display_order}</span>,
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (r) => (
        <Badge tone={r.is_active ? 'success' : 'neutral'}>{r.is_active ? 'Active' : 'Draft'}</Badge>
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
            <Button variant="ghost" size="sm" onClick={() => openEdit(r)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(r)}>
              <Trash2 className="h-3.5 w-3.5 text-danger" />
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Banners & Homepage Content"
        subtitle="Manage admin-controlled promotional banners for future Phase 3 storefront rendering."
        breadcrumbs={[{ label: 'Marketing & Content' }, { label: 'Banners' }]}
        actions={
          canWrite && (
            <Button onClick={openCreate}>
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> Add Banner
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
        emptyTitle="No banners yet"
        emptyDescription="Add homepage hero or promotional banners stored in Supabase Storage."
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Banner' : 'Create Banner'}
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="banner-form" loading={saving}>
              Save Banner
            </Button>
          </>
        }
      >
        <form id="banner-form" onSubmit={handleSave} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="bn-title"
            label="Title"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            error={formErrors.title}
          />
          <Select
            id="bn-place"
            label="Placement"
            value={form.placement}
            onChange={(e) => setForm({ ...form, placement: e.target.value })}
          >
            <option value="homepage_hero">Homepage Hero</option>
            <option value="homepage_promo">Homepage Promo</option>
            <option value="category_top">Category Top</option>
            <option value="announcement">Announcement Strip</option>
          </Select>
          <div className="sm:col-span-2">
            <Textarea
              id="bn-sub"
              label="Subtitle"
              rows={2}
              value={form.subtitle}
              onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
            />
          </div>
          <Input
            id="bn-cta-lbl"
            label="CTA Label"
            placeholder="Shop Electronics"
            value={form.cta_label}
            onChange={(e) => setForm({ ...form, cta_label: e.target.value })}
          />
          <Input
            id="bn-cta-url"
            label="Destination Path / URL"
            placeholder="/category/electronics"
            value={form.cta_url}
            onChange={(e) => setForm({ ...form, cta_url: e.target.value })}
            error={formErrors.cta_url}
          />
          <Input
            id="bn-order"
            type="number"
            label="Display Order"
            value={form.display_order}
            onChange={(e) => setForm({ ...form, display_order: e.target.value })}
          />
          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-textSecondary">
              Banner Image (trenzo-banners)
            </label>
            <label className="mt-1.5 flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface2 px-3 text-xs text-textPrimary hover:bg-surface3">
              <Upload className="h-4 w-4 text-accent" />
              <span className="truncate">{bannerFile ? bannerFile.name : 'Choose image'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="sr-only"
                onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>
          <Input
            id="bn-start"
            type="datetime-local"
            label="Starts At"
            value={form.starts_at}
            onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
          />
          <Input
            id="bn-end"
            type="datetime-local"
            label="Ends At"
            value={form.ends_at}
            onChange={(e) => setForm({ ...form, ends_at: e.target.value })}
          />
          <div className="sm:col-span-2">
            <Checkbox
              id="bn-active"
              label="Active"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete Banner"
        confirmLabel="Delete Banner"
        message={`Permanently delete banner "${deleteTarget?.title}" and its stored image?`}
      />
    </div>
  );
}
