-- ============================================================================
-- TRENDZO — PHASE 7: SECURITY, INVENTORY, PAYMENT, GST & WORKFLOW HARDENING
-- Target: Supabase PostgreSQL (additive & idempotent; run AFTER Phases 1-6)
-- ============================================================================
-- Fixes addressed:
--   1. Drop direct customer INSERT/UPDATE policies on product_reviews (use submit_product_review RPC).
--   2. Restrict website_settings & coupons direct table reads; expose safe storefront_settings view.
--   3. Drop direct orders_admin_update & shipments_update policies; add update_order_notes_safe RPC.
--   4. Require inventory-tracked variants in calculate_order_pricing_preview & place_customer_order.
--   5. Reject unlisted delivery pincodes when serviceable_pincodes is populated; normalize Indian states.
--   6. Lock coupons FOR UPDATE before limit validation inside place_customer_order.
--   7. Add release_order_stock_and_coupon_internal, release_expired_unpaid_orders (30m TTL),
--      cancel_customer_order (self-serve pre-dispatch cancel), and restock on 'returned' orders.
--   8. Lock generate_invoice_for_order against unauthenticated callers and unpaid online orders.
--   9. Enforce forward-only shipment transitions, block shipping unpaid Razorpay orders, and
--      allow COD collection settlement strictly on COD orders in update_shipment_status_safe.
--  10. Flag late payments on cancelled orders & duplicate payments on paid orders in confirm_razorpay_payment_tx.
--  11. Add refunds.idempotency_key + GST credit_notes table & auto-issuance in apply_refund_tx.
--  12. Tighten process_return_request (when return_requests exists) to require 'received' before 'refunded'.
-- ============================================================================

-- 1. Product Reviews RLS Hardening (prevent forged verified_purchase / is_approved)
DROP POLICY IF EXISTS product_reviews_customer_insert ON public.product_reviews;
DROP POLICY IF EXISTS product_reviews_customer_update ON public.product_reviews;
DROP POLICY IF EXISTS product_reviews_admin_update ON public.product_reviews;
CREATE POLICY product_reviews_admin_update ON public.product_reviews
  FOR UPDATE TO authenticated
  USING (public.has_permission('catalog.write'))
  WITH CHECK (public.has_permission('catalog.write'));

-- 2. Restrict Direct Reads on website_settings & coupons; Expose Safe storefront_settings View
DROP POLICY IF EXISTS website_settings_public_select ON public.website_settings;
DROP POLICY IF EXISTS coupons_public_select ON public.coupons;

ALTER TABLE public.website_settings
  ALTER COLUMN site_name SET DEFAULT 'TRENDZO',
  ALTER COLUMN smtp_sender_name SET DEFAULT 'TRENDZO',
  ADD COLUMN IF NOT EXISTS credit_note_prefix text NOT NULL DEFAULT 'TRZ-CN',
  ADD COLUMN IF NOT EXISTS credit_note_next_seq integer NOT NULL DEFAULT 1;

UPDATE public.website_settings
SET
  site_name = CASE WHEN site_name IN ('Trenzo', 'Trendzo', 'TRENZO') THEN 'TRENDZO' ELSE site_name END,
  smtp_sender_name = CASE WHEN smtp_sender_name IN ('Trenzo', 'Trendzo', 'TRENZO') THEN 'TRENDZO' ELSE smtp_sender_name END
WHERE setting_key = 'global';

ALTER TABLE public.shipments
  ALTER COLUMN carrier_name SET DEFAULT 'Trendzo Fleet';

UPDATE public.shipments
SET carrier_name = 'Trendzo Fleet'
WHERE carrier_name = 'Trenzo Fleet';

ALTER TABLE public.product_reviews
  ALTER COLUMN reviewer_name SET DEFAULT 'Trendzo Customer';

UPDATE public.product_reviews
SET reviewer_name = 'Trendzo Customer'
WHERE reviewer_name = 'Trenzo Customer';

CREATE OR REPLACE VIEW public.storefront_settings
WITH (security_invoker = false) AS
SELECT
  id,
  setting_key,
  site_name,
  tagline,
  default_theme,
  default_currency,
  enabled_languages,
  support_email,
  support_phone,
  platform_legal_name,
  platform_gstin,
  platform_address,
  platform_state,
  platform_state_code,
  announcement_text,
  announcement_active,
  social_links,
  gst_pricing_mode,
  shipping_tax_enabled,
  shipping_gst_rate,
  razorpay_enabled,
  razorpay_mode,
  cod_enabled,
  supported_payment_methods,
  returns_enabled,
  return_window_days,
  refund_processing_days,
  return_policy_summary
FROM public.website_settings
WHERE setting_key = 'global';

REVOKE ALL ON public.storefront_settings FROM PUBLIC;
GRANT SELECT ON public.storefront_settings TO anon, authenticated;

-- 3. Remove Direct Table UPDATE Bypass on orders & shipments; Add Safe Notes RPC
DROP POLICY IF EXISTS orders_admin_update ON public.orders;
DROP POLICY IF EXISTS shipments_update ON public.shipments;

CREATE OR REPLACE FUNCTION public.update_order_notes_safe(
  p_order_id uuid,
  p_admin_notes text DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders;
BEGIN
  IF auth.uid() IS NULL OR NOT (public.has_permission('orders.write') OR public.is_admin_or_super()) THEN
    RAISE EXCEPTION 'Unauthorized: missing orders.write permission.';
  END IF;

  UPDATE public.orders
  SET admin_notes = NULLIF(trim(COALESCE(p_admin_notes, '')), '')
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found.', p_order_id;
  END IF;

  PERFORM public.log_admin_activity(
    'order.notes_updated',
    'order',
    p_order_id::text,
    jsonb_build_object('order_number', v_order.order_number)
  );

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.update_order_notes_safe(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_order_notes_safe(uuid, text) TO authenticated;

-- 4. Indian State Code/Name Normalization Helper for Reliable CGST+SGST vs IGST
CREATE OR REPLACE FUNCTION public.normalize_indian_state(p_state text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE lower(regexp_replace(trim(COALESCE(p_state, '')), '[^a-zA-Z0-9]+', ' ', 'g'))
    WHEN 'an' THEN 'andaman and nicobar islands'
    WHEN 'ap' THEN 'andhra pradesh'
    WHEN 'ar' THEN 'arunachal pradesh'
    WHEN 'as' THEN 'assam'
    WHEN 'br' THEN 'bihar'
    WHEN 'ch' THEN 'chandigarh'
    WHEN 'cg' THEN 'chhattisgarh'
    WHEN 'ct' THEN 'chhattisgarh'
    WHEN 'dl' THEN 'delhi'
    WHEN 'nct of delhi' THEN 'delhi'
    WHEN 'new delhi' THEN 'delhi'
    WHEN 'ga' THEN 'goa'
    WHEN 'gj' THEN 'gujarat'
    WHEN 'hr' THEN 'haryana'
    WHEN 'hp' THEN 'himachal pradesh'
    WHEN 'jk' THEN 'jammu and kashmir'
    WHEN 'jh' THEN 'jharkhand'
    WHEN 'ka' THEN 'karnataka'
    WHEN 'kl' THEN 'kerala'
    WHEN 'la' THEN 'ladakh'
    WHEN 'mp' THEN 'madhya pradesh'
    WHEN 'mh' THEN 'maharashtra'
    WHEN 'mn' THEN 'manipur'
    WHEN 'ml' THEN 'meghalaya'
    WHEN 'mz' THEN 'mizoram'
    WHEN 'nl' THEN 'nagaland'
    WHEN 'od' THEN 'odisha'
    WHEN 'or' THEN 'odisha'
    WHEN 'orissa' THEN 'odisha'
    WHEN 'py' THEN 'puducherry'
    WHEN 'pondicherry' THEN 'puducherry'
    WHEN 'pb' THEN 'punjab'
    WHEN 'rj' THEN 'rajasthan'
    WHEN 'sk' THEN 'sikkim'
    WHEN 'tn' THEN 'tamil nadu'
    WHEN 'ts' THEN 'telangana'
    WHEN 'tg' THEN 'telangana'
    WHEN 'tr' THEN 'tripura'
    WHEN 'up' THEN 'uttar pradesh'
    WHEN 'uk' THEN 'uttarakhand'
    WHEN 'ut' THEN 'uttarakhand'
    WHEN 'wb' THEN 'west bengal'
    ELSE lower(regexp_replace(trim(COALESCE(p_state, '')), '[^a-zA-Z0-9]+', ' ', 'g'))
  END;
$$;

-- 5. Hardened Checkout Pricing Preview (Variant-Tracked Stock, Pincode Check, Normalized State)
CREATE OR REPLACE FUNCTION public.calculate_order_pricing_preview(
  p_address_id uuid,
  p_coupon_code text DEFAULT NULL,
  p_payment_method text DEFAULT 'razorpay'
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_address public.customer_addresses;
  v_cart public.carts;
  v_settings public.website_settings;
  v_default_loc_id uuid;
  v_item record;
  v_balance public.inventory_balances;
  v_items jsonb := '[]'::jsonb;
  v_tax_mode text;
  v_subtotal numeric(12,2) := 0;
  v_discount_total numeric(12,2) := 0;
  v_coupon_res jsonb;
  v_coupon_applied text := NULL;
  v_has_pincodes boolean := false;
  v_pincode_rec public.serviceable_pincodes;
  v_ship_rule public.shipping_rules;
  v_prior_orders integer := 0;
  v_shipping_base numeric(12,2) := 0;
  v_shipping_tax numeric(12,2) := 0;
  v_shipping_cgst numeric(12,2) := 0;
  v_shipping_sgst numeric(12,2) := 0;
  v_shipping_igst numeric(12,2) := 0;
  v_business_state text := '';
  v_customer_state text := '';
  v_is_intra boolean := false;
  v_idx integer := 0;
  v_count integer := 0;
  v_alloc_discount numeric(12,2);
  v_remaining_discount numeric(12,2);
  v_line_gross numeric(12,2);
  v_line_net numeric(12,2);
  v_line_taxable numeric(12,2);
  v_line_tax numeric(12,2);
  v_line_cgst numeric(12,2);
  v_line_sgst numeric(12,2);
  v_line_igst numeric(12,2);
  v_line_total numeric(12,2);
  v_taxable_total numeric(12,2) := 0;
  v_cgst_total numeric(12,2) := 0;
  v_sgst_total numeric(12,2) := 0;
  v_igst_total numeric(12,2) := 0;
  v_tax_total numeric(12,2) := 0;
  v_grand_total numeric(12,2) := 0;
  v_tax_rate numeric(5,2);
  v_hsn_sac text;
  v_cod_allowed boolean := false;
  v_days_min integer;
  v_days_max integer;
  v_raw_lines jsonb := '[]'::jsonb;
  v_line jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_address FROM public.customer_addresses WHERE id = p_address_id AND user_id = v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected delivery address is invalid.';
  END IF;

  SELECT * INTO v_cart FROM public.carts WHERE user_id = v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Your shopping cart is empty.';
  END IF;

  SELECT * INTO v_settings FROM public.website_settings WHERE setting_key = 'global' LIMIT 1;
  v_tax_mode := COALESCE(v_settings.gst_pricing_mode, 'inclusive');
  v_business_state := public.normalize_indian_state(v_settings.platform_state);
  v_customer_state := public.normalize_indian_state(v_address.state);
  v_is_intra := (v_business_state <> '' AND v_customer_state <> '' AND v_business_state = v_customer_state);

  SELECT id INTO v_default_loc_id FROM public.inventory_locations WHERE is_default = true LIMIT 1;
  IF v_default_loc_id IS NULL THEN
    RAISE EXCEPTION 'Default fulfillment warehouse is not configured.';
  END IF;

  -- Pass 1: Require stock-tracked variant & collect live prices, HSN & GST rates
  FOR v_item IN
    SELECT
      ci.quantity,
      ci.product_id,
      ci.variant_id,
      p.title AS product_title,
      p.sku AS product_sku,
      p.mrp AS product_mrp,
      p.selling_price AS product_price,
      p.seller_id,
      p.tax_category_id,
      p.status AS product_status,
      p.moderation_status,
      p.is_archived AS product_archived,
      pv.sku AS variant_sku,
      pv.variant_name,
      pv.mrp AS variant_mrp,
      pv.selling_price AS variant_price,
      pv.is_active AS variant_active,
      pv.is_archived AS variant_archived
    FROM public.cart_items ci
    JOIN public.products p ON p.id = ci.product_id
    LEFT JOIN public.product_variants pv ON pv.id = ci.variant_id
    WHERE ci.cart_id = v_cart.id
    ORDER BY ci.created_at
  LOOP
    IF v_item.product_status <> 'active' OR v_item.moderation_status <> 'approved' OR v_item.product_archived THEN
      RAISE EXCEPTION 'Product "%" is currently unavailable.', v_item.product_title;
    END IF;

    IF v_item.variant_id IS NULL THEN
      RAISE EXCEPTION 'Please select an active inventory-tracked variant for "%".', v_item.product_title;
    END IF;

    IF NOT COALESCE(v_item.variant_active, false) OR COALESCE(v_item.variant_archived, false) THEN
      RAISE EXCEPTION 'Selected variant for "%" is unavailable.', v_item.product_title;
    END IF;

    SELECT * INTO v_balance FROM public.inventory_balances
    WHERE variant_id = v_item.variant_id AND location_id = v_default_loc_id;

    IF NOT FOUND OR (v_balance.quantity_on_hand - v_balance.reserved_quantity) < v_item.quantity THEN
      RAISE EXCEPTION 'Insufficient stock for "% (%)"', v_item.product_title, v_item.variant_name;
    END IF;

    v_tax_rate := 0;
    v_hsn_sac := NULL;
    IF v_item.tax_category_id IS NOT NULL THEN
      SELECT tc.hsn_sac_code INTO v_hsn_sac FROM public.tax_categories tc WHERE tc.id = v_item.tax_category_id;
      SELECT tr.gst_percentage INTO v_tax_rate
      FROM public.tax_rates tr
      WHERE tr.tax_category_id = v_item.tax_category_id
        AND tr.is_active = true
        AND tr.effective_from <= CURRENT_DATE
        AND (tr.effective_to IS NULL OR tr.effective_to >= CURRENT_DATE)
      ORDER BY tr.effective_from DESC
      LIMIT 1;
      v_tax_rate := COALESCE(v_tax_rate, 0);
    END IF;

    v_line_gross := ROUND(COALESCE(v_item.variant_price, v_item.product_price) * v_item.quantity, 2);
    v_subtotal := v_subtotal + v_line_gross;
    v_count := v_count + 1;

    v_raw_lines := v_raw_lines || jsonb_build_object(
      'product_id', v_item.product_id,
      'variant_id', v_item.variant_id,
      'seller_id', v_item.seller_id,
      'product_title', v_item.product_title,
      'sku', COALESCE(v_item.variant_sku, v_item.product_sku, 'SKU-UNSET'),
      'variant_name', v_item.variant_name,
      'hsn_sac', v_hsn_sac,
      'quantity', v_item.quantity,
      'unit_mrp', COALESCE(v_item.variant_mrp, v_item.product_mrp),
      'unit_price', COALESCE(v_item.variant_price, v_item.product_price),
      'line_gross', v_line_gross,
      'gst_rate', v_tax_rate
    );
  END LOOP;

  IF v_count = 0 THEN
    RAISE EXCEPTION 'Your shopping cart is empty.';
  END IF;

  -- Coupon validation
  IF p_coupon_code IS NOT NULL AND length(trim(p_coupon_code)) > 0 THEN
    v_coupon_res := public.validate_coupon_for_customer(p_coupon_code, v_subtotal);
    IF NOT COALESCE((v_coupon_res ->> 'valid')::boolean, false) THEN
      RAISE EXCEPTION '%', COALESCE(v_coupon_res ->> 'message', 'Invalid coupon.');
    END IF;
    v_discount_total := LEAST(v_subtotal, COALESCE((v_coupon_res ->> 'discount_amount')::numeric, 0));
    v_coupon_applied := v_coupon_res ->> 'code';
  END IF;

  -- Pass 2: Proportional coupon allocation & deterministic CGST/SGST vs IGST split
  v_remaining_discount := v_discount_total;
  FOR v_idx IN 0 .. (v_count - 1) LOOP
    v_line := v_raw_lines -> v_idx;
    v_line_gross := (v_line ->> 'line_gross')::numeric;
    v_tax_rate := (v_line ->> 'gst_rate')::numeric;

    IF v_idx = v_count - 1 THEN
      v_alloc_discount := v_remaining_discount;
    ELSIF v_subtotal > 0 THEN
      v_alloc_discount := ROUND((v_line_gross / v_subtotal) * v_discount_total, 2);
      v_alloc_discount := LEAST(v_alloc_discount, v_remaining_discount);
    ELSE
      v_alloc_discount := 0;
    END IF;
    v_remaining_discount := v_remaining_discount - v_alloc_discount;
    v_line_net := GREATEST(0, v_line_gross - v_alloc_discount);

    IF v_tax_mode = 'inclusive' THEN
      IF v_tax_rate > 0 THEN
        v_line_taxable := ROUND(v_line_net / (1.0 + (v_tax_rate / 100.0)), 2);
        v_line_tax := v_line_net - v_line_taxable;
      ELSE
        v_line_taxable := v_line_net;
        v_line_tax := 0;
      END IF;
      v_line_total := v_line_net;
    ELSE
      v_line_taxable := v_line_net;
      v_line_tax := ROUND((v_line_taxable * v_tax_rate) / 100.0, 2);
      v_line_total := v_line_taxable + v_line_tax;
    END IF;

    IF v_is_intra THEN
      v_line_cgst := ROUND(v_line_tax / 2.0, 2);
      v_line_sgst := v_line_tax - v_line_cgst;
      v_line_igst := 0;
    ELSE
      v_line_cgst := 0;
      v_line_sgst := 0;
      v_line_igst := v_line_tax;
    END IF;

    v_taxable_total := v_taxable_total + v_line_taxable;
    v_cgst_total := v_cgst_total + v_line_cgst;
    v_sgst_total := v_sgst_total + v_line_sgst;
    v_igst_total := v_igst_total + v_line_igst;
    v_tax_total := v_tax_total + v_line_tax;

    v_items := v_items || jsonb_build_object(
      'product_id', v_line -> 'product_id',
      'variant_id', v_line -> 'variant_id',
      'seller_id', v_line -> 'seller_id',
      'product_title', v_line ->> 'product_title',
      'sku', v_line ->> 'sku',
      'variant_name', v_line ->> 'variant_name',
      'hsn_sac', v_line ->> 'hsn_sac',
      'quantity', (v_line ->> 'quantity')::integer,
      'unit_mrp', (v_line ->> 'unit_mrp')::numeric,
      'unit_price', (v_line ->> 'unit_price')::numeric,
      'discount_amount', v_alloc_discount,
      'taxable_value', v_line_taxable,
      'gst_rate', v_tax_rate,
      'cgst_amount', v_line_cgst,
      'sgst_amount', v_line_sgst,
      'igst_amount', v_line_igst,
      'tax_amount', v_line_tax,
      'line_total', v_line_total
    );
  END LOOP;

  -- Pincode & Shipping evaluation (reject unlisted pincodes when serviceable_pincodes is populated)
  SELECT EXISTS (SELECT 1 FROM public.serviceable_pincodes) INTO v_has_pincodes;
  SELECT * INTO v_pincode_rec FROM public.serviceable_pincodes WHERE pincode = v_address.pincode LIMIT 1;
  IF (v_has_pincodes AND NOT FOUND) OR (FOUND AND NOT v_pincode_rec.is_serviceable) THEN
    RAISE EXCEPTION 'Delivery is currently unavailable for pincode %.', v_address.pincode;
  END IF;

  v_cod_allowed := COALESCE(v_settings.cod_enabled, true) AND COALESCE(v_pincode_rec.is_cod_available, false);

  SELECT COUNT(*) INTO v_prior_orders
  FROM public.orders
  WHERE customer_id = v_user_id AND status NOT IN ('cancelled', 'returned');

  SELECT * INTO v_ship_rule
  FROM public.shipping_rules sr
  WHERE sr.is_active = true
    AND (sr.zone_id IS NULL OR sr.zone_id = v_pincode_rec.zone_id)
    AND (sr.min_order_value IS NULL OR v_subtotal >= sr.min_order_value)
    AND (sr.max_order_value IS NULL OR v_subtotal <= sr.max_order_value)
  ORDER BY (sr.zone_id IS NOT NULL) DESC, sr.created_at DESC
  LIMIT 1;

  IF FOUND THEN
    IF v_ship_rule.first_order_free_enabled AND v_prior_orders = 0 THEN
      v_shipping_base := 0;
    ELSE
      v_shipping_base := COALESCE(v_ship_rule.charge_amount, 0);
    END IF;
    v_days_min := COALESCE(v_pincode_rec.estimated_days, v_ship_rule.estimated_days_min);
    v_days_max := COALESCE(v_pincode_rec.estimated_days, v_ship_rule.estimated_days_max, v_days_min);
  ELSE
    v_days_min := v_pincode_rec.estimated_days;
    v_days_max := v_pincode_rec.estimated_days;
  END IF;

  IF COALESCE(v_settings.shipping_tax_enabled, false) AND v_shipping_base > 0 AND COALESCE(v_settings.shipping_gst_rate, 0) > 0 THEN
    v_shipping_tax := ROUND((v_shipping_base * v_settings.shipping_gst_rate) / 100.0, 2);
    IF v_is_intra THEN
      v_shipping_cgst := ROUND(v_shipping_tax / 2.0, 2);
      v_shipping_sgst := v_shipping_tax - v_shipping_cgst;
      v_shipping_igst := 0;
    ELSE
      v_shipping_cgst := 0;
      v_shipping_sgst := 0;
      v_shipping_igst := v_shipping_tax;
    END IF;
    v_cgst_total := v_cgst_total + v_shipping_cgst;
    v_sgst_total := v_sgst_total + v_shipping_sgst;
    v_igst_total := v_igst_total + v_shipping_igst;
    v_tax_total := v_tax_total + v_shipping_tax;
  END IF;

  IF v_tax_mode = 'inclusive' THEN
    v_grand_total := GREATEST(0, ROUND((v_subtotal - v_discount_total) + v_shipping_base + v_shipping_tax, 2));
  ELSE
    v_grand_total := GREATEST(0, ROUND((v_subtotal - v_discount_total) + (v_tax_total - v_shipping_tax) + v_shipping_base + v_shipping_tax, 2));
  END IF;

  RETURN jsonb_build_object(
    'currency', 'INR',
    'tax_mode', v_tax_mode,
    'business_state', COALESCE(v_settings.platform_state, ''),
    'place_of_supply_state', COALESCE(v_address.state, ''),
    'is_intra_state', v_is_intra,
    'subtotal_amount', v_subtotal,
    'discount_amount', v_discount_total,
    'coupon_code', v_coupon_applied,
    'taxable_amount', v_taxable_total,
    'cgst_total', v_cgst_total,
    'sgst_total', v_sgst_total,
    'igst_total', v_igst_total,
    'tax_amount', v_tax_total,
    'shipping_amount', v_shipping_base,
    'shipping_tax_amount', v_shipping_tax,
    'grand_total', v_grand_total,
    'cod_allowed', v_cod_allowed,
    'razorpay_enabled', COALESCE(v_settings.razorpay_enabled, true),
    'estimated_days_min', v_days_min,
    'estimated_days_max', v_days_max,
    'items', v_items
  );
END;
$$;

-- 6. Hardened Atomic Order Placement (Coupon FOR UPDATE Before Limit Check + Strict Stock Tracking)
CREATE OR REPLACE FUNCTION public.place_customer_order(
  p_address_id uuid,
  p_coupon_code text DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL,
  p_payment_method text DEFAULT 'cod'
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile public.profiles;
  v_existing_order public.orders;
  v_address public.customer_addresses;
  v_cart public.carts;
  v_pricing jsonb;
  v_method text := lower(trim(COALESCE(p_payment_method, 'cod')));
  v_settings public.website_settings;
  v_default_loc_id uuid;
  v_order_number text;
  v_order public.orders;
  v_coupon public.coupons;
  v_user_uses integer := 0;
  v_line jsonb;
  v_balance public.inventory_balances;
  v_qty integer;
  v_variant_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order.';
  END IF;

  IF v_method NOT IN ('razorpay', 'cod') THEN
    RAISE EXCEPTION 'Unsupported payment method.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;
  IF NOT FOUND OR NOT v_profile.is_active THEN
    RAISE EXCEPTION 'Your account is inactive or unavailable.';
  END IF;

  IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
    SELECT * INTO v_existing_order
    FROM public.orders
    WHERE customer_id = v_user_id AND idempotency_key = trim(p_idempotency_key)
    LIMIT 1;
    IF FOUND THEN
      RETURN v_existing_order;
    END IF;
  END IF;

  SELECT * INTO v_settings FROM public.website_settings WHERE setting_key = 'global' LIMIT 1;
  IF v_method = 'razorpay' AND NOT COALESCE(v_settings.razorpay_enabled, true) THEN
    RAISE EXCEPTION 'Online Razorpay payment is currently disabled.';
  END IF;

  -- Lock coupon row BEFORE checking usage limits to eliminate concurrent redemption race conditions
  IF p_coupon_code IS NOT NULL AND length(trim(p_coupon_code)) > 0 THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE upper(code) = upper(trim(p_coupon_code))
    FOR UPDATE;
  END IF;

  v_pricing := public.calculate_order_pricing_preview(p_address_id, p_coupon_code, v_method);

  IF v_coupon.id IS NOT NULL THEN
    IF v_coupon.usage_limit_total IS NOT NULL AND v_coupon.used_count >= v_coupon.usage_limit_total THEN
      RAISE EXCEPTION 'This coupon has reached its usage limit.';
    END IF;
    IF v_coupon.usage_limit_per_customer IS NOT NULL THEN
      SELECT COUNT(*) INTO v_user_uses
      FROM public.coupon_redemptions
      WHERE coupon_id = v_coupon.id AND user_id = v_user_id;
      IF v_user_uses >= v_coupon.usage_limit_per_customer THEN
        RAISE EXCEPTION 'You have already used this coupon the maximum number of times.';
      END IF;
    END IF;
  END IF;

  IF v_method = 'cod' AND NOT COALESCE((v_pricing ->> 'cod_allowed')::boolean, false) THEN
    RAISE EXCEPTION 'Cash on Delivery is unavailable for this delivery pincode or currently disabled.';
  END IF;

  SELECT * INTO v_address FROM public.customer_addresses WHERE id = p_address_id AND user_id = v_user_id;
  SELECT * INTO v_cart FROM public.carts WHERE user_id = v_user_id;
  SELECT id INTO v_default_loc_id FROM public.inventory_locations WHERE is_default = true LIMIT 1;
  IF v_default_loc_id IS NULL THEN
    RAISE EXCEPTION 'Default fulfillment warehouse is not configured.';
  END IF;

  v_order_number := 'TRZ-' || to_char(timezone('utc', now()), 'YYYYMMDD') || '-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.orders (
    order_number,
    customer_id,
    status,
    payment_status,
    payment_method,
    currency,
    subtotal_amount,
    discount_amount,
    tax_mode,
    taxable_amount,
    cgst_total,
    sgst_total,
    igst_total,
    tax_amount,
    shipping_amount,
    shipping_tax_amount,
    grand_total,
    business_state_snapshot,
    place_of_supply_state,
    stock_state,
    coupon_code_snapshot,
    shipping_address_snapshot,
    billing_address_snapshot,
    idempotency_key
  ) VALUES (
    v_order_number,
    v_user_id,
    'pending',
    'pending',
    v_method,
    'INR',
    (v_pricing ->> 'subtotal_amount')::numeric,
    (v_pricing ->> 'discount_amount')::numeric,
    COALESCE(v_pricing ->> 'tax_mode', 'inclusive'),
    (v_pricing ->> 'taxable_amount')::numeric,
    (v_pricing ->> 'cgst_total')::numeric,
    (v_pricing ->> 'sgst_total')::numeric,
    (v_pricing ->> 'igst_total')::numeric,
    (v_pricing ->> 'tax_amount')::numeric,
    (v_pricing ->> 'shipping_amount')::numeric,
    (v_pricing ->> 'shipping_tax_amount')::numeric,
    (v_pricing ->> 'grand_total')::numeric,
    v_pricing ->> 'business_state',
    v_pricing ->> 'place_of_supply_state',
    CASE WHEN v_method = 'razorpay' THEN 'reserved' ELSE 'deducted' END,
    v_pricing ->> 'coupon_code',
    jsonb_build_object(
      'label', v_address.label,
      'recipient_name', v_address.recipient_name,
      'phone', v_address.phone,
      'address_line1', v_address.address_line1,
      'address_line2', v_address.address_line2,
      'landmark', v_address.landmark,
      'city', v_address.city,
      'state', v_address.state,
      'pincode', v_address.pincode
    ),
    jsonb_build_object(
      'recipient_name', v_address.recipient_name,
      'city', v_address.city,
      'state', v_address.state,
      'pincode', v_address.pincode
    ),
    NULLIF(trim(COALESCE(p_idempotency_key, '')), '')
  )
  RETURNING * INTO v_order;

  PERFORM set_config('trenzo.allow_stock_mutation', 'on', true);

  FOR v_line IN SELECT * FROM jsonb_array_elements(v_pricing -> 'items') LOOP
    v_qty := (v_line ->> 'quantity')::integer;
    v_variant_id := NULLIF(v_line ->> 'variant_id', '')::uuid;

    IF v_variant_id IS NULL THEN
      RAISE EXCEPTION 'Product "%" requires an inventory-tracked variant.', v_line ->> 'product_title';
    END IF;

    INSERT INTO public.order_items (
      order_id, product_id, variant_id, seller_id,
      product_title_snapshot, sku_snapshot, variant_description_snapshot, hsn_sac_snapshot,
      quantity, unit_mrp, unit_price, discount_amount,
      tax_mode_snapshot, taxable_value, tax_rate_snapshot,
      cgst_amount, sgst_amount, igst_amount, tax_amount, line_total
    ) VALUES (
      v_order.id,
      NULLIF(v_line ->> 'product_id', '')::uuid,
      v_variant_id,
      NULLIF(v_line ->> 'seller_id', '')::uuid,
      v_line ->> 'product_title',
      v_line ->> 'sku',
      NULLIF(v_line ->> 'variant_name', ''),
      NULLIF(v_line ->> 'hsn_sac', ''),
      v_qty,
      (v_line ->> 'unit_mrp')::numeric,
      (v_line ->> 'unit_price')::numeric,
      (v_line ->> 'discount_amount')::numeric,
      COALESCE(v_pricing ->> 'tax_mode', 'inclusive'),
      (v_line ->> 'taxable_value')::numeric,
      (v_line ->> 'gst_rate')::numeric,
      (v_line ->> 'cgst_amount')::numeric,
      (v_line ->> 'sgst_amount')::numeric,
      (v_line ->> 'igst_amount')::numeric,
      (v_line ->> 'tax_amount')::numeric,
      (v_line ->> 'line_total')::numeric
    );

    SELECT * INTO v_balance
    FROM public.inventory_balances
    WHERE variant_id = v_variant_id AND location_id = v_default_loc_id
    FOR UPDATE;

    IF NOT FOUND OR (v_balance.quantity_on_hand - v_balance.reserved_quantity) < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for "%".', v_line ->> 'product_title';
    END IF;

    IF v_method = 'razorpay' THEN
      UPDATE public.inventory_balances
      SET reserved_quantity = reserved_quantity + v_qty
      WHERE id = v_balance.id;
    ELSE
      UPDATE public.inventory_balances
      SET quantity_on_hand = quantity_on_hand - v_qty
      WHERE id = v_balance.id;

      INSERT INTO public.inventory_movements (
        inventory_balance_id, variant_id, location_id, movement_type,
        quantity_delta, balance_before, balance_after, reason,
        reference_type, reference_id, actor_id
      ) VALUES (
        v_balance.id, v_variant_id, v_default_loc_id, 'order_deduction',
        -v_qty, v_balance.quantity_on_hand, v_balance.quantity_on_hand - v_qty,
        format('COD order %s placed', v_order_number), 'order', v_order.id, v_user_id
      );
    END IF;
  END LOOP;

  IF v_method = 'cod' THEN
    INSERT INTO public.payments (
      order_id, customer_id, provider, amount, currency, payment_method, status, signature_verified
    ) VALUES (
      v_order.id, v_user_id, 'cod', v_order.grand_total, v_order.currency, 'cod', 'pending', false
    );
  END IF;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, changed_by, note)
  VALUES (
    v_order.id,
    NULL,
    'pending',
    v_user_id,
    CASE WHEN v_method = 'razorpay'
      THEN 'Order created; awaiting Razorpay payment confirmation'
      ELSE 'COD order placed via customer checkout'
    END
  );

  IF v_pricing ->> 'coupon_code' IS NOT NULL AND v_coupon.id IS NOT NULL THEN
    INSERT INTO public.coupon_redemptions (coupon_id, user_id, order_id, discount_amount)
    VALUES (v_coupon.id, v_user_id, v_order.id, (v_pricing ->> 'discount_amount')::numeric);

    UPDATE public.coupons SET used_count = used_count + 1 WHERE id = v_coupon.id;
  END IF;

  DELETE FROM public.cart_items WHERE cart_id = v_cart.id;
  RETURN v_order;
END;
$$;

-- 7. Internal Helper: Release Stock & Reverse Coupon Usage for Cancelled/Returned/Expired Orders
CREATE OR REPLACE FUNCTION public.release_order_stock_and_coupon_internal(
  p_order_id uuid,
  p_reason text DEFAULT 'Order released',
  p_actor_id uuid DEFAULT NULL,
  p_release_coupon boolean DEFAULT true
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders;
  v_default_loc_id uuid;
  v_item record;
  v_balance public.inventory_balances;
  v_redemption record;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_order.stock_state IN ('reserved', 'deducted') THEN
    SELECT id INTO v_default_loc_id FROM public.inventory_locations WHERE is_default = true LIMIT 1;
    IF v_default_loc_id IS NOT NULL THEN
      PERFORM set_config('trenzo.allow_stock_mutation', 'on', true);
      FOR v_item IN SELECT variant_id, quantity FROM public.order_items WHERE order_id = v_order.id LOOP
        IF v_item.variant_id IS NOT NULL THEN
          SELECT * INTO v_balance FROM public.inventory_balances
          WHERE variant_id = v_item.variant_id AND location_id = v_default_loc_id FOR UPDATE;
          IF FOUND THEN
            IF v_order.stock_state = 'reserved' THEN
              UPDATE public.inventory_balances
              SET reserved_quantity = GREATEST(0, reserved_quantity - v_item.quantity)
              WHERE id = v_balance.id;
            ELSE
              UPDATE public.inventory_balances
              SET quantity_on_hand = quantity_on_hand + v_item.quantity
              WHERE id = v_balance.id;

              INSERT INTO public.inventory_movements (
                inventory_balance_id, variant_id, location_id, movement_type,
                quantity_delta, balance_before, balance_after, reason,
                reference_type, reference_id, actor_id
              ) VALUES (
                v_balance.id, v_item.variant_id, v_default_loc_id, 'return_restock',
                v_item.quantity, v_balance.quantity_on_hand, v_balance.quantity_on_hand + v_item.quantity,
                p_reason, 'order', v_order.id, p_actor_id
              );
            END IF;
          END IF;
        END IF;
      END LOOP;
    END IF;

    UPDATE public.orders SET stock_state = 'released' WHERE id = v_order.id;
  END IF;

  IF p_release_coupon AND v_order.payment_status IN ('pending', 'failed', 'authorized') THEN
    FOR v_redemption IN
      DELETE FROM public.coupon_redemptions
      WHERE order_id = v_order.id
      RETURNING coupon_id
    LOOP
      UPDATE public.coupons
      SET used_count = GREATEST(0, used_count - 1)
      WHERE id = v_redemption.coupon_id;
    END LOOP;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.release_order_stock_and_coupon_internal(uuid, text, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_order_stock_and_coupon_internal(uuid, text, uuid, boolean) TO service_role;

-- 8. Auto-Expire Unpaid Online Orders (frees reserved stock & coupons after 30 min)
CREATE OR REPLACE FUNCTION public.release_expired_unpaid_orders(p_expiry_minutes integer DEFAULT 30)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cutoff timestamptz := timezone('utc', now()) - make_interval(mins => GREATEST(5, COALESCE(p_expiry_minutes, 30)));
  v_ord public.orders;
  v_count integer := 0;
BEGIN
  IF current_setting('role', true) IS DISTINCT FROM 'service_role'
     AND NOT (auth.uid() IS NOT NULL AND (public.has_permission('orders.write') OR public.is_admin_or_super())) THEN
    RAISE EXCEPTION 'Unauthorized: only backend service or orders.write admin may run expiry cleanup.';
  END IF;

  FOR v_ord IN
    SELECT *
    FROM public.orders
    WHERE payment_method = 'razorpay'
      AND status = 'pending'
      AND payment_status IN ('pending', 'failed')
      AND created_at < v_cutoff
    ORDER BY created_at ASC
    LIMIT 100
    FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM public.release_order_stock_and_coupon_internal(
      v_ord.id,
      format('Unpaid order %s auto-expired after %s minutes', v_ord.order_number, GREATEST(5, COALESCE(p_expiry_minutes, 30))),
      NULL,
      true
    );

    UPDATE public.payments
    SET status = 'cancelled'
    WHERE order_id = v_ord.id AND status IN ('pending', 'failed');

    UPDATE public.payment_attempts
    SET status = 'cancelled',
        completed_at = COALESCE(completed_at, timezone('utc', now()))
    WHERE order_id = v_ord.id AND status IN ('created', 'pending', 'failed');

    UPDATE public.orders
    SET status = 'cancelled'
    WHERE id = v_ord.id;

    INSERT INTO public.order_status_history (order_id, from_status, to_status, changed_by, note)
    VALUES (
      v_ord.id,
      'pending',
      'cancelled',
      NULL,
      format('Auto-cancelled after %s minutes without verified payment; stock and coupon released.', GREATEST(5, COALESCE(p_expiry_minutes, 30)))
    );

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.release_expired_unpaid_orders(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.release_expired_unpaid_orders(integer) TO authenticated, service_role;

-- 9. Customer Self-Serve Order Cancellation (Pre-dispatch only)
CREATE OR REPLACE FUNCTION public.cancel_customer_order(
  p_order_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_order public.orders;
  v_old_status public.order_status_enum;
  v_note text := COALESCE(NULLIF(trim(COALESCE(p_reason, '')), ''), 'Cancelled by customer before dispatch');
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id AND customer_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found or unauthorized.';
  END IF;

  IF v_order.status IN ('cancelled', 'returned') THEN
    RETURN v_order;
  END IF;

  IF v_order.status NOT IN ('pending', 'confirmed', 'processing') THEN
    RAISE EXCEPTION 'Orders in "%" status can no longer be cancelled directly.', v_order.status;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.shipments s
    WHERE s.order_id = v_order.id
      AND s.status IN ('dispatched', 'in_transit', 'out_for_delivery', 'delivered')
  ) THEN
    RAISE EXCEPTION 'This order has already been dispatched and cannot be cancelled.';
  END IF;

  v_old_status := v_order.status;

  PERFORM public.release_order_stock_and_coupon_internal(
    v_order.id,
    format('Customer cancelled order %s', v_order.order_number),
    v_user_id,
    true
  );

  UPDATE public.payments
  SET status = 'cancelled'
  WHERE order_id = v_order.id AND status IN ('pending', 'failed');

  UPDATE public.payment_attempts
  SET status = 'cancelled',
      completed_at = COALESCE(completed_at, timezone('utc', now()))
  WHERE order_id = v_order.id AND status IN ('created', 'pending', 'failed');

  UPDATE public.orders
  SET status = 'cancelled'
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, changed_by, note)
  VALUES (v_order.id, v_old_status, 'cancelled', v_user_id, v_note);

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    v_user_id,
    'customer',
    'order.cancelled_by_customer',
    'order',
    v_order.id::text,
    jsonb_build_object('order_number', v_order.order_number, 'from', v_old_status, 'reason', v_note, 'payment_status', v_order.payment_status)
  );

  IF v_order.payment_status = 'paid' THEN
    INSERT INTO public.notifications (title, message, severity, entity_type, entity_id, action_url)
    VALUES (
      'Customer Cancelled Paid Order — Refund Needed',
      format('Order %s (%s) was cancelled by customer after payment. Initiate refund from Payments.', v_order.order_number, v_order.grand_total),
      'warning'::public.notification_severity_enum,
      'order',
      v_order.id,
      format('/admin/orders/%s', v_order.id)
    );
  END IF;

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_customer_order(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_customer_order(uuid, text) TO authenticated;

-- 10. Hardened Invoice Generation (Block anon/null auth & unpaid online orders)
CREATE OR REPLACE FUNCTION public.generate_invoice_for_order(
  p_order_id uuid,
  p_trigger_event text DEFAULT 'manual'
)
RETURNS public.invoices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing public.invoices;
  v_order public.orders;
  v_settings public.website_settings;
  v_customer public.profiles;
  v_items jsonb;
  v_seq integer;
  v_prefix text;
  v_fy text;
  v_inv_number text;
  v_inv public.invoices;
BEGIN
  IF current_setting('role', true) IS DISTINCT FROM 'service_role' THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Unauthorized: authentication required to issue invoice.';
    END IF;
    IF NOT (
      public.has_permission('invoices.write')
      OR public.has_permission('orders.write')
      OR public.has_permission('delivery.write')
      OR public.is_admin_or_super()
    ) THEN
      RAISE EXCEPTION 'Unauthorized: missing permission to issue invoice.';
    END IF;
  END IF;

  SELECT * INTO v_existing FROM public.invoices WHERE order_id = p_order_id LIMIT 1;
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found for invoice generation.';
  END IF;

  IF v_order.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cannot generate an invoice for a cancelled order.';
  END IF;

  SELECT * INTO v_settings FROM public.website_settings WHERE setting_key = 'global' FOR UPDATE;

  IF v_order.payment_status NOT IN ('paid', 'partially_refunded', 'refunded') THEN
    IF NOT (
      v_order.payment_method = 'cod'
      AND COALESCE(v_settings.invoice_generation_event, 'payment_confirmed') IN ('order_dispatched', 'order_delivered')
      AND v_order.status IN ('shipped', 'delivered')
    ) THEN
      RAISE EXCEPTION 'Cannot generate a GST invoice for an unpaid order (payment status: %).', v_order.payment_status;
    END IF;
  END IF;

  SELECT * INTO v_customer FROM public.profiles WHERE id = v_order.customer_id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'product_title', oi.product_title_snapshot,
    'sku', oi.sku_snapshot,
    'variant_description', oi.variant_description_snapshot,
    'hsn_sac', oi.hsn_sac_snapshot,
    'quantity', oi.quantity,
    'unit_mrp', oi.unit_mrp,
    'unit_price', oi.unit_price,
    'discount_amount', oi.discount_amount,
    'taxable_value', oi.taxable_value,
    'gst_rate', oi.tax_rate_snapshot,
    'cgst_amount', oi.cgst_amount,
    'sgst_amount', oi.sgst_amount,
    'igst_amount', oi.igst_amount,
    'tax_amount', oi.tax_amount,
    'line_total', oi.line_total
  ) ORDER BY oi.created_at), '[]'::jsonb)
  INTO v_items
  FROM public.order_items oi
  WHERE oi.order_id = v_order.id;

  v_prefix := COALESCE(NULLIF(trim(v_settings.invoice_prefix), ''), 'TRZ');
  v_fy := public.get_indian_financial_year(CURRENT_DATE);
  v_seq := COALESCE(v_settings.invoice_next_seq, 1);

  IF COALESCE(v_settings.invoice_fy_aware, true) THEN
    v_inv_number := format('%s/%s/%s', v_prefix, v_fy, lpad(v_seq::text, 5, '0'));
  ELSE
    v_inv_number := format('%s-%s', v_prefix, lpad(v_seq::text, 6, '0'));
  END IF;

  IF v_settings.id IS NOT NULL THEN
    UPDATE public.website_settings
    SET invoice_next_seq = v_seq + 1
    WHERE id = v_settings.id;
  END IF;

  INSERT INTO public.invoices (
    order_id,
    invoice_number,
    financial_year,
    invoice_date,
    invoice_status,
    trigger_event,
    business_snapshot,
    customer_snapshot,
    items_snapshot,
    tax_snapshot,
    subtotal_amount,
    discount_amount,
    taxable_amount,
    cgst_total,
    sgst_total,
    igst_total,
    shipping_amount,
    shipping_tax_amount,
    tax_total,
    grand_total,
    currency,
    created_by
  ) VALUES (
    v_order.id,
    v_inv_number,
    v_fy,
    CURRENT_DATE,
    'issued',
    p_trigger_event,
    jsonb_build_object(
      'site_name', v_settings.site_name,
      'legal_name', v_settings.platform_legal_name,
      'gstin', v_settings.platform_gstin,
      'pan', v_settings.platform_pan,
      'address', v_settings.platform_address,
      'state', v_settings.platform_state,
      'state_code', v_settings.platform_state_code,
      'support_email', v_settings.support_email,
      'support_phone', v_settings.support_phone,
      'terms', v_settings.invoice_terms
    ),
    jsonb_build_object(
      'full_name', COALESCE(v_customer.full_name, v_order.shipping_address_snapshot ->> 'recipient_name'),
      'email', v_customer.email,
      'phone', COALESCE(v_order.shipping_address_snapshot ->> 'phone', v_customer.phone),
      'shipping_address', v_order.shipping_address_snapshot,
      'billing_address', COALESCE(v_order.billing_address_snapshot, v_order.shipping_address_snapshot)
    ),
    v_items,
    jsonb_build_object(
      'tax_mode', v_order.tax_mode,
      'business_state', v_order.business_state_snapshot,
      'place_of_supply_state', v_order.place_of_supply_state,
      'payment_method', v_order.payment_method,
      'payment_status', v_order.payment_status,
      'razorpay_payment_id', v_order.razorpay_payment_id,
      'shipping_sac_code', COALESCE(v_settings.shipping_sac_code, '996812')
    ),
    v_order.subtotal_amount,
    v_order.discount_amount,
    v_order.taxable_amount,
    v_order.cgst_total,
    v_order.sgst_total,
    v_order.igst_total,
    v_order.shipping_amount,
    v_order.shipping_tax_amount,
    v_order.tax_amount,
    v_order.grand_total,
    v_order.currency,
    auth.uid()
  )
  RETURNING * INTO v_inv;

  RETURN v_inv;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_invoice_for_order(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_invoice_for_order(uuid, text) TO authenticated, service_role;

-- 11. Hardened confirm_razorpay_payment_tx (Flag Cancelled-Order & Duplicate Payments)
CREATE OR REPLACE FUNCTION public.confirm_razorpay_payment_tx(
  p_order_id uuid,
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_payment_method text,
  p_amount numeric,
  p_signature_verified boolean,
  p_provider_metadata jsonb DEFAULT '{}'::jsonb,
  p_source text DEFAULT 'verify_api',
  p_razorpay_qr_id text DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders;
  v_payment public.payments;
  v_settings public.website_settings;
  v_default_loc_id uuid;
  v_item record;
  v_balance public.inventory_balances;
  v_next_status public.order_status_enum;
  v_clean_rzp_order_id text := NULLIF(trim(COALESCE(p_razorpay_order_id, '')), '');
  v_clean_qr_id text := NULLIF(trim(COALESCE(p_razorpay_qr_id, '')), '');
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found.', p_order_id;
  END IF;

  -- Exact same payment already confirmed: idempotent no-op
  IF v_order.payment_status IN ('paid', 'partially_refunded', 'refunded')
     AND v_order.razorpay_payment_id = p_razorpay_payment_id THEN
    RETURN v_order;
  END IF;

  -- Anomaly 1: Order was already paid with a DIFFERENT Razorpay Payment ID -> preserve original, flag for refund
  IF v_order.payment_status IN ('paid', 'partially_refunded', 'refunded')
     AND v_order.razorpay_payment_id IS DISTINCT FROM p_razorpay_payment_id THEN
    INSERT INTO public.payments (
      order_id, customer_id, provider, razorpay_order_id, razorpay_qr_id, razorpay_payment_id,
      amount, currency, payment_method, status, signature_verified, captured_at, provider_metadata
    ) VALUES (
      p_order_id, v_order.customer_id, 'razorpay', v_clean_rzp_order_id, v_clean_qr_id, p_razorpay_payment_id,
      p_amount, v_order.currency, p_payment_method, 'paid', p_signature_verified,
      timezone('utc', now()),
      COALESCE(p_provider_metadata, '{}'::jsonb) || jsonb_build_object(
        'duplicate_payment_on_paid_order', true,
        'requires_refund', true,
        'original_payment_id', v_order.razorpay_payment_id
      )
    )
    ON CONFLICT (razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL DO NOTHING;

    INSERT INTO public.notifications (title, message, severity, entity_type, entity_id, action_url)
    VALUES (
      'Duplicate Payment Detected — Refund Required',
      format('Order %s already paid (%s) received another payment (%s). Review and refund duplicate.', v_order.order_number, v_order.razorpay_payment_id, p_razorpay_payment_id),
      'error'::public.notification_severity_enum,
      'order',
      v_order.id,
      format('/admin/orders/%s', v_order.id)
    );

    INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
    VALUES (
      v_order.customer_id, 'system', 'payment.duplicate_on_paid_order', 'order', v_order.id::text,
      jsonb_build_object('order_number', v_order.order_number, 'existing_payment_id', v_order.razorpay_payment_id, 'duplicate_payment_id', p_razorpay_payment_id, 'amount', p_amount, 'source', p_source)
    );

    RETURN v_order;
  END IF;

  -- Anomaly 2: Payment arrived AFTER order was cancelled -> record payment flagged for refund & alert admin, keep cancelled
  IF v_order.status = 'cancelled' THEN
    INSERT INTO public.payments (
      order_id, customer_id, provider, razorpay_order_id, razorpay_qr_id, razorpay_payment_id,
      amount, currency, payment_method, status, signature_verified, captured_at, provider_metadata
    ) VALUES (
      p_order_id, v_order.customer_id, 'razorpay', v_clean_rzp_order_id, v_clean_qr_id, p_razorpay_payment_id,
      p_amount, v_order.currency, p_payment_method, 'paid', p_signature_verified,
      timezone('utc', now()),
      COALESCE(p_provider_metadata, '{}'::jsonb) || jsonb_build_object(
        'late_payment_on_cancelled_order', true,
        'requires_refund', true
      )
    )
    ON CONFLICT (razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL DO UPDATE
      SET status = 'paid',
          provider_metadata = public.payments.provider_metadata || jsonb_build_object('late_payment_on_cancelled_order', true, 'requires_refund', true);

    INSERT INTO public.notifications (title, message, severity, entity_type, entity_id, action_url)
    VALUES (
      'Late Payment on Cancelled Order — Refund Required',
      format('Cancelled order %s received payment %s (INR %s). Issue a refund immediately.', v_order.order_number, p_razorpay_payment_id, p_amount),
      'error'::public.notification_severity_enum,
      'order',
      v_order.id,
      format('/admin/orders/%s', v_order.id)
    );

    INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
    VALUES (
      v_order.customer_id, 'system', 'payment.late_on_cancelled_order', 'order', v_order.id::text,
      jsonb_build_object('order_number', v_order.order_number, 'razorpay_payment_id', p_razorpay_payment_id, 'amount', p_amount, 'source', p_source)
    );

    RETURN v_order;
  END IF;

  SELECT * INTO v_settings FROM public.website_settings WHERE setting_key = 'global' LIMIT 1;
  SELECT id INTO v_default_loc_id FROM public.inventory_locations WHERE is_default = true LIMIT 1;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE order_id = p_order_id
    AND (
      (v_clean_rzp_order_id IS NOT NULL AND razorpay_order_id = v_clean_rzp_order_id)
      OR (v_clean_qr_id IS NOT NULL AND razorpay_qr_id = v_clean_qr_id)
      OR razorpay_payment_id = p_razorpay_payment_id
    )
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    UPDATE public.payments
    SET razorpay_order_id = COALESCE(v_clean_rzp_order_id, razorpay_order_id),
        razorpay_qr_id = COALESCE(v_clean_qr_id, razorpay_qr_id),
        razorpay_payment_id = p_razorpay_payment_id,
        payment_method = COALESCE(NULLIF(trim(p_payment_method), ''), payment_method),
        status = 'paid',
        signature_verified = COALESCE(p_signature_verified, signature_verified),
        captured_at = COALESCE(captured_at, timezone('utc', now())),
        provider_metadata = COALESCE(p_provider_metadata, provider_metadata)
    WHERE id = v_payment.id
    RETURNING * INTO v_payment;
  ELSE
    INSERT INTO public.payments (
      order_id, customer_id, provider, razorpay_order_id, razorpay_qr_id, razorpay_payment_id,
      amount, currency, payment_method, status, signature_verified, captured_at, provider_metadata
    ) VALUES (
      p_order_id, v_order.customer_id, 'razorpay', v_clean_rzp_order_id, v_clean_qr_id, p_razorpay_payment_id,
      p_amount, v_order.currency, p_payment_method, 'paid', p_signature_verified,
      timezone('utc', now()), COALESCE(p_provider_metadata, '{}'::jsonb)
    )
    RETURNING * INTO v_payment;
  END IF;

  UPDATE public.payment_attempts
  SET payment_id = v_payment.id,
      status = 'paid',
      completed_at = COALESCE(completed_at, timezone('utc', now()))
  WHERE order_id = p_order_id
    AND (
      (v_clean_rzp_order_id IS NOT NULL AND razorpay_order_id = v_clean_rzp_order_id)
      OR (v_clean_qr_id IS NOT NULL AND razorpay_qr_id = v_clean_qr_id)
    );

  IF v_order.stock_state = 'reserved' AND v_default_loc_id IS NOT NULL THEN
    PERFORM set_config('trenzo.allow_stock_mutation', 'on', true);
    FOR v_item IN SELECT variant_id, quantity FROM public.order_items WHERE order_id = v_order.id LOOP
      IF v_item.variant_id IS NOT NULL THEN
        SELECT * INTO v_balance FROM public.inventory_balances
        WHERE variant_id = v_item.variant_id AND location_id = v_default_loc_id FOR UPDATE;
        IF FOUND THEN
          UPDATE public.inventory_balances
          SET reserved_quantity = GREATEST(0, reserved_quantity - v_item.quantity),
              quantity_on_hand = GREATEST(0, quantity_on_hand - v_item.quantity)
          WHERE id = v_balance.id;

          INSERT INTO public.inventory_movements (
            inventory_balance_id, variant_id, location_id, movement_type,
            quantity_delta, balance_before, balance_after, reason,
            reference_type, reference_id, actor_id
          ) VALUES (
            v_balance.id, v_item.variant_id, v_default_loc_id, 'order_deduction',
            -v_item.quantity, v_balance.quantity_on_hand, GREATEST(0, v_balance.quantity_on_hand - v_item.quantity),
            format('Payment verified (%s) for order %s', p_razorpay_payment_id, v_order.order_number),
            'order', v_order.id, v_order.customer_id
          );
        END IF;
      END IF;
    END LOOP;
  END IF;

  v_next_status := CASE
    WHEN v_order.status = 'pending' AND COALESCE(v_settings.auto_confirm_paid_orders, true) THEN 'confirmed'
    ELSE v_order.status
  END;

  UPDATE public.orders
  SET payment_status = 'paid',
      payment_method = 'razorpay',
      razorpay_order_id = COALESCE(v_clean_rzp_order_id, razorpay_order_id),
      razorpay_payment_id = p_razorpay_payment_id,
      paid_at = COALESCE(paid_at, timezone('utc', now())),
      stock_state = CASE WHEN stock_state = 'reserved' THEN 'deducted' ELSE stock_state END,
      status = v_next_status
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  IF v_next_status IS DISTINCT FROM 'pending' THEN
    INSERT INTO public.order_status_history (order_id, from_status, to_status, changed_by, note)
    VALUES (
      v_order.id, 'pending', v_next_status, v_order.customer_id,
      format('Payment verified (%s via %s)', p_razorpay_payment_id, p_source)
    );
  END IF;

  IF COALESCE(v_settings.invoice_generation_event, 'payment_confirmed') = 'payment_confirmed' THEN
    PERFORM public.generate_invoice_for_order(v_order.id, 'payment_confirmed');
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    v_order.customer_id, 'system', 'payment.verified', 'order', v_order.id::text,
    jsonb_build_object(
      'order_number', v_order.order_number,
      'razorpay_payment_id', p_razorpay_payment_id,
      'razorpay_qr_id', v_clean_qr_id,
      'amount', p_amount,
      'source', p_source
    )
  );

  RETURN v_order;
END;
$$;

-- 12. Refunds Idempotency & GST Credit Notes
ALTER TABLE public.refunds ADD COLUMN IF NOT EXISTS idempotency_key text;
CREATE UNIQUE INDEX IF NOT EXISTS idx_refunds_payment_idempotency_unique
  ON public.refunds(payment_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  credit_note_number text NOT NULL UNIQUE,
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE RESTRICT,
  refund_id uuid NOT NULL UNIQUE REFERENCES public.refunds(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  financial_year text NOT NULL,
  credit_note_date date NOT NULL DEFAULT CURRENT_DATE,
  reason text,
  business_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  customer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  tax_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  taxable_amount numeric(12,2) NOT NULL DEFAULT 0,
  cgst_total numeric(12,2) NOT NULL DEFAULT 0,
  sgst_total numeric(12,2) NOT NULL DEFAULT 0,
  igst_total numeric(12,2) NOT NULL DEFAULT 0,
  tax_total numeric(12,2) NOT NULL DEFAULT 0,
  grand_total numeric(12,2) NOT NULL DEFAULT 0,
  currency char(3) NOT NULL DEFAULT 'INR',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_credit_notes_order_id ON public.credit_notes(order_id);
ALTER TABLE public.credit_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS credit_notes_select ON public.credit_notes;
CREATE POLICY credit_notes_select ON public.credit_notes
  FOR SELECT TO authenticated
  USING (
    public.has_permission('invoices.read')
    OR public.has_permission('orders.read')
    OR public.is_admin_or_super()
    OR EXISTS (
      SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.customer_id = auth.uid()
    )
  );

DROP TRIGGER IF EXISTS trg_credit_notes_immutable ON public.credit_notes;
CREATE TRIGGER trg_credit_notes_immutable
  BEFORE UPDATE OR DELETE ON public.credit_notes
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

CREATE OR REPLACE FUNCTION public.apply_refund_tx(
  p_payment_id uuid,
  p_razorpay_refund_id text,
  p_amount numeric,
  p_refund_status text,
  p_reason text DEFAULT NULL,
  p_actor_id uuid DEFAULT NULL,
  p_provider_ref jsonb DEFAULT '{}'::jsonb
)
RETURNS public.refunds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_payment public.payments;
  v_refund public.refunds;
  v_invoice public.invoices;
  v_settings public.website_settings;
  v_total_processed numeric(12,2);
  v_next_pay_status text;
  v_order_pay_status public.payment_status_enum;
  v_ratio numeric(12,6);
  v_cn_taxable numeric(12,2);
  v_cn_cgst numeric(12,2);
  v_cn_sgst numeric(12,2);
  v_cn_igst numeric(12,2);
  v_cn_tax numeric(12,2);
  v_cn_seq integer;
  v_cn_fy text;
  v_cn_number text;
BEGIN
  SELECT * INTO v_payment FROM public.payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment record not found.';
  END IF;

  SELECT * INTO v_refund FROM public.refunds WHERE razorpay_refund_id = p_razorpay_refund_id FOR UPDATE;
  IF FOUND THEN
    UPDATE public.refunds
    SET status = p_refund_status,
        provider_reference = COALESCE(p_provider_ref, provider_reference),
        processed_at = CASE WHEN p_refund_status = 'processed' THEN COALESCE(processed_at, timezone('utc', now())) ELSE processed_at END
    WHERE id = v_refund.id
    RETURNING * INTO v_refund;
  ELSE
    INSERT INTO public.refunds (
      payment_id, order_id, razorpay_refund_id, amount, status, reason, initiated_by, provider_reference, processed_at, idempotency_key
    ) VALUES (
      v_payment.id, v_payment.order_id, p_razorpay_refund_id, p_amount, p_refund_status, p_reason, p_actor_id,
      COALESCE(p_provider_ref, '{}'::jsonb),
      CASE WHEN p_refund_status = 'processed' THEN timezone('utc', now()) ELSE NULL END,
      NULLIF(trim(COALESCE(p_provider_ref ->> 'idempotency_key', '')), '')
    )
    RETURNING * INTO v_refund;
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO v_total_processed
  FROM public.refunds
  WHERE payment_id = v_payment.id AND status = 'processed';

  IF v_total_processed > 0 THEN
    IF v_total_processed >= v_payment.amount THEN
      v_next_pay_status := 'refunded';
      v_order_pay_status := 'refunded';
    ELSE
      v_next_pay_status := 'partially_refunded';
      v_order_pay_status := 'partially_refunded';
    END IF;

    UPDATE public.payments
    SET refunded_amount = v_total_processed,
        status = v_next_pay_status
    WHERE id = v_payment.id;

    UPDATE public.orders
    SET payment_status = v_order_pay_status
    WHERE id = v_payment.order_id;
  END IF;

  -- Issue proportional GST Credit Note automatically when refund is processed and an invoice exists
  IF p_refund_status = 'processed'
     AND NOT EXISTS (SELECT 1 FROM public.credit_notes WHERE refund_id = v_refund.id) THEN
    SELECT * INTO v_invoice FROM public.invoices WHERE order_id = v_payment.order_id LIMIT 1;
    IF FOUND AND v_invoice.grand_total > 0 THEN
      SELECT * INTO v_settings FROM public.website_settings WHERE setting_key = 'global' FOR UPDATE;
      v_ratio := LEAST(1.0, v_refund.amount / v_invoice.grand_total);
      v_cn_taxable := ROUND(v_invoice.taxable_amount * v_ratio, 2);
      v_cn_cgst := ROUND(v_invoice.cgst_total * v_ratio, 2);
      v_cn_sgst := ROUND(v_invoice.sgst_total * v_ratio, 2);
      v_cn_igst := ROUND(v_invoice.igst_total * v_ratio, 2);
      v_cn_tax := v_cn_cgst + v_cn_sgst + v_cn_igst;

      v_cn_seq := COALESCE(v_settings.credit_note_next_seq, 1);
      v_cn_fy := public.get_indian_financial_year(CURRENT_DATE);
      v_cn_number := format('%s/%s/%s', COALESCE(NULLIF(trim(v_settings.credit_note_prefix), ''), 'TRZ-CN'), v_cn_fy, lpad(v_cn_seq::text, 5, '0'));

      IF v_settings.id IS NOT NULL THEN
        UPDATE public.website_settings SET credit_note_next_seq = v_cn_seq + 1 WHERE id = v_settings.id;
      END IF;

      INSERT INTO public.credit_notes (
        credit_note_number, invoice_id, refund_id, order_id, financial_year, credit_note_date,
        reason, business_snapshot, customer_snapshot, tax_snapshot,
        taxable_amount, cgst_total, sgst_total, igst_total, tax_total, grand_total, currency, created_by
      ) VALUES (
        v_cn_number, v_invoice.id, v_refund.id, v_payment.order_id, v_cn_fy, CURRENT_DATE,
        COALESCE(v_refund.reason, 'Customer refund processed'),
        v_invoice.business_snapshot,
        v_invoice.customer_snapshot,
        v_invoice.tax_snapshot || jsonb_build_object('original_invoice_number', v_invoice.invoice_number, 'razorpay_refund_id', v_refund.razorpay_refund_id),
        v_cn_taxable, v_cn_cgst, v_cn_sgst, v_cn_igst, v_cn_tax, v_refund.amount, v_payment.currency, p_actor_id
      );
    END IF;
  END IF;

  RETURN v_refund;
END;
$$;

-- 13. Hardened update_order_status_safe (Restocks both 'cancelled' and 'returned', releases coupon if unpaid)
CREATE OR REPLACE FUNCTION public.update_order_status_safe(
  p_order_id uuid,
  p_new_status public.order_status_enum,
  p_note text DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders;
  v_old_status public.order_status_enum;
  v_allowed boolean := false;
  v_settings public.website_settings;
BEGIN
  IF p_new_status = 'cancelled' THEN
    IF NOT (public.has_permission('orders.cancel') OR public.has_permission('orders.write')) THEN
      RAISE EXCEPTION 'Unauthorized: missing orders.cancel or orders.write permission.';
    END IF;
  ELSE
    IF NOT public.has_permission('orders.write') THEN
      RAISE EXCEPTION 'Unauthorized: missing orders.write permission.';
    END IF;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found.', p_order_id;
  END IF;

  v_old_status := v_order.status;
  IF v_old_status = p_new_status THEN
    RETURN v_order;
  END IF;

  v_allowed := CASE v_old_status
    WHEN 'pending' THEN p_new_status IN ('confirmed', 'processing', 'cancelled')
    WHEN 'confirmed' THEN p_new_status IN ('processing', 'shipped', 'cancelled')
    WHEN 'processing' THEN p_new_status IN ('shipped', 'cancelled')
    WHEN 'shipped' THEN p_new_status IN ('delivered', 'returned')
    WHEN 'delivered' THEN p_new_status IN ('returned')
    ELSE false
  END;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Invalid order status transition: % -> %.', v_old_status, p_new_status;
  END IF;

  IF p_new_status IN ('cancelled', 'returned') AND v_order.stock_state IN ('reserved', 'deducted') THEN
    PERFORM public.release_order_stock_and_coupon_internal(
      v_order.id,
      format('Order %s marked %s; stock restored', v_order.order_number, p_new_status),
      auth.uid(),
      p_new_status = 'cancelled'
    );
  END IF;

  UPDATE public.orders
  SET status = p_new_status,
      stock_state = CASE WHEN p_new_status IN ('cancelled', 'returned') THEN 'released' ELSE stock_state END
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, changed_by, note)
  VALUES (p_order_id, v_old_status, p_new_status, auth.uid(), p_note);

  SELECT * INTO v_settings FROM public.website_settings WHERE setting_key = 'global' LIMIT 1;
  IF (p_new_status = 'shipped' AND v_settings.invoice_generation_event = 'order_dispatched')
     OR (p_new_status = 'delivered' AND v_settings.invoice_generation_event IN ('order_dispatched', 'order_delivered')) THEN
    IF v_order.payment_status IN ('paid', 'partially_refunded', 'refunded') OR v_order.payment_method = 'cod' THEN
      PERFORM public.generate_invoice_for_order(v_order.id, v_settings.invoice_generation_event);
    END IF;
  END IF;

  PERFORM public.log_admin_activity(
    'order.status_updated',
    'order',
    p_order_id::text,
    jsonb_build_object('order_number', v_order.order_number, 'from', v_old_status, 'to', p_new_status, 'note', p_note)
  );

  RETURN v_order;
END;
$$;

-- 14. Hardened update_shipment_status_safe (Forward-Only Transitions, Block Unpaid Online Shipments, Strict COD)
CREATE OR REPLACE FUNCTION public.update_shipment_status_safe(
  p_shipment_id uuid,
  p_new_status public.shipment_status_enum,
  p_note text DEFAULT NULL,
  p_failure_reason text DEFAULT NULL,
  p_cod_collected boolean DEFAULT NULL
)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ship public.shipments;
  v_old public.shipment_status_enum;
  v_order public.orders;
  v_allowed boolean := false;
  v_note_clean text;
  v_failure_clean text;
  v_prev_order_status public.order_status_enum;
  v_target_order_status public.order_status_enum;
  v_settings public.website_settings;
BEGIN
  IF NOT (
    public.has_permission('delivery.write')
    OR public.has_permission('delivery.assign')
    OR public.is_admin_or_super()
  ) THEN
    RAISE EXCEPTION 'Unauthorized: missing delivery update permission.';
  END IF;

  SELECT * INTO v_ship FROM public.shipments WHERE id = p_shipment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Shipment not found.';
  END IF;

  IF NOT (
    v_ship.assigned_delivery_staff_id = auth.uid()
    OR public.has_permission('delivery.assign')
    OR public.is_admin_or_super()
  ) THEN
    RAISE EXCEPTION 'Unauthorized: shipment is not assigned to you.';
  END IF;

  v_old := v_ship.status;
  v_note_clean := NULLIF(trim(COALESCE(p_note, '')), '');
  v_failure_clean := NULLIF(trim(COALESCE(p_failure_reason, '')), '');

  -- Enforce valid forward shipment transitions (matches SHIPMENT_TRANSITIONS)
  IF v_old IS DISTINCT FROM p_new_status THEN
    v_allowed := CASE v_old
      WHEN 'pending' THEN p_new_status IN ('packed', 'dispatched', 'in_transit', 'out_for_delivery')
      WHEN 'packed' THEN p_new_status IN ('dispatched', 'in_transit', 'out_for_delivery', 'delivered')
      WHEN 'dispatched' THEN p_new_status IN ('in_transit', 'out_for_delivery', 'delivered', 'failed_attempt', 'returned')
      WHEN 'in_transit' THEN p_new_status IN ('out_for_delivery', 'delivered', 'failed_attempt', 'returned')
      WHEN 'out_for_delivery' THEN p_new_status IN ('delivered', 'failed_attempt', 'returned')
      WHEN 'failed_attempt' THEN p_new_status IN ('out_for_delivery', 'delivered', 'returned')
      WHEN 'delivered' THEN p_new_status IN ('returned')
      ELSE false
    END;

    IF NOT v_allowed THEN
      RAISE EXCEPTION 'Invalid shipment transition: % -> %.', v_old, p_new_status;
    END IF;
  END IF;

  IF p_new_status = 'failed_attempt' AND v_failure_clean IS NULL AND v_note_clean IS NULL THEN
    RAISE EXCEPTION 'Provide a failure reason or delivery remark for a failed delivery attempt.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = v_ship.order_id FOR UPDATE;
  IF FOUND THEN
    IF v_order.status = 'cancelled' THEN
      RAISE EXCEPTION 'Cannot update shipment for a cancelled order.';
    END IF;

    IF p_new_status IN ('dispatched', 'in_transit', 'out_for_delivery', 'delivered')
       AND v_order.payment_method = 'razorpay'
       AND v_order.payment_status NOT IN ('paid', 'partially_refunded', 'refunded') THEN
      RAISE EXCEPTION 'Cannot dispatch or deliver an unpaid online Razorpay order (payment status: %).', v_order.payment_status;
    END IF;

    IF COALESCE(p_cod_collected, false) = true AND v_order.payment_method IS DISTINCT FROM 'cod' THEN
      RAISE EXCEPTION 'COD cash collection can only be recorded for Cash on Delivery orders.';
    END IF;
  END IF;

  UPDATE public.shipments
  SET status = p_new_status,
      delivery_notes = COALESCE(v_note_clean, delivery_notes),
      proof_note = CASE
        WHEN p_new_status = 'delivered' THEN COALESCE(v_note_clean, proof_note)
        ELSE proof_note
      END,
      failure_reason = CASE
        WHEN p_new_status = 'failed_attempt' THEN COALESCE(v_failure_clean, v_note_clean, failure_reason)
        WHEN p_new_status = 'delivered' THEN NULL
        ELSE failure_reason
      END,
      cod_collected = CASE
        WHEN v_order.payment_method = 'cod' THEN COALESCE(p_cod_collected, cod_collected)
        ELSE false
      END,
      cod_collected_at = CASE
        WHEN v_order.payment_method = 'cod' AND COALESCE(p_cod_collected, false) = true AND cod_collected_at IS NULL
          THEN timezone('utc', now())
        ELSE cod_collected_at
      END,
      dispatched_at = CASE
        WHEN p_new_status IN ('dispatched', 'in_transit', 'out_for_delivery', 'delivered') AND dispatched_at IS NULL
          THEN timezone('utc', now())
        ELSE dispatched_at
      END,
      delivered_at = CASE
        WHEN p_new_status = 'delivered' THEN COALESCE(delivered_at, timezone('utc', now()))
        ELSE delivered_at
      END
  WHERE id = p_shipment_id
  RETURNING * INTO v_ship;

  IF v_old IS DISTINCT FROM p_new_status OR v_note_clean IS NOT NULL OR v_failure_clean IS NOT NULL THEN
    INSERT INTO public.shipment_events (shipment_id, from_status, to_status, note, actor_id)
    VALUES (
      p_shipment_id,
      v_old,
      p_new_status,
      COALESCE(
        CASE
          WHEN p_new_status = 'failed_attempt' AND v_failure_clean IS NOT NULL
            THEN COALESCE(v_failure_clean || COALESCE(' — ' || v_note_clean, ''), v_failure_clean)
          ELSE v_note_clean
        END,
        format('Status updated to %s', replace(p_new_status::text, '_', ' '))
      ),
      auth.uid()
    );
  END IF;

  IF FOUND THEN
    v_target_order_status := NULL;

    IF p_new_status IN ('dispatched', 'in_transit', 'out_for_delivery')
       AND v_order.status IN ('pending', 'confirmed', 'processing') THEN
      v_target_order_status := 'shipped';
    ELSIF p_new_status = 'delivered'
       AND v_order.status IN ('pending', 'confirmed', 'processing', 'shipped') THEN
      v_target_order_status := 'delivered';
    ELSIF p_new_status = 'returned'
       AND v_order.status IN ('shipped', 'delivered') THEN
      v_target_order_status := 'returned';
    END IF;

    IF v_target_order_status = 'returned' AND v_order.stock_state IN ('reserved', 'deducted') THEN
      PERFORM public.release_order_stock_and_coupon_internal(
        v_order.id,
        format('Shipment %s returned; stock restored', v_ship.tracking_code),
        auth.uid(),
        false
      );
    END IF;

    IF v_target_order_status IS NOT NULL AND v_target_order_status IS DISTINCT FROM v_order.status THEN
      v_prev_order_status := v_order.status;
      UPDATE public.orders
      SET status = v_target_order_status,
          stock_state = CASE WHEN v_target_order_status = 'returned' THEN 'released' ELSE stock_state END,
          payment_status = CASE
            WHEN p_new_status = 'delivered'
             AND v_order.payment_method = 'cod'
             AND COALESCE(p_cod_collected, false) = true
             AND payment_status IN ('pending', 'authorized')
              THEN 'paid'::public.payment_status_enum
            ELSE payment_status
          END,
          cod_collected_by = CASE
            WHEN p_new_status = 'delivered' AND v_order.payment_method = 'cod' AND COALESCE(p_cod_collected, false) = true THEN auth.uid()
            ELSE cod_collected_by
          END,
          cod_collected_at = CASE
            WHEN p_new_status = 'delivered' AND v_order.payment_method = 'cod' AND COALESCE(p_cod_collected, false) = true THEN COALESCE(cod_collected_at, timezone('utc', now()))
            ELSE cod_collected_at
          END,
          paid_at = CASE
            WHEN p_new_status = 'delivered' AND v_order.payment_method = 'cod' AND COALESCE(p_cod_collected, false) = true THEN COALESCE(paid_at, timezone('utc', now()))
            ELSE paid_at
          END
      WHERE id = v_order.id
      RETURNING * INTO v_order;

      INSERT INTO public.order_status_history (order_id, from_status, to_status, changed_by, note)
      VALUES (
        v_order.id,
        v_prev_order_status,
        v_target_order_status,
        auth.uid(),
        format('Synced from shipment %s (%s)', v_ship.tracking_code, replace(p_new_status::text, '_', ' '))
      );
    ELSIF p_new_status = 'delivered'
      AND v_order.payment_method = 'cod'
      AND COALESCE(p_cod_collected, false) = true
      AND v_order.payment_status IN ('pending', 'authorized') THEN
      UPDATE public.orders
      SET payment_status = 'paid'::public.payment_status_enum,
          cod_collected_by = auth.uid(),
          cod_collected_at = COALESCE(cod_collected_at, timezone('utc', now())),
          paid_at = COALESCE(paid_at, timezone('utc', now()))
      WHERE id = v_order.id
      RETURNING * INTO v_order;
    END IF;

    IF p_new_status = 'delivered' AND v_order.payment_method = 'cod' AND COALESCE(p_cod_collected, false) = true THEN
      UPDATE public.payments
      SET status = 'paid',
          captured_at = COALESCE(captured_at, timezone('utc', now())),
          provider_metadata = provider_metadata || jsonb_build_object('collected_by', auth.uid(), 'tracking_code', v_ship.tracking_code)
      WHERE order_id = v_order.id AND provider = 'cod' AND status <> 'paid';

      IF NOT FOUND AND NOT EXISTS (SELECT 1 FROM public.payments WHERE order_id = v_order.id AND provider = 'cod') THEN
        INSERT INTO public.payments (
          order_id, customer_id, provider, amount, currency, payment_method, status, signature_verified, captured_at, provider_metadata
        ) VALUES (
          v_order.id, v_order.customer_id, 'cod', v_order.grand_total, v_order.currency, 'cod', 'paid', false,
          timezone('utc', now()), jsonb_build_object('collected_by', auth.uid(), 'tracking_code', v_ship.tracking_code)
        );
      END IF;
    END IF;

    SELECT * INTO v_settings FROM public.website_settings WHERE setting_key = 'global' LIMIT 1;
    IF (v_target_order_status = 'shipped' AND v_settings.invoice_generation_event = 'order_dispatched')
       OR (p_new_status = 'delivered' AND v_settings.invoice_generation_event IN ('order_dispatched', 'order_delivered'))
       OR (p_new_status = 'delivered' AND v_order.payment_method = 'cod' AND COALESCE(p_cod_collected, false) = true AND v_settings.invoice_generation_event = 'payment_confirmed') THEN
      IF v_order.payment_status IN ('paid', 'partially_refunded', 'refunded') OR v_order.payment_method = 'cod' THEN
        PERFORM public.generate_invoice_for_order(v_order.id, CASE WHEN p_new_status = 'delivered' THEN 'order_delivered' ELSE 'order_dispatched' END);
      END IF;
    END IF;
  END IF;

  PERFORM public.log_admin_activity(
    'shipment.status_updated',
    'shipment',
    p_shipment_id::text,
    jsonb_build_object(
      'tracking_code', v_ship.tracking_code,
      'from', v_old,
      'to', p_new_status,
      'cod_collected', v_ship.cod_collected
    )
  );

  RETURN v_ship;
END;
$$;

-- 15. Tighten Return Workflow (only transition to 'refunded' after 'received', and require refund ref or note)
DO $$
BEGIN
  IF to_regclass('public.return_requests') IS NOT NULL THEN
    CREATE OR REPLACE FUNCTION public.process_return_request(
      p_request_id uuid,
      p_new_status text,
      p_resolution_note text DEFAULT NULL,
      p_refund_id uuid DEFAULT NULL
    )
    RETURNS public.return_requests
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $fn$
    DECLARE
      v_actor_id uuid := auth.uid();
      v_req public.return_requests;
      v_order public.orders;
      v_target text := lower(trim(COALESCE(p_new_status, '')));
      v_allowed boolean := false;
      v_note text := NULLIF(trim(COALESCE(p_resolution_note, '')), '');
    BEGIN
      IF v_actor_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
      END IF;

      IF NOT (
        public.has_permission('orders.write')
        OR public.has_permission('support.write')
        OR public.is_admin_or_super()
      ) THEN
        RAISE EXCEPTION 'Unauthorized: missing orders.write or support.write permission.';
      END IF;

      SELECT * INTO v_req FROM public.return_requests WHERE id = p_request_id FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Return request not found.';
      END IF;

      IF v_req.status = v_target THEN
        RETURN v_req;
      END IF;

      v_allowed := CASE v_req.status
        WHEN 'requested' THEN v_target IN ('approved', 'rejected')
        WHEN 'approved' THEN v_target IN ('pickup_scheduled', 'received', 'rejected')
        WHEN 'pickup_scheduled' THEN v_target IN ('received', 'rejected')
        WHEN 'received' THEN v_target IN ('refunded')
        ELSE false
      END;

      IF NOT v_allowed THEN
        RAISE EXCEPTION 'Invalid return transition from % to %.', v_req.status, v_target;
      END IF;

      IF v_target = 'rejected' AND v_note IS NULL THEN
        RAISE EXCEPTION 'A resolution note is required when rejecting a return request.';
      END IF;

      IF v_target IN ('received', 'refunded') AND NOT (public.has_permission('orders.write') OR public.is_admin_or_super()) THEN
        RAISE EXCEPTION 'Unauthorized: orders.write permission is required to mark returns received or refunded.';
      END IF;

      SELECT * INTO v_order FROM public.orders WHERE id = v_req.order_id FOR UPDATE;

      IF v_target = 'refunded' THEN
        IF v_order.payment_method = 'razorpay' AND v_order.payment_status = 'paid' AND p_refund_id IS NULL AND NOT EXISTS (
          SELECT 1 FROM public.refunds r WHERE r.order_id = v_order.id AND r.status = 'processed'
        ) THEN
          RAISE EXCEPTION 'Process a Razorpay refund for this order before marking the return as refunded.';
        END IF;
        IF v_order.payment_method = 'cod' AND v_note IS NULL THEN
          RAISE EXCEPTION 'Provide the COD payout/UPI reference in the resolution note before marking refunded.';
        END IF;
      END IF;

      IF v_target IN ('received', 'refunded') AND v_order.status = 'delivered' THEN
        PERFORM public.update_order_status_safe(
          v_order.id,
          'returned'::public.order_status_enum,
          format('Return %s marked %s%s', v_req.request_number, v_target, CASE WHEN v_note IS NOT NULL THEN ': ' || v_note ELSE '' END)
        );
      END IF;

      UPDATE public.return_requests
      SET status = v_target,
          resolution_note = COALESCE(v_note, resolution_note),
          reviewed_by = CASE WHEN v_target IN ('approved', 'rejected') THEN v_actor_id ELSE COALESCE(reviewed_by, v_actor_id) END,
          reviewed_at = CASE WHEN v_target IN ('approved', 'rejected') THEN COALESCE(reviewed_at, timezone('utc', now())) ELSE reviewed_at END,
          received_at = CASE WHEN v_target = 'received' THEN COALESCE(received_at, timezone('utc', now())) ELSE received_at END,
          refund_id = COALESCE(p_refund_id, refund_id)
      WHERE id = v_req.id
      RETURNING * INTO v_req;

      INSERT INTO public.notifications (recipient_user_id, title, message, severity, entity_type, entity_id, action_url)
      VALUES (
        v_req.customer_id,
        format('Return %s: %s', v_req.request_number, initcap(replace(v_target, '_', ' '))),
        COALESCE(v_note, format('Your return request %s for order %s is now %s.', v_req.request_number, v_order.order_number, replace(v_target, '_', ' '))),
        (CASE WHEN v_target = 'rejected' THEN 'warning' WHEN v_target IN ('approved', 'refunded') THEN 'success' ELSE 'info' END)::public.notification_severity_enum,
        'return_request',
        v_req.id,
        format('/account/orders/%s', v_order.id)
      );

      INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
      VALUES (
        v_actor_id,
        'admin',
        'return_request.updated',
        'return_request',
        v_req.id::text,
        jsonb_build_object('request_number', v_req.request_number, 'status', v_target, 'order_id', v_req.order_id, 'note', v_note)
      );

      RETURN v_req;
    END;
    $fn$;
  END IF;
END
$$;
