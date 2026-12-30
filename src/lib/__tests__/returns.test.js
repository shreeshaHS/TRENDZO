import { describe, expect, it } from 'vitest';
import { evaluateOrderReturnEligibility } from '../returns';

describe('evaluateOrderReturnEligibility', () => {
  const deliveredOrder = {
    id: 'ord-1',
    status: 'delivered',
    updated_at: '2026-12-20T10:00:00Z',
    placed_at: '2026-12-18T10:00:00Z',
  };

  it('allows return for delivered order within configured return window', () => {
    const res = evaluateOrderReturnEligibility({
      order: deliveredOrder,
      shipments: [{ delivered_at: '2026-12-25T10:00:00Z' }],
      settings: { returns_enabled: true, return_window_days: 7 },
      now: new Date('2026-12-28T10:00:00Z'),
    });
    expect(res.eligible).toBe(true);
    expect(res.windowDays).toBe(7);
  });

  it('blocks return when order is not delivered yet', () => {
    const res = evaluateOrderReturnEligibility({
      order: { ...deliveredOrder, status: 'shipped' },
      settings: { returns_enabled: true, return_window_days: 7 },
      now: new Date('2026-12-28T10:00:00Z'),
    });
    expect(res.eligible).toBe(false);
  });

  it('blocks return after return_window_days has expired', () => {
    const res = evaluateOrderReturnEligibility({
      order: deliveredOrder,
      shipments: [{ delivered_at: '2026-12-10T10:00:00Z' }],
      settings: { returns_enabled: true, return_window_days: 7 },
      now: new Date('2026-12-25T10:00:00Z'),
    });
    expect(res.eligible).toBe(false);
    expect(res.reason).toContain('7-day return window closed');
  });

  it('blocks duplicate submission when an active return request already exists', () => {
    const res = evaluateOrderReturnEligibility({
      order: deliveredOrder,
      shipments: [{ delivered_at: '2026-12-25T10:00:00Z' }],
      existingRequests: [{ id: 'ret-1', request_number: 'RET-20261226-ABC123', status: 'requested' }],
      settings: { returns_enabled: true, return_window_days: 7 },
      now: new Date('2026-12-28T10:00:00Z'),
    });
    expect(res.eligible).toBe(false);
    expect(res.activeRequest?.request_number).toBe('RET-20261226-ABC123');
  });

  it('allows new request if previous return request was rejected or cancelled', () => {
    const res = evaluateOrderReturnEligibility({
      order: deliveredOrder,
      shipments: [{ delivered_at: '2026-12-25T10:00:00Z' }],
      existingRequests: [{ id: 'ret-1', request_number: 'RET-OLD', status: 'cancelled' }],
      settings: { returns_enabled: true, return_window_days: 7 },
      now: new Date('2026-12-28T10:00:00Z'),
    });
    expect(res.eligible).toBe(true);
  });

  it('blocks returns when returns_enabled is false in settings', () => {
    const res = evaluateOrderReturnEligibility({
      order: deliveredOrder,
      settings: { returns_enabled: false, return_window_days: 7 },
      now: new Date('2026-12-26T10:00:00Z'),
    });
    expect(res.eligible).toBe(false);
  });
});
