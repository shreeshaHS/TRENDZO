import { describe, expect, it } from 'vitest';
import { ADMIN_NAV_GROUPS, ROOT_CATEGORY_NAMES } from '../../config/navigation';

describe('Phase 1 Scope & Security Guardrails', () => {
  it('seeds exact 7 confirmed root categories only', () => {
    expect(ROOT_CATEGORY_NAMES).toEqual([
      'Electronics',
      'Wearables',
      'Clothing and Fashion',
      'Home Appliances',
      'Sports and Fitness',
      'Gaming',
      'Furniture',
    ]);
  });

  it('keeps navigation strictly within /admin Phase 1 scope', () => {
    const allRoutes = ADMIN_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.to));
    expect(allRoutes.length).toBeGreaterThanOrEqual(18);
    for (const route of allRoutes) {
      expect(route.startsWith('/admin')).toBe(true);
      expect(route).not.toMatch(/checkout|cart|seller-portal|delivery-portal|razorpay/i);
    }
  });
});
