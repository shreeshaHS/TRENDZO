-- ============================================================================
-- TRENDZO — ADD PRODUCT: HAUSER XO BALL PEN (PACK OF 10)
-- Additive & idempotent. Safe to run in Supabase SQL Editor.
-- Note: Adjust MRP, selling price, opening stock, and HSN 9608 GST rate per your business & CA.
-- ============================================================================

DO $$
DECLARE
  v_cat_id uuid;
  v_subcat_id uuid;
  v_brand_id uuid;
  v_tax_cat_id uuid;
  v_loc_id uuid;
  v_prod_id uuid;
  v_var_blue_id uuid;
  v_var_black_id uuid;
  v_bal_id uuid;
BEGIN
  -- 1. Main Category: Stationery & Office
  INSERT INTO public.categories (parent_id, name, slug, description, display_order, is_active, is_archived)
  VALUES (
    NULL,
    'Stationery & Office',
    'stationery-office',
    'Pens, notebooks, desk accessories, and everyday writing essentials',
    8,
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    is_active = true,
    is_archived = false
  RETURNING id INTO v_cat_id;

  -- 2. Subcategory: Pens & Writing
  INSERT INTO public.categories (parent_id, name, slug, description, display_order, is_active, is_archived)
  VALUES (
    v_cat_id,
    'Pens & Writing',
    'pens-writing',
    'Ballpoint, gel, rollerball, and retractable pens',
    1,
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    parent_id = EXCLUDED.parent_id,
    name = EXCLUDED.name,
    is_active = true,
    is_archived = false
  RETURNING id INTO v_subcat_id;

  -- 3. Brand: Hauser
  INSERT INTO public.brands (name, slug, description, is_active, is_archived)
  VALUES (
    'Hauser',
    'hauser',
    'Precision German-engineered writing instruments and ballpoint pens',
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    is_active = true,
    is_archived = false
  RETURNING id INTO v_brand_id;

  -- 4. Tax Category (HSN 9608 — confirm exact GST % with your CA)
  SELECT id INTO v_tax_cat_id FROM public.tax_categories WHERE hsn_sac_code = '9608' LIMIT 1;
  IF v_tax_cat_id IS NULL THEN
    INSERT INTO public.tax_categories (name, hsn_sac_code, description, is_active)
    VALUES (
      'Writing Instruments (HSN 9608)',
      '9608',
      'Ball point pens, felt tipped pens, and writing refills',
      true
    )
    RETURNING id INTO v_tax_cat_id;

    INSERT INTO public.tax_rates (
      tax_category_id, label, gst_percentage, cgst_percentage, sgst_percentage, igst_percentage, effective_from, is_active
    )
    VALUES (
      v_tax_cat_id, 'GST 18% (HSN 9608)', 18, 9, 9, 18, CURRENT_DATE, true
    );
  END IF;

  -- 5. Product: Hauser XO Ball Pen (Pack of 10)
  INSERT INTO public.products (
    title,
    slug,
    sku,
    summary,
    description,
    category_id,
    subcategory_id,
    brand_id,
    is_platform_owned,
    tax_category_id,
    currency,
    mrp,
    selling_price,
    weight_grams,
    status,
    moderation_status,
    is_featured,
    is_archived,
    specifications
  )
  VALUES (
    'Hauser XO Ball Pen (Pack of 10)',
    'hauser-xo-ball-pen-pack-10',
    'HSR-XO-BP10',
    'Ultra-smooth 0.7 mm low-viscosity ballpoint pen with sleek matte body and precision tip.',
    'Hauser XO Ball Pen features smooth Acu-Flow low-viscosity ink technology for effortless, smudge-free everyday writing at school, college, and office. Ergonomic matte body with sturdy pocket clip cap.',
    v_cat_id,
    v_subcat_id,
    v_brand_id,
    true,
    v_tax_cat_id,
    'INR',
    100.00,
    90.00,
    95,
    'active',
    'approved',
    true,
    false,
    '[
      {"key": "Tip Size", "value": "0.7 mm Fine Tip"},
      {"key": "Pen Type", "value": "Capped Ball Pen"},
      {"key": "Body Material", "value": "Matte Finish Polymer with Pocket Clip"},
      {"key": "Ink Technology", "value": "Low-Viscosity Smooth Flow Ink"},
      {"key": "Refillable", "value": "Yes"},
      {"key": "Pack Size", "value": "Pack of 10 Pens"},
      {"key": "Country of Origin", "value": "India"}
    ]'::jsonb
  )
  ON CONFLICT (slug) DO UPDATE SET
    title = EXCLUDED.title,
    category_id = EXCLUDED.category_id,
    subcategory_id = EXCLUDED.subcategory_id,
    brand_id = EXCLUDED.brand_id,
    tax_category_id = EXCLUDED.tax_category_id,
    status = 'active',
    moderation_status = 'approved',
    is_archived = false,
    specifications = EXCLUDED.specifications
  RETURNING id INTO v_prod_id;

  -- 6. Variants: Blue Ink & Black Ink (Pack of 10)
  INSERT INTO public.product_variants (
    product_id, sku, variant_name, mrp, selling_price, is_default, is_active, is_archived, specifications
  )
  VALUES (
    v_prod_id,
    'HSR-XO-BLU-10',
    'Blue Ink (Pack of 10)',
    100.00,
    90.00,
    true,
    true,
    false,
    '[{"key": "Ink Color", "value": "Blue"}]'::jsonb
  )
  ON CONFLICT (sku) DO UPDATE SET
    is_active = true,
    is_archived = false
  RETURNING id INTO v_var_blue_id;

  INSERT INTO public.product_variants (
    product_id, sku, variant_name, mrp, selling_price, is_default, is_active, is_archived, specifications
  )
  VALUES (
    v_prod_id,
    'HSR-XO-BLK-10',
    'Black Ink (Pack of 10)',
    100.00,
    90.00,
    false,
    true,
    false,
    '[{"key": "Ink Color", "value": "Black"}]'::jsonb
  )
  ON CONFLICT (sku) DO UPDATE SET
    is_active = true,
    is_archived = false
  RETURNING id INTO v_var_black_id;

  -- 7. Product Image (served from public/assets/products/hauser/pens-writing/xo-ball-pen/)
  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_prod_id) THEN
    INSERT INTO public.product_images (
      product_id, variant_id, storage_bucket, storage_path, public_url, alt_text, mime_type, sort_order, is_primary
    )
    VALUES (
      v_prod_id,
      NULL,
      'trenzo-products',
      'hauser/pens-writing/xo-ball-pen/xo-ball-pen.webp',
      '/assets/products/hauser/pens-writing/xo-ball-pen/xo-ball-pen.webp',
      'Hauser XO Ball Pen',
      'image/webp',
      0,
      true
    );
  ELSE
    UPDATE public.product_images
    SET storage_path = 'hauser/pens-writing/xo-ball-pen/xo-ball-pen.webp',
        public_url = '/assets/products/hauser/pens-writing/xo-ball-pen/xo-ball-pen.webp',
        mime_type = 'image/webp'
    WHERE product_id = v_prod_id AND is_primary = true;
  END IF;

  -- 8. Initial Inventory Stock (100 units per variant at default warehouse)
  SELECT id INTO v_loc_id FROM public.inventory_locations WHERE is_default = true LIMIT 1;
  IF v_loc_id IS NOT NULL THEN
    PERFORM set_config('trenzo.allow_stock_mutation', 'on', true);

    IF NOT EXISTS (
      SELECT 1 FROM public.inventory_balances WHERE variant_id = v_var_blue_id AND location_id = v_loc_id
    ) THEN
      INSERT INTO public.inventory_balances (variant_id, location_id, quantity_on_hand, reserved_quantity, low_stock_threshold)
      VALUES (v_var_blue_id, v_loc_id, 100, 0, 10)
      RETURNING id INTO v_bal_id;

      INSERT INTO public.inventory_movements (
        inventory_balance_id, variant_id, location_id, movement_type,
        quantity_delta, balance_before, balance_after, reason, reference_type, reference_id
      )
      VALUES (
        v_bal_id, v_var_blue_id, v_loc_id, 'initial_stock',
        100, 0, 100, 'Initial stock for Hauser XO Ball Pen (Blue Ink Pack of 10)', 'product', v_prod_id
      );
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.inventory_balances WHERE variant_id = v_var_black_id AND location_id = v_loc_id
    ) THEN
      INSERT INTO public.inventory_balances (variant_id, location_id, quantity_on_hand, reserved_quantity, low_stock_threshold)
      VALUES (v_var_black_id, v_loc_id, 100, 0, 10)
      RETURNING id INTO v_bal_id;

      INSERT INTO public.inventory_movements (
        inventory_balance_id, variant_id, location_id, movement_type,
        quantity_delta, balance_before, balance_after, reason, reference_type, reference_id
      )
      VALUES (
        v_bal_id, v_var_black_id, v_loc_id, 'initial_stock',
        100, 0, 100, 'Initial stock for Hauser XO Ball Pen (Black Ink Pack of 10)', 'product', v_prod_id
      );
    END IF;
  END IF;
END
$$;
