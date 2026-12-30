import { env } from '../config/env';
import { supabase } from './supabase';

let razorpayScriptPromise = null;

/**
 * Loads Razorpay Checkout browser SDK once on demand.
 */
export function loadRazorpayCheckoutScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser environment.'));
  }
  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) {
        resolve(window.Razorpay);
      } else {
        razorpayScriptPromise = null;
        reject(new Error('Razorpay SDK loaded but window.Razorpay is unavailable.'));
      }
    };
    script.onerror = () => {
      razorpayScriptPromise = null;
      reject(new Error('Failed to load Razorpay Checkout SDK. Check network connectivity.'));
    };
    document.head.appendChild(script);
  });

  return razorpayScriptPromise;
}

/**
 * Calls an authenticated Supabase Edge Function with the active customer/admin JWT.
 */
export async function invokePaymentFunction(functionName, body = {}) {
  if (!supabase || !env.functionsBaseUrl) {
    throw new Error('Supabase configuration is missing.');
  }

  const {
    data: { session },
    error: sessErr,
  } = await supabase.auth.getSession();

  if (sessErr || !session?.access_token) {
    throw new Error('Authentication session required.');
  }

  const res = await fetch(`${env.functionsBaseUrl}/${functionName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
      apikey: env.supabaseAnonKey,
    },
    body: JSON.stringify(body),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error || `Request to ${functionName} failed (${res.status}).`);
  }
  return payload;
}

export function createCheckoutOrder(payload) {
  return invokePaymentFunction('checkout-create-order', payload);
}

export function verifyRazorpayPayment(payload) {
  return invokePaymentFunction('razorpay-verify-payment', payload);
}

export function markRazorpayPaymentFailed(payload) {
  return invokePaymentFunction('checkout-create-order', {
    action: 'mark_failed',
    ...payload,
  });
}

export function initiateRazorpayRefund(payload) {
  const idempotencyKey = payload?.idempotencyKey || crypto.randomUUID();
  return invokePaymentFunction('razorpay-refund', {
    ...payload,
    idempotencyKey,
  });
}

export function reconcilePaymentOrder(payload) {
  return invokePaymentFunction('payment-reconcile', payload);
}

export function fetchGatewayHealth() {
  return invokePaymentFunction('payment-reconcile', { action: 'gateway_health' });
}

/**
 * Orchestrates Razorpay Checkout modal -> backend signature/API verification -> callback hooks.
 * Never treats the client checkout callback alone as proof of payment.
 */
export async function executeRazorpayCheckout({
  createOrderPayload,
  siteName = 'TRENDZO',
  onVerifying,
  onVerified,
  onFailed,
  onDismissed,
}) {
  const initData = await createCheckoutOrder(createOrderPayload);
  if (initData.paymentMethod === 'cod' || !initData.razorpayOrderId) {
    return initData;
  }

  const RazorpayCtor = await loadRazorpayCheckoutScript();
  const { order, razorpayOrderId, razorpayKeyId, amountPaise, currency, prefill, preferQrMethod } = initData;

  return new Promise((resolve) => {
    let settled = false;

    const rzpOptions = {
      key: razorpayKeyId,
      amount: amountPaise,
      currency: currency || 'INR',
      name: siteName,
      description: `Order ${order.order_number}`,
      order_id: razorpayOrderId,
      prefill: prefill || {},
      theme: { color: '#FF6A1A' },
      ...(preferQrMethod
        ? {
            config: {
              display: {
                blocks: {
                  upi: {
                    name: 'Pay via UPI / QR Code',
                    instruments: [{ method: 'upi' }],
                  },
                },
                sequence: ['block.upi'],
                preferences: { show_default_blocks: true },
              },
            },
          }
        : {}),
      handler: async (response) => {
        settled = true;
        try {
          onVerifying?.(order);
          const verifyRes = await verifyRazorpayPayment({
            orderId: order.id,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
          onVerified?.(verifyRes);
          resolve({ status: 'verified', order: verifyRes.order || order, invoice: verifyRes.invoice });
        } catch (err) {
          await markRazorpayPaymentFailed({
            orderId: order.id,
            razorpayOrderId,
            razorpayPaymentId: response.razorpay_payment_id,
            reason: err.message,
            status: 'failed',
          }).catch(() => {});
          onFailed?.({ order, razorpayOrderId, error: err.message });
          resolve({ status: 'failed', order, razorpayOrderId, error: err.message });
        }
      },
      modal: {
        ondismiss: async () => {
          if (settled) return;
          settled = true;
          await markRazorpayPaymentFailed({
            orderId: order.id,
            razorpayOrderId,
            reason: 'Checkout dismissed by customer',
            status: 'cancelled',
          }).catch(() => {});
          onDismissed?.({ order, razorpayOrderId });
          resolve({ status: 'cancelled', order, razorpayOrderId });
        },
      },
    };

    const rzp = new RazorpayCtor(rzpOptions);

    rzp.on('payment.failed', async (errEvent) => {
      if (settled) return;
      settled = true;
      const errInfo = errEvent?.error || {};
      await markRazorpayPaymentFailed({
        orderId: order.id,
        razorpayOrderId,
        razorpayPaymentId: errInfo.metadata?.payment_id || null,
        failureCode: errInfo.code || null,
        reason: errInfo.description || 'Payment failed at Razorpay',
        status: 'failed',
      }).catch(() => {});
      onFailed?.({
        order,
        razorpayOrderId,
        error: errInfo.description || 'Payment failed at gateway. Please retry.',
      });
      resolve({
        status: 'failed',
        order,
        razorpayOrderId,
        error: errInfo.description || 'Payment failed at gateway.',
      });
    });

    rzp.open();
  });
}
