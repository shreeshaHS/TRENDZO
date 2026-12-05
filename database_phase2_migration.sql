-- ============================================================================
-- TRENZO — PHASE 2 ADDITIVE DATABASE MIGRATION (CUSTOMER WEBSITE)
-- ============================================================================
-- Purpose:      Extends the Phase 1 Admin database (database_setup.sql) with
--               public catalog read policies, customer carts, wishlists,
--               product reviews, coupon redemptions, customer order/address
--               ownership policies, and trusted server-side RPCs.
-- Execution:    NOT YET EXECUTED. Additive & non-destructive; run top-to-bottom
--               in Supabase Dashboard -> SQL Editor AFTER database_setup.sql.
-- Compatibility: 100% backward-compatible with all Phase 1 Admin features.
-- ============================================================================

-- ============================================================================
-- SECTION 1: ADDITIVE ORDER IDEMPOTENCY COLUMN
-- ============================================================================
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS idempotency_key text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_customer_idempotency
  ON public.orders(customer_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- ============================================================================
-- SECTION 2: CUSTOMER CARTS, WISHLISTS, REVIEWS & COUPON REDEMPTIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id uuid NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE CASCADE,
  quantity integer NOT NULL CHECK (quantity > 0 AND quantity <= 50),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_unique_variant
  ON public.cart_items(cart_id, variant_id)
  WHERE variant_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_unique_simple
  ON public.cart_items(cart_id, product_id)
  WHERE variant_id IS NULL;

CREATE TABLE IF NOT EXISTS public.wishlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT wishlists_user_product_unique UNIQUE (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  reviewer_name text NOT NULL DEFAULT 'Trenzo Customer',
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title text,
  comment text NOT NULL CHECK (length(trim(comment)) > 0),
  is_verified_purchase boolean NOT NULL DEFAULT false,
  is_approved boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT product_reviews_one_per_user UNIQUE (product_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.coupon_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL REFERENCES public.coupons(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  discount_amount numeric(12,2) NOT NULL CHECK (discount_amount >= 0),
  redeemed_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_cart_items_cart_id ON public.cart_items(cart_id);
CREATE INDEX IF NOT EXISTS idx_wishlists_user_id ON public.wishlists(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_reviews_product ON public.product_reviews(product_id, created_at DESC) WHERE is_approved = true;
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_user_coupon ON public.coupon_redemptions(coupon_id, user_id);

-- Updated-at triggers for new mutable tables
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['carts', 'cart_items', 'product_reviews']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', tbl, tbl);
  END LOOP;
END
$$;

-- ============================================================================
-- SECTION 3: ENABLE RLS ON NEW TABLES
-- ============================================================================
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- SECTION 4: PUBLIC STOREFRONT READ POLICIES (ACTIVE & APPROVED RECORDS ONLY)
-- ============================================================================
DROP POLICY IF EXISTS categories_public_select ON public.categories;
CREATE POLICY categories_public_select ON public.categories
  FOR SELECT TO anon, authenticated
  USING (is_active = true AND is_archived = false);

DROP POLICY IF EXISTS brands_public_select ON public.brands;
CREATE POLICY brands_public_select ON public.brands
  FOR SELECT TO anon, authenticated
  USING (is_active = true AND is_archived = false);

DROP POLICY IF EXISTS attributes_public_select ON public.attributes;
CREATE POLICY attributes_public_select ON public.attributes
  FOR SELECT TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS attribute_options_public_select ON public.attribute_options;
CREATE POLICY attribute_options_public_select ON public.attribute_options
  FOR SELECT TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS category_attributes_public_select ON public.category_attributes;
CREATE POLICY category_attributes_public_select ON public.category_attributes
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS products_public_select ON public.products;
CREATE POLICY products_public_select ON public.products
  FOR SELECT TO anon, authenticated
  USING (status = 'active' AND moderation_status = 'approved' AND is_archived = false);

DROP POLICY IF EXISTS product_variants_public_select ON public.product_variants;
CREATE POLICY product_variants_public_select ON public.product_variants
  FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND is_archived = false
    AND EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id
        AND p.status = 'active'
        AND p.moderation_status = 'approved'
        AND p.is_archived = false
    )
  );

DROP POLICY IF EXISTS variant_attr_values_public_select ON public.variant_attribute_values;
CREATE POLICY variant_attr_values_public_select ON public.variant_attribute_values
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.product_variants pv
      JOIN public.products p ON p.id = pv.product_id
      WHERE pv.id = variant_id
        AND pv.is_active = true
        AND pv.is_archived = false
        AND p.status = 'active'
        AND p.moderation_status = 'approved'
        AND p.is_archived = false
    )
  );

DROP POLICY IF EXISTS product_images_public_select ON public.product_images;
CREATE POLICY product_images_public_select ON public.product_images
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_id
        AND p.status = 'active'
        AND p.moderation_status = 'approved'
        AND p.is_archived = false
    )
  );

DROP POLICY IF EXISTS inventory_balances_public_select ON public.inventory_balances;
CREATE POLICY inventory_balances_public_select ON public.inventory_balances
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.product_variants pv
      JOIN public.products p ON p.id = pv.product_id
      WHERE pv.id = variant_id
        AND pv.is_active = true
        AND pv.is_archived = false
        AND p.status = 'active'
        AND p.moderation_status = 'approved'
        AND p.is_archived = false
    )
  );

DROP POLICY IF EXISTS tax_categories_public_select ON public.tax_categories;
CREATE POLICY tax_categories_public_select ON public.tax_categories
  FOR SELECT TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS tax_rates_public_select ON public.tax_rates;
CREATE POLICY tax_rates_public_select ON public.tax_rates
  FOR SELECT TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS banners_public_select ON public.banners;
CREATE POLICY banners_public_select ON public.banners
  FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND (starts_at IS NULL OR starts_at <= timezone('utc', now()))
    AND (ends_at IS NULL OR ends_at >= timezone('utc', now()))
  );

DROP POLICY IF EXISTS promotions_public_select ON public.promotions;
CREATE POLICY promotions_public_select ON public.promotions
  FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND (starts_at IS NULL OR starts_at <= timezone('utc', now()))
    AND (ends_at IS NULL OR ends_at >= timezone('utc', now()))
  );

DROP POLICY IF EXISTS coupons_public_select ON public.coupons;
CREATE POLICY coupons_public_select ON public.coupons
  FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND (valid_from IS NULL OR valid_from <= timezone('utc', now()))
    AND (valid_until IS NULL OR valid_until >= timezone('utc', now()))
  );

DROP POLICY IF EXISTS website_settings_public_select ON public.website_settings;
CREATE POLICY website_settings_public_select ON public.website_settings
  FOR SELECT TO anon, authenticated
  USING (setting_key = 'global');

DROP POLICY IF EXISTS shipping_zones_public_select ON public.shipping_zones;
CREATE POLICY shipping_zones_public_select ON public.shipping_zones
  FOR SELECT TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS shipping_rules_public_select ON public.shipping_rules;
CREATE POLICY shipping_rules_public_select ON public.shipping_rules
  FOR SELECT TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS serviceable_pincodes_public_select ON public.serviceable_pincodes;
CREATE POLICY serviceable_pincodes_public_select ON public.serviceable_pincodes
  FOR SELECT TO anon, authenticated
  USING (true);

-- ============================================================================
-- SECTION 5: CUSTOMER OWNERSHIP POLICIES (STRICTLY auth.uid() SCOPED)
-- ============================================================================
-- Customer addresses CRUD
DROP POLICY IF EXISTS customer_addresses_insert ON public.customer_addresses;
CREATE POLICY customer_addresses_insert ON public.customer_addresses
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS customer_addresses_update ON public.customer_addresses;
CREATE POLICY customer_addresses_update ON public.customer_addresses
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS customer_addresses_delete ON public.customer_addresses;
CREATE POLICY customer_addresses_delete ON public.customer_addresses
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Carts & cart items
DROP POLICY IF EXISTS carts_customer_all ON public.carts;
CREATE POLICY carts_customer_all ON public.carts
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS cart_items_customer_all ON public.cart_items;
CREATE POLICY cart_items_customer_all ON public.cart_items
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.carts c WHERE c.id = cart_id AND c.user_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.carts c WHERE c.id = cart_id AND c.user_id = auth.uid())
  );

-- Wishlists
DROP POLICY IF EXISTS wishlists_customer_all ON public.wishlists;
CREATE POLICY wishlists_customer_all ON public.wishlists
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Product reviews (public read for approved; customer writes own; admin moderates)
DROP POLICY IF EXISTS product_reviews_select ON public.product_reviews;
CREATE POLICY product_reviews_select ON public.product_reviews
  FOR SELECT TO anon, authenticated
  USING (is_approved = true OR user_id = auth.uid() OR public.has_permission('catalog.read'));

DROP POLICY IF EXISTS product_reviews_customer_insert ON public.product_reviews;
CREATE POLICY product_reviews_customer_insert ON public.product_reviews
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS product_reviews_customer_update ON public.product_reviews;
CREATE POLICY product_reviews_customer_update ON public.product_reviews
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.has_permission('catalog.write'))
  WITH CHECK (user_id = auth.uid() OR public.has_permission('catalog.write'));

DROP POLICY IF EXISTS product_reviews_customer_delete ON public.product_reviews;
CREATE POLICY product_reviews_customer_delete ON public.product_reviews
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.has_permission('catalog.write'));

-- Customer read-only access to their own orders, items, status history & coupon redemptions
DROP POLICY IF EXISTS orders_customer_select ON public.orders;
CREATE POLICY orders_customer_select ON public.orders
  FOR SELECT TO authenticated
  USING (customer_id = auth.uid());

DROP POLICY IF EXISTS order_items_customer_select ON public.order_items;
CREATE POLICY order_items_customer_select ON public.order_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.customer_id = auth.uid())
  );

DROP POLICY IF EXISTS order_status_history_customer_select ON public.order_status_history;
CREATE POLICY order_status_history_customer_select ON public.order_status_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.customer_id = auth.uid())
  );

DROP POLICY IF EXISTS coupon_redemptions_select ON public.coupon_redemptions;
CREATE POLICY coupon_redemptions_select ON public.coupon_redemptions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_permission('orders.read'));

-- ============================================================================
-- SECTION 6: TRUSTED SERVER-SIDE CUSTOMER RPCS (SECURITY DEFINER)
-- ============================================================================
-- 6.1 Atomic default address switcher
CREATE OR REPLACE FUNCTION public.set_default_customer_address(p_address_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.customer_addresses
    WHERE id = p_address_id AND user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Address not found.';
  END IF;

  UPDATE public.customer_addresses
  SET is_default = (id = p_address_id)
  WHERE user_id = auth.uid();
END;
$$;

-- 6.2 Trusted coupon validation RPC (never trusts frontend discount math)
CREATE OR REPLACE FUNCTION public.validate_coupon_for_customer(
  p_code text,
  p_subtotal numeric
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_coupon public.coupons;
  v_user_uses integer := 0;
  v_discount numeric(12,2) := 0;
  v_now timestamptz := timezone('utc', now());
BEGIN
  IF p_code IS NULL OR length(trim(p_code)) = 0 THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Enter a coupon code.');
  END IF;

  SELECT * INTO v_coupon
  FROM public.coupons
  WHERE upper(code) = upper(trim(p_code))
  LIMIT 1;

  IF NOT FOUND OR NOT v_coupon.is_active THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Invalid or inactive coupon code.');
  END IF;

  IF v_coupon.valid_from IS NOT NULL AND v_now < v_coupon.valid_from THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon is not active yet.');
  END IF;

  IF v_coupon.valid_until IS NOT NULL AND v_now > v_coupon.valid_until THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon has expired.');
  END IF;

  IF v_coupon.min_order_amount IS NOT NULL AND COALESCE(p_subtotal, 0) < v_coupon.min_order_amount THEN
    RETURN jsonb_build_object(
      'valid', false,
      'message', format('Minimum order of ₹%s required for this coupon.', v_coupon.min_order_amount)
    );
  END IF;

  IF v_coupon.usage_limit_total IS NOT NULL AND v_coupon.used_count >= v_coupon.usage_limit_total THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon has reached its usage limit.');
  END IF;

  IF auth.uid() IS NOT NULL AND v_coupon.usage_limit_per_customer IS NOT NULL THEN
    SELECT COUNT(*) INTO v_user_uses
    FROM public.coupon_redemptions
    WHERE coupon_id = v_coupon.id AND user_id = auth.uid();

    IF v_user_uses >= v_coupon.usage_limit_per_customer THEN
      RETURN jsonb_build_object('valid', false, 'message', 'You have already used this coupon the maximum number of times.');
    END IF;
  END IF;

  IF v_coupon.discount_type = 'percentage' THEN
    v_discount := ROUND((COALESCE(p_subtotal, 0) * v_coupon.discount_value) / 100.0, 2);
    IF v_coupon.max_discount_amount IS NOT NULL AND v_discount > v_coupon.max_discount_amount THEN
      v_discount := v_coupon.max_discount_amount;
    END IF;
  ELSE
    v_discount := LEAST(v_coupon.discount_value, COALESCE(p_subtotal, 0));
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'coupon_id', v_coupon.id,
    'code', v_coupon.code,
    'description', v_coupon.description,
    'discount_type', v_coupon.discount_type,
    'discount_value', v_coupon.discount_value,
    'discount_amount', GREATEST(v_discount, 0),
    'message', format('Coupon %s applied (-₹%s).', v_coupon.code, GREATEST(v_discount, 0))
  );
END;
$$;

-- 6.3 Submit review (verifies purchase server-side)
CREATE OR REPLACE FUNCTION public.submit_product_review(
  p_product_id uuid,
  p_rating integer,
  p_title text,
  p_comment text
)
RETURNS public.product_reviews
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order_id uuid;
  v_reviewer_name text;
  v_review public.product_reviews;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Please sign in to submit a review.';
  END IF;

  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'Rating must be between 1 and 5.';
  END IF;

  IF p_comment IS NULL OR length(trim(p_comment)) = 0 THEN
    RAISE EXCEPTION 'Review comment is required.';
  END IF;

  SELECT COALESCE(NULLIF(trim(full_name), ''), 'Trenzo Customer') INTO v_reviewer_name
  FROM public.profiles
  WHERE id = auth.uid();

  SELECT o.id INTO v_order_id
  FROM public.orders o
  JOIN public.order_items oi ON oi.order_id = o.id
  WHERE o.customer_id = auth.uid()
    AND oi.product_id = p_product_id
    AND o.status NOT IN ('cancelled', 'returned')
  ORDER BY o.placed_at DESC
  LIMIT 1;

  INSERT INTO public.product_reviews (
    product_id, user_id, order_id, reviewer_name, rating, title, comment, is_verified_purchase, is_approved
  )
  VALUES (
    p_product_id,
    auth.uid(),
    v_order_id,
    COALESCE(v_reviewer_name, 'Trenzo Customer'),
    p_rating,
    NULLIF(trim(COALESCE(p_title, '')), ''),
    trim(p_comment),
    v_order_id IS NOT NULL,
    true
  )
  ON CONFLICT (product_id, user_id) DO UPDATE
  SET reviewer_name = EXCLUDED.reviewer_name,
      rating = EXCLUDED.rating,
      title = EXCLUDED.title,
      comment = EXCLUDED.comment,
      order_id = COALESCE(EXCLUDED.order_id, public.product_reviews.order_id),
      is_verified_purchase = (public.product_reviews.is_verified_purchase OR EXCLUDED.is_verified_purchase)
  RETURNING * INTO v_review;

  RETURN v_review;
END;
$$;

-- 6.4 Trusted Atomic Customer Order Placement (NO payment gateway; sets payment_status='pending')
CREATE OR REPLACE FUNCTION public.place_customer_order(
  p_address_id uuid,
  p_coupon_code text DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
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
  v_item record;
  v_default_loc_id uuid;
  v_balance public.inventory_balances;
  v_unit_mrp numeric(12,2);
  v_unit_price numeric(12,2);
  v_line_subtotal numeric(12,2);
  v_tax_rate numeric(5,2);
  v_cgst_rate numeric(5,2);
  v_sgst_rate numeric(5,2);
  v_igst_rate numeric(5,2);
  v_hsn_sac text;
  v_line_tax numeric(12,2);
  v_line_cgst numeric(12,2);
  v_line_sgst numeric(12,2);
  v_line_igst numeric(12,2);
  v_subtotal numeric(12,2) := 0;
  v_tax_total numeric(12,2) := 0;
  v_discount_total numeric(12,2) := 0;
  v_shipping_total numeric(12,2) := 0;
  v_grand_total numeric(12,2) := 0;
  v_coupon public.coupons;
  v_coupon_res jsonb;
  v_coupon_applied text := NULL;
  v_pincode_rec public.serviceable_pincodes;
  v_ship_rule public.shipping_rules;
  v_prior_orders integer := 0;
  v_order_number text;
  v_order public.orders;
  v_item_count integer := 0;
  v_platform_state text := '';
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;
  IF NOT FOUND OR NOT v_profile.is_active THEN
    RAISE EXCEPTION 'Your account is inactive or unavailable.';
  END IF;

  -- Idempotency check to prevent duplicate submissions
  IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
    SELECT * INTO v_existing_order
    FROM public.orders
    WHERE customer_id = v_user_id AND idempotency_key = trim(p_idempotency_key)
    LIMIT 1;
    IF FOUND THEN
      RETURN v_existing_order;
    END IF;
  END IF;

  -- Verify delivery address belongs to authenticated customer
  SELECT * INTO v_address
  FROM public.customer_addresses
  WHERE id = p_address_id AND user_id = v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected delivery address is invalid.';
  END IF;

  -- Locate customer's cart
  SELECT * INTO v_cart FROM public.carts WHERE user_id = v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Your shopping cart is empty.';
  END IF;

  SELECT id INTO v_default_loc_id FROM public.inventory_locations WHERE is_default = true LIMIT 1;
  SELECT COALESCE(platform_address, '') INTO v_platform_state FROM public.website_settings WHERE setting_key = 'global' LIMIT 1;

  -- First pass: validate items, lock inventory, compute subtotal & tax from live DB
  FOR v_item IN
    SELECT
      ci.id AS cart_item_id,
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
    v_item_count := v_item_count + 1;

    IF v_item.product_status <> 'active' OR v_item.moderation_status <> 'approved' OR v_item.product_archived THEN
      RAISE EXCEPTION 'Product "%" is currently unavailable.', v_item.product_title;
    END IF;

    IF v_item.variant_id IS NULL AND EXISTS (
      SELECT 1 FROM public.product_variants pv_req
      WHERE pv_req.product_id = v_item.product_id AND pv_req.is_active = true AND pv_req.is_archived = false
    ) THEN
      RAISE EXCEPTION 'Please select an available variant for "%".', v_item.product_title;
    END IF;

    IF v_item.variant_id IS NOT NULL THEN
      IF NOT COALESCE(v_item.variant_active, false) OR COALESCE(v_item.variant_archived, false) THEN
        RAISE EXCEPTION 'Selected variant for "%" is unavailable.', v_item.product_title;
      END IF;

      IF v_default_loc_id IS NOT NULL THEN
        SELECT * INTO v_balance
        FROM public.inventory_balances
        WHERE variant_id = v_item.variant_id AND location_id = v_default_loc_id
        FOR UPDATE;

        IF NOT FOUND OR (v_balance.quantity_on_hand - v_balance.reserved_quantity) < v_item.quantity THEN
          RAISE EXCEPTION 'Insufficient stock for "% (%)"', v_item.product_title, v_item.variant_name;
        END IF;
      END IF;
    END IF;

    v_unit_mrp := COALESCE(v_item.variant_mrp, v_item.product_mrp);
    v_unit_price := COALESCE(v_item.variant_price, v_item.product_price);
    v_line_subtotal := ROUND(v_unit_price * v_item.quantity, 2);
    v_subtotal := v_subtotal + v_line_subtotal;

    v_tax_rate := 0;
    IF v_item.tax_category_id IS NOT NULL THEN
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

    v_line_tax := ROUND((v_line_subtotal * v_tax_rate) / 100.0, 2);
    v_tax_total := v_tax_total + v_line_tax;
  END LOOP;

  IF v_item_count = 0 THEN
    RAISE EXCEPTION 'Your shopping cart is empty.';
  END IF;

  -- Validate & lock coupon if supplied
  IF p_coupon_code IS NOT NULL AND length(trim(p_coupon_code)) > 0 THEN
    SELECT * INTO v_coupon FROM public.coupons WHERE upper(code) = upper(trim(p_coupon_code)) FOR UPDATE;
    v_coupon_res := public.validate_coupon_for_customer(p_coupon_code, v_subtotal);
    IF NOT COALESCE((v_coupon_res ->> 'valid')::boolean, false) THEN
      RAISE EXCEPTION '%', COALESCE(v_coupon_res ->> 'message', 'Invalid coupon.');
    END IF;
    v_discount_total := COALESCE((v_coupon_res ->> 'discount_amount')::numeric, 0);
    v_coupon_applied := v_coupon.code;
  END IF;

  -- Compute shipping strictly from configured pincode/rules (0 if no active rule configured)
  SELECT * INTO v_pincode_rec FROM public.serviceable_pincodes WHERE pincode = v_address.pincode LIMIT 1;
  IF FOUND AND NOT v_pincode_rec.is_serviceable THEN
    RAISE EXCEPTION 'Delivery is currently unavailable for pincode %.', v_address.pincode;
  END IF;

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
      v_shipping_total := 0;
    ELSE
      v_shipping_total := COALESCE(v_ship_rule.charge_amount, 0);
    END IF;
  END IF;

  v_grand_total := GREATEST(0, ROUND(v_subtotal - v_discount_total + v_tax_total + v_shipping_total, 2));
  v_order_number := 'TRZ-' || to_char(timezone('utc', now()), 'YYYYMMDD') || '-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.orders (
    order_number,
    customer_id,
    status,
    payment_status,
    currency,
    subtotal_amount,
    discount_amount,
    tax_amount,
    shipping_amount,
    grand_total,
    coupon_code_snapshot,
    shipping_address_snapshot,
    billing_address_snapshot,
    idempotency_key
  ) VALUES (
    v_order_number,
    v_user_id,
    'pending',
    'pending',
    'INR',
    v_subtotal,
    v_discount_total,
    v_tax_total,
    v_shipping_total,
    v_grand_total,
    v_coupon_applied,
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

  -- Authorize stock ledger mutation for this transaction
  PERFORM set_config('trenzo.allow_stock_mutation', 'on', true);

  -- Second pass: insert immutable order_items snapshots and deduct variant inventory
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
      pv.sku AS variant_sku,
      pv.variant_name,
      pv.mrp AS variant_mrp,
      pv.selling_price AS variant_price
    FROM public.cart_items ci
    JOIN public.products p ON p.id = ci.product_id
    LEFT JOIN public.product_variants pv ON pv.id = ci.variant_id
    WHERE ci.cart_id = v_cart.id
    ORDER BY ci.created_at
  LOOP
    v_unit_mrp := COALESCE(v_item.variant_mrp, v_item.product_mrp);
    v_unit_price := COALESCE(v_item.variant_price, v_item.product_price);
    v_line_subtotal := ROUND(v_unit_price * v_item.quantity, 2);

    v_tax_rate := 0;
    v_cgst_rate := 0;
    v_sgst_rate := 0;
    v_igst_rate := 0;
    v_hsn_sac := NULL;

    IF v_item.tax_category_id IS NOT NULL THEN
      SELECT tc.hsn_sac_code INTO v_hsn_sac FROM public.tax_categories tc WHERE tc.id = v_item.tax_category_id;
      SELECT tr.gst_percentage, tr.cgst_percentage, tr.sgst_percentage, tr.igst_percentage
      INTO v_tax_rate, v_cgst_rate, v_sgst_rate, v_igst_rate
      FROM public.tax_rates tr
      WHERE tr.tax_category_id = v_item.tax_category_id
        AND tr.is_active = true
        AND tr.effective_from <= CURRENT_DATE
        AND (tr.effective_to IS NULL OR tr.effective_to >= CURRENT_DATE)
      ORDER BY tr.effective_from DESC
      LIMIT 1;
      v_tax_rate := COALESCE(v_tax_rate, 0);
      v_cgst_rate := COALESCE(v_cgst_rate, 0);
      v_sgst_rate := COALESCE(v_sgst_rate, 0);
      v_igst_rate := COALESCE(v_igst_rate, 0);
    END IF;

    v_line_tax := ROUND((v_line_subtotal * v_tax_rate) / 100.0, 2);
    v_line_cgst := ROUND((v_line_subtotal * v_cgst_rate) / 100.0, 2);
    v_line_sgst := ROUND((v_line_subtotal * v_sgst_rate) / 100.0, 2);
    v_line_igst := ROUND((v_line_subtotal * v_igst_rate) / 100.0, 2);

    INSERT INTO public.order_items (
      order_id, product_id, variant_id, seller_id,
      product_title_snapshot, sku_snapshot, variant_description_snapshot, hsn_sac_snapshot,
      quantity, unit_mrp, unit_price, discount_amount,
      tax_rate_snapshot, cgst_amount, sgst_amount, igst_amount, tax_amount, line_total
    ) VALUES (
      v_order.id, v_item.product_id, v_item.variant_id, v_item.seller_id,
      v_item.product_title, COALESCE(v_item.variant_sku, v_item.product_sku, 'SKU-UNSET'),
      v_item.variant_name, v_hsn_sac,
      v_item.quantity, v_unit_mrp, v_unit_price, 0,
      v_tax_rate, v_line_cgst, v_line_sgst, v_line_igst, v_line_tax,
      ROUND(v_line_subtotal + v_line_tax, 2)
    );

    IF v_item.variant_id IS NOT NULL AND v_default_loc_id IS NOT NULL THEN
      SELECT * INTO v_balance
      FROM public.inventory_balances
      WHERE variant_id = v_item.variant_id AND location_id = v_default_loc_id
      FOR UPDATE;

      IF FOUND THEN
        UPDATE public.inventory_balances
        SET quantity_on_hand = quantity_on_hand - v_item.quantity
        WHERE id = v_balance.id;

        INSERT INTO public.inventory_movements (
          inventory_balance_id, variant_id, location_id, movement_type,
          quantity_delta, balance_before, balance_after, reason,
          reference_type, reference_id, actor_id
        ) VALUES (
          v_balance.id, v_item.variant_id, v_default_loc_id, 'order_deduction',
          -v_item.quantity, v_balance.quantity_on_hand, v_balance.quantity_on_hand - v_item.quantity,
          format('Order %s placed', v_order_number), 'order', v_order.id, v_user_id
        );
      END IF;
    END IF;
  END LOOP;

  -- Record initial status history
  INSERT INTO public.order_status_history (order_id, from_status, to_status, changed_by, note)
  VALUES (v_order.id, NULL, 'pending', v_user_id, 'Order placed via customer checkout (payment pending)');

  -- Record coupon redemption if used
  IF v_coupon_applied IS NOT NULL THEN
    INSERT INTO public.coupon_redemptions (coupon_id, user_id, order_id, discount_amount)
    VALUES (v_coupon.id, v_user_id, v_order.id, v_discount_total);

    UPDATE public.coupons
    SET used_count = used_count + 1
    WHERE id = v_coupon.id;
  END IF;

  -- Clear customer cart
  DELETE FROM public.cart_items WHERE cart_id = v_cart.id;

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.set_default_customer_address(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_default_customer_address(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.validate_coupon_for_customer(text, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_coupon_for_customer(text, numeric) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.submit_product_review(uuid, integer, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_product_review(uuid, integer, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.place_customer_order(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_customer_order(uuid, text, text) TO authenticated;

-- ============================================================================
-- SECTION 7: VERIFICATION QUERIES (RUN AFTER EXECUTION)
-- ============================================================================
-- SELECT tablename, rowsecurity FROM pg_tables
-- WHERE schemaname = 'public' AND tablename IN ('carts', 'cart_items', 'wishlists', 'product_reviews', 'coupon_redemptions')
-- ORDER BY tablename;
--
-- SELECT proname FROM pg_proc
-- WHERE pronamespace = 'public'::regnamespace
--   AND proname IN ('set_default_customer_address', 'validate_coupon_for_customer', 'submit_product_review', 'place_customer_order');
-- ============================================================================
