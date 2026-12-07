import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CreditCard, FileDown, FileText } from 'lucide-react';
import { ORDER_STATUSES } from '../config/navigation';
import { supabase, getErrorMessage } from '../lib/supabase';
import { downloadInvoicePdf, fetchOrderInvoice, generateOrderInvoice } from '../lib/invoices';
import { formatDateTime, formatINR } from '../lib/formatters';
import { recordAdminActivity } from '../lib/audit';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge, statusToTone } from '../components/ui/Badge';
import { ErrorBanner, LoadingSkeleton } from '../components/ui/StateViews';
import { Select, Textarea } from '../components/ui/FormFields';
import { OrderShipmentsCard } from '../components/delivery/OrderShipmentsCard';

export function OrderDetailPage() {
  const { id } = useParams();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('orders.write');
  const canWriteInvoice = hasPermission('invoices.write');
  const canReadPayments = hasPermission('payments.read');
  const toast = useToast();

  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [history, setHistory] = useState([]);
  const [payments, setPayments] = useState([]);
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [newStatus, setNewStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [
        { data: ord, error: oErr },
        { data: itemRows, error: iErr },
        { data: histRows, error: hErr },
        payRes,
        invRow,
      ] = await Promise.all([
        supabase
          .from('orders')
          .select('*, profiles!orders_customer_id_fkey(email, full_name, phone)')
          .eq('id', id)
          .single(),
        supabase.from('order_items').select('*').eq('order_id', id).order('created_at'),
        supabase
          .from('order_status_history')
          .select('*, profiles(email)')
          .eq('order_id', id)
          .order('created_at', { ascending: false }),
        canReadPayments
          ? supabase
              .from('payments')
              .select('*')
              .eq('order_id', id)
              .order('created_at', { ascending: false })
              .then((r) => (r.error ? [] : r.data || []))
          : Promise.resolve([]),
        fetchOrderInvoice(id).catch(() => null),
      ]);
      if (oErr) throw oErr;
      if (iErr) throw iErr;
      if (hErr) throw hErr;
      setOrder(ord);
      setItems(itemRows || []);
      setHistory(histRows || []);
      setPayments(payRes);
      setInvoice(invRow);
      setNewStatus(ord.status);
      setAdminNotes(ord.admin_notes || '');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, canReadPayments]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handleStatusUpdate = async (e) => {
    e.preventDefault();
    if (!order || newStatus === order.status) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.rpc('update_order_status_safe', {
        p_order_id: order.id,
        p_new_status: newStatus,
        p_note: statusNote.trim() || null,
      });
      if (err) throw err;
      toast.success('Order status updated');
      setStatusNote('');
      loadOrder();
    } catch (err) {
      toast.error('Status update failed', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!order) return;
    setSaving(true);
    try {
      const { error: err } = await supabase
        .from('orders')
        .update({ admin_notes: adminNotes.trim() || null })
        .eq('id', order.id);
      if (err) throw err;
      await recordAdminActivity('order.notes_updated', 'order', order.id);
      toast.success('Admin notes saved');
      loadOrder();
    } catch (err) {
      toast.error('Failed to save notes', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;
  if (error || !order) {
    return <ErrorBanner message={error || 'Order not found.'} onRetry={loadOrder} />;
  }

  return (
    <div>
      <PageHeader
        title={`Order ${order.order_number}`}
        subtitle={`Placed on ${formatDateTime(order.placed_at)} · Historical snapshots preserved`}
        breadcrumbs={[
          { label: 'Sales Operations' },
          { label: 'Orders', to: '/admin/orders' },
          { label: order.order_number },
        ]}
        actions={
          <Link to="/admin/orders">
            <Button variant="secondary" size="sm">
              <span className="inline-flex items-center gap-1.5">
                <ArrowLeft className="h-4 w-4" /> Back to Orders
              </span>
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Order Item Snapshots" subtitle="Immutable transaction line items at purchase time">
            {items.length === 0 ? (
              <p className="text-sm text-textMuted">No order items recorded.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs uppercase text-textMuted">
                      <th className="py-2 pr-4">Item Snapshot</th>
                      <th className="py-2 pr-4">Qty</th>
                      <th className="py-2 pr-4">Unit Price</th>
                      <th className="py-2 pr-4">Tax</th>
                      <th className="py-2 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {items.map((it) => (
                      <tr key={it.id}>
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-textPrimary">{it.product_title_snapshot}</p>
                          <p className="text-xs text-textMuted font-mono">
                            SKU: {it.sku_snapshot}
                            {it.variant_description_snapshot ? ` · ${it.variant_description_snapshot}` : ''}
                          </p>
                        </td>
                        <td className="py-3 pr-4 tabular-nums">{it.quantity}</td>
                        <td className="py-3 pr-4 tabular-nums">{formatINR(it.unit_price)}</td>
                        <td className="py-3 pr-4 tabular-nums text-xs text-textSecondary">
                          {formatINR(it.tax_amount)} ({it.tax_rate_snapshot}%)
                        </td>
                        <td className="py-3 text-right font-semibold tabular-nums">
                          {formatINR(it.line_total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-4 space-y-1.5 border-t border-border pt-4 text-sm tabular-nums">
              <div className="flex justify-between text-textSecondary">
                <span>Subtotal</span>
                <span>{formatINR(order.subtotal_amount)}</span>
              </div>
              <div className="flex justify-between text-textSecondary">
                <span>Discount {order.coupon_code_snapshot ? `(${order.coupon_code_snapshot})` : ''}</span>
                <span>-{formatINR(order.discount_amount)}</span>
              </div>
              {Number(order.taxable_amount) > 0 && (
                <div className="flex justify-between text-xs text-textMuted">
                  <span>Taxable Value ({order.tax_mode === 'inclusive' ? 'Incl.' : 'Excl.'})</span>
                  <span>{formatINR(order.taxable_amount)}</span>
                </div>
              )}
              {Number(order.cgst_total) > 0 && (
                <div className="flex justify-between text-xs text-textSecondary">
                  <span>CGST + SGST</span>
                  <span>{formatINR(Number(order.cgst_total) + Number(order.sgst_total))}</span>
                </div>
              )}
              {Number(order.igst_total) > 0 && (
                <div className="flex justify-between text-xs text-textSecondary">
                  <span>IGST</span>
                  <span>{formatINR(order.igst_total)}</span>
                </div>
              )}
              <div className="flex justify-between text-textSecondary">
                <span>Total Tax</span>
                <span>{formatINR(order.tax_amount)}</span>
              </div>
              <div className="flex justify-between text-textSecondary">
                <span>Shipping {Number(order.shipping_tax_amount) > 0 ? `(incl. GST ${formatINR(order.shipping_tax_amount)})` : ''}</span>
                <span>{formatINR(order.shipping_amount)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 text-base font-bold text-textPrimary">
                <span>Grand Total</span>
                <span>{formatINR(order.grand_total)}</span>
              </div>
            </div>
          </Card>

          <OrderShipmentsCard order={order} onShipmentChanged={loadOrder} />

          <Card title="Order Status History">
            {history.length === 0 ? (
              <p className="text-sm text-textMuted">No status transitions recorded yet.</p>
            ) : (
              <ul className="space-y-3">
                {history.map((h) => (
                  <li key={h.id} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-surface2 p-3">
                    <div>
                      <div className="flex items-center gap-2">
                        {h.from_status && <Badge tone={statusToTone(h.from_status)}>{h.from_status}</Badge>}
                        {h.from_status && <span className="text-xs text-textMuted">→</span>}
                        <Badge tone={statusToTone(h.to_status)}>{h.to_status}</Badge>
                      </div>
                      {h.note && <p className="mt-1.5 text-xs text-textSecondary">{h.note}</p>}
                    </div>
                    <div className="text-right text-xs text-textMuted">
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
          <Card title="Status, Payment & Tax Invoice" action={<CreditCard className="h-4 w-4 text-textMuted" />}>
            <div className="mb-4 flex flex-wrap gap-2">
              <Badge tone={statusToTone(order.status)}>Order: {order.status}</Badge>
              <Badge tone={statusToTone(order.payment_status)}>Payment: {order.payment_status}</Badge>
              {order.payment_method && (
                <Badge tone="neutral">{String(order.payment_method).toUpperCase()}</Badge>
              )}
            </div>
            {order.razorpay_payment_id && (
              <p className="mb-3 font-mono text-[11px] text-textMuted">
                Razorpay Pay ID: {order.razorpay_payment_id}
              </p>
            )}
            <div className="mb-4 flex flex-wrap gap-2">
              {payments[0] && (
                <Link to={`/admin/payments/${payments[0].id}`}>
                  <Button size="sm" variant="secondary">
                    View Transaction Details
                  </Button>
                </Link>
              )}
              {invoice ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => downloadInvoicePdf(invoice, order.order_number)}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <FileDown className="h-3.5 w-3.5" /> Invoice {invoice.invoice_number}
                  </span>
                </Button>
              ) : (
                canWriteInvoice &&
                order.status !== 'cancelled' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={saving}
                    onClick={async () => {
                      setSaving(true);
                      try {
                        const inv = await generateOrderInvoice(order.id, 'admin_manual');
                        toast.success('Invoice issued', inv.invoice_number);
                        loadOrder();
                      } catch (err) {
                        toast.error('Invoice generation failed', getErrorMessage(err));
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5" /> Issue Invoice
                    </span>
                  </Button>
                )
              )}
            </div>
            {canWrite && (
              <form onSubmit={handleStatusUpdate} className="space-y-3">
                <Select
                  id="ord-status"
                  label="Transition Order Status"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                >
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
                <Textarea
                  id="ord-status-note"
                  label="Transition Note"
                  rows={2}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                />
                <Button type="submit" loading={saving} disabled={newStatus === order.status} className="w-full">
                  Update Order Status
                </Button>
              </form>
            )}
          </Card>

          <Card title="Customer & Admin Notes">
            <div className="mb-4 space-y-1 text-xs text-textSecondary">
              <p className="font-semibold text-textPrimary">{order.profiles?.full_name || 'Customer'}</p>
              <p>{order.profiles?.email || '—'}</p>
              <p>{order.profiles?.phone || '—'}</p>
            </div>
            <Textarea
              id="ord-admin-notes"
              label="Internal Admin Notes"
              value={adminNotes}
              disabled={!canWrite}
              onChange={(e) => setAdminNotes(e.target.value)}
            />
            {canWrite && (
              <Button variant="secondary" size="sm" onClick={handleSaveNotes} loading={saving} className="mt-3">
                Save Notes
              </Button>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
