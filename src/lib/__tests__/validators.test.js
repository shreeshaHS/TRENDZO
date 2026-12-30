import { describe, expect, it } from 'vitest';
import {
  buildStaffCredentialsInvite,
  generateTemporaryPassword,
  isValidEmail,
  sanitizeNextPath,
  validateCouponInput,
  validatePincode,
  validateProductInput,
  validateSafeUrl,
  validateStockAdjustment,
  validateTaxRateInput,
  validateVariantInput,
} from '../validators';
import { calculateDiscountPercent, slugify } from '../formatters';

describe('Trendzo Admin Validators & Formatters', () => {
  it('validates product MRP vs selling price and ownership', () => {
    const invalid = validateProductInput({
      title: 'Phone',
      slug: 'phone',
      category_id: 'cat-1',
      is_platform_owned: false,
      seller_id: '',
      mrp: 1000,
      selling_price: 1200,
    });
    expect(invalid.seller_id).toBeTruthy();
    expect(invalid.selling_price).toBeTruthy();

    const valid = validateProductInput({
      title: 'Phone',
      slug: 'phone',
      category_id: 'cat-1',
      is_platform_owned: true,
      mrp: 1000,
      selling_price: 850,
    });
    expect(valid).toEqual({});
  });

  it('validates variant SKU and price override bounds', () => {
    const err = validateVariantInput({ variant_name: '', sku: '', mrp: 500, selling_price: 600 });
    expect(err.variant_name).toBeTruthy();
    expect(err.sku).toBeTruthy();
    expect(err.selling_price).toBeTruthy();
  });

  it('blocks negative stock and empty adjustment reasons', () => {
    const negErr = validateStockAdjustment(-5, 'Damage', 3, 0);
    expect(negErr.quantity_delta).toContain('Negative stock is blocked');

    const reservedErr = validateStockAdjustment(-4, 'Adjust', 5, 2);
    expect(reservedErr.quantity_delta).toContain('reserved quantity');

    const reasonErr = validateStockAdjustment(5, '  ', 0, 0);
    expect(reasonErr.reason).toBeTruthy();

    expect(validateStockAdjustment(10, 'Restock batch', 5, 2)).toEqual({});
  });

  it('validates coupon percentages and date bounds', () => {
    const err = validateCouponInput({
      code: 'SAVE120',
      discount_type: 'percentage',
      discount_value: 120,
      valid_from: '2026-12-10T00:00',
      valid_until: '2026-12-01T00:00',
    });
    expect(err.discount_value).toBeTruthy();
    expect(err.valid_until).toBeTruthy();
  });

  it('validates GST rate bounds and effective dates', () => {
    const err = validateTaxRateInput({
      tax_category_id: 'tc-1',
      label: 'Test',
      gst_percentage: 105,
      cgst_percentage: 0,
      sgst_percentage: 0,
      igst_percentage: 0,
      effective_from: '2026-12-10',
      effective_to: '2026-12-01',
    });
    expect(err.gst_percentage).toBeTruthy();
    expect(err.effective_to).toBeTruthy();
  });

  it('validates Indian 6-digit pincodes and safe banner URLs', () => {
    expect(validatePincode('560001')).toBe(true);
    expect(validatePincode('56001')).toBe(false);
    expect(validatePincode('56A001')).toBe(false);

    expect(validateSafeUrl('/category/electronics')).toBe(true);
    expect(validateSafeUrl('https://trendzo.in/deals')).toBe(true);
    expect(validateSafeUrl('javascript:alert(1)')).toBe(false);
  });

  it('slugifies and calculates discount percent accurately', () => {
    expect(slugify('Clothing & Fashion!')).toBe('clothing-fashion');
    expect(calculateDiscountPercent(1000, 750)).toBe(25);
    expect(calculateDiscountPercent(1000, 1000)).toBe(0);
  });

  it('validates email addresses and sanitizes post-auth redirect paths', () => {
    expect(isValidEmail('customer@trendzo.in')).toBe(true);
    expect(isValidEmail('  user.name+tag@example.co.in  ')).toBe(true);
    expect(isValidEmail('invalid-email')).toBe(false);
    expect(isValidEmail('missing@domain')).toBe(false);
    expect(isValidEmail('')).toBe(false);

    expect(sanitizeNextPath('/staff/login')).toBe('/staff/login');
    expect(sanitizeNextPath('/account')).toBe('/account');
    expect(sanitizeNextPath('https://evil.example/phish', '/login')).toBe('/login');
    expect(sanitizeNextPath('//evil.example', '/login')).toBe('/login');
    expect(sanitizeNextPath('/\\evil', '/login')).toBe('/login');
    expect(sanitizeNextPath('', '/login')).toBe('/login');
  });

  it('generates strong temporary passwords and builds staff invite mailto payload', () => {
    const pwd = generateTemporaryPassword(12);
    expect(pwd).toHaveLength(12);
    expect(/[A-Z]/.test(pwd)).toBe(true);
    expect(/[a-z]/.test(pwd)).toBe(true);
    expect(/[0-9]/.test(pwd)).toBe(true);
    expect(/[@#%&*!]/.test(pwd)).toBe(true);

    const shortPwd = generateTemporaryPassword(4);
    expect(shortPwd.length).toBeGreaterThanOrEqual(8);

    const invite = buildStaffCredentialsInvite({
      email: 'staff@trendzo.in',
      fullName: 'Aarav Verma',
      roleName: 'Operations Manager',
      tempPassword: pwd,
      loginUrl: 'https://trendzo.vercel.app/staff/login',
    });
    expect(invite.mailtoUrl).toContain('mailto:staff%40trendzo.in');
    expect(invite.body).toContain(pwd);
    expect(invite.body).toContain('https://trendzo.vercel.app/staff/login');
  });
});
