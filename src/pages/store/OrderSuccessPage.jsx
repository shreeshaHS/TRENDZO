import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, FileDown, Package } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { downloadInvoicePdf, fetchOrderInvoice } from '../../lib/invoices';
import { formatDateTime, formatINR } from '../../lib/formatters';
import { Button } from '../../components/ui/Button';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { LoadingSkeleton } from '../../components/ui/StateViews';

export function OrderSuccessPage() {
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase || !orderId) return;
    Promise.all([
      supabase.from('orders').select('*, order_items(*)').eq('id', orderId).maybeSingle(),
      fetchOrderInvoice(orderId).catch(() => null),
    ]).then(([ordRes, inv]) => {
      setOrder(ordRes.data || null);
      setInvoice(inv || null);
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
          {order?.payment_status === 'paid'
            ? 'Payment Verified & Order Confirmed'
            : 'Order Placed Successfully'}
        </h1>
        {order ? (
          <>
            <p className="mt-1 text-sm text-textSecondary">
              Order Reference: <strong className="font-mono text-accent">{order.order_number}</strong>
            </p>
            <p className="mt-1 text-xs text-textMuted">Placed on {formatDateTime(order.placed_at)}</p>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Badge tone={statusToTone(order.status)}>Order: {order.status}</Badge>
              <Badge tone={statusToTone(order.payment_status)}>Payment: {order.payment_status}</Badge>
              {order.payment_method && (
                <Badge tone="neutral">{String(order.payment_method).toUpperCase()}</Badge>
              )}
            </div>
            {order.razorpay_payment_id && (
              <p className="mt-2 font-mono text-[11px] text-textMuted">
                Transaction ID: {order.razorpay_payment_id}
              </p>
            )}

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
              <div className="mt-2 space-y-1 border-t border-border pt-2 text-textSecondary tabular-nums">
                {Number(order.cgst_total) > 0 && (
                  <div className="flex justify-between">
                    <span>CGST + SGST</span>
                    <span>{formatINR(Number(order.cgst_total) + Number(order.sgst_total))}</span>
                  </div>
                )}
                {Number(order.igst_total) > 0 && (
                  <div className="flex justify-between">
                    <span>IGST</span>
                    <span>{formatINR(order.igst_total)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-textPrimary">
                  <span>Grand Total</span>
                  <span>{formatINR(order.grand_total)}</span>
                </div>
              </div>
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm text-textSecondary">
            Your order was recorded. View details in your order history.
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {invoice && (
            <Button
              variant="secondary"
              onClick={() => downloadInvoicePdf(invoice, order?.order_number)}
            >
              <span className="inline-flex items-center gap-2">
                <FileDown className="h-4 w-4" /> Download Invoice ({invoice.invoice_number})
              </span>
            </Button>
          )}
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
