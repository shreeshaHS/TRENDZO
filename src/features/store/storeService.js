import { supabase } from '../../lib/supabase';
import { addBusinessDaysFromIst, classifyIndianPincode } from '../../lib/pincodeDelivery';

const PRODUCT_CARD_SELECT = `
  id, title, slug, sku, summary, mrp, selling_price, currency, status, is_featured, created_at,
  category_id, subcategory_id, brand_id, tax_category_id,
  categories!products_category_id_fkey(id, name, slug),
  subcategory:categories!products_subcategory_id_fkey(id, name, slug),
  brands(id, name, slug, logo_url),
  product_images(id, public_url, alt_text, is_primary, sort_order),
  product_variants(
    id, sku, variant_name, mrp, selling_price, is_default, is_active, is_archived,
    inventory_balances(quantity_on_hand, reserved_quantity)
  ),
  product_reviews(rating, is_approved)
`;

export function computeProductSummary(product) {
  const images = [...(product.product_images || [])].sort((a, b) => {
    if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
    return (a.sort_order ?? 0) - (b.sort_order ?? 0);
  });

  const activeVariants = (product.product_variants || []).filter(
    (v) => v.is_active && !v.is_archived
  );

  const defaultVariant = activeVariants.find((v) => v.is_default) || activeVariants[0] || null;

  let totalAvailableStock = 0;
  if (activeVariants.length > 0) {
    for (const v of activeVariants) {
      for (const bal of v.inventory_balances || []) {
        totalAvailableStock += Math.max(
          0,
          Number(bal.quantity_on_hand || 0) - Number(bal.reserved_quantity || 0)
        );
      }
    }
  } else {
    // Product with no configured variants cannot confirm variant stock unless variants are added.
    totalAvailableStock = 0;
  }

  const approvedReviews = (product.product_reviews || []).filter((r) => r.is_approved);
  const reviewCount = approvedReviews.length;
  const averageRating =
    reviewCount > 0
      ? Number(
          (
            approvedReviews.reduce((acc, r) => acc + Number(r.rating || 0), 0) / reviewCount
          ).toFixed(1)
        )
      : 0;

  return {
    ...product,
    sortedImages: images,
    primaryImage: images[0]?.public_url || null,
    activeVariants,
    defaultVariant,
    totalAvailableStock,
    inStock: activeVariants.length > 0 && totalAvailableStock > 0,
    reviewCount,
    averageRating,
  };
}

export async function fetchStorefrontSettings() {
  if (!supabase) return null;
  const { data } = await supabase
    .from('storefront_settings')
    .select('*')
    .eq('setting_key', 'global')
    .maybeSingle();
  return data;
}

export async function fetchPublicCategories() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('categories')
    .select('id, parent_id, name, slug, description, image_url, display_order')
    .eq('is_active', true)
    .eq('is_archived', false)
    .order('display_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function fetchPublicBrands() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('brands')
    .select('id, name, slug, description, logo_url')
    .eq('is_active', true)
    .eq('is_archived', false)
    .order('name', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function fetchHomepageData() {
  if (!supabase) {
    return { banners: [], promotions: [], featuredProducts: [], newArrivals: [] };
  }

  const [bannersRes, promosRes, featuredRes, newestRes] = await Promise.all([
    supabase
      .from('banners')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true }),
    supabase
      .from('promotions')
      .select('*, coupons(code, description, discount_type, discount_value)')
      .eq('is_active', true)
      .order('starts_at', { ascending: false }),
    supabase
      .from('products')
      .select(PRODUCT_CARD_SELECT)
      .eq('status', 'active')
      .eq('moderation_status', 'approved')
      .eq('is_archived', false)
      .eq('is_featured', true)
      .order('updated_at', { ascending: false })
      .limit(8),
    supabase
      .from('products')
      .select(PRODUCT_CARD_SELECT)
      .eq('status', 'active')
      .eq('moderation_status', 'approved')
      .eq('is_archived', false)
      .order('created_at', { ascending: false })
      .limit(8),
  ]);

  if (bannersRes.error) throw bannersRes.error;
  if (promosRes.error) throw promosRes.error;
  if (featuredRes.error) throw featuredRes.error;
  if (newestRes.error) throw newestRes.error;

  return {
    banners: bannersRes.data || [],
    promotions: promosRes.data || [],
    featuredProducts: (featuredRes.data || []).map(computeProductSummary),
    newArrivals: (newestRes.data || []).map(computeProductSummary),
  };
}

export async function searchSuggestions(query) {
  const q = String(query || '').trim();
  if (!supabase || q.length < 2) return { products: [], categories: [], brands: [] };

  const pattern = `%${q}%`;
  const [prodRes, catRes, brandRes] = await Promise.all([
    supabase
      .from('products')
      .select('id, title, slug, selling_price, product_images(public_url, is_primary)')
      .eq('status', 'active')
      .eq('moderation_status', 'approved')
      .eq('is_archived', false)
      .ilike('title', pattern)
      .limit(5),
    supabase
      .from('categories')
      .select('id, name, slug, parent_id')
      .eq('is_active', true)
      .eq('is_archived', false)
      .ilike('name', pattern)
      .limit(4),
    supabase
      .from('brands')
      .select('id, name, slug')
      .eq('is_active', true)
      .eq('is_archived', false)
      .ilike('name', pattern)
      .limit(4),
  ]);

  return {
    products: (prodRes.data || []).map((p) => ({
      ...p,
      image:
        p.product_images?.find((i) => i.is_primary)?.public_url ||
        p.product_images?.[0]?.public_url ||
        null,
    })),
    categories: catRes.data || [],
    brands: brandRes.data || [],
  };
}

export async function fetchCatalogProducts({
  search = '',
  categoryId = '',
  subcategoryId = '',
  brandIds = [],
  minPrice = '',
  maxPrice = '',
  inStockOnly = false,
  minRating = 0,
  sort = 'newest',
  page = 1,
  pageSize = 12,
}) {
  if (!supabase) return { items: [], totalCount: 0 };

  let query = supabase
    .from('products')
    .select(PRODUCT_CARD_SELECT, { count: 'exact' })
    .eq('status', 'active')
    .eq('moderation_status', 'approved')
    .eq('is_archived', false);

  if (search.trim()) {
    const pattern = `%${search.trim()}%`;
    query = query.or(`title.ilike.${pattern},summary.ilike.${pattern},sku.ilike.${pattern}`);
  }
  if (categoryId) {
    query = query.eq('category_id', categoryId);
  }
  if (subcategoryId) {
    query = query.eq('subcategory_id', subcategoryId);
  }
  if (brandIds.length > 0) {
    query = query.in('brand_id', brandIds);
  }
  if (minPrice !== '' && Number.isFinite(Number(minPrice))) {
    query = query.gte('selling_price', Number(minPrice));
  }
  if (maxPrice !== '' && Number.isFinite(Number(maxPrice))) {
    query = query.lte('selling_price', Number(maxPrice));
  }

  switch (sort) {
    case 'price_asc':
      query = query.order('selling_price', { ascending: true });
      break;
    case 'price_desc':
      query = query.order('selling_price', { ascending: false });
      break;
    case 'featured':
      query = query.order('is_featured', { ascending: false }).order('created_at', { ascending: false });
      break;
    default:
      query = query.order('created_at', { ascending: false });
      break;
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  query = query.range(from, to);

  const { data, count, error } = await query;
  if (error) throw error;

  let items = (data || []).map(computeProductSummary);
  if (inStockOnly) {
    items = items.filter((item) => item.inStock);
  }
  if (minRating > 0) {
    items = items.filter((item) => item.averageRating >= minRating);
  }

  return { items, totalCount: count || items.length };
}

export async function fetchProductsByIds(ids = []) {
  if (!supabase || ids.length === 0) return [];
  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_CARD_SELECT)
    .in('id', ids)
    .eq('status', 'active')
    .eq('moderation_status', 'approved')
    .eq('is_archived', false);
  if (error) return [];
  const map = Object.fromEntries((data || []).map((p) => [p.id, computeProductSummary(p)]));
  return ids.map((id) => map[id]).filter(Boolean);
}

export async function fetchProductDetailBySlug(slug) {
  if (!supabase) return null;
  const { data: prod, error } = await supabase
    .from('products')
    .select(
      `
      *,
      categories!products_category_id_fkey(id, name, slug),
      subcategory:categories!products_subcategory_id_fkey(id, name, slug),
      brands(id, name, slug, logo_url, description),
      tax_categories(id, name, hsn_sac_code, tax_rates(id, label, gst_percentage, cgst_percentage, sgst_percentage, igst_percentage, effective_from, effective_to, is_active)),
      product_images(id, variant_id, public_url, alt_text, is_primary, sort_order),
      product_variants(
        *,
        inventory_balances(quantity_on_hand, reserved_quantity),
        variant_attribute_values(
          id, custom_value,
          attributes(id, name, code, input_type),
          attribute_options(id, label, value, swatch_hex)
        )
      ),
      product_reviews(id, user_id, reviewer_name, rating, title, comment, is_verified_purchase, is_approved, created_at)
    `
    )
    .eq('slug', slug)
    .eq('status', 'active')
    .eq('moderation_status', 'approved')
    .eq('is_archived', false)
    .maybeSingle();

  if (error) throw error;
  if (!prod) return null;

  const summary = computeProductSummary(prod);

  const { data: relatedRaw } = await supabase
    .from('products')
    .select(PRODUCT_CARD_SELECT)
    .eq('category_id', prod.category_id)
    .neq('id', prod.id)
    .eq('status', 'active')
    .eq('moderation_status', 'approved')
    .eq('is_archived', false)
    .limit(4);

  return {
    ...summary,
    relatedProducts: (relatedRaw || []).map(computeProductSummary),
  };
}

export async function checkPincodeDelivery(pincode) {
  if (!supabase) return null;
  const clean = String(pincode || '').trim();
  const [{ data: pinData, error: pinErr }, { data: zonesData }, { data: rulesData }, { data: settingsData }] =
    await Promise.all([
      supabase.from('serviceable_pincodes').select('*, shipping_zones(id, name)').eq('pincode', clean).maybeSingle(),
      supabase.from('shipping_zones').select('id, name, states').eq('is_active', true),
      supabase.from('shipping_rules').select('*').eq('is_active', true),
      supabase.from('storefront_settings').select('cod_enabled, platform_state').eq('setting_key', 'global').maybeSingle(),
    ]);
  if (pinErr) throw pinErr;
  return {
    pincode: clean,
    pincodeRecord: pinData,
    activeZones: zonesData || [],
    activeRules: rulesData || [],
    storefrontSettings: settingsData || null,
  };
}

function findZoneByName(activeZones = [], zoneName = null) {
  if (!zoneName || !Array.isArray(activeZones)) return null;
  const norm = zoneName.trim().toLowerCase();
  return activeZones.find((z) => String(z?.name || '').trim().toLowerCase() === norm) || null;
}

/**
 * Computes delivery serviceability, charge, day window, and business-day calendar date
 * using exact serviceable_pincodes overrides first, then Indian postal prefix + active zone/rule fallback.
 */
export function computeDeliveryEstimate({
  pincode = null,
  pincodeRecord = null,
  activeZones = [],
  activeRules = [],
  storefrontSettings = null,
  orderSubtotal = null,
  isFirstOrder = false,
  referenceDate = new Date(),
}) {
  const effectivePin = String(pincode || pincodeRecord?.pincode || '').trim();
  const prefixInfo = effectivePin ? classifyIndianPincode(effectivePin) : null;
  const codEnabledGlobally = storefrontSettings?.cod_enabled ?? true;

  let serviceable = null;
  let codAvailable = false;
  let zoneId = pincodeRecord?.zone_id || null;
  let zoneName = pincodeRecord?.shipping_zones?.name || null;
  let source = 'unknown';

  if (pincodeRecord) {
    serviceable = Boolean(pincodeRecord.is_serviceable);
    if (!zoneId && prefixInfo?.zoneName) {
      const inferredZone = findZoneByName(activeZones, prefixInfo.zoneName);
      zoneId = inferredZone?.id || null;
      zoneName = zoneName || inferredZone?.name || prefixInfo.zoneName;
    } else if (!zoneName && prefixInfo?.zoneName) {
      zoneName = prefixInfo.zoneName;
    }
    codAvailable = serviceable && Boolean(codEnabledGlobally) && Boolean(pincodeRecord.is_cod_available);
    source = 'pincode_record';
  } else if (prefixInfo) {
    serviceable = prefixInfo.serviceableByDefault;
    const matchedZone = findZoneByName(activeZones, prefixInfo.zoneName);
    zoneId = matchedZone?.id || null;
    zoneName = matchedZone?.name || prefixInfo.zoneName || null;
    codAvailable = serviceable && Boolean(codEnabledGlobally) && Boolean(prefixInfo.codByDefault);
    source = serviceable ? 'postal_prefix_zone' : 'unserviceable';
  }

  const subtotalNum = orderSubtotal == null ? null : Number(orderSubtotal);

  const eligibleRules = (activeRules || []).filter((rule) => {
    if (!rule) return false;
    if (rule.zone_id && rule.zone_id !== zoneId) return false;
    if (subtotalNum != null) {
      if (rule.min_order_value != null && subtotalNum < Number(rule.min_order_value)) return false;
      if (rule.max_order_value != null && subtotalNum > Number(rule.max_order_value)) return false;
    }
    return true;
  });

  // Prefer zone-specific rule over all-zones fallback, then newest rule
  eligibleRules.sort((a, b) => {
    const zoneDiff = Number(Boolean(b.zone_id)) - Number(Boolean(a.zone_id));
    if (zoneDiff !== 0) return zoneDiff;
    return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
  });
  const matchingRule = serviceable === false ? null : eligibleRules[0] || null;

  const chargeAmount = matchingRule
    ? matchingRule.first_order_free_enabled && isFirstOrder
      ? 0
      : Number(matchingRule.charge_amount || 0)
    : 0;

  let minDays = null;
  let maxDays = null;
  if (serviceable !== false) {
    if (pincodeRecord?.estimated_days != null) {
      minDays = Number(pincodeRecord.estimated_days);
      maxDays = minDays;
    } else if (matchingRule?.estimated_days_min != null || matchingRule?.estimated_days_max != null) {
      minDays =
        matchingRule.estimated_days_min != null
          ? Number(matchingRule.estimated_days_min)
          : Number(matchingRule.estimated_days_max);
      maxDays =
        matchingRule.estimated_days_max != null
          ? Number(matchingRule.estimated_days_max)
          : minDays;
    } else if (prefixInfo?.defaultDaysMin != null) {
      minDays = prefixInfo.defaultDaysMin;
      maxDays = prefixInfo.defaultDaysMax ?? minDays;
    }
  }

  let daysLabel = null;
  let estimatedDateLabel = null;
  let dispatchesNextWorkingDay = false;
  if (minDays != null && maxDays != null) {
    daysLabel = minDays === maxDays ? `${minDays} day(s)` : `${minDays}–${maxDays} days`;
    const startCalc = addBusinessDaysFromIst(referenceDate, minDays);
    const endCalc = addBusinessDaysFromIst(referenceDate, maxDays);
    dispatchesNextWorkingDay = startCalc.dispatchShifted;
    estimatedDateLabel =
      minDays === maxDays
        ? startCalc.formattedDate
        : `${startCalc.formattedDate} – ${endCalc.formattedDate}`;
  }

  return {
    serviceable,
    codAvailable,
    matchingRule,
    chargeAmount,
    minDays,
    maxDays,
    daysLabel,
    estimatedDateLabel,
    dispatchesNextWorkingDay,
    zoneId,
    zoneName,
    city: pincodeRecord?.city || prefixInfo?.city || null,
    state: pincodeRecord?.state || prefixInfo?.state || null,
    regionLabel: prefixInfo?.regionLabel || null,
    source,
  };
}

export async function fetchActivePublicCoupons() {
  // Public coupon table enumeration removed for security; customers apply known codes via validate_coupon_for_customer RPC.
  return [];
}

function normalizeSpecRows(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => ({
      key: String(item?.key ?? '').trim(),
      value: String(item?.value ?? '').trim(),
    }))
    .filter((item) => item.key && item.value);
}

/**
 * Merges product-level specifications with optional variant-level specification overrides.
 * Matching keys (case-insensitive) on the selected variant override the master product value.
 */
export function mergeProductSpecifications(product, selectedVariant = null) {
  const base = normalizeSpecRows(product?.specifications);
  const overrides = normalizeSpecRows(selectedVariant?.specifications);
  const merged = [];
  const indexByKey = new Map();

  for (const row of base) {
    const norm = row.key.toLowerCase();
    if (indexByKey.has(norm)) {
      merged[indexByKey.get(norm)] = row;
    } else {
      indexByKey.set(norm, merged.length);
      merged.push(row);
    }
  }

  for (const row of overrides) {
    const norm = row.key.toLowerCase();
    if (indexByKey.has(norm)) {
      merged[indexByKey.get(norm)] = row;
    } else {
      indexByKey.set(norm, merged.length);
      merged.push(row);
    }
  }

  return merged;
}

/**
 * Groups active variants by normalized attribute axis (e.g. Color, Size, Storage)
 * so storefronts can render multi-axis pickers when variants define attributes.
 */
export function buildVariantAttributeAxes(activeVariants = []) {
  const axesMap = new Map();

  for (const variant of activeVariants) {
    const stock = (variant.inventory_balances || []).reduce(
      (sum, b) => sum + Math.max(0, Number(b.quantity_on_hand || 0) - Number(b.reserved_quantity || 0)),
      0
    );

    for (const vav of variant.variant_attribute_values || []) {
      const attrId = vav.attributes?.id;
      const attrName = vav.attributes?.name;
      const label = vav.attribute_options?.label || vav.custom_value;
      const optionKey = vav.attribute_options?.id || (label ? `custom:${label}` : null);
      if (!attrId || !attrName || !optionKey || !label) continue;

      if (!axesMap.has(attrId)) {
        axesMap.set(attrId, { attributeId: attrId, name: attrName, options: new Map() });
      }
      const axis = axesMap.get(attrId);
      if (!axis.options.has(optionKey)) {
        axis.options.set(optionKey, {
          optionKey,
          label,
          swatchHex: vav.attribute_options?.swatch_hex || null,
          variants: [],
          hasStock: false,
        });
      }
      const opt = axis.options.get(optionKey);
      opt.variants.push(variant);
      if (stock > 0) opt.hasStock = true;
    }
  }

  return Array.from(axesMap.values()).map((axis) => ({
    attributeId: axis.attributeId,
    name: axis.name,
    options: Array.from(axis.options.values()),
  }));
}
