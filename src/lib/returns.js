import { supabase } from './supabase';

export const RETURN_REASONS = [
  { code: 'damaged', label: 'Damaged product or packaging arrived' },
  { code: 'defective', label: 'Product defective / not working properly' },
  { code: 'wrong_item', label: 'Wrong item, color, or variant delivered' },
  { code: 'size_fit', label: 'Size or fit mismatch' },
  { code: 'quality_issue', label: 'Product quality not as expected' },
  { code: 'no_longer_needed', label: 'No longer needed' },
  { code: 'other', label: 'Other reason' },
];

export const RETURN_STATUS_LABELS = {
  requested: 'Requested',
  approved: 'Approved',
  rejected: 'Rejected',
  pickup_scheduled: 'Pickup Scheduled',
  received: 'Received at Warehouse',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
};

export function formatReturnReason(code) {
  return RETURN_REASONS.find((r) => r.code === code)?.label || String(code || 'Other');
}

/**
 * Evaluates whether a delivered order is eligible for customer return submission.
 */
export function evaluateOrderReturnEligibility({
  order,
  shipments = [],
  history = [],
  existingRequests = [],
  settings = null,
  now = new Date(),
}) {
  if (!order) return { eligible: false, reason: 'Order unavailable.' };

  if (settings && settings.returns_enabled === false) {
    return { eligible: false, reason: 'Online return requests are currently disabled. Contact support.' };
  }

  const activeRequest = (existingRequests || []).find(
    (r) => !['rejected', 'cancelled'].includes(String(r.status || '').toLowerCase())
  );
  if (activeRequest) {
    return {
      eligible: false,
      activeRequest,
      reason: `Active return ${activeRequest.request_number} is currently ${RETURN_STATUS_LABELS[activeRequest.status] || activeRequest.status}.`,
    };
  }

  if (order.status !== 'delivered') {
    return {
      eligible: false,
      reason:
        order.status === 'returned'
          ? 'This order has already been returned.'
          : 'Return requests become available once your order is delivered.',
    };
  }

  const windowDays = Math.max(0, Number(settings?.return_window_days ?? 7));
  if (windowDays <= 0) {
    return { eligible: false, reason: 'Returns are closed for this configuration (0-day window).' };
  }

  const deliveredShipmentDates = (shipments || [])
    .map((s) => s.delivered_at)
    .filter(Boolean)
    .map((d) => new Date(d).getTime())
    .filter(Number.isFinite);

  const deliveredHistDates = (history || [])
    .filter((h) => h.to_status === 'delivered')
    .map((h) => h.created_at)
    .filter(Boolean)
    .map((d) => new Date(d).getTime())
    .filter(Number.isFinite);

  const fallbackMs = new Date(order.updated_at || order.placed_at || now).getTime();
  const deliveredAtMs =
    deliveredShipmentDates.length > 0
      ? Math.max(...deliveredShipmentDates)
      : deliveredHistDates.length > 0
      ? Math.max(...deliveredHistDates)
      : fallbackMs;

  const deadline = new Date(deliveredAtMs + windowDays * 24 * 60 * 60 * 1000);
  if (now.getTime() > deadline.getTime()) {
    return {
      eligible: false,
      windowDays,
      deadline,
      reason: `The ${windowDays}-day return window closed on ${deadline.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })}.`,
    };
  }

  return {
    eligible: true,
    windowDays,
    deadline,
    reason: `Eligible until ${deadline.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })}.`,
  };
}

export async function fetchOrderReturnRequests(orderId) {
  if (!supabase || !orderId) return [];
  const { data, error } = await supabase
    .from('return_requests')
    .select('*')
    .eq('order_id', orderId)
    .order('created_at', { ascending: false });
  if (error) return [];
  return data || [];
}

export async function submitReturnRequest({ orderId, reasonCode, customerNote }) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc('submit_return_request', {
    p_order_id: orderId,
    p_reason_code: reasonCode,
    p_customer_note: customerNote || null,
  });
  if (error) throw error;
  return data;
}

export async function cancelReturnRequest(requestId) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc('cancel_return_request', {
    p_request_id: requestId,
  });
  if (error) throw error;
  return data;
}

export async function cancelCustomerOrder(orderId, reason = '') {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc('cancel_customer_order', {
    p_order_id: orderId,
    p_reason: reason?.trim() || null,
  });
  if (error) throw error;
  return data;
}

export async function processReturnRequest({ requestId, newStatus, resolutionNote, refundId = null }) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc('process_return_request', {
    p_request_id: requestId,
    p_new_status: newStatus,
    p_resolution_note: resolutionNote || null,
    p_refund_id: refundId,
  });
  if (error) throw error;
  return data;
}
