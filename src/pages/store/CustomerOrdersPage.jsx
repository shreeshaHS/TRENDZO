import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CreditCard, FileDown, Package, RefreshCw, RotateCcw, XCircle } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { formatDateTime, formatINR } from '../../lib/formatters';
import { fetchOrderShipments } from '../../lib/delivery';
import { downloadInvoicePdf, fetchOrderInvoice } from '../../lib/invoices';
import { executeRazorpayCheckout } from '../../lib/razorpay';
import {
  cancelCustomerOrder,
  cancelReturnRequest,
  evaluateOrderReturnEligibility,
  fetchOrderReturnRequests,
  formatReturnReason,
  RETURN_REASONS,
  RETURN_STATUS_LABELS,
  submitReturnRequest,
} from '../../lib/returns';
import { fetchStorefrontSettings } from '../../features/store/storeService';
import { getErrorMessage, supabase } from '../../lib/supabase';
import { ShipmentTrackingView } from '../../components/delivery/ShipmentTrackingView';
import { Button } from '../../components/ui/Button';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { Select, Textarea } from '../../components/ui/FormFields';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/ui/StateViews';

export function CustomerOrdersPage() {
  const { id } = useParams();
  const { user } = useAuth();

  if (id) {
    return <CustomerOrderDetailView orderId={id} userId={user?.id} />;
  }
  return <CustomerOrdersListView userId={user?.id} />;
}

function CustomerOrdersListView({ userId }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadOrders = useCallback(async () => {
    if (!supabase || !userId) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('orders')
        .select('*, order_items(id, product_title_snapshot, quantity)')
        .eq('customer_id', userId)
        .order('placed_at', { ascending: false });
      if (err) throw err;
      setOrders(data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <Link to="/account" className="mb-1 inline-flex items-center gap-1 text-xs text-textMuted hover:text-accent">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Account
          </Link>
          <h1 className="font-display text-2xl font-bold text-textPrimary">My Orders</h1>
        </div>
        <Link to="/shop">
          <Button size="sm" variant="secondary">Continue Shopping</Button>
        </Link>
      </div>

      {error ? (
        <ErrorBanner message={error} onRetry={loadOrders} />
      ) : loading ? (
        <LoadingSkeleton rows={4} />
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface1">
          <EmptyState
            icon={Package}
            title="No orders placed yet"
            description="Your confirmed orders and status timelines will appear here."
            action={
              <Link to="/shop">
                <Button size="sm">Start Shopping</Button>
              </Link>
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => (
            <Link
              key={ord.id}
              to={`/account/orders/${ord.id}`}
              className="block rounded-xl border border-border bg-surface1 p-5 transition-colors hover:border-accent"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-sm font-bold text-accent">{ord.order_number}</p>
                  <p className="mt-0.5 text-xs text-textMuted">
                    Placed on {formatDateTime(ord.placed_at)} · {ord.order_items?.length || 0} item(s)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={statusToTone(ord.status)}>{ord.status}</Badge>
                  <Badge tone={statusToTone(ord.payment_status)}>Payment: {ord.payment_status}</Badge>
                  <span className="ml-2 font-display text-base font-bold tabular-nums text-textPrimary">
                    {formatINR(ord.grand_total)}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function CustomerOrderDetailView({ orderId, userId }) {
  const toast = useToast();
  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [payments, setPayments] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [invoice, setInvoice] = useState(null);
  const [history, setHistory] = useState([]);
  const [returnRequests, setReturnRequests] = useState([]);
  const [storeSettings, setStoreSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retryingPayment, setRetryingPayment] = useState(false);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [returnReason, setReturnReason] = useState('damaged');
  const [returnNote, setReturnNote] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);
  const [cancellingReturnId, setCancellingReturnId] = useState(null);
  const [cancelOrderOpen, setCancelOrderOpen] = useState(false);
  const [cancelOrderReason, setCancelOrderReason] = useState('');
  const [cancellingOrder, setCancellingOrder] = useState(false);
  const [error, setError] = useState(null);

  const loadOrder = useCallback(async () => {
    if (!supabase || !userId || !orderId) return;
    setLoading(true);
    setError(null);
    try {
      const [
        { data: ord, error: oErr },
        { data: itemRows, error: iErr },
        { data: histRows, error: hErr },
        shipRows,
        payRes,
        refRes,
        invRow,
        retRows,
        wsRow,
      ] = await Promise.all([
        supabase
          .from('orders')
          .select('*')
          .eq('id', orderId)
          .eq('customer_id', userId)
          .maybeSingle(),
        supabase.from('order_items').select('*').eq('order_id', orderId).order('created_at'),
        supabase
          .from('order_status_history')
          .select('*')
          .eq('order_id', orderId)
          .order('created_at', { ascending: false }),
        fetchOrderShipments(orderId).catch(() => []),
        supabase
          .from('payments')
          .select('*')
          .eq('order_id', orderId)
          .order('created_at', { ascending: false })
          .then((r) => (r.error ? [] : r.data || [])),
        supabase
          .from('refunds')
          .select('*')
          .eq('order_id', orderId)
          .order('created_at', { ascending: false })
          .then((r) => (r.error ? [] : r.data || [])),
        fetchOrderInvoice(orderId).catch(() => null),
        fetchOrderReturnRequests(orderId).catch(() => []),
        fetchStorefrontSettings().catch(() => null),
      ]);
      if (oErr) throw oErr;
      if (iErr) throw iErr;
      if (hErr) throw hErr;
      setOrder(ord);
      setItems(itemRows || []);
      setShipments(shipRows || []);
      setPayments(payRes);
      setRefunds(refRes);
      setInvoice(invRow);
      setReturnRequests(retRows);
      setStoreSettings(wsRow);
      setHistory(histRows || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [orderId, userId]);

  const handleRetryPayment = async () => {
    if (!order) return;
    setRetryingPayment(true);
    try {
      await executeRazorpayCheckout({
        createOrderPayload: { orderId: order.id, paymentMethod: 'razorpay' },
        onVerified: async () => {
          toast.success('Payment verified!');
          await loadOrder();
        },
        onFailed: async ({ error: errMsg }) => {
          toast.error('Payment failed', errMsg);
          await loadOrder();
        },
        onDismissed: async () => {
          await loadOrder();
        },
      });
    } catch (err) {
      toast.error('Unable to start payment', getErrorMessage(err));
    } finally {
      setRetryingPayment(false);
    }
  };

  const handleSubmitReturn = async (e) => {
    e.preventDefault();
    if (!order) return;
    setSubmittingReturn(true);
    try {
      const created = await submitReturnRequest({
        orderId: order.id,
        reasonCode: returnReason,
        customerNote: returnNote,
      });
      toast.success('Return request submitted', `Reference: ${created.request_number}`);
      setReturnModalOpen(false);
      setReturnNote('');
      await loadOrder();
    } catch (err) {
      toast.error('Unable to submit return request', getErrorMessage(err));
    } finally {
      setSubmittingReturn(false);
    }
  };

  const handleCancelReturn = async (requestId) => {
    setCancellingReturnId(requestId);
    try {
      await cancelReturnRequest(requestId);
      toast.success('Return request cancelled');
      await loadOrder();
    } catch (err) {
      toast.error('Failed to cancel return request', getErrorMessage(err));
    } finally {
      setCancellingReturnId(null);
    }
  };

  const handleCancelOrder = async (e) => {
    e.preventDefault();
    if (!order) return;
    setCancellingOrder(true);
    try {
      await cancelCustomerOrder(order.id, cancelOrderReason);
      toast.success('Order cancelled', `Order ${order.order_number} has been cancelled.`);
      setCancelOrderOpen(false);
      setCancelOrderReason('');
      await loadOrder();
    } catch (err) {
      toast.error('Unable to cancel order', getErrorMessage(err));
    } finally {
      setCancellingOrder(false);
    }
  };

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1100px] px-4 py-8">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-[1100px] px-4 py-8">
        <ErrorBanner
          message={error || 'Order not found or you do not have permission to view it.'}
          onRetry={loadOrder}
        />
      </div>
    );
  }

  const addr = order.shipping_address_snapshot || {};
  const canCustomerCancelOrder =
    ['pending', 'confirmed', 'processing'].includes(order.status) &&
    !shipments.some((s) =>
      ['dispatched', 'in_transit', 'out_for_delivery', 'delivered'].includes(s.status)
    );
  const returnEligibility = evaluateOrderReturnEligibility({
    order,
    shipments,
    history,
    existingRequests: returnRequests,
    settings: storeSettings,
  });

  return (
    <div className="mx-auto max-w-[1100px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/account/orders" className="mb-1 inline-flex items-center gap-1 text-xs text-textMuted hover:text-accent">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to My Orders
          </Link>
          <h1 className="font-display text-2xl font-bold text-textPrimary">
            Order {order.order_number}
          </h1>
          <p className="mt-1 text-xs text-textMuted">Placed on {formatDateTime(order.placed_at)}</p>
        </div>
        <div className="flex gap-2">
          <Badge tone={statusToTone(order.status)}>Order: {order.status}</Badge>
          <Badge tone={statusToTone(order.payment_status)}>Payment: {order.payment_status}</Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Ordered Items">
            <ul className="divide-y divide-border">
              {items.map((it) => (
                <li key={it.id} className="flex items-start justify-between gap-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-textPrimary">{it.product_title_snapshot}</p>
                    <p className="text-xs text-textMuted font-mono">
                      SKU: {it.sku_snapshot}
                      {it.variant_description_snapshot ? ` · ${it.variant_description_snapshot}` : ''}
                    </p>
                    <p className="mt-1 text-xs text-textSecondary">
                      Qty: {it.quantity} × {formatINR(it.unit_price)}
                    </p>
                  </div>
                  <span className="font-semibold tabular-nums text-textPrimary">
                    {formatINR(it.line_total)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Shipment & Delivery Tracking" subtitle="Real-time parcel progress and courier updates">
            {shipments.length === 0 ? (
              <p className="text-xs text-textMuted">
                Your order has not been assigned a tracking shipment yet. Tracking details will appear here once packed.
              </p>
            ) : (
              <div className="space-y-4">
                {shipments.map((ship) => (
                  <div key={ship.id} className="rounded-xl border border-border bg-surface2/50 p-4">
                    <ShipmentTrackingView shipment={ship} events={ship.shipment_events || []} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Order Status Timeline" subtitle="Order milestones recorded for your purchase">
            {history.length === 0 ? (
              <p className="text-xs text-textMuted">No status updates recorded yet.</p>
            ) : (
              <ul className="space-y-3">
                {history.map((h) => (
                  <li key={h.id} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-surface2 p-3">
                    <div>
                      <Badge tone={statusToTone(h.to_status)}>{h.to_status}</Badge>
                      {h.note && <p className="mt-1.5 text-xs text-textSecondary">{h.note}</p>}
                    </div>
                    <span className="text-xs text-textMuted">{formatDateTime(h.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Delivery Address">
            <p className="text-sm font-semibold text-textPrimary">{addr.recipient_name || '—'}</p>
            <p className="mt-1 text-xs text-textSecondary">
              {addr.address_line1}
              {addr.address_line2 ? `, ${addr.address_line2}` : ''}
            </p>
            <p className="text-xs text-textSecondary">
              {[addr.city, addr.state, addr.pincode].filter(Boolean).join(', ')}
            </p>
            {addr.phone && <p className="mt-1 text-xs text-textMuted">Phone: {addr.phone}</p>}
          </Card>

          <Card title="Totals & GST Summary">
            <div className="space-y-2 text-xs tabular-nums">
              <div className="flex justify-between text-textSecondary">
                <span>Subtotal</span>
                <span>{formatINR(order.subtotal_amount)}</span>
              </div>
              {Number(order.discount_amount) > 0 && (
                <div className="flex justify-between text-success">
                  <span>Discount {order.coupon_code_snapshot ? `(${order.coupon_code_snapshot})` : ''}</span>
                  <span>-{formatINR(order.discount_amount)}</span>
                </div>
              )}
              {Number(order.taxable_amount) > 0 && (
                <div className="flex justify-between text-textMuted">
                  <span>Taxable Value ({order.tax_mode === 'inclusive' ? 'Incl.' : 'Excl.'})</span>
                  <span>{formatINR(order.taxable_amount)}</span>
                </div>
              )}
              {Number(order.cgst_total) > 0 && (
                <div className="flex justify-between text-textSecondary">
                  <span>CGST</span>
                  <span>{formatINR(order.cgst_total)}</span>
                </div>
              )}
              {Number(order.sgst_total) > 0 && (
                <div className="flex justify-between text-textSecondary">
                  <span>SGST</span>
                  <span>{formatINR(order.sgst_total)}</span>
                </div>
              )}
              {Number(order.igst_total) > 0 && (
                <div className="flex justify-between text-textSecondary">
                  <span>IGST</span>
                  <span>{formatINR(order.igst_total)}</span>
                </div>
              )}
              {Number(order.cgst_total) === 0 && Number(order.igst_total) === 0 && (
                <div className="flex justify-between text-textSecondary">
                  <span>Tax</span>
                  <span>{formatINR(order.tax_amount)}</span>
                </div>
              )}
              <div className="flex justify-between text-textSecondary">
                <span>Shipping</span>
                <span>{formatINR(order.shipping_amount)}</span>
              </div>
              {Number(order.shipping_tax_amount) > 0 && (
                <div className="flex justify-between text-textSecondary">
                  <span>Shipping GST</span>
                  <span>{formatINR(order.shipping_tax_amount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-sm font-bold text-textPrimary">
                <span>Grand Total</span>
                <span>{formatINR(order.grand_total)}</span>
              </div>
            </div>
          </Card>

          <Card title="Payment, Refunds & Invoice" action={<CreditCard className="h-4 w-4 text-textMuted" />}>
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={statusToTone(order.payment_status)}>{order.payment_status}</Badge>
                {order.payment_method && (
                  <Badge tone="neutral">{String(order.payment_method).toUpperCase()}</Badge>
                )}
              </div>

              {order.razorpay_payment_id && (
                <p className="font-mono text-[11px] text-textMuted">
                  Payment Ref: {order.razorpay_payment_id}
                </p>
              )}

              {order.payment_method !== 'cod' &&
                ['pending', 'failed'].includes(order.payment_status) &&
                !['cancelled', 'returned'].includes(order.status) && (
                  <Button size="sm" onClick={handleRetryPayment} loading={retryingPayment} className="w-full">
                    <span className="inline-flex items-center gap-1.5">
                      <RefreshCw className="h-3.5 w-3.5" /> Pay Now / Retry Payment
                    </span>
                  </Button>
                )}

              {canCustomerCancelOrder && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="w-full text-danger hover:bg-danger/10"
                  onClick={() => setCancelOrderOpen(true)}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <XCircle className="h-3.5 w-3.5" /> Cancel Order
                  </span>
                </Button>
              )}

              {invoice ? (
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full"
                  onClick={() => downloadInvoicePdf(invoice, order.order_number)}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <FileDown className="h-3.5 w-3.5" /> Download Tax Invoice ({invoice.invoice_number})
                  </span>
                </Button>
              ) : (
                <p className="text-[11px] text-textMuted">
                  Tax invoice will become available according to order confirmation / delivery workflow.
                </p>
              )}

              {payments.length > 0 && (
                <div className="space-y-1.5 border-t border-border pt-2">
                  <p className="font-semibold text-textPrimary">Payment History</p>
                  {payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-[11px] text-textSecondary">
                      <span>{p.payment_method || p.provider} ({p.status})</span>
                      <span className="tabular-nums">{formatINR(p.amount)}</span>
                    </div>
                  ))}
                </div>
              )}

              {refunds.length > 0 && (
                <div className="space-y-1.5 border-t border-border pt-2">
                  <p className="font-semibold text-textPrimary">Refund Updates</p>
                  {refunds.map((rf) => (
                    <div key={rf.id} className="flex items-center justify-between text-[11px]">
                      <span className="text-textSecondary">
                        {rf.razorpay_refund_id || 'Refund'} ({rf.status})
                      </span>
                      <span className="font-semibold text-success tabular-nums">
                        {formatINR(rf.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          <Card title="Returns & Policy" action={<RotateCcw className="h-4 w-4 text-textMuted" />}>
            <div className="space-y-3 text-xs">
              <p className="text-textSecondary">{returnEligibility.reason}</p>

              {returnEligibility.eligible && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full"
                  onClick={() => setReturnModalOpen(true)}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <RotateCcw className="h-3.5 w-3.5" /> Request Return
                  </span>
                </Button>
              )}

              {returnRequests.length > 0 && (
                <div className="space-y-2 border-t border-border pt-2">
                  <p className="font-semibold text-textPrimary">Return History</p>
                  {returnRequests.map((req) => (
                    <div
                      key={req.id}
                      className="space-y-1.5 rounded-lg border border-border bg-surface2 p-2.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-textPrimary">
                          {req.request_number}
                        </span>
                        <Badge tone={statusToTone(req.status)}>
                          {RETURN_STATUS_LABELS[req.status] || req.status}
                        </Badge>
                      </div>
                      <p className="text-textSecondary">
                        Reason: {formatReturnReason(req.reason_code)}
                      </p>
                      {req.resolution_note && (
                        <p className="text-textMuted">Note: {req.resolution_note}</p>
                      )}
                      {req.status === 'requested' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          loading={cancellingReturnId === req.id}
                          onClick={() => handleCancelReturn(req.id)}
                        >
                          Cancel Request
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <Link to="/return-policy" className="block text-[11px] text-accent hover:underline">
                Read full Return &amp; Refund Policy →
              </Link>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={returnModalOpen}
        onClose={() => setReturnModalOpen(false)}
        title={`Request Return · ${order.order_number}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReturnModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="customer-return-form" loading={submittingReturn}>
              Submit Return Request
            </Button>
          </>
        }
      >
        <form id="customer-return-form" onSubmit={handleSubmitReturn} className="space-y-4">
          <Select
            id="ret-reason"
            label="Return Reason"
            required
            value={returnReason}
            onChange={(e) => setReturnReason(e.target.value)}
          >
            {RETURN_REASONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </Select>
          <Textarea
            id="ret-note"
            label="Additional Details (optional)"
            rows={3}
            placeholder="Describe the issue or pickup instructions..."
            value={returnNote}
            onChange={(e) => setReturnNote(e.target.value)}
          />
          <p className="text-xs text-textMuted">
            Refundable order amount: <strong className="text-textPrimary">{formatINR(order.grand_total)}</strong>.
            Items must be unused and in original packaging.
          </p>
        </form>
      </Modal>

      <Modal
        open={cancelOrderOpen}
        onClose={() => setCancelOrderOpen(false)}
        title={`Cancel Order · ${order.order_number}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelOrderOpen(false)}>
              Keep Order
            </Button>
            <Button type="submit" form="customer-cancel-order-form" loading={cancellingOrder}>
              Confirm Cancellation
            </Button>
          </>
        }
      >
        <form id="customer-cancel-order-form" onSubmit={handleCancelOrder} className="space-y-4">
          <p className="text-xs text-textSecondary">
            Are you sure you want to cancel order <strong className="text-textPrimary">{order.order_number}</strong>?
            {order.payment_status === 'paid'
              ? ' Because payment is already confirmed, our team will process your refund after cancellation.'
              : ' Any reserved stock or applied coupon will be released immediately.'}
          </p>
          <Textarea
            id="cancel-order-reason"
            label="Reason for cancellation (optional)"
            rows={3}
            placeholder="Ordered by mistake, changed address, etc."
            value={cancelOrderReason}
            onChange={(e) => setCancelOrderReason(e.target.value)}
          />
        </form>
      </Modal>
    </div>
  );
}
