import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Package } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { formatDateTime, formatINR } from '../../lib/formatters';
import { fetchOrderShipments } from '../../lib/delivery';
import { getErrorMessage, supabase } from '../../lib/supabase';
import { ShipmentTrackingView } from '../../components/delivery/ShipmentTrackingView';
import { Button } from '../../components/ui/Button';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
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
  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadOrder = useCallback(async () => {
    if (!supabase || !userId || !orderId) return;
    setLoading(true);
    setError(null);
    try {
      const [{ data: ord, error: oErr }, { data: itemRows, error: iErr }, { data: histRows, error: hErr }, shipRows] =
        await Promise.all([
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
        ]);
      if (oErr) throw oErr;
      if (iErr) throw iErr;
      if (hErr) throw hErr;
      setOrder(ord);
      setItems(itemRows || []);
      setShipments(shipRows || []);
      setHistory(histRows || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [orderId, userId]);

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

          <Card title="Totals Summary">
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
              <div className="flex justify-between text-textSecondary">
                <span>Tax</span>
                <span>{formatINR(order.tax_amount)}</span>
              </div>
              <div className="flex justify-between text-textSecondary">
                <span>Shipping</span>
                <span>{formatINR(order.shipping_amount)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 text-sm font-bold text-textPrimary">
                <span>Grand Total</span>
                <span>{formatINR(order.grand_total)}</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
