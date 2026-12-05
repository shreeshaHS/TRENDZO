export function validateProductInput(data) {
  const errors = {};
  if (!data.title?.trim()) errors.title = 'Product title is required.';
  if (!data.slug?.trim()) errors.slug = 'Unique slug is required.';
  if (!data.category_id) errors.category_id = 'Main category is required.';
  if (!data.is_platform_owned && !data.seller_id) {
    errors.seller_id = 'Select a marketplace seller or mark as platform-owned.';
  }

  const mrp = Number(data.mrp);
  const sellingPrice = Number(data.selling_price);
  if (!Number.isFinite(mrp) || mrp < 0) {
    errors.mrp = 'MRP must be a non-negative number.';
  }
  if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
    errors.selling_price = 'Selling price must be a non-negative number.';
  } else if (Number.isFinite(mrp) && sellingPrice > mrp) {
    errors.selling_price = 'Selling price cannot exceed MRP.';
  }

  return errors;
}

export function validateVariantInput(data) {
  const errors = {};
  if (!data.variant_name?.trim()) errors.variant_name = 'Variant name is required.';
  if (!data.sku?.trim()) errors.sku = 'Unique variant SKU is required.';

  const hasMrp = data.mrp !== '' && data.mrp !== null && data.mrp !== undefined;
  const hasPrice = data.selling_price !== '' && data.selling_price !== null && data.selling_price !== undefined;

  if (hasMrp && (!Number.isFinite(Number(data.mrp)) || Number(data.mrp) < 0)) {
    errors.mrp = 'Variant MRP must be non-negative.';
  }
  if (hasPrice && (!Number.isFinite(Number(data.selling_price)) || Number(data.selling_price) < 0)) {
    errors.selling_price = 'Variant selling price must be non-negative.';
  }
  if (hasMrp && hasPrice && Number(data.selling_price) > Number(data.mrp)) {
    errors.selling_price = 'Variant selling price cannot exceed variant MRP.';
  }
  return errors;
}

export function validateStockAdjustment(delta, reason, currentOnHand, reservedQuantity = 0) {
  const errors = {};
  const parsedDelta = Number(delta);
  if (!Number.isInteger(parsedDelta) || parsedDelta === 0) {
    errors.quantity_delta = 'Quantity change must be a non-zero whole number.';
  } else {
    const nextBalance = Number(currentOnHand || 0) + parsedDelta;
    if (nextBalance < 0) {
      errors.quantity_delta = `Negative stock is blocked (resulting balance would be ${nextBalance}).`;
    } else if (nextBalance < Number(reservedQuantity || 0)) {
      errors.quantity_delta = `Balance cannot drop below reserved quantity (${reservedQuantity}).`;
    }
  }
  if (!reason?.trim()) {
    errors.reason = 'A clear adjustment reason is required for the audit ledger.';
  }
  return errors;
}

export function validateCouponInput(data) {
  const errors = {};
  if (!data.code?.trim()) errors.code = 'Coupon code is required.';
  const val = Number(data.discount_value);
  if (!Number.isFinite(val) || val <= 0) {
    errors.discount_value = 'Discount value must be greater than 0.';
  } else if (data.discount_type === 'percentage' && val > 100) {
    errors.discount_value = 'Percentage discount cannot exceed 100%.';
  }
  if (data.valid_from && data.valid_until && new Date(data.valid_until) < new Date(data.valid_from)) {
    errors.valid_until = 'End date must be on or after start date.';
  }
  return errors;
}

export function validateTaxRateInput(data) {
  const errors = {};
  if (!data.tax_category_id) errors.tax_category_id = 'Tax category is required.';
  if (!data.label?.trim()) errors.label = 'Rate label is required.';

  for (const field of ['gst_percentage', 'cgst_percentage', 'sgst_percentage', 'igst_percentage']) {
    const val = Number(data[field]);
    if (!Number.isFinite(val) || val < 0 || val > 100) {
      errors[field] = 'Rate must be between 0 and 100.';
    }
  }

  if (data.effective_to && data.effective_from && data.effective_to < data.effective_from) {
    errors.effective_to = 'Effective-to date cannot precede effective-from date.';
  }
  return errors;
}

export function validatePincode(pincode) {
  return /^[0-9]{6}$/.test(String(pincode || '').trim());
}

export function validateSafeUrl(url) {
  if (!url?.trim()) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Checks basic email format before submitting auth requests.
 */
export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

/**
 * Ensures post-auth `next` redirects stay within internal app routes.
 */
export function sanitizeNextPath(nextPath, fallback = '/login') {
  if (typeof nextPath !== 'string') return fallback;
  const trimmed = nextPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  return trimmed;
}
