import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileDown, FileText, Plus } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { downloadInvoicePdf, generateOrderInvoice } from '../lib/invoices';
import { formatDate, formatINR } from '../lib/formatters';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge, statusToTone } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/FormFields';

export function InvoicesPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('invoices.write');
  const toast = useToast();

  const [invoices, setInvoices] = useState([]);
  const [eligibleOrders, setEligibleOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [genOpen, setGenOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [generating, setGenerating] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [invRes, ordRes] = await Promise.all([
        supabase
          .from('invoices')
          .select('*, orders(order_number)')
          .order('created_at', { ascending: false }),
        canWrite
          ? supabase
              .from('orders')
              .select('id, order_number, status, payment_status, grand_total')
              .neq('status', 'cancelled')
              .order('placed_at', { ascending: false })
              .limit(80)
          : Promise.resolve({ data: [] }),
      ]);
      if (invRes.error) throw invRes.error;
      const invRows = invRes.data || [];
      const invoicedOrderIds = new Set(invRows.map((i) => i.order_id));
      setInvoices(invRows);
      setEligibleOrders((ordRes.data || []).filter((o) => !invoicedOrderIds.has(o.id)));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [canWrite]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.invoice_status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(inv.invoice_number || '').toLowerCase().includes(q) ||
        String(inv.orders?.order_number || '').toLowerCase().includes(q) ||
        String(inv.customer_snapshot?.full_name || '').toLowerCase().includes(q) ||
        String(inv.customer_snapshot?.email || '').toLowerCase().includes(q)
      );
    });
  }, [invoices, search, statusFilter]);

  const pageSize = 15;
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    setGenerating(true);
    try {
      const inv = await generateOrderInvoice(selectedOrderId, 'admin_manual');
      toast.success('Tax invoice generated', inv.invoice_number);
      setGenOpen(false);
      setSelectedOrderId('');
      loadData();
    } catch (err) {
      toast.error('Invoice generation failed', getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const columns = [
    {
      key: 'invoice_number',
      label: 'Invoice & Order',
      render: (r) => (
        <div className="text-xs">
          <p className="font-mono font-bold text-accent">{r.invoice_number}</p>
          <Link
            to={`/admin/orders/${r.order_id}`}
            className="text-textSecondary hover:text-accent hover:underline"
          >
            Order: {r.orders?.order_number || r.order_id}
          </Link>
        </div>
      ),
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-textPrimary">{r.customer_snapshot?.full_name || '—'}</p>
          <p className="text-textMuted">{r.customer_snapshot?.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'date',
      label: 'Invoice Date / FY',
      render: (r) => (
        <div className="text-xs text-textSecondary">
          <p>{formatDate(r.invoice_date)}</p>
          <p className="text-[11px] text-textMuted">FY {r.financial_year}</p>
        </div>
      ),
    },
    {
      key: 'gst',
      label: 'Taxable & GST',
      render: (r) => (
        <div className="text-xs tabular-nums">
          <p>Taxable: {formatINR(r.taxable_amount)}</p>
          <p className="text-[11px] text-textMuted">
            {Number(r.igst_total) > 0
              ? `IGST ${formatINR(r.igst_total)}`
              : `CGST ${formatINR(r.cgst_total)} + SGST ${formatINR(r.sgst_total)}`}
          </p>
        </div>
      ),
    },
    {
      key: 'total',
      label: 'Grand Total',
      render: (r) => <span className="font-semibold tabular-nums">{formatINR(r.grand_total)}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <Badge tone={statusToTone(r.invoice_status)}>{r.invoice_status}</Badge>,
    },
    {
      key: 'actions',
      label: 'PDF',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (r) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => downloadInvoicePdf(r, r.orders?.order_number)}
        >
          <span className="inline-flex items-center gap-1.5">
            <FileDown className="h-3.5 w-3.5" /> PDF
          </span>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="GST Tax Invoices"
        subtitle="Immutable sequential tax invoices preserved from order, product, tax, and business snapshots."
        breadcrumbs={[{ label: 'Finance & Shipping' }, { label: 'Tax Invoices' }]}
        actions={
          canWrite && (
            <Button size="sm" onClick={() => setGenOpen(true)} disabled={eligibleOrders.length === 0}>
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> Issue Invoice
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
        searchPlaceholder="Search invoice #, order #, or customer..."
        hasActiveFilters={Boolean(search) || statusFilter !== 'all'}
        onResetFilters={() => {
          setSearch('');
          setStatusFilter('all');
          setPage(1);
        }}
        filters={
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
          >
            <option value="all">All Statuses</option>
            <option value="issued">Issued</option>
            <option value="cancelled">Cancelled</option>
            <option value="credit_note">Credit Note</option>
          </select>
        }
        page={page}
        pageSize={pageSize}
        totalCount={filtered.length}
        onPageChange={setPage}
        emptyTitle="No tax invoices issued yet"
        emptyDescription="Invoices are generated automatically per configured trigger or issued manually here."
      />

      <Modal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title="Issue Tax Invoice"
        subtitle="Creates an immutable sequential invoice from the selected order's preserved snapshots."
        footer={
          <>
            <Button variant="secondary" onClick={() => setGenOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="issue-inv-form" loading={generating}>
              <span className="inline-flex items-center gap-1.5">
                <FileText className="h-4 w-4" /> Issue Invoice
              </span>
            </Button>
          </>
        }
      >
        <form id="issue-inv-form" onSubmit={handleGenerate} className="space-y-4">
          <Select
            id="inv-order"
            label="Select Order Without Invoice"
            required
            value={selectedOrderId}
            onChange={(e) => setSelectedOrderId(e.target.value)}
          >
            <option value="">Choose order...</option>
            {eligibleOrders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.order_number} · {formatINR(o.grand_total)} ({o.status} / {o.payment_status})
              </option>
            ))}
          </Select>
        </form>
      </Modal>
    </div>
  );
}
