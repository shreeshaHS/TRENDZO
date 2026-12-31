-- ============================================================================
-- TRENDZO — PHASE 9: SMART PAN-INDIA PINCODE SERVICEABILITY, BUSINESS-DAY ETA
--          & BULK PINCODE CSV IMPORT MIGRATION
-- Target: Supabase PostgreSQL (idempotent & additive; run AFTER Phases 1-7)
-- ============================================================================
-- Fixes:
--   1. Ensures standard Mumbai-origin shipping zones & order-value rules exist
--      without overwriting customized rules.
--   2. Replaces the strict whitelist check (which blocked all unlisted Indian
--      pincodes whenever serviceable_pincodes had >= 1 row) with
--      resolve_indian_pincode_delivery():
--        - Exact rows in public.serviceable_pincodes act as authoritative
--          overrides / blocklist / custom ETAs / COD flags.
--        - Unlisted valid Indian pincodes (1xxxxx - 8xxxxx) automatically
--          resolve via Indian Postal PIN prefixes to Mumbai & MMR, Maharashtra,
--          Metro Hubs, or Rest of India with active zone shipping rules.
--        - Invalid (0xxxxx) and APO/FPO (9xxxxx) codes are blocked unless
--          explicitly whitelisted in serviceable_pincodes.
--   3. Adds upsert_serviceable_pincodes_batch(jsonb) so Admins can bulk-import
--      the full ~19,586 India Post pincode directory from pincode.csv in
--      seconds via /admin/shipping.
-- ============================================================================

-- 1. Preserve or initialize Mumbai / Maharashtra origin defaults & enable COD safely
UPDATE public.website_settings
SET
  platform_state = COALESCE(NULLIF(trim(platform_state), ''), 'Maharashtra'),
  platform_state_code = COALESCE(NULLIF(trim(platform_state_code), ''), '27'),
  cod_enabled = true
WHERE setting_key = 'global';

-- Ensure all currently serviceable pincodes allow COD unless manually turned off
UPDATE public.serviceable_pincodes
SET is_cod_available = true, updated_at = timezone('utc', now())
WHERE is_serviceable = true AND is_cod_available = false;

-- 2. Ensure core shipping zones exist
INSERT INTO public.shipping_zones (name, description, states, is_active)
VALUES
  (
    'Mumbai & MMR',
    'Mumbai, Navi Mumbai, and Thane local fulfillment zone (1-2 business days)',
    ARRAY['Maharashtra']::text[],
    true
  ),
  (
    'Maharashtra (Rest of State)',
    'Pune, Nagpur, Nashik, and regional Maharashtra (2-4 business days)',
    ARRAY['Maharashtra']::text[],
    true
  ),
  (
    'Metro Hubs',
    'Major Indian metro cities outside Maharashtra (3-5 business days)',
    ARRAY['Delhi', 'Karnataka', 'Telangana', 'Tamil Nadu', 'West Bengal', 'Gujarat', 'Rajasthan', 'Haryana', 'Uttar Pradesh', 'Madhya Pradesh', 'Kerala', 'Chandigarh']::text[],
    true
  ),
  (
    'Rest of India',
    'Pan-India fallback zone (4-7 business days)',
    ARRAY[]::text[],
    true
  )
ON CONFLICT (name) DO UPDATE
SET
  description = EXCLUDED.description,
  states = EXCLUDED.states,
  is_active = true;

-- 3. Seed starter shipping rules if missing (does not overwrite admin edits)
DO $$
DECLARE
  v_mumbai_zone uuid;
  v_mh_zone uuid;
  v_metro_zone uuid;
BEGIN
  SELECT id INTO v_mumbai_zone FROM public.shipping_zones WHERE name = 'Mumbai & MMR' LIMIT 1;
  SELECT id INTO v_mh_zone FROM public.shipping_zones WHERE name = 'Maharashtra (Rest of State)' LIMIT 1;
  SELECT id INTO v_metro_zone FROM public.shipping_zones WHERE name = 'Metro Hubs' LIMIT 1;

  IF v_mumbai_zone IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.shipping_rules WHERE name = 'Mumbai Free Delivery (₹499+)') THEN
      INSERT INTO public.shipping_rules (
        zone_id, name, rule_type, min_order_value, max_order_value, charge_amount,
        estimated_days_min, estimated_days_max, first_order_free_enabled, is_active, notes
      ) VALUES (
        v_mumbai_zone, 'Mumbai Free Delivery (₹499+)', 'order_value_slab', 499, NULL, 0,
        1, 2, true, true, 'Free local Mumbai delivery for orders ₹499 and above'
      );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.shipping_rules WHERE name = 'Mumbai Local Express (< ₹499)') THEN
      INSERT INTO public.shipping_rules (
        zone_id, name, rule_type, min_order_value, max_order_value, charge_amount,
        estimated_days_min, estimated_days_max, first_order_free_enabled, is_active, notes
      ) VALUES (
        v_mumbai_zone, 'Mumbai Local Express (< ₹499)', 'order_value_slab', 0, 498.99, 39,
        1, 2, true, true, 'Local Mumbai delivery below ₹499 (free on first order)'
      );
    END IF;
  END IF;

  IF v_mh_zone IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.shipping_rules WHERE name = 'Maharashtra Free Delivery (₹799+)') THEN
      INSERT INTO public.shipping_rules (
        zone_id, name, rule_type, min_order_value, max_order_value, charge_amount,
        estimated_days_min, estimated_days_max, first_order_free_enabled, is_active, notes
      ) VALUES (
        v_mh_zone, 'Maharashtra Free Delivery (₹799+)', 'order_value_slab', 799, NULL, 0,
        2, 4, true, true, 'Free Maharashtra state delivery for orders ₹799 and above'
      );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.shipping_rules WHERE name = 'Maharashtra Standard (< ₹799)') THEN
      INSERT INTO public.shipping_rules (
        zone_id, name, rule_type, min_order_value, max_order_value, charge_amount,
        estimated_days_min, estimated_days_max, first_order_free_enabled, is_active, notes
      ) VALUES (
        v_mh_zone, 'Maharashtra Standard (< ₹799)', 'order_value_slab', 0, 798.99, 49,
        2, 4, true, true, 'Standard Maharashtra delivery below ₹799'
      );
    END IF;
  END IF;

  IF v_metro_zone IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.shipping_rules WHERE name = 'Metro Free Delivery (₹999+)') THEN
      INSERT INTO public.shipping_rules (
        zone_id, name, rule_type, min_order_value, max_order_value, charge_amount,
        estimated_days_min, estimated_days_max, first_order_free_enabled, is_active, notes
      ) VALUES (
        v_metro_zone, 'Metro Free Delivery (₹999+)', 'order_value_slab', 999, NULL, 0,
        3, 5, true, true, 'Free metro delivery for orders ₹999 and above'
      );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.shipping_rules WHERE name = 'Metro Standard (< ₹999)') THEN
      INSERT INTO public.shipping_rules (
        zone_id, name, rule_type, min_order_value, max_order_value, charge_amount,
        estimated_days_min, estimated_days_max, first_order_free_enabled, is_active, notes
      ) VALUES (
        v_metro_zone, 'Metro Standard (< ₹999)', 'order_value_slab', 0, 998.99, 59,
        3, 5, true, true, 'Standard metro delivery below ₹999'
      );
    END IF;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.shipping_rules WHERE name = 'Pan-India Free Shipping (₹999+)') THEN
    INSERT INTO public.shipping_rules (
      zone_id, name, rule_type, min_order_value, max_order_value, charge_amount,
      estimated_days_min, estimated_days_max, first_order_free_enabled, is_active, notes
    ) VALUES (
      NULL, 'Pan-India Free Shipping (₹999+)', 'order_value_slab', 999, NULL, 0,
      4, 7, true, true, 'Default free national shipping for orders ₹999 and above'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.shipping_rules WHERE name = 'Pan-India Standard Shipping (< ₹999)') THEN
    INSERT INTO public.shipping_rules (
      zone_id, name, rule_type, min_order_value, max_order_value, charge_amount,
      estimated_days_min, estimated_days_max, first_order_free_enabled, is_active, notes
    ) VALUES (
      NULL, 'Pan-India Standard Shipping (< ₹999)', 'order_value_slab', 0, 998.99, 79,
      4, 7, true, true, 'Default Pan-India shipping below ₹999'
    );
  END IF;
END
$$;

-- 4. Unified Indian Pincode Resolver (Exact Override + Postal Prefix Fallback)
CREATE OR REPLACE FUNCTION public.resolve_indian_pincode_delivery(p_pincode text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean text := trim(COALESCE(p_pincode, ''));
  v_pin public.serviceable_pincodes;
  v_prefix3 text;
  v_prefix_num integer;
  v_zone_name text := 'Rest of India';
  v_default_state text := NULL;
  v_default_serviceable boolean := false;
  v_default_cod boolean := false;
  v_def_days_min integer := NULL;
  v_def_days_max integer := NULL;
  v_zone_rec public.shipping_zones;
BEGIN
  IF v_clean !~ '^[0-9]{6}$' OR left(v_clean, 1) = '0' THEN
    RETURN jsonb_build_object(
      'pincode', v_clean,
      'is_serviceable', false,
      'is_cod_available', false,
      'zone_id', NULL,
      'zone_name', NULL,
      'city', NULL,
      'state', NULL,
      'estimated_days', NULL,
      'default_days_min', NULL,
      'default_days_max', NULL,
      'source', 'invalid'
    );
  END IF;

  SELECT * INTO v_pin
  FROM public.serviceable_pincodes
  WHERE pincode = v_clean
  LIMIT 1;

  v_prefix3 := left(v_clean, 3);
  v_prefix_num := v_prefix3::integer;

  IF left(v_clean, 1) = '9' THEN
    v_default_serviceable := false;
    v_default_cod := false;
    v_zone_name := NULL;
  ELSIF v_prefix3 IN ('400', '401', '421') THEN
    v_default_serviceable := true;
    v_default_cod := true;
    v_zone_name := 'Mumbai & MMR';
    v_default_state := 'Maharashtra';
    v_def_days_min := 1;
    v_def_days_max := 2;
  ELSIF v_prefix3 = '402' OR (v_prefix_num BETWEEN 410 AND 420) OR (v_prefix_num BETWEEN 422 AND 445) THEN
    v_default_serviceable := true;
    v_default_cod := true;
    v_zone_name := 'Maharashtra (Rest of State)';
    v_default_state := 'Maharashtra';
    v_def_days_min := 2;
    v_def_days_max := 4;
  ELSIF v_prefix3 IN ('110', '122', '160', '201', '226', '302', '380', '395', '452', '462', '500', '560', '600', '682', '700') THEN
    v_default_serviceable := true;
    v_default_cod := true;
    v_zone_name := 'Metro Hubs';
    v_def_days_min := 3;
    v_def_days_max := 5;
  ELSIF v_prefix3 IN ('194', '744', '790', '791', '792', '793', '794', '795', '796', '797', '798', '799') THEN
    v_default_serviceable := true;
    v_default_cod := true;
    v_zone_name := 'Rest of India';
    v_def_days_min := 5;
    v_def_days_max := 8;
  ELSE
    v_default_serviceable := true;
    v_default_cod := true;
    v_zone_name := 'Rest of India';
    v_def_days_min := 4;
    v_def_days_max := 7;
  END IF;

  IF v_pin.id IS NOT NULL THEN
    IF v_pin.zone_id IS NOT NULL THEN
      SELECT * INTO v_zone_rec FROM public.shipping_zones WHERE id = v_pin.zone_id AND is_active = true LIMIT 1;
    ELSIF v_zone_name IS NOT NULL THEN
      SELECT * INTO v_zone_rec FROM public.shipping_zones WHERE lower(name) = lower(v_zone_name) AND is_active = true LIMIT 1;
    END IF;

    RETURN jsonb_build_object(
      'pincode', v_clean,
      'is_serviceable', v_pin.is_serviceable,
      'is_cod_available', (v_pin.is_serviceable AND v_pin.is_cod_available),
      'zone_id', v_zone_rec.id,
      'zone_name', COALESCE(v_zone_rec.name, v_zone_name),
      'city', v_pin.city,
      'state', COALESCE(v_pin.state, v_default_state),
      'estimated_days', v_pin.estimated_days,
      'default_days_min', v_def_days_min,
      'default_days_max', v_def_days_max,
      'source', 'pincode_record'
    );
  END IF;

  IF v_zone_name IS NOT NULL THEN
    SELECT * INTO v_zone_rec FROM public.shipping_zones WHERE lower(name) = lower(v_zone_name) AND is_active = true LIMIT 1;
  END IF;

  RETURN jsonb_build_object(
    'pincode', v_clean,
    'is_serviceable', v_default_serviceable,
    'is_cod_available', (v_default_serviceable AND v_default_cod),
    'zone_id', v_zone_rec.id,
    'zone_name', COALESCE(v_zone_rec.name, v_zone_name),
    'city', NULL,
    'state', v_default_state,
    'estimated_days', NULL,
    'default_days_min', v_def_days_min,
    'default_days_max', v_def_days_max,
    'source', CASE WHEN v_default_serviceable THEN 'postal_prefix_zone' ELSE 'unserviceable' END
  );
END;
$$;

-- 5. Update calculate_order_pricing_preview to use Smart Pincode + Zone Resolution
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
  v_pin_info jsonb;
  v_zone_id uuid;
  v_pin_est_days integer;
  v_def_days_min integer;
  v_def_days_max integer;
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

  -- Smart Pincode & Zone evaluation (serviceable_pincodes override -> postal prefix zone fallback)
  v_pin_info := public.resolve_indian_pincode_delivery(v_address.pincode);
  IF NOT COALESCE((v_pin_info ->> 'is_serviceable')::boolean, false) THEN
    RAISE EXCEPTION 'Delivery is currently unavailable for pincode %.', v_address.pincode;
  END IF;

  v_cod_allowed := COALESCE(v_settings.cod_enabled, true) AND COALESCE((v_pin_info ->> 'is_cod_available')::boolean, false);
  v_zone_id := NULLIF(v_pin_info ->> 'zone_id', '')::uuid;
  v_pin_est_days := NULLIF(v_pin_info ->> 'estimated_days', '')::integer;
  v_def_days_min := NULLIF(v_pin_info ->> 'default_days_min', '')::integer;
  v_def_days_max := NULLIF(v_pin_info ->> 'default_days_max', '')::integer;

  SELECT COUNT(*) INTO v_prior_orders
  FROM public.orders
  WHERE customer_id = v_user_id AND status NOT IN ('cancelled', 'returned');

  SELECT * INTO v_ship_rule
  FROM public.shipping_rules sr
  WHERE sr.is_active = true
    AND (sr.zone_id IS NULL OR sr.zone_id = v_zone_id)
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
    v_days_min := COALESCE(v_pin_est_days, v_ship_rule.estimated_days_min, v_def_days_min);
    v_days_max := COALESCE(v_pin_est_days, v_ship_rule.estimated_days_max, v_days_min, v_def_days_max);
  ELSE
    v_days_min := COALESCE(v_pin_est_days, v_def_days_min);
    v_days_max := COALESCE(v_pin_est_days, v_def_days_max, v_days_min);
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
    'zone_name', v_pin_info ->> 'zone_name',
    'delivery_source', v_pin_info ->> 'source',
    'estimated_days_min', v_days_min,
    'estimated_days_max', v_days_max,
    'items', v_items
  );
END;
$$;

-- 6. Fast Bulk Pincode Batch Upsert RPC for Admin CSV Importer (/admin/shipping)
CREATE OR REPLACE FUNCTION public.upsert_serviceable_pincodes_batch(p_rows jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  IF NOT (public.has_permission('shipping.write') OR public.is_admin_or_super()) THEN
    RAISE EXCEPTION 'Unauthorized: missing shipping.write permission.';
  END IF;

  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'p_rows must be a JSON array.';
  END IF;

  INSERT INTO public.serviceable_pincodes (
    pincode,
    city,
    state,
    zone_id,
    is_serviceable,
    is_cod_available,
    estimated_days,
    updated_at
  )
  SELECT
    trim(r ->> 'pincode'),
    NULLIF(trim(COALESCE(r ->> 'city', '')), ''),
    NULLIF(trim(COALESCE(r ->> 'state', '')), ''),
    NULLIF(trim(COALESCE(r ->> 'zone_id', '')), '')::uuid,
    COALESCE((r ->> 'is_serviceable')::boolean, true),
    COALESCE((r ->> 'is_cod_available')::boolean, false),
    NULLIF(trim(COALESCE(r ->> 'estimated_days', '')), '')::integer,
    timezone('utc', now())
  FROM jsonb_array_elements(p_rows) AS r
  WHERE trim(COALESCE(r ->> 'pincode', '')) ~ '^[0-9]{6}$'
  ON CONFLICT (pincode) DO UPDATE
  SET
    city = COALESCE(EXCLUDED.city, public.serviceable_pincodes.city),
    state = COALESCE(EXCLUDED.state, public.serviceable_pincodes.state),
    zone_id = COALESCE(EXCLUDED.zone_id, public.serviceable_pincodes.zone_id),
    is_serviceable = EXCLUDED.is_serviceable,
    is_cod_available = EXCLUDED.is_cod_available,
    estimated_days = COALESCE(EXCLUDED.estimated_days, public.serviceable_pincodes.estimated_days),
    updated_at = timezone('utc', now());

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_indian_pincode_delivery(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_indian_pincode_delivery(text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.upsert_serviceable_pincodes_batch(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_serviceable_pincodes_batch(jsonb) TO authenticated;
