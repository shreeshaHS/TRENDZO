/**
 * Pure analytics aggregation utilities for Admin & Staff visual reports.
 * Built for deterministic rendering and unit testing against verified Supabase rows.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function toUtcDayKey(input) {
  if (!input) return '';
  const dt = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toISOString().slice(0, 10);
}

function formatDayShort(isoDay) {
  const dt = new Date(`${isoDay}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDay;
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/**
 * Builds a contiguous daily series of gross order value, paid revenue, and order counts.
 */
export function buildDailyOrderSeries(orders = [], days = 14, referenceDate = new Date()) {
  const safeDays = Math.max(1, Math.min(90, Number(days) || 14));
  const refDay = toUtcDayKey(referenceDate) || toUtcDayKey(new Date());
  const endMs = new Date(`${refDay}T00:00:00Z`).getTime();

  const buckets = [];
  const bucketMap = new Map();

  for (let i = safeDays - 1; i >= 0; i -= 1) {
    const dayKey = new Date(endMs - i * DAY_MS).toISOString().slice(0, 10);
    const entry = {
      date: dayKey,
      label: formatDayShort(dayKey),
      grossRevenue: 0,
      paidRevenue: 0,
      orderCount: 0,
      paidCount: 0,
    };
    buckets.push(entry);
    bucketMap.set(dayKey, entry);
  }

  for (const ord of orders || []) {
    const key = toUtcDayKey(ord?.placed_at || ord?.created_at);
    const target = bucketMap.get(key);
    if (!target) continue;
    const amt = Number(ord?.grand_total || 0);
    target.orderCount += 1;
    if (ord?.status !== 'cancelled') {
      target.grossRevenue = Number((target.grossRevenue + amt).toFixed(2));
    }
    if (['paid', 'partially_refunded'].includes(ord?.payment_status)) {
      target.paidRevenue = Number((target.paidRevenue + amt).toFixed(2));
      target.paidCount += 1;
    }
  }

  return buckets;
}

/**
 * Builds a contiguous daily series comparing verified payment collections vs processed refunds.
 */
export function buildDailyCashflowSeries(
  payments = [],
  refunds = [],
  days = 14,
  referenceDate = new Date()
) {
  const safeDays = Math.max(1, Math.min(90, Number(days) || 14));
  const refDay = toUtcDayKey(referenceDate) || toUtcDayKey(new Date());
  const endMs = new Date(`${refDay}T00:00:00Z`).getTime();

  const buckets = [];
  const bucketMap = new Map();

  for (let i = safeDays - 1; i >= 0; i -= 1) {
    const dayKey = new Date(endMs - i * DAY_MS).toISOString().slice(0, 10);
    const entry = {
      date: dayKey,
      label: formatDayShort(dayKey),
      collected: 0,
      refunded: 0,
      txCount: 0,
    };
    buckets.push(entry);
    bucketMap.set(dayKey, entry);
  }

  for (const pay of payments || []) {
    if (!['paid', 'partially_refunded', 'refunded'].includes(pay?.status)) continue;
    const key = toUtcDayKey(pay?.captured_at || pay?.created_at);
    const target = bucketMap.get(key);
    if (!target) continue;
    target.collected = Number((target.collected + Number(pay?.amount || 0)).toFixed(2));
    target.txCount += 1;
  }

  for (const rf of refunds || []) {
    if (rf?.status !== 'processed') continue;
    const key = toUtcDayKey(rf?.processed_at || rf?.created_at);
    const target = bucketMap.get(key);
    if (!target) continue;
    target.refunded = Number((target.refunded + Number(rf?.amount || 0)).toFixed(2));
  }

  return buckets;
}

/**
 * Groups records by a key and returns sorted breakdown slices for Donut & Bar charts.
 */
export function groupCountBreakdown(rows = [], keySelector, labelFormatter = (k) => k) {
  const counts = new Map();
  for (const row of rows || []) {
    const rawKey = keySelector(row);
    const key = String(rawKey || 'unknown');
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const total = Array.from(counts.values()).reduce((s, n) => s + n, 0);
  return Array.from(counts.entries())
    .map(([key, value]) => ({
      key,
      label: labelFormatter(key),
      value,
      percent: total > 0 ? Number(((value / total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.value - a.value);
}

/**
 * Aggregates payment amounts and counts by payment method.
 */
export function buildPaymentMethodBreakdown(payments = []) {
  const map = new Map();
  for (const p of payments || []) {
    const method = String(p?.payment_method || p?.provider || 'unknown').toLowerCase();
    const cur = map.get(method) || { key: method, label: method.toUpperCase(), count: 0, amount: 0 };
    cur.count += 1;
    if (['paid', 'partially_refunded', 'refunded'].includes(p?.status)) {
      cur.amount = Number((cur.amount + Number(p?.amount || 0)).toFixed(2));
    }
    map.set(method, cur);
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count || b.amount - a.amount);
}
