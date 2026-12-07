import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileDown, RefreshCw, RotateCcw } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { initiateRazorpayRefund, reconcilePaymentOrder } from '../lib/razorpay';
import { downloadInvoicePdf } from '../lib/invoices';
import { formatDateTime, formatINR } from '../lib/formatters';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge, statusToTone } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Input, Textarea } from '../components/ui/FormFields';
import { ErrorBanner, LoadingSkeleton } from '../components/ui/StateViews';

export function PaymentDetailPage() {
  const { id } = useParams();
  const { hasPermission } = useAuth();
  const canRefund = hasPermission('payments.refund');
  const toast = useToast();

  const [payment, setPayment] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [webhooks, setWebhooks] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [refundOpen, setRefundOpen] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!supabase || !id) return;
    setLoading(true);
    setError(null);
    try {
      const { data: pay, error: pErr } = await supabase
        .from('payments')
        .select('*, orders(*, order_items(*)), profiles(full_name, email, phone)')
        .eq('id', id)
        .single();
      if (pErr) throw pErr;
      setPayment(pay);

      const [attRes, refRes, invRes, logRes, whRes] = await Promise.all([
        supabase
          .from('payment_attempts')
          .select('*')
          .eq('order_id', pay.order_id)
          .order('attempt_number', { ascending: false }),
        supabase
          .from('refunds')
          .select('*')
          .eq('payment_id', pay.id)
          .order('created_at', { ascending: false }),
        supabase.from('invoices').select('*').eq('order_id', pay.order_id).maybeSingle(),
        supabase
          .from('audit_logs')
          .select('*')
          .in('entity_id', [pay.id, pay.order_id])
          .order('created_at', { ascending: false })
          .limit(30),
        pay.razorpay_order_id
          ? supabase
              .from('webhook_events')
              .select('*')
              .eq('razorpay_order_id', pay.razorpay_order_id)
              .order('received_at', { ascending: false })
          : Promise.resolve({ data: [] }),
      ]);

      setAttempts(attRes.data || []);
      setRefunds(refRes.data || []);
      setInvoice(invRes.data || null);
      setAuditLogs(logRes.data || []);
      setWebhooks(whRes.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  if (loading) return <LoadingSkeleton rows={6} />;
  if (error || !payment) {
    return <ErrorBanner message={error || 'Transaction not found.'} onRetry={loadDetail} />;
  }

  const pendingOrProcessedRefunds = refunds
    .filter((r) => ['pending', 'processed'].includes(r.status))
    .reduce((s, r) => s + Number(r.amount || 0), 0);
  const remainingRefundable = Math.max(
    0,
    Number((Number(payment.amount || 0) - pendingOrProcessedRefunds).toFixed(2))
  );

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    const amt = Number(refundAmount);
    if (!Number.isFinite(amt) || amt <= 0 || amt > remainingRefundable) {
      toast.error('Invalid refund amount', `Enter an amount up to ₹${remainingRefundable}.`);
      return;
    }
    if (!refundReason.trim()) {
      toast.error('Reason required', 'Enter a clear refund reason.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await initiateRazorpayRefund({
        paymentId: payment.id,
        amount: amt,
        reason: refundReason.trim(),
      });
      toast.success('Refund initiated', `Status: ${res.providerStatus || res.refund?.status}`);
      setRefundOpen(false);
      loadDetail();
    } catch (err) {
      toast.error('Refund failed', getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Transaction — ${payment.orders?.order_number || payment.id}`}
        subtitle={`Created ${formatDateTime(payment.created_at)} · Provider ${payment.provider.toUpperCase()}`}
        breadcrumbs={[
          { label: 'Finance & Shipping' },
          { label: 'Payments', to: '/admin/payments' },
          { label: payment.razorpay_payment_id || payment.id.slice(0, 8) },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            {payment.provider === 'razorpay' &&
              ['pending', 'authorized', 'failed'].includes(payment.status) &&
              payment.razorpay_order_id && (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={submitting}
                  onClick={async () => {
                    setSubmitting(true);
                    try {
                      const res = await reconcilePaymentOrder({ orderId: payment.order_id });
                      toast.success('Reconciled', `Status: ${res.status}`);
                      loadDetail();
                    } catch (err) {
                      toast.error('Reconcile failed', getErrorMessage(err));
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5" /> Reconcile
                  </span>
                </Button>
              )}
            {canRefund &&
              payment.provider === 'razorpay' &&
              ['paid', 'partially_refunded'].includes(payment.status) &&
              remainingRefundable > 0 && (
                <Button
                  size="sm"
                  onClick={() => {
                    setRefundAmount(String(remainingRefundable));
                    setRefundReason('');
                    setRefundOpen(true);
                  }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <RotateCcw className="h-3.5 w-3.5" /> Issue Refund
                  </span>
                </Button>
              )}
            <Link to="/admin/payments">
              <Button size="sm" variant="secondary">
                <span className="inline-flex items-center gap-1.5">
                  <ArrowLeft className="h-4 w-4" /> Back
                </span>
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Transaction & Provider References">
            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div>
                <p className="text-textMuted">Status</p>
                <div className="mt-1 flex gap-2">
                  <Badge tone={statusToTone(payment.status)}>{payment.status.replace(/_/g, ' ')}</Badge>
                  <Badge tone={payment.signature_verified ? 'success' : 'neutral'}>
                    {payment.signature_verified ? 'Signature Verified' : 'Unverified / COD'}
                  </Badge>
                </div>
              </div>
              <div>
                <p className="text-textMuted">Amount / Refunded</p>
                <p className="mt-1 text-base font-bold text-textPrimary tabular-nums">
                  {formatINR(payment.amount)} ({payment.currency})
                </p>
                {Number(payment.refunded_amount) > 0 && (
                  <p className="text-warning">Refunded: {formatINR(payment.refunded_amount)}</p>
                )}
              </div>
              <div>
                <p className="text-textMuted">Razorpay Order / QR ID</p>
                <p className="mt-1 font-mono text-textPrimary">
                  {payment.razorpay_order_id || payment.razorpay_qr_id || '—'}
                </p>
              </div>
              <div>
                <p className="text-textMuted">Razorpay Payment ID</p>
                <p className="mt-1 font-mono text-textPrimary">{payment.razorpay_payment_id || '—'}</p>
              </div>
              <div>
                <p className="text-textMuted">Payment Method</p>
                <p className="mt-1 uppercase text-textPrimary">
                  {payment.payment_method || payment.provider}
                </p>
              </div>
              <div>
                <p className="text-textMuted">Captured At</p>
                <p className="mt-1 text-textPrimary">
                  {payment.captured_at ? formatDateTime(payment.captured_at) : '—'}
                </p>
              </div>
            </div>
          </Card>

          <Card title="Payment Attempts History">
            {attempts.length === 0 ? (
              <p className="text-xs text-textMuted">No payment attempts logged.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {attempts.map((a) => (
                  <li
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface2 p-3"
                  >
                    <div>
                      <p className="font-semibold text-textPrimary">
                        Attempt #{a.attempt_number} ·{' '}
                        <span className="font-mono">
                          {a.razorpay_order_id || a.razorpay_qr_id || '—'}
                        </span>
                      </p>
                      {a.failure_reason && <p className="text-danger">{a.failure_reason}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={statusToTone(a.status)}>{a.status}</Badge>
                      <span className="text-textMuted">{formatDateTime(a.created_at)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Refunds">
            {refunds.length === 0 ? (
              <p className="text-xs text-textMuted">No refunds issued for this transaction.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {refunds.map((rf) => (
                  <li
                    key={rf.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface2 p-3"
                  >
                    <div>
                      <p className="font-mono font-semibold text-textPrimary">
                        {rf.razorpay_refund_id || rf.id}
                      </p>
                      {rf.reason && <p className="text-textSecondary">{rf.reason}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold tabular-nums">{formatINR(rf.amount)}</span>
                      <Badge tone={statusToTone(rf.status)}>{rf.status}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Webhook Processing & Audit Trail">
            {webhooks.length === 0 && auditLogs.length === 0 ? (
              <p className="text-xs text-textMuted">No webhook events or audit logs recorded yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {webhooks.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between rounded-lg border border-border bg-surface2 p-2.5"
                  >
                    <div>
                      <span className="font-semibold text-textPrimary">Webhook: {w.event_type}</span>
                      <p className="font-mono text-[11px] text-textMuted">{w.provider_event_id}</p>
                    </div>
                    <Badge tone={statusToTone(w.processing_status)}>{w.processing_status}</Badge>
                  </div>
                ))}
                {auditLogs.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between rounded-lg border border-border bg-surface2 p-2.5"
                  >
                    <span className="text-textPrimary">Audit: {l.action}</span>
                    <span className="text-textMuted">{formatDateTime(l.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Customer & Linked Order">
            <div className="space-y-2 text-xs">
              <p className="font-semibold text-textPrimary">{payment.profiles?.full_name || '—'}</p>
              <p className="text-textSecondary">{payment.profiles?.email || '—'}</p>
              <p className="text-textMuted">{payment.profiles?.phone || '—'}</p>
              <div className="border-t border-border pt-3">
                <Link
                  to={`/admin/orders/${payment.order_id}`}
                  className="font-semibold text-accent hover:underline"
                >
                  Open Order {payment.orders?.order_number} →
                </Link>
              </div>
              {invoice && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="mt-2 w-full"
                  onClick={() => downloadInvoicePdf(invoice, payment.orders?.order_number)}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <FileDown className="h-3.5 w-3.5" /> Download Invoice ({invoice.invoice_number})
                  </span>
                </Button>
              )}
            </div>
          </Card>

          <Card title="Purchased Items Snapshot">
            <ul className="divide-y divide-border text-xs">
              {(payment.orders?.order_items || []).map((it) => (
                <li key={it.id} className="flex justify-between gap-2 py-2">
                  <span>
                    {it.product_title_snapshot} × {it.quantity}
                  </span>
                  <span className="font-semibold tabular-nums">{formatINR(it.line_total)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <Modal
        open={refundOpen}
        onClose={() => setRefundOpen(false)}
        title="Initiate Razorpay Refund"
        subtitle={`Remaining refundable balance: ${formatINR(remainingRefundable)}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRefundOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="refund-form" loading={submitting}>
              Submit Refund to Razorpay
            </Button>
          </>
        }
      >
        <form id="refund-form" onSubmit={handleRefundSubmit} className="space-y-4">
          <Input
            id="rf-amount"
            type="number"
            step="0.01"
            min="0.01"
            max={remainingRefundable}
            label="Refund Amount (INR)"
            required
            value={refundAmount}
            onChange={(e) => setRefundAmount(e.target.value)}
          />
          <Textarea
            id="rf-reason"
            label="Refund Reason"
            required
            placeholder="e.g. Customer returned item or duplicate order adjustment"
            value={refundReason}
            onChange={(e) => setRefundReason(e.target.value)}
          />
        </form>
      </Modal>
    </div>
  );
}
