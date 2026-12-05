import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Package } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatDateTime, formatINR } from '../../lib/formatters';
import { Button } from '../../components/ui/Button';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { LoadingSkeleton } from '../../components/ui/StateViews';

export function OrderSuccessPage() {
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase || !orderId) return;
    supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', orderId)
      .maybeSingle()
      .then(({ data }) => {
        setOrder(data);
        setLoading(false);
      });
  }, [orderId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="rounded-2xl border border-border bg-surface1 p-6 text-center sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-success/15 text-success">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold text-textPrimary">
          Order Placed Successfully
        </h1>
        {order ? (
          <>
            <p className="mt-1 text-sm text-textSecondary">
              Order Reference: <strong className="font-mono text-accent">{order.order_number}</strong>
            </p>
            <p className="mt-1 text-xs text-textMuted">Placed on {formatDateTime(order.placed_at)}</p>

            <div className="mt-4 flex justify-center gap-2">
              <Badge tone={statusToTone(order.status)}>Order: {order.status}</Badge>
              <Badge tone={statusToTone(order.payment_status)}>Payment: {order.payment_status}</Badge>
            </div>

            <div className="mt-6 rounded-xl border border-border bg-surface2 p-4 text-left text-xs">
              <p className="font-semibold text-textPrimary">Items ({order.order_items?.length || 0})</p>
              <ul className="mt-2 divide-y divide-border">
                {(order.order_items || []).map((it) => (
                  <li key={it.id} className="flex justify-between py-2">
                    <span>
                      {it.product_title_snapshot} × {it.quantity}
                    </span>
                    <span className="font-semibold tabular-nums">{formatINR(it.line_total)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex justify-between border-t border-border pt-2 text-sm font-bold text-textPrimary tabular-nums">
                <span>Grand Total</span>
                <span>{formatINR(order.grand_total)}</span>
              </div>
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm text-textSecondary">
            Your order was recorded. View details in your order history.
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to={order ? `/account/orders/${order.id}` : '/account/orders'}>
            <Button>
              <span className="inline-flex items-center gap-2">
                <Package className="h-4 w-4" /> Track Order
              </span>
            </Button>
          </Link>
          <Link to="/shop">
            <Button variant="secondary">Continue Shopping</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
