import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Eye, FileDown } from 'lucide-react';
import { supabase, getErrorMessage } from '../../lib/supabase';
import { downloadInvoicePdf, fetchOrderInvoice } from '../../lib/invoices';
import { ORDER_TRANSITIONS } from '../../lib/rbac';
import { recordAdminActivity } from '../../lib/audit';
import { formatDateTime, formatINR } from '../../lib/formatters';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../layouts/PageHeader';
import { DataTable } from '../../components/ui/DataTable';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Select, Textarea } from '../../components/ui/FormFields';
import { ErrorBanner, LoadingSkeleton } from '../../components/ui/StateViews';
import { OrderShipmentsCard } from '../../components/delivery/OrderShipmentsCard';

export function StaffOrdersPage() {
  const { id } = useParams();
  if (id) return <StaffOrderDetailView orderId={id} />;
  return <StaffOrdersListView />;
}

function StaffOrdersListView() {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [assignedOnly, setAssignedOnly] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('orders')
        .select('id, order_number, status, payment_status, grand_total, placed_at, assigned_staff_id, profiles!orders_customer_id_fkey(full_name, email)')
        .order('placed_at', { ascending: false });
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
    return rows.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (assignedOnly && o.assigned_staff_id !== user?.id) return false;
      if (!q) return true;
      return (
        o.order_number.toLowerCase().includes(q) ||
        (o.profiles?.full_name || '').toLowerCase().includes(q) ||
        (o.profiles?.email || '').toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter, assignedOnly, user?.id]);

  const columns = [
    {
      key: 'order_number',
      label: 'Order',
      render: (r) => (
        <div>
          <Link to={`/staff/orders/${r.id}`} className="font-semibold text-textPrimary hover:text-accent">
            {r.order_number}
          </Link>
          <p className="text-xs text-textMuted">{formatDateTime(r.placed_at)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-textPrimary">{r.profiles?.full_name || 'Customer'}</p>
          <p className="text-textMuted">{r.profiles?.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'grand_total',
      label: 'Total',
      render: (r) => <span className="font-semibold tabular-nums">{formatINR(r.grand_total)}</span>,
    },
    {
      key: 'status',
      label: 'Order & Payment',
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={statusToTone(r.status)}>{r.status}</Badge>
          <Badge tone={statusToTone(r.payment_status)}>{r.payment_status}</Badge>
        </div>
      ),
    },
    {
      key: 'assignment',
      label: 'Assignment',
      render: (r) =>
        r.assigned_staff_id === user?.id ? (
          <Badge tone="accent">Assigned to me</Badge>
        ) : r.assigned_staff_id ? (
          <Badge tone="neutral">Assigned</Badge>
        ) : (
          <span className="text-xs text-textMuted">Unassigned</span>
        ),
    },
    {
      key: 'actions',
      label: 'Open',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (r) => (
        <Link to={`/staff/orders/${r.id}`}>
          <Button variant="ghost" size="sm" aria-label={`Open ${r.order_number}`}>
            <Eye className="h-4 w-4" />
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Staff Order Operations"
        subtitle="Process and transition authorized orders with database-enforced status validation."
      />

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadData}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search order number or customer..."
        hasActiveFilters={Boolean(search) || statusFilter !== 'all' || assignedOnly}
        onResetFilters={() => {
          setSearch('');
          setStatusFilter('all');
          setAssignedOnly(false);
        }}
        filters={
          <>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
            >
              <option value="all">All Statuses</option>
              {Object.keys(ORDER_TRANSITIONS).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 text-xs text-textSecondary cursor-pointer">
              <input
                type="checkbox"
                checked={assignedOnly}
                onChange={(e) => setAssignedOnly(e.target.checked)}
                className="accent-accent"
              />
              Assigned to me
            </label>
          </>
        }
        emptyTitle="No matching orders"
      />
    </div>
  );
}

function StaffOrderDetailView({ orderId }) {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('orders.write');
  const canCancel = hasPermission('orders.cancel');
  const canAssign = hasPermission('orders.assign');
  const canReadInvoices = hasPermission('invoices.read');
  const toast = useToast();

  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [history, setHistory] = useState([]);
  const [invoice, setInvoice] = useState(null);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [nextStatus, setNextStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [assignee, setAssignee] = useState('');
  const [opsNote, setOpsNote] = useState('');
  const [saving, setSaving] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [ordRes, itemsRes, histRes, staffRes, invRow] = await Promise.all([
        supabase
          .from('orders')
          .select('*, profiles!orders_customer_id_fkey(full_name, email, phone)')
          .eq('id', orderId)
          .single(),
        supabase.from('order_items').select('*').eq('order_id', orderId).order('created_at'),
        supabase
          .from('order_status_history')
          .select('*, profiles(email)')
          .eq('order_id', orderId)
          .order('created_at', { ascending: false }),
        canAssign ? supabase.rpc('list_active_staff_members') : Promise.resolve({ data: [] }),
        canReadInvoices ? fetchOrderInvoice(orderId).catch(() => null) : Promise.resolve(null),
      ]);
      if (ordRes.error) throw ordRes.error;
      setOrder(ordRes.data);
      setItems(itemsRes.data || []);
      setHistory(histRes.data || []);
      setStaffList(staffRes.data || []);
      setInvoice(invRow);
      setNextStatus(ordRes.data.status);
      setAssignee(ordRes.data.assigned_staff_id || '');
      setOpsNote(ordRes.data.admin_notes || '');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [orderId, canAssign, canReadInvoices]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const allowedNextStatuses = useMemo(() => {
    if (!order) return [];
    const transitions = ORDER_TRANSITIONS[order.status] || [];
    return transitions.filter((s) => (s === 'cancelled' ? canCancel || canWrite : canWrite));
  }, [order, canWrite, canCancel]);

  const handleTransition = async (e) => {
    e.preventDefault();
    if (!order || nextStatus === order.status) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.rpc('update_order_status_safe', {
        p_order_id: order.id,
        p_new_status: nextStatus,
        p_note: statusNote.trim() || null,
      });
      if (err) throw err;
      toast.success('Order status updated');
      setStatusNote('');
      loadOrder();
    } catch (err) {
      toast.error('Transition failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAssign = async () => {
    if (!order || !canAssign) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.rpc('assign_order_to_staff', {
        p_order_id: order.id,
        p_staff_user_id: assignee || null,
      });
      if (err) throw err;
      toast.success('Order assignment updated');
      loadOrder();
    } catch (err) {
      toast.error('Assignment failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNote = async () => {
    if (!order || !canWrite) return;
    setSaving(true);
    try {
      const { error: err } = await supabase
        .from('orders')
        .update({ admin_notes: opsNote.trim() || null })
        .eq('id', order.id);
      if (err) throw err;
      await recordAdminActivity('order.ops_note_updated', 'order', order.id);
      toast.success('Operational notes saved');
      loadOrder();
    } catch (err) {
      toast.error('Failed to save note', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;
  if (error || !order) return <ErrorBanner message={error || 'Order not found.'} onRetry={loadOrder} />;

  const addr = order.shipping_address_snapshot || {};

  return (
    <div>
      <PageHeader
        title={`Order ${order.order_number}`}
        subtitle={`Placed on ${formatDateTime(order.placed_at)}`}
        actions={
          <Link to="/staff/orders">
            <Button size="sm" variant="secondary">
              <span className="inline-flex items-center gap-1.5">
                <ArrowLeft className="h-4 w-4" /> Back to Orders
              </span>
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Order Items">
            <ul className="divide-y divide-border text-sm">
              {items.map((it) => (
                <li key={it.id} className="flex justify-between gap-4 py-3">
                  <div>
                    <p className="font-semibold text-textPrimary">{it.product_title_snapshot}</p>
                    <p className="text-xs text-textMuted font-mono">
                      {it.sku_snapshot} · {it.variant_description_snapshot || 'Standard'} · Qty {it.quantity}
                    </p>
                  </div>
                  <span className="font-semibold tabular-nums">{formatINR(it.line_total)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between border-t border-border pt-3 text-base font-bold tabular-nums">
              <span>Grand Total</span>
              <span>{formatINR(order.grand_total)}</span>
            </div>
          </Card>

          <OrderShipmentsCard order={order} onShipmentChanged={loadOrder} />

          <Card title="Status History">
            {history.length === 0 ? (
              <p className="text-xs text-textMuted">No transitions recorded yet.</p>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {history.map((h) => (
                  <li key={h.id} className="flex justify-between rounded-lg border border-border bg-surface2 p-3">
                    <div>
                      <Badge tone={statusToTone(h.to_status)}>{h.to_status}</Badge>
                      {h.note && <p className="mt-1 text-textSecondary">{h.note}</p>}
                    </div>
                    <div className="text-right text-textMuted">
                      <p>{h.profiles?.email || 'System'}</p>
                      <p>{formatDateTime(h.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Order Workflow">
            <div className="mb-4 flex flex-wrap gap-2">
              <Badge tone={statusToTone(order.status)}>Order: {order.status}</Badge>
              <Badge tone={statusToTone(order.payment_status)}>Payment: {order.payment_status}</Badge>
              {order.payment_method && (
                <Badge tone="neutral">{String(order.payment_method).toUpperCase()}</Badge>
              )}
            </div>
            {canReadInvoices && invoice && (
              <Button
                size="sm"
                variant="secondary"
                className="mb-4 w-full"
                onClick={() => downloadInvoicePdf(invoice, order.order_number)}
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileDown className="h-3.5 w-3.5" /> Tax Invoice ({invoice.invoice_number})
                </span>
              </Button>
            )}

            {allowedNextStatuses.length > 0 ? (
              <form onSubmit={handleTransition} className="space-y-3">
                <Select
                  id="staff-ord-status"
                  label="Valid Next Status"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value)}
                >
                  <option value={order.status}>{order.status} (current)</option>
                  {allowedNextStatuses.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
                <Textarea
                  id="staff-ord-note"
                  label="Transition Reason"
                  rows={2}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                />
                <Button type="submit" loading={saving} disabled={nextStatus === order.status} className="w-full">
                  Update Status
                </Button>
              </form>
            ) : (
              <p className="text-xs text-textMuted">
                No further status transitions permitted for your role or current order state.
              </p>
            )}
          </Card>

          {canAssign && (
            <Card title="Assign Order">
              <div className="space-y-3">
                <Select
                  id="ord-assignee"
                  label="Staff Member"
                  value={assignee}
                  onChange={(e) => setAssignee(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {staffList.map((s) => (
                    <option key={s.user_id} value={s.user_id}>
                      {s.full_name || s.email} ({s.role_name})
                    </option>
                  ))}
                </Select>
                <Button size="sm" variant="secondary" onClick={handleAssign} loading={saving}>
                  Save Assignment
                </Button>
              </div>
            </Card>
          )}

          <Card title="Delivery Address & Notes">
            <div className="mb-3 text-xs text-textSecondary">
              <p className="font-semibold text-textPrimary">{addr.recipient_name || order.profiles?.full_name}</p>
              <p>{addr.address_line1}</p>
              <p>{[addr.city, addr.state, addr.pincode].filter(Boolean).join(', ')}</p>
            </div>
            <Textarea
              id="staff-ops-notes"
              label="Operational Notes"
              value={opsNote}
              disabled={!canWrite}
              onChange={(e) => setOpsNote(e.target.value)}
            />
            {canWrite && (
              <Button size="sm" variant="secondary" onClick={handleSaveNote} loading={saving} className="mt-2">
                Save Notes
              </Button>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
