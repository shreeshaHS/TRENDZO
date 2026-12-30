import { verifyRazorpaySignature } from '../_shared/crypto.ts';
import { dispatchOrderEmailNotification } from '../_shared/email.ts';
import { getRazorpayCredentials } from '../_shared/razorpay.ts';
import { getServiceSupabase } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let eventLogId: string | null = null;
  const serviceClient = getServiceSupabase();

  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-razorpay-signature') || '';
    const eventIdHeader = req.headers.get('x-razorpay-event-id') || '';

    const { webhookSecret } = getRazorpayCredentials();
    if (!webhookSecret) {
      return new Response(JSON.stringify({ error: 'Webhook secret not configured.' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const sigOk = await verifyRazorpaySignature(webhookSecret, rawBody, signature);
    if (!sigOk) {
      return new Response(JSON.stringify({ error: 'Invalid webhook signature.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const payload = JSON.parse(rawBody);
    const eventType = String(payload?.event || '');
    const payEntity = payload?.payload?.payment?.entity || null;
    const ordEntity = payload?.payload?.order?.entity || null;
    const qrEntity = payload?.payload?.qr_code?.entity || null;
    const refEntity = payload?.payload?.refund?.entity || null;

    const rzpOrderId = payEntity?.order_id || ordEntity?.id || null;
    const rzpQrId = qrEntity?.id || null;
    const rzpPaymentId = payEntity?.id || refEntity?.payment_id || null;
    const providerEventId =
      eventIdHeader ||
      `${eventType}:${rzpPaymentId || rzpQrId || rzpOrderId || payload?.created_at || crypto.randomUUID()}`;

    const { data: existingEvent } = await serviceClient
      .from('webhook_events')
      .select('*')
      .eq('provider', 'razorpay')
      .eq('provider_event_id', providerEventId)
      .maybeSingle();

    if (existingEvent) {
      if (existingEvent.processing_status === 'processed' || existingEvent.processing_status === 'ignored') {
        return new Response(JSON.stringify({ ok: true, duplicate: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      eventLogId = existingEvent.id;
      await serviceClient
        .from('webhook_events')
        .update({ retry_count: (existingEvent.retry_count || 0) + 1 })
        .eq('id', existingEvent.id);
    } else {
      const { data: insertedEvent, error: insEventErr } = await serviceClient
        .from('webhook_events')
        .insert({
          provider: 'razorpay',
          provider_event_id: providerEventId,
          event_type: eventType,
          razorpay_order_id: rzpOrderId,
          razorpay_payment_id: rzpPaymentId,
          processing_status: 'received',
        })
        .select('id')
        .single();
      if (insEventErr) throw insEventErr;
      eventLogId = insertedEvent?.id || null;
    }

    let finalStatus: 'processed' | 'ignored' = 'ignored';

    if (
      eventType === 'payment.captured' ||
      eventType === 'order.paid' ||
      eventType === 'payment.authorized' ||
      eventType === 'qr_code.credited'
    ) {
      let order: any = null;
      if (rzpQrId) {
        const { data: qrPayLookup } = await serviceClient
          .from('payments')
          .select('order_id, orders(*)')
          .eq('razorpay_qr_id', rzpQrId)
          .maybeSingle();
        order = (qrPayLookup as any)?.orders || null;
      }
      if (!order && rzpOrderId) {
        const { data: payLookup } = await serviceClient
          .from('payments')
          .select('order_id, orders(*)')
          .eq('razorpay_order_id', rzpOrderId)
          .maybeSingle();
        order = (payLookup as any)?.orders || null;
      }
      if (!order && rzpOrderId) {
        const { data: directOrd } = await serviceClient
          .from('orders')
          .select('*')
          .eq('razorpay_order_id', rzpOrderId)
          .maybeSingle();
        order = directOrd;
      }
      if (!order && qrEntity?.notes?.trenzo_order_id) {
        const { data: notedOrd } = await serviceClient
          .from('orders')
          .select('*')
          .eq('id', qrEntity.notes.trenzo_order_id)
          .maybeSingle();
        order = notedOrd;
      }

      if (order && payEntity && rzpPaymentId) {
        const expectedPaise = Math.round(Number(order.grand_total) * 100);
        const paidPaise = Number(payEntity.amount || 0);
        const currencyOk = String(payEntity.currency || 'INR').toUpperCase() === 'INR';

        if (paidPaise === expectedPaise && currencyOk) {
          if (eventType === 'payment.authorized' && !payEntity.captured) {
            const { error: authPayErr } = await serviceClient
              .from('payments')
              .update({
                razorpay_payment_id: rzpPaymentId,
                payment_method: payEntity.method || null,
                status: 'authorized',
              })
              .eq('order_id', order.id)
              .neq('status', 'paid');
            if (authPayErr) throw authPayErr;
            const { error: authOrdErr } = await serviceClient
              .from('orders')
              .update({ payment_status: 'authorized', razorpay_payment_id: rzpPaymentId })
              .eq('id', order.id)
              .eq('payment_status', 'pending');
            if (authOrdErr) throw authOrdErr;
            finalStatus = 'processed';
          } else {
            const { error: confirmErr } = await serviceClient.rpc('confirm_razorpay_payment_tx', {
              p_order_id: order.id,
              p_razorpay_order_id: rzpOrderId || order.razorpay_order_id || null,
              p_razorpay_payment_id: rzpPaymentId,
              p_payment_method: payEntity.method || (rzpQrId ? 'qr_code' : 'razorpay'),
              p_amount: Number(order.grand_total),
              p_signature_verified: true,
              p_provider_metadata: {
                webhook_event: eventType,
                method: payEntity.method,
                qr_id: rzpQrId || undefined,
              },
              p_source: `webhook:${eventType}`,
              p_razorpay_qr_id: rzpQrId,
            });
            if (confirmErr) throw confirmErr;
            finalStatus = 'processed';
          }
        }
      }
    } else if (eventType === 'payment.failed') {
      if (rzpOrderId) {
        const { data: payLookup } = await serviceClient
          .from('payments')
          .select('order_id')
          .eq('razorpay_order_id', rzpOrderId)
          .maybeSingle();
        if (payLookup?.order_id) {
          const { error: failErr } = await serviceClient.rpc('mark_razorpay_payment_failed_tx', {
            p_order_id: payLookup.order_id,
            p_razorpay_order_id: rzpOrderId,
            p_razorpay_payment_id: rzpPaymentId,
            p_failure_code: payEntity?.error_code || 'PAYMENT_FAILED',
            p_failure_reason: payEntity?.error_description || 'Payment failed at provider.',
            p_target_status: 'failed',
          });
          if (failErr) throw failErr;
          finalStatus = 'processed';
        }
      }
    } else if (eventType === 'refund.created' || eventType === 'refund.processed' || eventType === 'refund.failed') {
      if (refEntity?.id && refEntity?.payment_id) {
        const { data: payRow } = await serviceClient
          .from('payments')
          .select('id, order_id, orders(order_number, customer_id)')
          .eq('razorpay_payment_id', refEntity.payment_id)
          .maybeSingle();

        if (payRow) {
          const mappedStatus =
            eventType === 'refund.processed' || refEntity.status === 'processed'
              ? 'processed'
              : eventType === 'refund.failed' || refEntity.status === 'failed'
              ? 'failed'
              : 'pending';

          const { error: refundTxErr } = await serviceClient.rpc('apply_refund_tx', {
            p_payment_id: payRow.id,
            p_razorpay_refund_id: refEntity.id,
            p_amount: Number((Number(refEntity.amount || 0) / 100).toFixed(2)),
            p_refund_status: mappedStatus,
            p_reason: refEntity.notes?.reason || null,
            p_actor_id: null,
            p_provider_ref: { webhook_event: eventType, status: refEntity.status },
          });
          if (refundTxErr) throw refundTxErr;

          const ordInfo = (payRow as any).orders;
          if (mappedStatus === 'processed' && ordInfo?.customer_id) {
            const { data: cust } = await serviceClient
              .from('profiles')
              .select('email')
              .eq('id', ordInfo.customer_id)
              .maybeSingle();
            if (cust?.email) {
              await dispatchOrderEmailNotification(serviceClient, {
                event: 'refund_status',
                recipientEmail: cust.email,
                subject: `TRENDZO Refund Processed — Order ${ordInfo.order_number}`,
                textBody: `Your refund (${refEntity.id}) of INR ${(Number(refEntity.amount || 0) / 100).toFixed(2)} for order ${ordInfo.order_number} has been processed.`,
                orderId: payRow.order_id,
                orderNumber: ordInfo.order_number,
              });
            }
          }
          finalStatus = 'processed';
        }
      }
    }

    if (eventLogId) {
      await serviceClient
        .from('webhook_events')
        .update({
          processing_status: finalStatus,
          error_message: null,
          processed_at: new Date().toISOString(),
        })
        .eq('id', eventLogId);
    }

    return new Response(JSON.stringify({ ok: true, status: finalStatus }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    if (eventLogId) {
      await serviceClient
        .from('webhook_events')
        .update({
          processing_status: 'failed',
          error_message: (err as Error).message,
        })
        .eq('id', eventLogId);
    }
    return new Response(JSON.stringify({ error: (err as Error).message || 'Webhook error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
