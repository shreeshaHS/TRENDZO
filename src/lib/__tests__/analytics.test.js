import { describe, expect, it } from 'vitest';
import {
  buildDailyCashflowSeries,
  buildDailyOrderSeries,
  buildPaymentMethodBreakdown,
  groupCountBreakdown,
} from '../analytics';

describe('Visualization Analytics Aggregation Helpers', () => {
  const refDate = new Date('2026-12-30T12:00:00Z');

  it('builds contiguous daily order revenue series excluding cancelled gross value', () => {
    const series = buildDailyOrderSeries(
      [
        { placed_at: '2026-12-28T10:00:00Z', grand_total: 1000, status: 'delivered', payment_status: 'paid' },
        { placed_at: '2026-12-28T14:00:00Z', grand_total: 500, status: 'cancelled', payment_status: 'failed' },
        { placed_at: '2026-12-30T09:00:00Z', grand_total: 2500, status: 'pending', payment_status: 'pending' },
      ],
      7,
      refDate
    );

    expect(series).toHaveLength(7);
    const dec28 = series.find((d) => d.date === '2026-12-28');
    const dec30 = series.find((d) => d.date === '2026-12-30');
    expect(dec28.orderCount).toBe(2);
    expect(dec28.grossRevenue).toBe(1000);
    expect(dec28.paidRevenue).toBe(1000);
    expect(dec30.grossRevenue).toBe(2500);
    expect(dec30.paidRevenue).toBe(0);
  });

  it('builds daily cashflow series comparing verified collections and processed refunds', () => {
    const series = buildDailyCashflowSeries(
      [
        { created_at: '2026-12-29T10:00:00Z', amount: 1500, status: 'paid' },
        { created_at: '2026-12-29T12:00:00Z', amount: 800, status: 'failed' },
      ],
      [
        { processed_at: '2026-12-30T08:00:00Z', amount: 400, status: 'processed' },
        { created_at: '2026-12-30T09:00:00Z', amount: 200, status: 'pending' },
      ],
      5,
      refDate
    );

    expect(series).toHaveLength(5);
    expect(series.find((d) => d.date === '2026-12-29').collected).toBe(1500);
    expect(series.find((d) => d.date === '2026-12-30').refunded).toBe(400);
  });

  it('groups counts and payment methods accurately with percentages', () => {
    const statusSlices = groupCountBreakdown(
      [{ status: 'delivered' }, { status: 'delivered' }, { status: 'pending' }],
      (r) => r.status
    );
    expect(statusSlices[0]).toMatchObject({ key: 'delivered', value: 2, percent: 66.7 });

    const methods = buildPaymentMethodBreakdown([
      { payment_method: 'upi', amount: 1200, status: 'paid' },
      { payment_method: 'cod', amount: 600, status: 'pending' },
      { payment_method: 'upi', amount: 800, status: 'paid' },
    ]);
    expect(methods[0]).toMatchObject({ key: 'upi', count: 2, amount: 2000 });
    expect(methods[1]).toMatchObject({ key: 'cod', count: 1, amount: 0 });
  });
});
