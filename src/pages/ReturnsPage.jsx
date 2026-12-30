import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, RotateCcw } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { formatDateTime, formatINR } from '../lib/formatters';
import { formatReturnReason, processReturnRequest, RETURN_STATUS_LABELS } from '../lib/returns';
import { initiateRazorpayRefund } from '../lib/razorpay';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { Card } from '../components/ui/Card';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge, statusToTone } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Select, Textarea } from '../components/ui/FormFields';

const STATUS_FILTER_OPTIONS = [
  'all',
  'requested',
  'approved',
  'pickup_scheduled',
  'received',
  'refunded',
  'rejected',
  'cancelled',
];

const NEXT_STATUS_BY_CURRENT = {
  requested: ['approved', 'rejected'],
  approved: ['pickup_scheduled', 'received', 'rejected'],
  pickup_scheduled: ['received', 'rejected'],
  received: ['refunded'],
  refunded: [],
  rejected: [],
  cancelled: [],
};

export function ReturnsPage({ portal = 'admin' }) {
  const { hasPermission } = useAuth();
  const canProcess = hasPermission('orders.write') || hasPermission('support.write');
  const canOrdersWrite = hasPermission('orders.write');
  const canRefund = hasPermission('payments.refund');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [activeRow, setActiveRow] = useState(null);
  const [targetStatus, setTargetStatus] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [orderPayment, setOrderPayment] = useState(null);
  const [refunding, setRefunding] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('return_requests')
        .select(
          '*, orders(id, order_number, status, payment_method, payment_status, grand_total), profiles!return_requests_customer_id_fkey(full_name, email)'
        )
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

  const openManage = async (row) => {
    setActiveRow(row);
    const allowed = (NEXT_STATUS_BY_CURRENT[row.status] || []).filter(
      (s) => canOrdersWrite || !['received', 'refunded'].includes(s)
    );
    setTargetStatus(allowed[0] || '');
    setResolutionNote(row.resolution_note || '');
    setOrderPayment(null);

    if (canRefund && row.order_id && row.orders?.payment_method === 'razorpay') {
      const { data } = await supabase
        .from('payments')
        .select('*')
        .eq('order_id', row.order_id)
        .eq('status', 'paid')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data) setOrderPayment(data);
    }
  };

  const handleProcess = async (e) => {
    e.preventDefault();
    if (!activeRow || !targetStatus) return;
    setSaving(true);
    try {
      await processReturnRequest({
        requestId: activeRow.id,
        newStatus: targetStatus,
        resolutionNote,
      });
      toast.success('Return request updated', `${activeRow.request_number} → ${targetStatus}`);
      setActiveRow(null);
      await loadData();
    } catch (err) {
      toast.error('Failed to update return request', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDirectRazorpayRefund = async () => {
    if (!activeRow || !orderPayment || activeRow.status !== 'received') {
      toast.error('Item must be received first', 'Mark the return as "Received at Warehouse" before issuing a Razorpay refund.');
      return;
    }
    setRefunding(true);
    try {
      const res = await initiateRazorpayRefund({
        paymentId: orderPayment.id,
        amount: Number(activeRow.requested_refund_amount || orderPayment.amount),
        reason: `Return ${activeRow.request_number}: ${formatReturnReason(activeRow.reason_code)}`,
        idempotencyKey: `return-${activeRow.id}`,
      });
      await processReturnRequest({
        requestId: activeRow.id,
        newStatus: 'refunded',
        resolutionNote: resolutionNote || `Razorpay refund initiated (${res.refund?.razorpay_refund_id || 'ok'})`,
        refundId: res.refund?.id || null,
      });
      toast.success('Refund initiated & return marked refunded');
      setActiveRow(null);
      await loadData();
    } catch (err) {
      toast.error('Refund failed', getErrorMessage(err));
    } finally {
      setRefunding(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.request_number.toLowerCase().includes(q) ||
        (r.orders?.order_number || '').toLowerCase().includes(q) ||
        (r.profiles?.email || '').toLowerCase().includes(q) ||
        (r.profiles?.full_name || '').toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter]);

  const counts = useMemo(() => {
    return {
      total: rows.length,
      requested: rows.filter((r) => r.status === 'requested').length,
      inProgress: rows.filter((r) => ['approved', 'pickup_scheduled', 'received'].includes(r.status)).length,
      refunded: rows.filter((r) => r.status === 'refunded').length,
    };
  }, [rows]);

  const allowedTransitions = useMemo(() => {
    if (!activeRow) return [];
    return (NEXT_STATUS_BY_CURRENT[activeRow.status] || []).filter(
      (s) => canOrdersWrite || !['received', 'refunded'].includes(s)
    );
  }, [activeRow, canOrdersWrite]);

  const orderPathPrefix = portal === 'staff' ? '/staff/orders' : '/admin/orders';

  const columns = [
    {
      key: 'request_number',
      label: 'Return Request',
      render: (r) => (
        <div className="text-xs">
          <p className="font-mono font-semibold text-accent">{r.request_number}</p>
          <Link to={`${orderPathPrefix}/${r.order_id}`} className="text-textSecondary hover:underline">
            Order {r.orders?.order_number || r.order_id}
          </Link>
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
      key: 'reason',
      label: 'Reason',
      render: (r) => (
        <div className="max-w-[220px] text-xs">
          <p className="text-textPrimary">{formatReturnReason(r.reason_code)}</p>
          {r.customer_note && <p className="truncate text-textMuted">{r.customer_note}</p>}
        </div>
      ),
    },
    {
      key: 'amount',
      label: 'Refund Amount',
      render: (r) => (
        <div className="text-xs tabular-nums">
          <p className="font-semibold text-textPrimary">{formatINR(r.requested_refund_amount)}</p>
          <p className="text-[11px] uppercase text-textMuted">
            {r.orders?.payment_method || '—'} · {r.orders?.payment_status || '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => (
        <Badge tone={statusToTone(r.status)}>{RETURN_STATUS_LABELS[r.status] || r.status}</Badge>
      ),
    },
    {
      key: 'created_at',
      label: 'Submitted',
      render: (r) => <span className="text-xs text-textMuted">{formatDateTime(r.created_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Action',
      render: (r) => (
        <Button size="sm" variant="secondary" onClick={() => openManage(r)}>
          <span className="inline-flex items-center gap-1">
            <RotateCcw className="h-3.5 w-3.5" /> {canProcess ? 'Manage' : 'View'}
          </span>
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Return Requests"
        subtitle="Review customer return requests, coordinate pickups, restock received items, and process refunds."
        breadcrumbs={[{ label: 'Sales Operations' }, { label: 'Returns' }]}
        actions={
          portal === 'admin' && (
            <Link to="/admin/settings">
              <Button size="sm" variant="secondary">
                Return Policy Settings
              </Button>
            </Link>
          )
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <p className="text-xs text-textMuted">Total Requests</p>
          <p className="mt-1 font-display text-2xl font-bold text-textPrimary">{counts.total}</p>
        </Card>
        <Card>
          <p className="text-xs text-textMuted">Pending Review</p>
          <p className="mt-1 font-display text-2xl font-bold text-warning">{counts.requested}</p>
        </Card>
        <Card>
          <p className="text-xs text-textMuted">Approved / In Transit</p>
          <p className="mt-1 font-display text-2xl font-bold text-info">{counts.inProgress}</p>
        </Card>
        <Card>
          <p className="text-xs text-textMuted">Refunded</p>
          <p className="mt-1 font-display text-2xl font-bold text-success">{counts.refunded}</p>
        </Card>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {STATUS_FILTER_OPTIONS.map((st) => (
          <Button
            key={st}
            size="sm"
            variant={statusFilter === st ? 'primary' : 'secondary'}
            onClick={() => setStatusFilter(st)}
          >
            {st === 'all' ? 'All' : RETURN_STATUS_LABELS[st] || st}
          </Button>
        ))}
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadData}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search RET number, order number, customer..."
        emptyTitle="No return requests found"
        emptyDescription="Customer-submitted return requests for delivered orders will appear here."
      />

      <Modal
        open={Boolean(activeRow)}
        onClose={() => setActiveRow(null)}
        title={activeRow ? `Return ${activeRow.request_number}` : 'Return Request'}
        maxWidth="max-w-2xl"
        footer={
          activeRow && (
            <>
              <Button variant="secondary" onClick={() => setActiveRow(null)}>
                Close
              </Button>
              {canProcess && allowedTransitions.length > 0 && (
                <Button type="submit" form="process-return-form" loading={saving}>
                  Update Return Status
                </Button>
              )}
            </>
          )
        }
      >
        {activeRow && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface2 p-3">
              <div>
                <p className="font-semibold text-textPrimary">
                  Order {activeRow.orders?.order_number} · {formatINR(activeRow.requested_refund_amount)}
                </p>
                <p className="text-textMuted">
                  {activeRow.profiles?.full_name} ({activeRow.profiles?.email})
                </p>
              </div>
              <Badge tone={statusToTone(activeRow.status)}>
                {RETURN_STATUS_LABELS[activeRow.status] || activeRow.status}
              </Badge>
            </div>

            <div className="rounded-lg border border-border bg-surface2/40 p-3">
              <p className="font-semibold text-textPrimary">
                Reason: {formatReturnReason(activeRow.reason_code)}
              </p>
              {activeRow.customer_note && (
                <p className="mt-1 text-textSecondary">Customer note: {activeRow.customer_note}</p>
              )}
            </div>

            {Array.isArray(activeRow.items_snapshot) && activeRow.items_snapshot.length > 0 && (
              <div>
                <p className="mb-1.5 font-semibold text-textPrimary">Items in Order</p>
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {activeRow.items_snapshot.map((it, idx) => (
                    <li key={idx} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <p className="font-medium text-textPrimary">{it.title}</p>
                        <p className="font-mono text-[11px] text-textMuted">
                          {it.sku} · Qty {it.quantity}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums text-textPrimary">
                        {formatINR(it.line_total)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {canProcess && allowedTransitions.length > 0 && (
              <form id="process-return-form" onSubmit={handleProcess} className="space-y-3 border-t border-border pt-3">
                <Select
                  id="proc-status"
                  label="Next Return Status"
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value)}
                >
                  {allowedTransitions.map((st) => (
                    <option key={st} value={st}>
                      {RETURN_STATUS_LABELS[st] || st}
                    </option>
                  ))}
                </Select>
                <Textarea
                  id="proc-note"
                  label="Resolution / Inspection Note"
                  rows={2}
                  placeholder="Required if rejecting; optional pickup or inspection note otherwise..."
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                />
              </form>
            )}

            {canRefund &&
              orderPayment &&
              ['approved', 'received'].includes(activeRow.status) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/30 bg-accentSoft/30 p-3">
                  <div>
                    <p className="font-semibold text-textPrimary">
                      Paid via Razorpay ({orderPayment.razorpay_payment_id})
                    </p>
                    <p className="text-[11px] text-textSecondary">
                      Trigger automatic Razorpay refund and close this return as refunded.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" loading={refunding} onClick={handleDirectRazorpayRefund}>
                      Issue Razorpay Refund ({formatINR(activeRow.requested_refund_amount)})
                    </Button>
                    <Link to={`/admin/payments/${orderPayment.id}`}>
                      <Button size="sm" variant="secondary">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              )}
          </div>
        )}
      </Modal>
    </div>
  );
}
