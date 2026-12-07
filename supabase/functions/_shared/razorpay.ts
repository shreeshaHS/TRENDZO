const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

export function getRazorpayCredentials() {
  const keyId = (Deno.env.get('RAZORPAY_KEY_ID') || '').trim();
  const keySecret = (Deno.env.get('RAZORPAY_KEY_SECRET') || '').trim();
  const webhookSecret = (Deno.env.get('RAZORPAY_WEBHOOK_SECRET') || '').trim();
  return {
    keyId,
    keySecret,
    webhookSecret,
    isConfigured: Boolean(keyId && keySecret),
  };
}

async function razorpayFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const { keyId, keySecret, isConfigured } = getRazorpayCredentials();
  if (!isConfigured) {
    throw new Error('Razorpay server credentials are not configured.');
  }

  const auth = btoa(`${keyId}:${keySecret}`);
  const res = await fetch(`${RAZORPAY_API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      payload?.error?.description ||
      payload?.error?.reason ||
      payload?.message ||
      `Razorpay API error (${res.status})`;
    throw new Error(errMsg);
  }
  return payload as T;
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  currency?: string;
  receipt: string;
  notes?: Record<string, string>;
}) {
  return razorpayFetch<{
    id: string;
    amount: number;
    currency: string;
    receipt: string;
    status: string;
  }>('/orders', {
    method: 'POST',
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: params.currency || 'INR',
      receipt: params.receipt,
      notes: params.notes || {},
    }),
  });
}

export async function fetchRazorpayPayment(paymentId: string) {
  return razorpayFetch<{
    id: string;
    order_id: string;
    amount: number;
    currency: string;
    status: string;
    method: string;
    captured: boolean;
    error_code?: string;
    error_description?: string;
  }>(`/payments/${encodeURIComponent(paymentId)}`);
}

export async function captureRazorpayPayment(
  paymentId: string,
  amountPaise: number,
  currency = 'INR'
) {
  return razorpayFetch<{
    id: string;
    order_id: string;
    amount: number;
    currency: string;
    status: string;
    method: string;
    captured: boolean;
  }>(`/payments/${encodeURIComponent(paymentId)}/capture`, {
    method: 'POST',
    body: JSON.stringify({ amount: amountPaise, currency }),
  });
}

export async function fetchRazorpayOrderPayments(razorpayOrderId: string) {
  return razorpayFetch<{
    items: Array<{
      id: string;
      order_id: string;
      amount: number;
      currency: string;
      status: string;
      method: string;
      captured: boolean;
      error_code?: string;
      error_description?: string;
    }>;
  }>(`/orders/${encodeURIComponent(razorpayOrderId)}/payments`);
}

export async function createRazorpayRefund(params: {
  paymentId: string;
  amountPaise: number;
  notes?: Record<string, string>;
}) {
  return razorpayFetch<{
    id: string;
    payment_id: string;
    amount: number;
    currency: string;
    status: string;
  }>(`/payments/${encodeURIComponent(params.paymentId)}/refund`, {
    method: 'POST',
    body: JSON.stringify({
      amount: params.amountPaise,
      notes: params.notes || {},
    }),
  });
}

export async function createRazorpayQrCode(params: {
  amountPaise: number;
  name: string;
  description: string;
  closeByUnix: number;
  notes?: Record<string, string>;
}) {
  return razorpayFetch<{
    id: string;
    image_url: string;
    status: string;
    payment_amount: number;
    close_by: number;
  }>('/payments/qr_codes', {
    method: 'POST',
    body: JSON.stringify({
      type: 'upi_qr',
      name: params.name,
      usage: 'single_use',
      fixed_amount: true,
      payment_amount: params.amountPaise,
      description: params.description,
      close_by: params.closeByUnix,
      notes: params.notes || {},
    }),
  });
}

export async function fetchRazorpayQrPayments(qrId: string) {
  return razorpayFetch<{
    items: Array<{
      id: string;
      order_id?: string;
      amount: number;
      currency: string;
      status: string;
      method: string;
      captured: boolean;
      error_code?: string;
      error_description?: string;
    }>;
  }>(`/payments/qr_codes/${encodeURIComponent(qrId)}/payments`);
}

export async function closeRazorpayQrCode(qrId: string) {
  return razorpayFetch<{ id: string; status: string }>(
    `/payments/qr_codes/${encodeURIComponent(qrId)}/close`,
    { method: 'POST' }
  );
}
