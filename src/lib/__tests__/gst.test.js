import { describe, expect, it } from 'vitest';
import {
  calculateGstOrderBreakdown,
  isIntraStateSupply,
  resolveEffectiveTaxRate,
} from '../gst';

describe('GST & Order Calculation Engine', () => {
  it('evaluates intra-state vs inter-state place of supply cleanly', () => {
    expect(isIntraStateSupply('Karnataka', 'karnataka ')).toBe(true);
    expect(isIntraStateSupply('KA', 'Karnataka')).toBe(true);
    expect(isIntraStateSupply('NCT of Delhi', 'DL')).toBe(true);
    expect(isIntraStateSupply('Karnataka', 'Maharashtra')).toBe(false);
    expect(isIntraStateSupply('', 'Karnataka')).toBe(false);
  });

  it('computes GST-exclusive 0%, 5%, 12%, 18%, 28% with intra-state CGST + SGST split', () => {
    const res = calculateGstOrderBreakdown({
      taxMode: 'exclusive',
      businessState: 'Karnataka',
      customerState: 'Karnataka',
      shippingAmount: 0,
      items: [
        { unitPrice: 500, quantity: 1, gstRate: 0 },
        { unitPrice: 1000, quantity: 1, gstRate: 5 },
        { unitPrice: 1000, quantity: 1, gstRate: 12 },
        { unitPrice: 1000, quantity: 1, gstRate: 18 },
        { unitPrice: 1000, quantity: 1, gstRate: 28 },
      ],
    });

    expect(res.isIntraState).toBe(true);
    expect(res.subtotal).toBe(4500);
    expect(res.taxableAmount).toBe(4500);
    expect(res.taxTotal).toBe(630);
    expect(res.cgstTotal + res.sgstTotal).toBe(630);
    expect(res.cgstTotal).toBe(315);
    expect(res.sgstTotal).toBe(315);
    expect(res.igstTotal).toBe(0);
    expect(res.grandTotal).toBe(5130);
  });

  it('computes GST-inclusive reverse extraction and inter-state IGST cleanly', () => {
    const res = calculateGstOrderBreakdown({
      taxMode: 'inclusive',
      businessState: 'Karnataka',
      customerState: 'Tamil Nadu',
      shippingAmount: 50,
      shippingTaxEnabled: true,
      shippingGstRate: 18,
      items: [{ unitPrice: 1180, quantity: 1, gstRate: 18 }],
    });

    expect(res.isIntraState).toBe(false);
    expect(res.subtotal).toBe(1180);
    expect(res.taxableAmount).toBe(1000);
    expect(res.lines[0].taxAmount).toBe(180);
    expect(res.shippingAmount).toBe(50);
    expect(res.shippingTaxAmount).toBe(9);
    expect(res.cgstTotal).toBe(0);
    expect(res.sgstTotal).toBe(0);
    expect(res.igstTotal).toBe(189);
    expect(res.taxTotal).toBe(189);
    expect(res.grandTotal).toBe(1239);
  });

  it('allocates coupon discounts across multi-rate items without rounding drift', () => {
    const res = calculateGstOrderBreakdown({
      taxMode: 'exclusive',
      businessState: 'Karnataka',
      customerState: 'Karnataka',
      couponDiscount: 100,
      items: [
        { unitPrice: 333, quantity: 1, gstRate: 5 },
        { unitPrice: 667, quantity: 1, gstRate: 18 },
      ],
    });

    expect(res.subtotal).toBe(1000);
    expect(res.discount).toBe(100);
    const totalAllocatedDiscount = Number(
      res.lines.reduce((s, l) => s + l.discountAmount, 0).toFixed(2)
    );
    expect(totalAllocatedDiscount).toBe(100);
    expect(res.taxableAmount).toBe(900);
    expect(Number((res.cgstTotal + res.sgstTotal).toFixed(2))).toBe(res.taxTotal);
    expect(Number((res.taxableAmount + res.taxTotal).toFixed(2))).toBe(res.grandTotal);
  });

  it('selects latest effective active tax rate based on effective dates', () => {
    const rate = resolveEffectiveTaxRate(
      {
        tax_rates: [
          { gst_percentage: 12, is_active: true, effective_from: '2024-01-01', effective_to: null },
          { gst_percentage: 18, is_active: true, effective_from: '2026-01-01', effective_to: null },
          { gst_percentage: 28, is_active: true, effective_from: '2099-01-01', effective_to: null },
        ],
      },
      new Date('2026-12-07')
    );
    expect(rate).toBe(18);
  });
});
