import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { buildDailyCashflowSeries, buildPaymentMethodBreakdown } from '../lib/analytics';
import { reconcilePaymentOrder } from '../lib/razorpay';
import { formatDateTime, formatINR } from '../lib/formatters';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { Card } from '../components/ui/Card';
import { DonutBreakdownChart, GroupedBarChart } from '../components/ui/Charts';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge, statusToTone } from '../components/ui/Badge';

const PAYMENT_STATUS_FILTERS = [
  'all',
  'paid',
  'authorized',
  'pending',
  'failed',
  'cancelled',
  'partially_refunded',
  'refunded',
];

export function PaymentsPage() {
  const toast = useToast();
  const [tab, setTab] = useState('transactions'); // transactions | webhooks
  const [payments, setPayments] = useState([]);
  const [webhooks, setWebhooks] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [providerFilter, setProviderFilter] = useState('all');
  const [reconcilingId, setReconcilingId] = useState('');
  const [chartDays, setChartDays] = useState(14);
  const [page, setPage] = useState(1);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [payRes, refRes, whRes] = await Promise.all([
        supabase
          .from('payments')
          .select(
            '*, orders(id, order_number, status, invoices(id, invoice_number)), profiles(full_name, email)'
          )
          .order('created_at', { ascending: false }),
        supabase.from('refunds').select('*').order('created_at', { ascending: false }),
        supabase
          .from('webhook_events')
          .select('*')
          .order('received_at', { ascending: false })
          .limit(100),
      ]);
      if (payRes.error) throw payRes.error;
      if (refRes.error) throw refRes.error;
      if (whRes.error) throw whRes.error;
      setPayments(payRes.data || []);
      setRefunds(refRes.data || []);
      setWebhooks(whRes.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const metrics = useMemo(() => {
    const successfulTotal = payments
      .filter((p) => ['paid', 'partially_refunded', 'refunded'].includes(p.status))
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const pendingCount = payments.filter((p) =>
      ['pending', 'authorized'].includes(p.status)
    ).length;
    const failedCount = payments.filter((p) => ['failed', 'cancelled'].includes(p.status)).length;
    const refundTotal = refunds
      .filter((r) => r.status === 'processed')
      .reduce((s, r) => s + Number(r.amount || 0), 0);
    const partialRefundCount = payments.filter((p) => p.status === 'partially_refunded').length;

    const methodBreakdown = payments.reduce((acc, p) => {
      const key = (p.payment_method || p.provider || 'unknown').toLowerCase();
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    return {
      successfulTotal,
      pendingCount,
      failedCount,
      refundTotal,
      partialRefundCount,
      methodBreakdown,
      cashflowSeries: buildDailyCashflowSeries(payments, refunds, chartDays),
      methodSlices: buildPaymentMethodBreakdown(payments).map((m) => ({
        key: m.key,
        label: m.label,
        value: m.count,
      })),
    };
  }, [payments, refunds, chartDays]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (providerFilter !== 'all' && p.provider !== providerFilter) return false;
      if (!q) return true;
      return (
        String(p.orders?.order_number || '').toLowerCase().includes(q) ||
        String(p.razorpay_order_id || '').toLowerCase().includes(q) ||
        String(p.razorpay_payment_id || '').toLowerCase().includes(q) ||
        String(p.profiles?.full_name || '').toLowerCase().includes(q) ||
        String(p.profiles?.email || '').toLowerCase().includes(q)
      );
    });
  }, [payments, search, statusFilter, providerFilter]);

  const pageSize = 15;
  const pagedPayments = filteredPayments.slice((page - 1) * pageSize, page * pageSize);

  const handleReconcile = async (orderId) => {
    setReconcilingId(orderId);
    try {
      const res = await reconcilePaymentOrder({ orderId });
      toast.success('Reconciliation checked', `Order status: ${res.status || 'checked'}`);
      loadData();
    } catch (err) {
      toast.error('Reconciliation failed', getErrorMessage(err));
    } finally {
      setReconcilingId('');
    }
  };

  const columns = [
    {
      key: 'order',
      label: 'Order & Customer',
      render: (r) => (
        <div className="text-xs">
          <Link
            to={`/admin/orders/${r.order_id}`}
            className="font-mono font-semibold text-accent hover:underline"
          >
            {r.orders?.order_number || r.order_id}
          </Link>
          <p className="text-textPrimary">{r.profiles?.full_name || 'Customer'}</p>
          <p className="text-textMuted">{r.profiles?.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'provider_refs',
      label: 'Razorpay References',
      render: (r) => (
        <div className="font-mono text-[11px]">
          <p className="text-textPrimary">{r.razorpay_payment_id || 'No payment ID yet'}</p>
          <p className="text-textMuted">
            {r.razorpay_order_id || r.razorpay_qr_id || r.provider.toUpperCase()}
          </p>
        </div>
      ),
    },
    {
      key: 'method',
      label: 'Method',
      render: (r) => (
        <Badge tone="neutral">{String(r.payment_method || r.provider || '—').toUpperCase()}</Badge>
      ),
    },
    {
      key: 'amount',
      label: 'Amount',
      render: (r) => (
        <div className="text-xs tabular-nums">
          <p className="font-semibold text-textPrimary">{formatINR(r.amount)}</p>
          {Number(r.refunded_amount) > 0 && (
            <p className="text-warning">Refunded: {formatINR(r.refunded_amount)}</p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <Badge tone={statusToTone(r.status)}>{r.status.replace(/_/g, ' ')}</Badge>,
    },
    {
      key: 'timestamps',
      label: 'Timestamps',
      render: (r) => (
        <div className="text-[11px] text-textMuted">
          <p>Created: {formatDateTime(r.created_at)}</p>
          {r.captured_at && <p>Captured: {formatDateTime(r.captured_at)}</p>}
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (r) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          {r.provider === 'razorpay' &&
            ['pending', 'authorized', 'failed'].includes(r.status) &&
            r.razorpay_order_id && (
              <Button
                size="sm"
                variant="ghost"
                loading={reconcilingId === r.order_id}
                onClick={() => handleReconcile(r.order_id)}
                title="Sync status with Razorpay API"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            )}
          <Link to={`/admin/payments/${r.id}`}>
            <Button size="sm" variant="secondary">
              <span className="inline-flex items-center gap-1">
                <Eye className="h-3.5 w-3.5" /> Details
              </span>
            </Button>
          </Link>
        </div>
      ),
    },
  ];

  const webhookColumns = [
    {
      key: 'event',
      label: 'Event & ID',
      render: (w) => (
        <div className="text-xs">
          <p className="font-semibold text-textPrimary">{w.event_type}</p>
          <p className="font-mono text-[11px] text-textMuted">{w.provider_event_id}</p>
        </div>
      ),
    },
    {
      key: 'refs',
      label: 'Razorpay IDs',
      render: (w) => (
        <div className="font-mono text-[11px] text-textSecondary">
          <p>Pay: {w.razorpay_payment_id || '—'}</p>
          <p>Ord: {w.razorpay_order_id || '—'}</p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Processing',
      render: (w) => (
        <div className="space-y-0.5">
          <Badge tone={statusToTone(w.processing_status)}>{w.processing_status}</Badge>
          {w.error_message && <p className="text-[11px] text-danger">{w.error_message}</p>}
        </div>
      ),
    },
    {
      key: 'retries',
      label: 'Retries',
      render: (w) => <span className="text-xs tabular-nums">{w.retry_count ?? 0}</span>,
    },
    {
      key: 'received',
      label: 'Received',
      render: (w) => <span className="text-xs text-textMuted">{formatDateTime(w.received_at)}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments, Webhooks & Refunds"
        subtitle="Verified Razorpay & COD transaction ledger, webhook deduplication logs, and refund tracking."
        breadcrumbs={[{ label: 'Finance & Shipping' }, { label: 'Payments' }]}
        actions={
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={tab === 'transactions' ? 'primary' : 'secondary'}
              onClick={() => setTab('transactions')}
            >
              Transactions ({payments.length})
            </Button>
            <Button
              size="sm"
              variant={tab === 'webhooks' ? 'primary' : 'secondary'}
              onClick={() => setTab('webhooks')}
            >
              Webhook Log ({webhooks.length})
            </Button>
          </div>
        }
      />

      {/* Verified KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <div className="flex items-center justify-between text-xs text-textMuted">
            <span>Verified Payments</span>
            <CheckCircle2 className="h-4 w-4 text-success" />
          </div>
          <p className="mt-2 font-display text-xl font-bold text-textPrimary tabular-nums">
            {formatINR(metrics.successfulTotal)}
          </p>
        </Card>
        <Card>
          <div className="flex items-center justify-between text-xs text-textMuted">
            <span>Pending / Auth</span>
            <Clock className="h-4 w-4 text-warning" />
          </div>
          <p className="mt-2 font-display text-xl font-bold text-textPrimary tabular-nums">
            {metrics.pendingCount}
          </p>
        </Card>
        <Card>
          <div className="flex items-center justify-between text-xs text-textMuted">
            <span>Failed / Cancelled</span>
            <AlertCircle className="h-4 w-4 text-danger" />
          </div>
          <p className="mt-2 font-display text-xl font-bold text-textPrimary tabular-nums">
            {metrics.failedCount}
          </p>
        </Card>
        <Card>
          <div className="flex items-center justify-between text-xs text-textMuted">
            <span>Processed Refunds</span>
            <RotateCcw className="h-4 w-4 text-info" />
          </div>
          <p className="mt-2 font-display text-xl font-bold text-textPrimary tabular-nums">
            {formatINR(metrics.refundTotal)}
          </p>
          <p className="mt-0.5 text-[11px] text-textMuted">
            Partial refunds: {metrics.partialRefundCount}
          </p>
        </Card>
        <Card>
          <div className="flex items-center justify-between text-xs text-textMuted">
            <span>Method Breakdown</span>
            <CreditCard className="h-4 w-4 text-accent" />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {Object.entries(metrics.methodBreakdown).length === 0 ? (
              <span className="text-xs text-textMuted">No data</span>
            ) : (
              Object.entries(metrics.methodBreakdown).map(([method, cnt]) => (
                <Badge key={method} tone="neutral">
                  {method}: {cnt}
                </Badge>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Visual Payment Analytics */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card
            title="Collections vs Refunds Cashflow"
            subtitle={`Verified inflows compared to processed refunds (last ${chartDays} days)`}
            action={
              <div className="flex items-center gap-1 rounded-lg border border-border bg-surface2 p-0.5">
                {[7, 14, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setChartDays(d)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                      chartDays === d
                        ? 'bg-accent text-white'
                        : 'text-textSecondary hover:text-textPrimary'
                    }`}
                  >
                    {d}D
                  </button>
                ))}
              </div>
            }
          >
            <GroupedBarChart
              data={metrics.cashflowSeries}
              primaryKey="collected"
              primaryLabel="Collected"
              secondaryKey="refunded"
              secondaryLabel="Refunded"
              isCurrency
            />
          </Card>
        </div>
        <div className="lg:col-span-5">
          <Card title="Payment Method Distribution" subtitle="Transactions grouped by gateway method">
            <DonutBreakdownChart
              slices={metrics.methodSlices}
              centerLabel="Attempts"
              emptyText="No payment transactions recorded yet."
            />
          </Card>
        </div>
      </div>

      {tab === 'transactions' ? (
        <DataTable
          columns={columns}
          rows={pagedPayments}
          loading={loading}
          error={error}
          onRetry={loadData}
          searchValue={search}
          onSearchChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          searchPlaceholder="Search order #, Razorpay ID, or customer..."
          hasActiveFilters={Boolean(search) || statusFilter !== 'all' || providerFilter !== 'all'}
          onResetFilters={() => {
            setSearch('');
            setStatusFilter('all');
            setProviderFilter('all');
            setPage(1);
          }}
          filters={
            <>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
              >
                {PAYMENT_STATUS_FILTERS.map((s) => (
                  <option key={s} value={s}>
                    {s === 'all' ? 'All Statuses' : s.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
              <select
                value={providerFilter}
                onChange={(e) => {
                  setProviderFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
              >
                <option value="all">All Providers</option>
                <option value="razorpay">Razorpay</option>
                <option value="cod">COD</option>
              </select>
            </>
          }
          page={page}
          pageSize={pageSize}
          totalCount={filteredPayments.length}
          onPageChange={setPage}
          emptyTitle="No payment transactions yet"
        />
      ) : (
        <DataTable
          columns={webhookColumns}
          rows={webhooks}
          loading={loading}
          error={error}
          onRetry={loadData}
          emptyTitle="No webhook events received yet"
        />
      )}
    </div>
  );
}
