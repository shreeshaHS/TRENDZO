import { buildCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { dispatchOrderEmailNotification } from '../_shared/email.ts';
import {
  closeRazorpayQrCode,
  createRazorpayOrder,
  createRazorpayQrCode,
  getRazorpayCredentials,
} from '../_shared/razorpay.ts';
import { requireAuthenticatedUser } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed' }, 405);
  }

  try {
    const { user, userClient, serviceClient } = await requireAuthenticatedUser(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'create');

    if (action === 'mark_failed') {
      const orderId = String(body.orderId || '');
      const razorpayOrderId = body.razorpayOrderId ? String(body.razorpayOrderId) : null;
      const razorpayQrId = body.razorpayQrId ? String(body.razorpayQrId) : null;
      const reason = String(body.reason || 'Cancelled or failed at checkout');
      const targetStatus = body.status === 'cancelled' ? 'cancelled' : 'failed';

      if (!orderId || (!razorpayOrderId && !razorpayQrId)) {
        return jsonResponse(
          req,
          { error: 'orderId and either razorpayOrderId or razorpayQrId are required.' },
          400
        );
      }

      const { data: ord } = await serviceClient
        .from('orders')
        .select('id, customer_id, order_number, payment_status')
        .eq('id', orderId)
        .maybeSingle();

      if (!ord || ord.customer_id !== user.id) {
        return jsonResponse(req, { error: 'Order not found or unauthorized.' }, 404);
      }

      if (razorpayQrId && ord.payment_status !== 'paid') {
        await closeRazorpayQrCode(razorpayQrId).catch(() => {});
      }

      const { error: failTxErr } = await serviceClient.rpc('mark_razorpay_payment_failed_tx', {
        p_order_id: orderId,
        p_razorpay_order_id: razorpayOrderId,
        p_razorpay_payment_id: body.razorpayPaymentId || null,
        p_failure_code: body.failureCode || null,
        p_failure_reason: reason,
        p_target_status: targetStatus,
        p_razorpay_qr_id: razorpayQrId,
      });
      if (failTxErr) throw failTxErr;

      if (targetStatus === 'failed' && user.email) {
        await dispatchOrderEmailNotification(serviceClient, {
          event: 'payment_failed',
          recipientEmail: user.email,
          subject: `TRENDZO Payment Incomplete — Order ${ord.order_number}`,
          textBody: `Your payment for order ${ord.order_number} could not be completed (${reason}). You can safely retry payment from My Orders.`,
          orderId: ord.id,
          orderNumber: ord.order_number,
        });
      }

      return jsonResponse(req, { recorded: true, status: targetStatus });
    }

    const requestedMethod = String(body.paymentMethod || 'razorpay').toLowerCase();
    if (!['razorpay', 'razorpay_qr', 'cod'].includes(requestedMethod)) {
      return jsonResponse(req, { error: 'Invalid payment method.' }, 400);
    }

    // Opportunistically expire unpaid Razorpay holds older than 30 min so stock/coupons recover
    try {
      await serviceClient.rpc('release_expired_unpaid_orders', { p_expiry_minutes: 30 });
    } catch {
      // Ignore if cleanup RPC is unavailable
    }

    const dbOrderPaymentMethod = requestedMethod === 'cod' ? 'cod' : 'razorpay';
    let order: any = null;

    if (body.orderId) {
      const { data: existingOrder, error: ordErr } = await serviceClient
        .from('orders')
        .select('*')
        .eq('id', body.orderId)
        .maybeSingle();

      if (ordErr || !existingOrder || existingOrder.customer_id !== user.id) {
        return jsonResponse(req, { error: 'Order not found or unauthorized.' }, 404);
      }
      if (existingOrder.payment_status === 'paid') {
        return jsonResponse(req, { error: 'This order has already been paid.' }, 400);
      }
      if (existingOrder.status === 'cancelled' || existingOrder.status === 'returned') {
        return jsonResponse(req, { error: `Cannot pay for a ${existingOrder.status} order.` }, 400);
      }
      if (existingOrder.payment_method !== dbOrderPaymentMethod) {
        return jsonResponse(
          req,
          { error: `Order is locked to "${existingOrder.payment_method}" payment method.` },
          400
        );
      }
      order = existingOrder;
    } else {
      const addressId = body.addressId;
      if (!addressId) {
        return jsonResponse(req, { error: 'Delivery address is required.' }, 400);
      }

      const { data: placedOrder, error: placeErr } = await userClient.rpc('place_customer_order', {
        p_address_id: addressId,
        p_coupon_code: body.couponCode || null,
        p_idempotency_key: body.idempotencyKey || null,
        p_payment_method: dbOrderPaymentMethod,
      });

      if (placeErr || !placedOrder) {
        return jsonResponse(req, { error: placeErr?.message || 'Unable to create order.' }, 400);
      }
      order = placedOrder;
    }

    if (requestedMethod === 'cod') {
      if (user.email) {
        await dispatchOrderEmailNotification(serviceClient, {
          event: 'order_confirmation',
          recipientEmail: user.email,
          subject: `TRENDZO Order Confirmed (COD) — ${order.order_number}`,
          textBody: `Thank you for shopping with TRENDZO! Your Cash on Delivery order ${order.order_number} for INR ${Number(order.grand_total).toFixed(2)} has been placed.`,
          orderId: order.id,
          orderNumber: order.order_number,
        });
      }
      return jsonResponse(req, { paymentMethod: 'cod', order });
    }

    const creds = getRazorpayCredentials();
    if (!creds.isConfigured) {
      return jsonResponse(
        req,
        { error: 'Razorpay is not configured on the server yet.', orderId: order.id, order },
        503
      );
    }

    const amountPaise = Math.round(Number(order.grand_total) * 100);
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
      return jsonResponse(req, { error: 'Order payable amount must be greater than zero for Razorpay.' }, 400);
    }

    const { data: maxAttemptRow } = await serviceClient
      .from('payment_attempts')
      .select('attempt_number')
      .eq('order_id', order.id)
      .order('attempt_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    const attemptNumber = Number(maxAttemptRow?.attempt_number || 0) + 1;

    const { data: profile } = await serviceClient
      .from('profiles')
      .select('full_name, email, phone')
      .eq('id', user.id)
      .maybeSingle();

    const prefill = {
      name: profile?.full_name || order.shipping_address_snapshot?.recipient_name || '',
      email: profile?.email || user.email || '',
      contact: profile?.phone || order.shipping_address_snapshot?.phone || '',
    };

    // Dynamic UPI QR attempt if requested
    if (requestedMethod === 'razorpay_qr') {
      try {
        const closeByUnix = Math.floor(Date.now() / 1000) + 15 * 60;
        const qr = await createRazorpayQrCode({
          amountPaise,
          name: `TRENDZO ${order.order_number}`,
          description: `Order ${order.order_number}`,
          closeByUnix,
          notes: {
            trenzo_order_id: order.id,
            trenzo_order_number: order.order_number,
            customer_id: user.id,
          },
        });

        const { data: paymentRow, error: payInsertErr } = await serviceClient
          .from('payments')
          .insert({
            order_id: order.id,
            customer_id: user.id,
            provider: 'razorpay',
            razorpay_qr_id: qr.id,
            amount: order.grand_total,
            currency: 'INR',
            payment_method: 'qr_code',
            status: 'pending',
            provider_metadata: { attempt_number: attemptNumber, qr_image_url: qr.image_url, close_by: qr.close_by },
          })
          .select('*')
          .single();

        if (payInsertErr) throw payInsertErr;

        await serviceClient.from('payment_attempts').insert({
          order_id: order.id,
          payment_id: paymentRow.id,
          attempt_number: attemptNumber,
          razorpay_qr_id: qr.id,
          amount: order.grand_total,
          status: 'created',
        });

        await serviceClient
          .from('orders')
          .update({
            payment_method: 'razorpay',
            payment_status: order.payment_status === 'failed' ? 'pending' : order.payment_status,
          })
          .eq('id', order.id);

        return jsonResponse(req, {
          paymentMethod: 'razorpay_qr',
          mode: 'dynamic_qr',
          order,
          qrCode: {
            id: qr.id,
            imageUrl: qr.image_url,
            amountPaise: qr.payment_amount || amountPaise,
            closeBy: qr.close_by || closeByUnix,
          },
        });
      } catch (qrErr) {
        // Fallback gracefully to Razorpay Standard Checkout (which displays built-in UPI QR on desktop)
        console.warn('Standalone QR API unavailable, falling back to Standard Checkout UPI QR:', (qrErr as Error).message);
      }
    }

    // Standard Razorpay Order creation
    const rzpOrder = await createRazorpayOrder({
      amountPaise,
      currency: 'INR',
      receipt: order.order_number,
      notes: {
        trenzo_order_id: order.id,
        trenzo_order_number: order.order_number,
        customer_id: user.id,
      },
    });

    const { data: paymentRow, error: payInsertErr } = await serviceClient
      .from('payments')
      .insert({
        order_id: order.id,
        customer_id: user.id,
        provider: 'razorpay',
        razorpay_order_id: rzpOrder.id,
        amount: order.grand_total,
        currency: 'INR',
        payment_method: requestedMethod === 'razorpay_qr' ? 'upi' : null,
        status: 'pending',
        provider_metadata: { attempt_number: attemptNumber, receipt: rzpOrder.receipt },
      })
      .select('*')
      .single();

    if (payInsertErr) throw payInsertErr;

    await serviceClient.from('payment_attempts').insert({
      order_id: order.id,
      payment_id: paymentRow.id,
      attempt_number: attemptNumber,
      razorpay_order_id: rzpOrder.id,
      amount: order.grand_total,
      status: 'created',
    });

    await serviceClient
      .from('orders')
      .update({
        payment_method: 'razorpay',
        razorpay_order_id: rzpOrder.id,
        payment_status: order.payment_status === 'failed' ? 'pending' : order.payment_status,
      })
      .eq('id', order.id);

    return jsonResponse(req, {
      paymentMethod: 'razorpay',
      preferQrMethod: requestedMethod === 'razorpay_qr',
      order: { ...order, razorpay_order_id: rzpOrder.id },
      razorpayOrderId: rzpOrder.id,
      razorpayKeyId: creds.keyId,
      amountPaise: rzpOrder.amount,
      currency: rzpOrder.currency,
      prefill,
    });
  } catch (err) {
    return jsonResponse(req, { error: (err as Error).message || 'Checkout initialization failed.' }, 400);
  }
});
