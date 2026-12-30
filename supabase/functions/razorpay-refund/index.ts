import { buildCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { dispatchOrderEmailNotification } from '../_shared/email.ts';
import { createRazorpayRefund } from '../_shared/razorpay.ts';
import { requireAdminPermission, requireAuthenticatedUser } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed' }, 405);
  }

  try {
    const { user, serviceClient } = await requireAuthenticatedUser(req);
    await requireAdminPermission(serviceClient, user.id, 'payments.refund');

    const body = await req.json().catch(() => ({}));
    const paymentId = String(body.paymentId || '');
    const amountNum = Number(body.amount);
    const reason = String(body.reason || '').trim();
    const idempotencyKey = String(body.idempotencyKey || req.headers.get('x-idempotency-key') || '').trim() || null;

    if (!paymentId || !Number.isFinite(amountNum) || amountNum <= 0 || !reason) {
      return jsonResponse(req, { error: 'paymentId, positive amount, and reason are required.' }, 400);
    }

    if (idempotencyKey) {
      const { data: existingIdempotentRefund } = await serviceClient
        .from('refunds')
        .select('*')
        .eq('payment_id', paymentId)
        .eq('idempotency_key', idempotencyKey)
        .maybeSingle();
      if (existingIdempotentRefund) {
        return jsonResponse(req, {
          refund: existingIdempotentRefund,
          providerStatus: existingIdempotentRefund.status,
          idempotent: true,
        });
      }
    }

    const { data: payment, error: payErr } = await serviceClient
      .from('payments')
      .select('*, orders(id, order_number, customer_id)')
      .eq('id', paymentId)
      .maybeSingle();

    if (payErr || !payment) {
      return jsonResponse(req, { error: 'Payment record not found.' }, 404);
    }
    if (payment.provider !== 'razorpay' || !payment.razorpay_payment_id) {
      return jsonResponse(req, { error: 'Only verified Razorpay payments can be refunded via API.' }, 400);
    }
    if (!['paid', 'partially_refunded'].includes(payment.status)) {
      return jsonResponse(req, { error: `Cannot refund payment in "${payment.status}" state.` }, 400);
    }

    const { data: existingRefunds } = await serviceClient
      .from('refunds')
      .select('amount, status')
      .eq('payment_id', payment.id)
      .in('status', ['pending', 'processed']);

    const reservedOrRefunded = (existingRefunds || []).reduce(
      (sum: number, r: any) => sum + Number(r.amount || 0),
      0
    );
    const remaining = Number((Number(payment.amount) - reservedOrRefunded).toFixed(2));
    const requested = Number(amountNum.toFixed(2));

    if (requested > remaining) {
      return jsonResponse(
        req,
        { error: `Requested refund ₹${requested} exceeds remaining refundable balance ₹${remaining}.` },
        400
      );
    }

    const rzpRefund = await createRazorpayRefund({
      paymentId: payment.razorpay_payment_id,
      amountPaise: Math.round(requested * 100),
      notes: {
        trenzo_payment_id: payment.id,
        trenzo_order_id: payment.order_id,
        reason,
      },
    });

    const mappedStatus =
      rzpRefund.status === 'processed'
        ? 'processed'
        : rzpRefund.status === 'failed'
        ? 'failed'
        : 'pending';

    const { data: refundRecord, error: txErr } = await serviceClient.rpc('apply_refund_tx', {
      p_payment_id: payment.id,
      p_razorpay_refund_id: rzpRefund.id,
      p_amount: requested,
      p_refund_status: mappedStatus,
      p_reason: reason,
      p_actor_id: user.id,
      p_provider_ref: {
        status: rzpRefund.status,
        razorpay_refund_id: rzpRefund.id,
        idempotency_key: idempotencyKey,
      },
    });

    if (txErr) throw txErr;

    await serviceClient.from('audit_logs').insert({
      actor_id: user.id,
      actor_role: 'admin',
      action: 'payment.refund_initiated',
      entity_type: 'payment',
      entity_id: payment.id,
      metadata: {
        order_id: payment.order_id,
        razorpay_refund_id: rzpRefund.id,
        amount: requested,
        status: mappedStatus,
        reason,
      },
    });

    const custId = (payment as any).orders?.customer_id;
    const orderNumber = (payment as any).orders?.order_number || '';
    if (custId) {
      const { data: cust } = await serviceClient
        .from('profiles')
        .select('email')
        .eq('id', custId)
        .maybeSingle();
      if (cust?.email) {
        await dispatchOrderEmailNotification(serviceClient, {
          event: 'refund_status',
          recipientEmail: cust.email,
          subject: `TRENDZO Refund Update — Order ${orderNumber}`,
          textBody: `A refund of INR ${requested.toFixed(2)} (${rzpRefund.id}) for order ${orderNumber} is currently "${mappedStatus}".`,
          orderId: payment.order_id,
          orderNumber,
        });
      }
    }

    return jsonResponse(req, { refund: refundRecord, providerStatus: rzpRefund.status });
  } catch (err) {
    return jsonResponse(req, { error: (err as Error).message || 'Refund failed.' }, 400);
  }
});
