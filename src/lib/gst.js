/**
 * Integer-paise GST & order total calculation utilities aligned with PostgreSQL
 * `calculate_order_pricing_preview()` and Indian GST rules (CGST/SGST vs IGST).
 */

export function toPaise(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function fromPaise(paise) {
  return Number((Number(paise || 0) / 100).toFixed(2));
}

const STATE_ALIAS_MAP = {
  an: 'andaman and nicobar islands',
  ap: 'andhra pradesh',
  ar: 'arunachal pradesh',
  as: 'assam',
  br: 'bihar',
  ch: 'chandigarh',
  cg: 'chhattisgarh',
  ct: 'chhattisgarh',
  dl: 'delhi',
  'nct of delhi': 'delhi',
  'new delhi': 'delhi',
  ga: 'goa',
  gj: 'gujarat',
  hr: 'haryana',
  hp: 'himachal pradesh',
  jk: 'jammu and kashmir',
  jh: 'jharkhand',
  ka: 'karnataka',
  kl: 'kerala',
  la: 'ladakh',
  mp: 'madhya pradesh',
  mh: 'maharashtra',
  mn: 'manipur',
  ml: 'meghalaya',
  mz: 'mizoram',
  nl: 'nagaland',
  od: 'odisha',
  or: 'odisha',
  orissa: 'odisha',
  py: 'puducherry',
  pondicherry: 'puducherry',
  pb: 'punjab',
  rj: 'rajasthan',
  sk: 'sikkim',
  tn: 'tamil nadu',
  ts: 'telangana',
  tg: 'telangana',
  tr: 'tripura',
  up: 'uttar pradesh',
  uk: 'uttarakhand',
  ut: 'uttarakhand',
  wb: 'west bengal',
};

export function normalizeIndianState(state) {
  const cleaned = String(state || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return STATE_ALIAS_MAP[cleaned] || cleaned;
}

export function isIntraStateSupply(businessState, customerState) {
  const b = normalizeIndianState(businessState);
  const c = normalizeIndianState(customerState);
  return Boolean(b && c && b === c);
}

/**
 * Selects the currently effective active GST rate record for a product's tax category.
 */
export function resolveEffectiveTaxRate(taxCategory, referenceDate = new Date()) {
  const rates = taxCategory?.tax_rates || [];
  if (!Array.isArray(rates) || rates.length === 0) return 0;

  const isoDay = referenceDate instanceof Date
    ? referenceDate.toISOString().slice(0, 10)
    : String(referenceDate).slice(0, 10);

  const eligible = rates
    .filter((r) => {
      if (!r?.is_active) return false;
      if (r.effective_from && r.effective_from > isoDay) return false;
      if (r.effective_to && r.effective_to < isoDay) return false;
      return true;
    })
    .sort((a, b) => String(b.effective_from || '').localeCompare(String(a.effective_from || '')));

  return Number(eligible[0]?.gst_percentage || 0);
}

/**
 * Calculates reconciled GST-inclusive or GST-exclusive totals in paise, including
 * proportional discount allocation, CGST/SGST vs IGST split, and optional shipping GST.
 */
export function calculateGstOrderBreakdown({
  items = [],
  couponDiscount = 0,
  taxMode = 'inclusive',
  businessState = '',
  customerState = '',
  shippingAmount = 0,
  shippingTaxEnabled = false,
  shippingGstRate = 18,
}) {
  const mode = taxMode === 'exclusive' ? 'exclusive' : 'inclusive';
  const isIntraState = isIntraStateSupply(businessState, customerState);

  const rawLines = (items || []).map((item) => {
    const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
    const unitPricePaise = toPaise(item.unitPrice ?? item.unit_price ?? 0);
    const grossPaise = unitPricePaise * qty;
    const gstRate = Math.max(0, Number(item.gstRate ?? item.gst_rate ?? item.taxRate ?? 0));
    return {
      ...item,
      quantity: qty,
      unitPricePaise,
      grossPaise,
      gstRate,
    };
  });

  const subtotalPaise = rawLines.reduce((sum, l) => sum + l.grossPaise, 0);
  const cappedDiscountPaise = Math.min(subtotalPaise, Math.max(0, toPaise(couponDiscount)));

  let remainingDiscount = cappedDiscountPaise;
  let taxablePaise = 0;
  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;
  let itemsTaxPaise = 0;

  const computedLines = rawLines.map((line, index) => {
    let allocDiscount = 0;
    if (index === rawLines.length - 1) {
      allocDiscount = remainingDiscount;
    } else if (subtotalPaise > 0) {
      allocDiscount = Math.min(
        remainingDiscount,
        Math.round((line.grossPaise * cappedDiscountPaise) / subtotalPaise)
      );
    }
    remainingDiscount -= allocDiscount;

    const netPaise = Math.max(0, line.grossPaise - allocDiscount);
    let lineTaxablePaise = netPaise;
    let lineTaxPaise = 0;
    let lineTotalPaise = netPaise;

    if (mode === 'inclusive') {
      if (line.gstRate > 0) {
        lineTaxablePaise = Math.round((netPaise * 100) / (100 + line.gstRate));
        lineTaxPaise = netPaise - lineTaxablePaise;
      }
      lineTotalPaise = netPaise;
    } else {
      lineTaxablePaise = netPaise;
      lineTaxPaise = Math.round((lineTaxablePaise * line.gstRate) / 100);
      lineTotalPaise = lineTaxablePaise + lineTaxPaise;
    }

    const lineCgstPaise = isIntraState ? Math.round(lineTaxPaise / 2) : 0;
    const lineSgstPaise = isIntraState ? lineTaxPaise - lineCgstPaise : 0;
    const lineIgstPaise = isIntraState ? 0 : lineTaxPaise;

    taxablePaise += lineTaxablePaise;
    cgstPaise += lineCgstPaise;
    sgstPaise += lineSgstPaise;
    igstPaise += lineIgstPaise;
    itemsTaxPaise += lineTaxPaise;

    return {
      ...line,
      discountAmount: fromPaise(allocDiscount),
      taxableValue: fromPaise(lineTaxablePaise),
      cgstAmount: fromPaise(lineCgstPaise),
      sgstAmount: fromPaise(lineSgstPaise),
      igstAmount: fromPaise(lineIgstPaise),
      taxAmount: fromPaise(lineTaxPaise),
      lineTotal: fromPaise(lineTotalPaise),
    };
  });

  const shippingPaise = Math.max(0, toPaise(shippingAmount));
  let shippingTaxPaise = 0;
  let shipCgstPaise = 0;
  let shipSgstPaise = 0;
  let shipIgstPaise = 0;

  if (shippingTaxEnabled && shippingPaise > 0 && Number(shippingGstRate) > 0) {
    shippingTaxPaise = Math.round((shippingPaise * Number(shippingGstRate)) / 100);
    shipCgstPaise = isIntraState ? Math.round(shippingTaxPaise / 2) : 0;
    shipSgstPaise = isIntraState ? shippingTaxPaise - shipCgstPaise : 0;
    shipIgstPaise = isIntraState ? 0 : shippingTaxPaise;

    cgstPaise += shipCgstPaise;
    sgstPaise += shipSgstPaise;
    igstPaise += shipIgstPaise;
  }

  const totalTaxPaise = itemsTaxPaise + shippingTaxPaise;
  const grandTotalPaise =
    mode === 'inclusive'
      ? Math.max(0, subtotalPaise - cappedDiscountPaise + shippingPaise + shippingTaxPaise)
      : Math.max(0, subtotalPaise - cappedDiscountPaise + itemsTaxPaise + shippingPaise + shippingTaxPaise);

  return {
    taxMode: mode,
    isIntraState,
    subtotal: fromPaise(subtotalPaise),
    discount: fromPaise(cappedDiscountPaise),
    taxableAmount: fromPaise(taxablePaise),
    cgstTotal: fromPaise(cgstPaise),
    sgstTotal: fromPaise(sgstPaise),
    igstTotal: fromPaise(igstPaise),
    shippingAmount: fromPaise(shippingPaise),
    shippingTaxAmount: fromPaise(shippingTaxPaise),
    taxTotal: fromPaise(totalTaxPaise),
    grandTotal: fromPaise(grandTotalPaise),
    lines: computedLines,
  };
}
