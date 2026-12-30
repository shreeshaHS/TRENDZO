import { buildCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { verifyRazorpaySignature } from '../_shared/crypto.ts';
import { dispatchOrderEmailNotification } from '../_shared/email.ts';
import {
  captureRazorpayPayment,
  fetchRazorpayPayment,
  fetchRazorpayQrPayments,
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
    const { user, serviceClient } = await requireAuthenticatedUser(req);
    const body = await req.json().catch(() => ({}));
    const {
      orderId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      razorpayQrId,
    } = body as Record<string, string>;

    if (!orderId) {
      return jsonResponse(req, { error: 'orderId is required.' }, 400);
    }

    const { keySecret, isConfigured } = getRazorpayCredentials();
    if (!isConfigured) {
      return jsonResponse(req, { error: 'Razorpay credentials are missing on the server.' }, 503);
    }

    const { data: order, error: ordErr } = await serviceClient
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle();

    if (ordErr || !order || order.customer_id !== user.id) {
      return jsonResponse(req, { error: 'Order not found or unauthorized.' }, 404);
    }

    const expectedPaise = Math.round(Number(order.grand_total) * 100);

    // Branch A: Dynamic Razorpay UPI QR verification (checked directly via Razorpay QR API)
    if (razorpayQrId) {
      if (order.payment_status === 'paid') {
        const { data: existingInv } = await serviceClient
          .from('invoices')
          .select('id, invoice_number')
          .eq('order_id', order.id)
          .maybeSingle();
        return jsonResponse(req, { verified: true, order, invoice: existingInv || null });
      }

      const { data: qrPayRow } = await serviceClient
        .from('payments')
        .select('id')
        .eq('order_id', order.id)
        .eq('razorpay_qr_id', razorpayQrId)
        .maybeSingle();

      if (!qrPayRow) {
        return jsonResponse(req, { error: 'Razorpay QR reference does not belong to this order.' }, 400);
      }

      const qrList = await fetchRazorpayQrPayments(razorpayQrId);
      const qrItems = qrList.items || [];
      let settledQrPay = qrItems.find(
        (p) =>
          (p.status === 'captured' || p.captured) &&
          Number(p.amount) === expectedPaise &&
          String(p.currency || 'INR').toUpperCase() === 'INR'
      );

      if (!settledQrPay) {
        const authQrPay = qrItems.find(
          (p) =>
            p.status === 'authorized' &&
            Number(p.amount) === expectedPaise &&
            String(p.currency || 'INR').toUpperCase() === 'INR'
        );
        if (authQrPay) {
          settledQrPay = await captureRazorpayPayment(authQrPay.id, expectedPaise, 'INR');
        }
      }

      if (!settledQrPay) {
        return jsonResponse(req, { verified: false, status: 'awaiting_payment' });
      }

      const { data: confirmedOrder, error: confirmErr } = await serviceClient.rpc(
        'confirm_razorpay_payment_tx',
        {
          p_order_id: order.id,
          p_razorpay_order_id: settledQrPay.order_id || null,
          p_razorpay_payment_id: settledQrPay.id,
          p_payment_method: settledQrPay.method || 'qr_code',
          p_amount: Number(order.grand_total),
          p_signature_verified: true,
          p_provider_metadata: {
            qr_id: razorpayQrId,
            razorpay_status: settledQrPay.status,
            method: settledQrPay.method || 'upi',
          },
          p_source: 'verify_qr_api',
          p_razorpay_qr_id: razorpayQrId,
        }
      );

      if (confirmErr) throw confirmErr;

      const { data: invoice } = await serviceClient
        .from('invoices')
        .select('id, invoice_number')
        .eq('order_id', order.id)
        .maybeSingle();

      await serviceClient.from('notifications').insert({
        title: 'Paid Order Confirmed (QR)',
        message: `Order ${order.order_number} paid via UPI QR (₹${Number(order.grand_total).toFixed(2)}).`,
        severity: 'info',
        entity_type: 'order',
        entity_id: order.id,
        action_url: `/admin/orders/${order.id}`,
      });

      if (user.email) {
        await dispatchOrderEmailNotification(serviceClient, {
          event: 'payment_confirmation',
          recipientEmail: user.email,
          subject: `TRENDZO Payment & Order Confirmed — ${order.order_number}`,
          textBody: `Your UPI QR payment (${settledQrPay.id}) of INR ${Number(order.grand_total).toFixed(2)} for order ${order.order_number} is verified.${
            invoice?.invoice_number ? ` Invoice ${invoice.invoice_number} is ready in My Orders.` : ''
          }`,
          orderId: order.id,
          orderNumber: order.order_number,
        });
      }

      return jsonResponse(req, {
        verified: true,
        order: confirmedOrder || order,
        invoice: invoice || null,
      });
    }

    // Branch B: Standard Razorpay Checkout signature + API verification
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return jsonResponse(req, { error: 'Missing required payment verification parameters.' }, 400);
    }

    const { data: knownPay } = await serviceClient
      .from('payments')
      .select('id, status')
      .eq('order_id', order.id)
      .eq('razorpay_order_id', razorpayOrderId)
      .maybeSingle();

    if (order.razorpay_order_id !== razorpayOrderId && !knownPay) {
      return jsonResponse(req, { error: 'Razorpay order reference mismatch.' }, 400);
    }

    if (order.payment_status === 'paid' && order.razorpay_payment_id === razorpayPaymentId) {
      const { data: existingInv } = await serviceClient
        .from('invoices')
        .select('id, invoice_number')
        .eq('order_id', order.id)
        .maybeSingle();
      return jsonResponse(req, { verified: true, order, invoice: existingInv || null });
    }

    const signatureValid = await verifyRazorpaySignature(
      keySecret,
      `${razorpayOrderId}|${razorpayPaymentId}`,
      razorpaySignature
    );
    if (!signatureValid) {
      await serviceClient.rpc('mark_razorpay_payment_failed_tx', {
        p_order_id: order.id,
        p_razorpay_order_id: razorpayOrderId,
        p_razorpay_payment_id: razorpayPaymentId,
        p_failure_code: 'SIGNATURE_MISMATCH',
        p_failure_reason: 'Payment signature verification failed.',
        p_target_status: 'failed',
      });
      return jsonResponse(req, { error: 'Payment signature verification failed.' }, 400);
    }

    let rzpPayment = await fetchRazorpayPayment(razorpayPaymentId);

    if (rzpPayment.order_id !== razorpayOrderId) {
      return jsonResponse(req, { error: 'Payment does not belong to the expected Razorpay order.' }, 400);
    }

    if (Number(rzpPayment.amount) !== expectedPaise) {
      return jsonResponse(req, { error: 'Paid amount does not match internal order total.' }, 400);
    }

    if (String(rzpPayment.currency || '').toUpperCase() !== 'INR') {
      return jsonResponse(req, { error: 'Currency mismatch.' }, 400);
    }

    if (rzpPayment.status === 'authorized' && !rzpPayment.captured) {
      rzpPayment = await captureRazorpayPayment(razorpayPaymentId, expectedPaise, 'INR');
    }

    if (rzpPayment.status !== 'captured' && !rzpPayment.captured) {
      return jsonResponse(
        req,
        { error: `Payment is in "${rzpPayment.status}" state and not yet captured.` },
        409
      );
    }

    const { data: confirmedOrder, error: confirmErr } = await serviceClient.rpc(
      'confirm_razorpay_payment_tx',
      {
        p_order_id: order.id,
        p_razorpay_order_id: razorpayOrderId,
        p_razorpay_payment_id: razorpayPaymentId,
        p_payment_method: rzpPayment.method || 'razorpay',
        p_amount: Number(order.grand_total),
        p_signature_verified: true,
        p_provider_metadata: {
          razorpay_status: rzpPayment.status,
          method: rzpPayment.method,
          captured: rzpPayment.captured,
        },
        p_source: 'verify_api',
      }
    );

    if (confirmErr) throw confirmErr;

    const { data: invoice } = await serviceClient
      .from('invoices')
      .select('id, invoice_number')
      .eq('order_id', order.id)
      .maybeSingle();

    await serviceClient.from('notifications').insert({
      title: 'Paid Order Confirmed',
      message: `Order ${order.order_number} verified via ${rzpPayment.method || 'Razorpay'} (₹${Number(order.grand_total).toFixed(2)}).`,
      severity: 'info',
      entity_type: 'order',
      entity_id: order.id,
      action_url: `/admin/orders/${order.id}`,
    });

    if (user.email) {
      await dispatchOrderEmailNotification(serviceClient, {
        event: 'payment_confirmation',
        recipientEmail: user.email,
        subject: `TRENDZO Payment & Order Confirmed — ${order.order_number}`,
        textBody: `Your payment (${razorpayPaymentId}) of INR ${Number(order.grand_total).toFixed(2)} for order ${order.order_number} is verified.${
          invoice?.invoice_number ? ` Invoice ${invoice.invoice_number} is ready in My Orders.` : ''
        }`,
        orderId: order.id,
        orderNumber: order.order_number,
      });
    }

    return jsonResponse(req, {
      verified: true,
      order: confirmedOrder || order,
      invoice: invoice || null,
    });
  } catch (err) {
    return jsonResponse(req, { error: (err as Error).message || 'Verification failed.' }, 400);
  }
});
