import { describe, expect, it } from 'vitest';
import {
  buildVariantAttributeAxes,
  computeDeliveryEstimate,
  computeProductSummary,
  mergeProductSpecifications,
} from '../storeService';

describe('Phase 2 Storefront Product Summary & Variant Aggregation', () => {
  it('computes primary image, total stock across active variants, and approved review averages', () => {
    const summary = computeProductSummary({
      id: 'p1',
      title: 'Test Headphones',
      mrp: 5000,
      selling_price: 3999,
      product_images: [
        { id: 'i2', public_url: 'https://cdn/img2.jpg', is_primary: false, sort_order: 2 },
        { id: 'i1', public_url: 'https://cdn/img1.jpg', is_primary: true, sort_order: 1 },
      ],
      product_variants: [
        {
          id: 'v1',
          sku: 'SKU-1',
          variant_name: 'Black',
          is_default: false,
          is_active: true,
          is_archived: false,
          inventory_balances: [{ quantity_on_hand: 10, reserved_quantity: 2 }],
        },
        {
          id: 'v2',
          sku: 'SKU-2',
          variant_name: 'Silver',
          is_default: true,
          is_active: true,
          is_archived: false,
          inventory_balances: [{ quantity_on_hand: 5, reserved_quantity: 5 }],
        },
        {
          id: 'v3',
          sku: 'SKU-3',
          variant_name: 'Archived',
          is_default: false,
          is_active: false,
          is_archived: true,
          inventory_balances: [{ quantity_on_hand: 100, reserved_quantity: 0 }],
        },
      ],
      product_reviews: [
        { rating: 5, is_approved: true },
        { rating: 4, is_approved: true },
        { rating: 1, is_approved: false },
      ],
    });

    expect(summary.primaryImage).toBe('https://cdn/img1.jpg');
    expect(summary.defaultVariant.id).toBe('v2');
    expect(summary.activeVariants).toHaveLength(2);
    expect(summary.totalAvailableStock).toBe(8);
    expect(summary.inStock).toBe(true);
    expect(summary.reviewCount).toBe(2);
    expect(summary.averageRating).toBe(4.5);
  });

  it('marks products with zero available variant stock as out of stock', () => {
    const summary = computeProductSummary({
      id: 'p2',
      title: 'Sold Out Watch',
      product_images: [],
      product_variants: [
        {
          id: 'v1',
          is_active: true,
          is_archived: false,
          inventory_balances: [{ quantity_on_hand: 2, reserved_quantity: 2 }],
        },
      ],
      product_reviews: [],
    });

    expect(summary.primaryImage).toBeNull();
    expect(summary.inStock).toBe(false);
    expect(summary.totalAvailableStock).toBe(0);
    expect(summary.reviewCount).toBe(0);
    expect(summary.averageRating).toBe(0);
  });

  it('marks variant-less products as out of stock (inventory-tracked variant required)', () => {
    const summary = computeProductSummary({
      id: 'p3',
      title: 'Unconfigured Product',
      product_images: [],
      product_variants: [],
      product_reviews: [],
    });

    expect(summary.inStock).toBe(false);
    expect(summary.totalAvailableStock).toBe(0);
  });
});

describe('computeDeliveryEstimate', () => {
  const refDate = new Date('2026-12-05T09:00:00Z');

  it('prefers pincode estimated_days and matches zone-specific rule charge', () => {
    const est = computeDeliveryEstimate({
      pincodeRecord: {
        pincode: '560001',
        zone_id: 'zone-south',
        is_serviceable: true,
        is_cod_available: true,
        estimated_days: 3,
      },
      activeRules: [
        { id: 'r-global', zone_id: null, charge_amount: 99, estimated_days_min: 5, estimated_days_max: 7 },
        { id: 'r-south', zone_id: 'zone-south', charge_amount: 49, estimated_days_min: 2, estimated_days_max: 4 },
      ],
      orderSubtotal: 1200,
      referenceDate: refDate,
    });

    expect(est.serviceable).toBe(true);
    expect(est.codAvailable).toBe(true);
    expect(est.chargeAmount).toBe(49);
    expect(est.minDays).toBe(3);
    expect(est.maxDays).toBe(3);
    expect(est.daysLabel).toBe('3 day(s)');
    expect(est.estimatedDateLabel).toBeTruthy();
  });

  it('falls back to shipping rule day window when pincode estimated_days is unset', () => {
    const est = computeDeliveryEstimate({
      pincodeRecord: {
        pincode: '400001',
        zone_id: 'zone-west',
        is_serviceable: true,
        is_cod_available: false,
        estimated_days: null,
      },
      activeRules: [
        {
          id: 'r-west',
          zone_id: 'zone-west',
          min_order_value: 500,
          max_order_value: 5000,
          charge_amount: 40,
          estimated_days_min: 3,
          estimated_days_max: 5,
        },
      ],
      orderSubtotal: 1500,
      referenceDate: refDate,
    });

    expect(est.minDays).toBe(3);
    expect(est.maxDays).toBe(5);
    expect(est.daysLabel).toBe('3–5 days');
    expect(est.chargeAmount).toBe(40);
  });

  it('falls back to Indian postal prefix + active zone when pincode is unlisted', () => {
    const est = computeDeliveryEstimate({
      pincode: '400002',
      pincodeRecord: null,
      activeZones: [
        { id: 'z-mmr', name: 'Mumbai & MMR', states: ['Maharashtra'] },
        { id: 'z-roi', name: 'Rest of India', states: [] },
      ],
      activeRules: [
        { id: 'r-mmr-free', zone_id: 'z-mmr', min_order_value: 499, charge_amount: 0, estimated_days_min: 1, estimated_days_max: 2 },
        { id: 'r-mmr-paid', zone_id: 'z-mmr', min_order_value: 0, max_order_value: 498.99, charge_amount: 39, estimated_days_min: 1, estimated_days_max: 2 },
      ],
      storefrontSettings: { cod_enabled: true },
      orderSubtotal: 799,
      referenceDate: refDate,
    });

    expect(est.serviceable).toBe(true);
    expect(est.codAvailable).toBe(true);
    expect(est.zoneName).toBe('Mumbai & MMR');
    expect(est.chargeAmount).toBe(0);
    expect(est.minDays).toBe(1);
    expect(est.maxDays).toBe(2);
    expect(est.source).toBe('postal_prefix_zone');
  });

  it('rejects APO/FPO 9xxxxx pincodes unless explicitly listed in serviceable_pincodes', () => {
    const est = computeDeliveryEstimate({
      pincode: '900001',
      pincodeRecord: null,
      activeZones: [],
      activeRules: [],
      referenceDate: refDate,
    });

    expect(est.serviceable).toBe(false);
    expect(est.codAvailable).toBe(false);
  });
});

describe('mergeProductSpecifications & buildVariantAttributeAxes', () => {
  it('merges product specifications with variant overrides case-insensitively', () => {
    const merged = mergeProductSpecifications(
      {
        specifications: [
          { key: 'Sensor', value: 'Optical 26K DPI' },
          { key: 'Weight', value: '70 g' },
          { key: 'Warranty', value: '2 Years' },
        ],
      },
      {
        specifications: [
          { key: 'weight', value: '63 g' },
          { key: 'Finish', value: 'Matte White' },
        ],
      }
    );

    expect(merged).toEqual([
      { key: 'Sensor', value: 'Optical 26K DPI' },
      { key: 'weight', value: '63 g' },
      { key: 'Warranty', value: '2 Years' },
      { key: 'Finish', value: 'Matte White' },
    ]);
  });

  it('groups variants by attribute axis and preserves swatch and stock flags', () => {
    const axes = buildVariantAttributeAxes([
      {
        id: 'v-blk-m',
        inventory_balances: [{ quantity_on_hand: 4, reserved_quantity: 0 }],
        variant_attribute_values: [
          { attributes: { id: 'a-col', name: 'Color' }, attribute_options: { id: 'o-blk', label: 'Black', swatch_hex: '#111111' } },
          { attributes: { id: 'a-sz', name: 'Size' }, attribute_options: { id: 'o-m', label: 'M' } },
        ],
      },
      {
        id: 'v-wht-l',
        inventory_balances: [{ quantity_on_hand: 0, reserved_quantity: 0 }],
        variant_attribute_values: [
          { attributes: { id: 'a-col', name: 'Color' }, attribute_options: { id: 'o-wht', label: 'White', swatch_hex: '#FFFFFF' } },
          { attributes: { id: 'a-sz', name: 'Size' }, attribute_options: { id: 'o-l', label: 'L' } },
        ],
      },
    ]);

    expect(axes).toHaveLength(2);
    expect(axes[0].name).toBe('Color');
    expect(axes[0].options[0]).toMatchObject({ label: 'Black', swatchHex: '#111111', hasStock: true });
    expect(axes[0].options[1]).toMatchObject({ label: 'White', swatchHex: '#FFFFFF', hasStock: false });
    expect(axes[1].name).toBe('Size');
  });
});
