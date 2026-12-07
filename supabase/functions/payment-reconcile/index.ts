import { buildCorsHeaders, getAllowedOrigins, jsonResponse } from '../_shared/cors.ts';
import { getSmtpConfig } from '../_shared/email.ts';
import {
  captureRazorpayPayment,
  fetchRazorpayOrderPayments,
  fetchRazorpayQrPayments,
  getRazorpayCredentials,
} from '../_shared/razorpay.ts';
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
    await requireAdminPermission(serviceClient, user.id, 'payments.read');

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'reconcile_order');

    const rzp = getRazorpayCredentials();
    const smtp = getSmtpConfig();

    if (action === 'gateway_health') {
      // Sync non-secret readiness booleans without exposing secret values
      await serviceClient
        .from('website_settings')
        .update({
          razorpay_secret_configured: Boolean(rzp.keyId && rzp.keySecret),
          razorpay_webhook_configured: Boolean(rzp.webhookSecret),
          smtp_secret_configured: Boolean(smtp.isConfigured),
        })
        .eq('setting_key', 'global');

      return jsonResponse(req, {
        razorpayKeyIdConfigured: Boolean(rzp.keyId),
        razorpayKeySecretConfigured: Boolean(rzp.keySecret),
        razorpayWebhookConfigured: Boolean(rzp.webhookSecret),
        smtpConfigured: Boolean(smtp.isConfigured),
        allowedOrigins: getAllowedOrigins(),
        mode: rzp.keyId.startsWith('rzp_live_') ? 'live' : rzp.keyId ? 'test' : 'unconfigured',
      });
    }

    const orderId = String(body.orderId || '');
    if (!orderId) {
      return jsonResponse(req, { error: 'orderId is required for reconciliation.' }, 400);
    }

    const { data: order, error: ordErr } = await serviceClient
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle();

    if (ordErr || !order) {
      return jsonResponse(req, { error: 'Order not found.' }, 404);
    }
    if (order.payment_status === 'paid') {
      return jsonResponse(req, { reconciled: true, alreadyPaid: true, order });
    }

    const { data: latestQrPayment } = await serviceClient
      .from('payments')
      .select('razorpay_qr_id')
      .eq('order_id', order.id)
      .not('razorpay_qr_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const qrId = latestQrPayment?.razorpay_qr_id || null;
    if (!order.razorpay_order_id && !qrId) {
      return jsonResponse(req, { error: 'Order has no Razorpay order or QR reference to reconcile.' }, 400);
    }

    const expectedPaise = Math.round(Number(order.grand_total) * 100);
    const items = [];
    if (order.razorpay_order_id) {
      const list = await fetchRazorpayOrderPayments(order.razorpay_order_id);
      items.push(...(list.items || []));
    }
    if (qrId) {
      const qrList = await fetchRazorpayQrPayments(qrId);
      items.push(...(qrList.items || []));
    }

    const capturedPay = items.find(
      (p) => (p.status === 'captured' || p.captured) && Number(p.amount) === expectedPaise
    );
    const authorizedPay = items.find(
      (p) => p.status === 'authorized' && Number(p.amount) === expectedPaise
    );

    let settled = capturedPay;
    if (!settled && authorizedPay) {
      settled = await captureRazorpayPayment(authorizedPay.id, expectedPaise, 'INR');
    }

    if (settled) {
      const { data: confirmedOrder, error: confirmErr } = await serviceClient.rpc(
        'confirm_razorpay_payment_tx',
        {
          p_order_id: order.id,
          p_razorpay_order_id: settled.order_id || order.razorpay_order_id || null,
          p_razorpay_payment_id: settled.id,
          p_payment_method: settled.method || (qrId ? 'upi' : 'razorpay'),
          p_amount: Number(order.grand_total),
          p_signature_verified: true,
          p_provider_metadata: { reconciled: true, method: settled.method, qrId },
          p_source: 'admin_reconcile',
          p_razorpay_qr_id: qrId,
        }
      );
      if (confirmErr) throw confirmErr;
      return jsonResponse(req, { reconciled: true, status: 'paid', order: confirmedOrder || order });
    }

    const failedPay = items.find((p) => p.status === 'failed');
    if (failedPay) {
      await serviceClient.rpc('mark_razorpay_payment_failed_tx', {
        p_order_id: order.id,
        p_razorpay_order_id: order.razorpay_order_id || null,
        p_razorpay_payment_id: failedPay.id,
        p_failure_code: failedPay.error_code || 'FAILED',
        p_failure_reason: failedPay.error_description || 'Failed at Razorpay',
        p_target_status: 'failed',
        p_razorpay_qr_id: qrId,
      });
      return jsonResponse(req, { reconciled: true, status: 'failed' });
    }

    return jsonResponse(req, { reconciled: false, status: 'pending', attemptsFound: items.length });
  } catch (err) {
    return jsonResponse(req, { error: (err as Error).message || 'Reconciliation failed.' }, 400);
  }
});
