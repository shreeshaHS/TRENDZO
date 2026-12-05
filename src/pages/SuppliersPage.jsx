import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Archive } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { validatePincode } from '../lib/validators';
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

const EMPTY_SUPPLIER = {
  id: null,
  business_name: '',
  contact_person: '',
  email: '',
  phone: '',
  address_line1: '',
  city: '',
  state: '',
  pincode: '',
  gstin: '',
  pan: '',
  is_active: true,
  notes: '',
};

export function SuppliersPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('suppliers.write');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_SUPPLIER);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('suppliers')
        .select('*')
        .eq('is_archived', false)
        .order('business_name');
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
      (s) =>
        s.business_name.toLowerCase().includes(q) ||
        (s.contact_person || '').toLowerCase().includes(q) ||
        (s.gstin || '').toLowerCase().includes(q)
    );
  }, [rows, search]);

  const pageSize = 10;
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setForm(EMPTY_SUPPLIER);
    setFormErrors({});
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setForm({
      id: row.id,
      business_name: row.business_name,
      contact_person: row.contact_person || '',
      email: row.email || '',
      phone: row.phone || '',
      address_line1: row.address_line1 || '',
      city: row.city || '',
      state: row.state || '',
      pincode: row.pincode || '',
      gstin: row.gstin || '',
      pan: row.pan || '',
      is_active: row.is_active,
      notes: row.notes || '',
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.business_name.trim()) errs.business_name = 'Business name is required.';
    if (form.pincode && !validatePincode(form.pincode)) {
      errs.pincode = 'Pincode must be a 6-digit Indian postal code.';
    }
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const payload = {
        business_name: form.business_name.trim(),
        contact_person: form.contact_person.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address_line1: form.address_line1.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        pincode: form.pincode.trim() || null,
        gstin: form.gstin.trim().toUpperCase() || null,
        pan: form.pan.trim().toUpperCase() || null,
        is_active: Boolean(form.is_active),
        notes: form.notes.trim() || null,
      };

      if (form.id) {
        const { error: err } = await supabase.from('suppliers').update(payload).eq('id', form.id);
        if (err) throw err;
        await recordAdminActivity('supplier.updated', 'supplier', form.id, {
          business_name: payload.business_name,
        });
        toast.success('Supplier updated');
      } else {
        const { data: created, error: err } = await supabase
          .from('suppliers')
          .insert(payload)
          .select('id')
          .single();
        if (err) throw err;
        await recordAdminActivity('supplier.created', 'supplier', created.id, {
          business_name: payload.business_name,
        });
        toast.success('Supplier added');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error('Failed to save supplier', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    setSaving(true);
    try {
      const { error: err } = await supabase
        .from('suppliers')
        .update({ is_archived: true, is_active: false })
        .eq('id', archiveTarget.id);
      if (err) throw err;
      await recordAdminActivity('supplier.archived', 'supplier', archiveTarget.id, {
        business_name: archiveTarget.business_name,
      });
      toast.success('Supplier archived');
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
      key: 'business_name',
      label: 'Supplier / Dealer',
      render: (r) => (
        <div>
          <p className="font-semibold text-textPrimary">{r.business_name}</p>
          <p className="text-xs text-textMuted">{r.contact_person || 'No contact person'}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      label: 'Contact',
      render: (r) => (
        <div className="text-xs text-textSecondary">
          <p>{r.phone || '—'}</p>
          <p className="text-textMuted">{r.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'location',
      label: 'Location',
      render: (r) => (
        <span className="text-xs text-textSecondary">
          {[r.city, r.state, r.pincode].filter(Boolean).join(', ') || '—'}
        </span>
      ),
    },
    {
      key: 'gstin',
      label: 'GSTIN',
      render: (r) => <span className="font-mono text-xs text-textSecondary">{r.gstin || '—'}</span>,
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
            <Button variant="ghost" size="sm" onClick={() => openEdit(r)} aria-label={`Edit ${r.business_name}`}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setArchiveTarget(r)} aria-label={`Archive ${r.business_name}`}>
              <Archive className="h-3.5 w-3.5 text-danger" />
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Suppliers & Dealers"
        subtitle="Procurement suppliers kept distinct from marketplace sellers and product brands. Purchase orders are out of Phase 1 scope."
        breadcrumbs={[{ label: 'Inventory' }, { label: 'Suppliers & Dealers' }]}
        actions={
          canWrite && (
            <Button onClick={openCreate}>
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> Add Supplier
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
        searchPlaceholder="Search business name, contact, or GSTIN..."
        page={page}
        pageSize={pageSize}
        totalCount={filtered.length}
        onPageChange={setPage}
        hasActiveFilters={Boolean(search)}
        onResetFilters={() => setSearch('')}
        emptyTitle="No suppliers recorded"
        emptyDescription="Add procurement dealers or suppliers to link them with products."
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Supplier / Dealer' : 'Add Supplier / Dealer'}
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="supplier-form" loading={saving}>
              {form.id ? 'Save Supplier' : 'Create Supplier'}
            </Button>
          </>
        }
      >
        <form id="supplier-form" onSubmit={handleSave} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Input
              id="sup-name"
              label="Business Name"
              required
              value={form.business_name}
              onChange={(e) => setForm({ ...form, business_name: e.target.value })}
              error={formErrors.business_name}
            />
          </div>
          <Input
            id="sup-contact"
            label="Contact Person"
            value={form.contact_person}
            onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
          />
          <Input
            id="sup-phone"
            label="Phone"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          <Input
            id="sup-email"
            type="email"
            label="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <Input
            id="sup-gstin"
            label="GSTIN"
            value={form.gstin}
            onChange={(e) => setForm({ ...form, gstin: e.target.value })}
          />
          <div className="sm:col-span-2">
            <Input
              id="sup-addr"
              label="Business Address"
              value={form.address_line1}
              onChange={(e) => setForm({ ...form, address_line1: e.target.value })}
            />
          </div>
          <Input
            id="sup-city"
            label="City"
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
          />
          <Input
            id="sup-state"
            label="State"
            value={form.state}
            onChange={(e) => setForm({ ...form, state: e.target.value })}
          />
          <Input
            id="sup-pin"
            label="Pincode"
            value={form.pincode}
            onChange={(e) => setForm({ ...form, pincode: e.target.value })}
            error={formErrors.pincode}
          />
          <Input
            id="sup-pan"
            label="PAN"
            value={form.pan}
            onChange={(e) => setForm({ ...form, pan: e.target.value })}
          />
          <div className="sm:col-span-2">
            <Textarea
              id="sup-notes"
              label="Notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <Checkbox
              id="sup-active"
              label="Active"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleArchive}
        loading={saving}
        title="Archive Supplier"
        confirmLabel="Archive"
        message={`Archive "${archiveTarget?.business_name}"?`}
      />
    </div>
  );
}
