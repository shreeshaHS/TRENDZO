import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { formatDate } from '../lib/formatters';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Checkbox, Textarea } from '../components/ui/FormFields';

export function CustomersPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('customers.write');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [editTarget, setEditTarget] = useState(null);
  const [editActive, setEditActive] = useState(true);
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('profiles')
        .select('id, email, full_name, phone, is_active, admin_notes, created_at, user_roles!user_roles_user_id_fkey!inner(roles!inner(code))')
        .eq('user_roles.roles.code', 'customer')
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
    return rows.filter((c) => {
      if (statusFilter === 'active' && !c.is_active) return false;
      if (statusFilter === 'inactive' && c.is_active) return false;
      if (!q) return true;
      return (
        c.email.toLowerCase().includes(q) ||
        (c.full_name || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter]);

  const pageSize = 10;
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openEdit = (row) => {
    setEditTarget(row);
    setEditActive(row.is_active);
    setEditNotes(row.admin_notes || '');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      const { error: err } = await supabase
        .from('profiles')
        .update({ is_active: editActive, admin_notes: editNotes.trim() || null })
        .eq('id', editTarget.id);
      if (err) throw err;
      await recordAdminActivity('customer.updated', 'profile', editTarget.id, {
        is_active: editActive,
      });
      toast.success('Customer record updated');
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
      key: 'customer',
      label: 'Customer',
      render: (r) => (
        <div>
          <p className="font-semibold text-textPrimary">{r.full_name || 'Unnamed Customer'}</p>
          <p className="text-xs text-textMuted">{r.email}</p>
        </div>
      ),
    },
    {
      key: 'phone',
      label: 'Phone',
      render: (r) => <span className="text-xs text-textSecondary">{r.phone || '—'}</span>,
    },
    {
      key: 'created_at',
      label: 'Joined',
      render: (r) => <span className="text-xs text-textSecondary">{formatDate(r.created_at)}</span>,
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (r) => (
        <Badge tone={r.is_active ? 'success' : 'danger'}>{r.is_active ? 'Active' : 'Suspended'}</Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Manage',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (r) =>
        canWrite ? (
          <Button size="sm" variant="ghost" onClick={() => openEdit(r)}>
            Manage
          </Button>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Customer Directory"
        subtitle="View customer accounts and manage permitted administrative status/notes. Auth secrets are never exposed."
        breadcrumbs={[{ label: 'Sales Operations' }, { label: 'Customers' }]}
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
        searchPlaceholder="Search name, email, or phone..."
        page={page}
        pageSize={pageSize}
        totalCount={filtered.length}
        onPageChange={setPage}
        hasActiveFilters={Boolean(search) || statusFilter !== 'all'}
        onResetFilters={() => {
          setSearch('');
          setStatusFilter('all');
        }}
        filters={
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by account status"
            className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Suspended</option>
          </select>
        }
        emptyTitle="No customers yet"
        emptyDescription="Customer self-registration belongs to Phase 3. Registered customer accounts will appear here."
      />

      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Manage Customer — ${editTarget?.email || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="cust-form" loading={saving}>
              Save Changes
            </Button>
          </>
        }
      >
        <form id="cust-form" onSubmit={handleSave} className="space-y-4">
          <Checkbox
            id="cust-active"
            label="Account Active"
            description="Uncheck to suspend account access."
            checked={editActive}
            onChange={(e) => setEditActive(e.target.checked)}
          />
          <Textarea
            id="cust-notes"
            label="Admin Notes"
            value={editNotes}
            onChange={(e) => setEditNotes(e.target.value)}
          />
        </form>
      </Modal>
    </div>
  );
}
