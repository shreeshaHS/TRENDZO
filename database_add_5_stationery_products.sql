-- ============================================================================
-- TRENDZO — ADD 5 STATIONERY PRODUCTS + REAL BRAND LOGOS
-- Additive & idempotent. Safe to run in Supabase SQL Editor.
-- Note: Adjust MRP, selling price, opening stock, and HSN GST rates per your business & CA.
-- ============================================================================

DO $$
DECLARE
  v_cat_id uuid;
  v_subcat_notebooks uuid;
  v_subcat_art uuid;
  v_subcat_calculators uuid;
  v_subcat_geometry uuid;
  v_subcat_pens uuid;

  v_brand_classmate uuid;
  v_brand_faber uuid;
  v_brand_casio uuid;
  v_brand_camlin uuid;
  v_brand_pilot uuid;

  v_tax_4820 uuid;
  v_tax_9608 uuid;
  v_tax_8470 uuid;
  v_tax_9017 uuid;

  v_loc_id uuid;
  v_prod_id uuid;
  v_var_id uuid;
  v_bal_id uuid;
BEGIN
  -- 1. Main Category: Stationery & Office
  INSERT INTO public.categories (parent_id, name, slug, description, display_order, is_active, is_archived)
  VALUES (
    NULL,
    'Stationery & Office',
    'stationery-office',
    'Pens, notebooks, desk accessories, calculators, and everyday writing essentials',
    8,
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    is_active = true,
    is_archived = false
  RETURNING id INTO v_cat_id;

  -- 2. Subcategories under Stationery & Office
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
  RETURNING id INTO v_subcat_pens;

  INSERT INTO public.categories (parent_id, name, slug, description, display_order, is_active, is_archived)
  VALUES (
    v_cat_id,
    'Notebooks & Diaries',
    'notebooks-diaries',
    'Spiral notebooks, registers, journals, and study pads',
    2,
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    parent_id = EXCLUDED.parent_id,
    name = EXCLUDED.name,
    is_active = true,
    is_archived = false
  RETURNING id INTO v_subcat_notebooks;

  INSERT INTO public.categories (parent_id, name, slug, description, display_order, is_active, is_archived)
  VALUES (
    v_cat_id,
    'Art & Craft',
    'art-craft',
    'Sketch pens, color markers, crayons, and creative art supplies',
    3,
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    parent_id = EXCLUDED.parent_id,
    name = EXCLUDED.name,
    is_active = true,
    is_archived = false
  RETURNING id INTO v_subcat_art;

  INSERT INTO public.categories (parent_id, name, slug, description, display_order, is_active, is_archived)
  VALUES (
    v_cat_id,
    'Calculators & Desk',
    'calculators-desk',
    'Scientific calculators, desk organizers, and office equipment',
    4,
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    parent_id = EXCLUDED.parent_id,
    name = EXCLUDED.name,
    is_active = true,
    is_archived = false
  RETURNING id INTO v_subcat_calculators;

  INSERT INTO public.categories (parent_id, name, slug, description, display_order, is_active, is_archived)
  VALUES (
    v_cat_id,
    'Geometry & School',
    'geometry-school',
    'Mathematical instrument boxes, scales, and school drafting tools',
    5,
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    parent_id = EXCLUDED.parent_id,
    name = EXCLUDED.name,
    is_active = true,
    is_archived = false
  RETURNING id INTO v_subcat_geometry;

  -- 3. Real Brand Records + Real Raster PNG Logos
  -- Also updates existing Hauser brand with its real PNG logo
  INSERT INTO public.brands (name, slug, description, logo_bucket, logo_path, logo_url, is_active, is_archived)
  VALUES (
    'Hauser',
    'hauser',
    'Precision German-engineered writing instruments and ballpoint pens',
    'trenzo-brands',
    'hauser/hauser.png',
    '/assets/brands/hauser/hauser.png',
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    logo_bucket = EXCLUDED.logo_bucket,
    logo_path = EXCLUDED.logo_path,
    logo_url = EXCLUDED.logo_url,
    is_active = true,
    is_archived = false;

  INSERT INTO public.brands (name, slug, description, logo_bucket, logo_path, logo_url, is_active, is_archived)
  VALUES (
    'Classmate',
    'classmate',
    'India''s trusted student stationery brand by ITC for notebooks and paper products',
    'trenzo-brands',
    'classmate/classmate.png',
    '/assets/brands/classmate/classmate.png',
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    logo_bucket = EXCLUDED.logo_bucket,
    logo_path = EXCLUDED.logo_path,
    logo_url = EXCLUDED.logo_url,
    is_active = true,
    is_archived = false
  RETURNING id INTO v_brand_classmate;

  INSERT INTO public.brands (name, slug, description, logo_bucket, logo_path, logo_url, is_active, is_archived)
  VALUES (
    'Faber-Castell',
    'faber-castell',
    'World-renowned German maker of fine writing, drawing, and creative art supplies since 1761',
    'trenzo-brands',
    'faber-castell/faber-castell.png',
    '/assets/brands/faber-castell/faber-castell.png',
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    logo_bucket = EXCLUDED.logo_bucket,
    logo_path = EXCLUDED.logo_path,
    logo_url = EXCLUDED.logo_url,
    is_active = true,
    is_archived = false
  RETURNING id INTO v_brand_faber;

  INSERT INTO public.brands (name, slug, description, logo_bucket, logo_path, logo_url, is_active, is_archived)
  VALUES (
    'Casio',
    'casio',
    'Japanese electronics leader for scientific calculators, watches, and desk instruments',
    'trenzo-brands',
    'casio/casio.png',
    '/assets/brands/casio/casio.png',
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    logo_bucket = EXCLUDED.logo_bucket,
    logo_path = EXCLUDED.logo_path,
    logo_url = EXCLUDED.logo_url,
    is_active = true,
    is_archived = false
  RETURNING id INTO v_brand_casio;

  INSERT INTO public.brands (name, slug, description, logo_bucket, logo_path, logo_url, is_active, is_archived)
  VALUES (
    'Camlin',
    'camlin',
    'Kokuyo Camlin iconic Indian brand for geometry instruments, art materials, and stationery',
    'trenzo-brands',
    'camlin/camlin.png',
    '/assets/brands/camlin/camlin.png',
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    logo_bucket = EXCLUDED.logo_bucket,
    logo_path = EXCLUDED.logo_path,
    logo_url = EXCLUDED.logo_url,
    is_active = true,
    is_archived = false
  RETURNING id INTO v_brand_camlin;

  INSERT INTO public.brands (name, slug, description, logo_bucket, logo_path, logo_url, is_active, is_archived)
  VALUES (
    'Pilot',
    'pilot',
    'Precision Japanese writing instruments famous for V-System liquid ink rollerball pens',
    'trenzo-brands',
    'pilot/pilot.png',
    '/assets/brands/pilot/pilot.png',
    true,
    false
  )
  ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    logo_bucket = EXCLUDED.logo_bucket,
    logo_path = EXCLUDED.logo_path,
    logo_url = EXCLUDED.logo_url,
    is_active = true,
    is_archived = false
  RETURNING id INTO v_brand_pilot;

  -- 4. Configurable Tax Categories (verify exact HSN & GST % with your CA)
  SELECT id INTO v_tax_4820 FROM public.tax_categories WHERE hsn_sac_code = '4820' LIMIT 1;
  IF v_tax_4820 IS NULL THEN
    INSERT INTO public.tax_categories (name, hsn_sac_code, description, is_active)
    VALUES ('Notebooks & Registers (HSN 4820)', '4820', 'Exercise books, spiral notebooks, and diaries', true)
    RETURNING id INTO v_tax_4820;

    INSERT INTO public.tax_rates (
      tax_category_id, label, gst_percentage, cgst_percentage, sgst_percentage, igst_percentage, effective_from, is_active
    ) VALUES (
      v_tax_4820, 'GST 12% (HSN 4820)', 12, 6, 6, 12, CURRENT_DATE, true
    );
  END IF;

  SELECT id INTO v_tax_9608 FROM public.tax_categories WHERE hsn_sac_code = '9608' LIMIT 1;
  IF v_tax_9608 IS NULL THEN
    INSERT INTO public.tax_categories (name, hsn_sac_code, description, is_active)
    VALUES ('Writing Instruments (HSN 9608)', '9608', 'Ball point pens, felt tipped sketch pens, and rollerball pens', true)
    RETURNING id INTO v_tax_9608;

    INSERT INTO public.tax_rates (
      tax_category_id, label, gst_percentage, cgst_percentage, sgst_percentage, igst_percentage, effective_from, is_active
    ) VALUES (
      v_tax_9608, 'GST 18% (HSN 9608)', 18, 9, 9, 18, CURRENT_DATE, true
    );
  END IF;

  SELECT id INTO v_tax_8470 FROM public.tax_categories WHERE hsn_sac_code = '8470' LIMIT 1;
  IF v_tax_8470 IS NULL THEN
    INSERT INTO public.tax_categories (name, hsn_sac_code, description, is_active)
    VALUES ('Calculators (HSN 8470)', '8470', 'Scientific and desk calculating machines', true)
    RETURNING id INTO v_tax_8470;

    INSERT INTO public.tax_rates (
      tax_category_id, label, gst_percentage, cgst_percentage, sgst_percentage, igst_percentage, effective_from, is_active
    ) VALUES (
      v_tax_8470, 'GST 18% (HSN 8470)', 18, 9, 9, 18, CURRENT_DATE, true
    );
  END IF;

  SELECT id INTO v_tax_9017 FROM public.tax_categories WHERE hsn_sac_code = '9017' LIMIT 1;
  IF v_tax_9017 IS NULL THEN
    INSERT INTO public.tax_categories (name, hsn_sac_code, description, is_active)
    VALUES ('Geometry Instruments (HSN 9017)', '9017', 'Drawing, marking-out, and mathematical calculation instruments', true)
    RETURNING id INTO v_tax_9017;

    INSERT INTO public.tax_rates (
      tax_category_id, label, gst_percentage, cgst_percentage, sgst_percentage, igst_percentage, effective_from, is_active
    ) VALUES (
      v_tax_9017, 'GST 18% (HSN 9017)', 18, 9, 9, 18, CURRENT_DATE, true
    );
  END IF;

  -- Locate default active warehouse for opening stock
  SELECT id INTO v_loc_id FROM public.inventory_locations WHERE is_default = true LIMIT 1;
  IF v_loc_id IS NULL THEN
    SELECT id INTO v_loc_id FROM public.inventory_locations WHERE is_active = true LIMIT 1;
  END IF;
  IF v_loc_id IS NOT NULL THEN
    PERFORM set_config('trenzo.allow_stock_mutation', 'on', true);
  END IF;

  -- ==========================================================================
  -- PRODUCT 1: Classmate Pulse Spiral Notebook (A4, 180 Pages)
  -- ==========================================================================
  INSERT INTO public.products (
    title, slug, sku, summary, description,
    category_id, subcategory_id, brand_id, is_platform_owned, tax_category_id,
    currency, mrp, selling_price, weight_grams,
    status, moderation_status, is_featured, is_archived, specifications
  ) VALUES (
    'Classmate Pulse Spiral Notebook (A4, 180 Pages)',
    'classmate-pulse-spiral-notebook-180p',
    'CM-PLS-180P',
    'Heavy-duty spiral-bound A4 notebook with vibrant soft cover and elemental chlorine-free bright white pages.',
    'Classmate Pulse A4 Spiral Notebook delivers extra-smooth 70 GSM pages ideal for college lectures, exam prep, and office notes. Sturdy double-ring wire-o binding lays completely flat at 180 degrees for effortless writing.',
    v_cat_id, v_subcat_notebooks, v_brand_classmate, true, v_tax_4820,
    'INR', 140.00, 125.00, 420,
    'active', 'approved', true, false,
    '[
      {"key": "Size / Format", "value": "A4 (29.7 x 21 cm)"},
      {"key": "Pages / Sheets", "value": "180 Pages"},
      {"key": "Ruling Type", "value": "Single Line / Unruled Variants"},
      {"key": "Binding Type", "value": "Double-Ring Spiral Bound"},
      {"key": "Paper GSM", "value": "70 GSM Bright White Maplitho"},
      {"key": "Cover Material", "value": "Laminated Flexible Poly-Cover"},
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

  INSERT INTO public.product_variants (
    product_id, sku, variant_name, mrp, selling_price, is_default, is_active, is_archived, specifications
  ) VALUES (
    v_prod_id, 'CM-PLS-A4-180SL', 'Single Line (180 Pages)', 140.00, 125.00, true, true, false,
    '[{"key": "Ruling Type", "value": "Single Line"}]'::jsonb
  )
  ON CONFLICT (sku) DO UPDATE SET is_active = true, is_archived = false
  RETURNING id INTO v_var_id;

  IF v_loc_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.inventory_balances WHERE variant_id = v_var_id AND location_id = v_loc_id
  ) THEN
    INSERT INTO public.inventory_balances (variant_id, location_id, quantity_on_hand, reserved_quantity, low_stock_threshold)
    VALUES (v_var_id, v_loc_id, 120, 0, 15) RETURNING id INTO v_bal_id;
    INSERT INTO public.inventory_movements (
      inventory_balance_id, variant_id, location_id, movement_type,
      quantity_delta, balance_before, balance_after, reason, reference_type, reference_id
    ) VALUES (
      v_bal_id, v_var_id, v_loc_id, 'initial_stock', 120, 0, 120,
      'Initial stock for Classmate Pulse Spiral Notebook (Single Line)', 'product', v_prod_id
    );
  END IF;

  INSERT INTO public.product_variants (
    product_id, sku, variant_name, mrp, selling_price, is_default, is_active, is_archived, specifications
  ) VALUES (
    v_prod_id, 'CM-PLS-A4-180UR', 'Unruled (180 Pages)', 140.00, 125.00, false, true, false,
    '[{"key": "Ruling Type", "value": "Unruled"}]'::jsonb
  )
  ON CONFLICT (sku) DO UPDATE SET is_active = true, is_archived = false
  RETURNING id INTO v_var_id;

  IF v_loc_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.inventory_balances WHERE variant_id = v_var_id AND location_id = v_loc_id
  ) THEN
    INSERT INTO public.inventory_balances (variant_id, location_id, quantity_on_hand, reserved_quantity, low_stock_threshold)
    VALUES (v_var_id, v_loc_id, 80, 0, 15) RETURNING id INTO v_bal_id;
    INSERT INTO public.inventory_movements (
      inventory_balance_id, variant_id, location_id, movement_type,
      quantity_delta, balance_before, balance_after, reason, reference_type, reference_id
    ) VALUES (
      v_bal_id, v_var_id, v_loc_id, 'initial_stock', 80, 0, 80,
      'Initial stock for Classmate Pulse Spiral Notebook (Unruled)', 'product', v_prod_id
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_prod_id) THEN
    INSERT INTO public.product_images (
      product_id, variant_id, storage_bucket, storage_path, public_url, alt_text, mime_type, sort_order, is_primary
    ) VALUES (
      v_prod_id, NULL, 'trenzo-products',
      'classmate/notebooks-diaries/classmate-pulse-spiral-notebook-180p/classmate-pulse-notebook.jpg',
      '/assets/products/classmate/notebooks-diaries/classmate-pulse-spiral-notebook-180p/classmate-pulse-notebook.jpg',
      'Classmate Pulse Spiral Notebook (A4, 180 Pages)', 'image/jpeg', 0, true
    );
  ELSE
    UPDATE public.product_images
    SET storage_path = 'classmate/notebooks-diaries/classmate-pulse-spiral-notebook-180p/classmate-pulse-notebook.jpg',
        public_url = '/assets/products/classmate/notebooks-diaries/classmate-pulse-spiral-notebook-180p/classmate-pulse-notebook.jpg',
        mime_type = 'image/jpeg'
    WHERE product_id = v_prod_id AND is_primary = true;
  END IF;

  -- ==========================================================================
  -- PRODUCT 2: Faber-Castell Connector Sketch Pens (Pack of 25 Shades)
  -- ==========================================================================
  INSERT INTO public.products (
    title, slug, sku, summary, description,
    category_id, subcategory_id, brand_id, is_platform_owned, tax_category_id,
    currency, mrp, selling_price, weight_grams,
    status, moderation_status, is_featured, is_archived, specifications
  ) VALUES (
    'Faber-Castell Connector Sketch Pens (Pack of 25 Shades)',
    'faber-castell-connector-pens-25',
    'FC-CON-25',
    'Vibrant water-based sketch pens with interlocking connector caps for creative play and tidy storage.',
    'Faber-Castell Connector Pens feature 25 bright, washable ink shades with sturdy bullet tips for smooth coloring and drawing. Signature snap-together caps keep pens organized and prevent drying out.',
    v_cat_id, v_subcat_art, v_brand_faber, true, v_tax_9608,
    'INR', 200.00, 179.00, 260,
    'active', 'approved', true, false,
    '[
      {"key": "Pack Count", "value": "Pack of 25 Assorted Shades"},
      {"key": "Ink Type", "value": "Water-Based Washable Non-Toxic Ink"},
      {"key": "Tip Type", "value": "Strong 1.5 mm Bullet Felt Tip"},
      {"key": "Special Feature", "value": "Interlocking Clip Caps + Rotating Carrying Case"},
      {"key": "Child Safe", "value": "Yes (EN-71 Child-Safe Certified)"},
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

  INSERT INTO public.product_variants (
    product_id, sku, variant_name, mrp, selling_price, is_default, is_active, is_archived, specifications
  ) VALUES (
    v_prod_id, 'FC-CON-SP25', 'Pack of 25 Shades', 200.00, 179.00, true, true, false,
    '[{"key": "Pack Count", "value": "25 Shades"}]'::jsonb
  )
  ON CONFLICT (sku) DO UPDATE SET is_active = true, is_archived = false
  RETURNING id INTO v_var_id;

  IF v_loc_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.inventory_balances WHERE variant_id = v_var_id AND location_id = v_loc_id
  ) THEN
    INSERT INTO public.inventory_balances (variant_id, location_id, quantity_on_hand, reserved_quantity, low_stock_threshold)
    VALUES (v_var_id, v_loc_id, 90, 0, 10) RETURNING id INTO v_bal_id;
    INSERT INTO public.inventory_movements (
      inventory_balance_id, variant_id, location_id, movement_type,
      quantity_delta, balance_before, balance_after, reason, reference_type, reference_id
    ) VALUES (
      v_bal_id, v_var_id, v_loc_id, 'initial_stock', 90, 0, 90,
      'Initial stock for Faber-Castell Connector Pens (Pack of 25)', 'product', v_prod_id
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_prod_id) THEN
    INSERT INTO public.product_images (
      product_id, variant_id, storage_bucket, storage_path, public_url, alt_text, mime_type, sort_order, is_primary
    ) VALUES (
      v_prod_id, NULL, 'trenzo-products',
      'faber-castell/art-craft/faber-castell-connector-pens-25/faber-castell-connector-25.jpg',
      '/assets/products/faber-castell/art-craft/faber-castell-connector-pens-25/faber-castell-connector-25.jpg',
      'Faber-Castell Connector Sketch Pens (Pack of 25 Shades)', 'image/jpeg', 0, true
    );
  ELSE
    UPDATE public.product_images
    SET storage_path = 'faber-castell/art-craft/faber-castell-connector-pens-25/faber-castell-connector-25.jpg',
        public_url = '/assets/products/faber-castell/art-craft/faber-castell-connector-pens-25/faber-castell-connector-25.jpg',
        mime_type = 'image/jpeg'
    WHERE product_id = v_prod_id AND is_primary = true;
  END IF;

  -- ==========================================================================
  -- PRODUCT 3: Casio FX-991CW ClassWiz Scientific Calculator
  -- ==========================================================================
  INSERT INTO public.products (
    title, slug, sku, summary, description,
    category_id, subcategory_id, brand_id, is_platform_owned, tax_category_id,
    currency, mrp, selling_price, weight_grams,
    status, moderation_status, is_featured, is_archived, specifications
  ) VALUES (
    'Casio FX-991CW ClassWiz Scientific Calculator',
    'casio-fx-991cw-scientific-calculator',
    'CAS-FX991CW',
    'Non-programmable 540+ function scientific calculator with 4-gradation Natural Textbook Display.',
    'Casio FX-991CW ClassWiz is engineered for engineering, STEM, and university examinations. Features intuitive icon-based menu navigation, spreadsheet app, matrix and vector math, QR code graph sharing, and dual solar + battery power.',
    v_cat_id, v_subcat_calculators, v_brand_casio, true, v_tax_8470,
    'INR', 1595.00, 1445.00, 150,
    'active', 'approved', true, false,
    '[
      {"key": "Calculator Type", "value": "Non-Programmable Scientific Calculator"},
      {"key": "Display", "value": "High-Resolution 4-Gradation Natural Textbook LCD"},
      {"key": "Functions", "value": "540+ Mathematical & Statistical Functions"},
      {"key": "Power Source", "value": "Solar + LR44 Battery (Two-Way Power)"},
      {"key": "Protective Case", "value": "Clip-On Hard Protective Cover Included"},
      {"key": "Warranty", "value": "3 Years Casio India Warranty"},
      {"key": "Country of Origin", "value": "Thailand"}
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

  INSERT INTO public.product_variants (
    product_id, sku, variant_name, mrp, selling_price, is_default, is_active, is_archived, specifications
  ) VALUES (
    v_prod_id, 'CAS-FX991CW-BLK', 'Black Edition (540+ Functions)', 1595.00, 1445.00, true, true, false,
    '[{"key": "Color", "value": "Matte Black"}]'::jsonb
  )
  ON CONFLICT (sku) DO UPDATE SET is_active = true, is_archived = false
  RETURNING id INTO v_var_id;

  IF v_loc_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.inventory_balances WHERE variant_id = v_var_id AND location_id = v_loc_id
  ) THEN
    INSERT INTO public.inventory_balances (variant_id, location_id, quantity_on_hand, reserved_quantity, low_stock_threshold)
    VALUES (v_var_id, v_loc_id, 45, 0, 8) RETURNING id INTO v_bal_id;
    INSERT INTO public.inventory_movements (
      inventory_balance_id, variant_id, location_id, movement_type,
      quantity_delta, balance_before, balance_after, reason, reference_type, reference_id
    ) VALUES (
      v_bal_id, v_var_id, v_loc_id, 'initial_stock', 45, 0, 45,
      'Initial stock for Casio FX-991CW Scientific Calculator', 'product', v_prod_id
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_prod_id) THEN
    INSERT INTO public.product_images (
      product_id, variant_id, storage_bucket, storage_path, public_url, alt_text, mime_type, sort_order, is_primary
    ) VALUES (
      v_prod_id, NULL, 'trenzo-products',
      'casio/calculators-desk/casio-fx-991cw-scientific-calculator/casio-fx-991cw.png',
      '/assets/products/casio/calculators-desk/casio-fx-991cw-scientific-calculator/casio-fx-991cw.png',
      'Casio FX-991CW ClassWiz Scientific Calculator', 'image/png', 0, true
    );
  ELSE
    UPDATE public.product_images
    SET storage_path = 'casio/calculators-desk/casio-fx-991cw-scientific-calculator/casio-fx-991cw.png',
        public_url = '/assets/products/casio/calculators-desk/casio-fx-991cw-scientific-calculator/casio-fx-991cw.png',
        mime_type = 'image/png'
    WHERE product_id = v_prod_id AND is_primary = true;
  END IF;

  -- ==========================================================================
  -- PRODUCT 4: Camlin Scholar Mathematical Geometry Box
  -- ==========================================================================
  INSERT INTO public.products (
    title, slug, sku, summary, description,
    category_id, subcategory_id, brand_id, is_platform_owned, tax_category_id,
    currency, mrp, selling_price, weight_grams,
    status, moderation_status, is_featured, is_archived, specifications
  ) VALUES (
    'Camlin Scholar Mathematical Geometry Box',
    'camlin-scholar-geometry-box',
    'CAM-SCH-GEO',
    'Complete precision mathematical drawing instrument kit in a durable rust-resistant metal box.',
    'Camlin Scholar Geometry Box includes a die-cast self-centering compass, divider, 15 cm scale, 45 and 60 degree set squares, 180 degree protractor, wooden pencil, eraser, and sharpener for clean school geometry constructions.',
    v_cat_id, v_subcat_geometry, v_brand_camlin, true, v_tax_9017,
    'INR', 145.00, 129.00, 210,
    'active', 'approved', false, false,
    '[
      {"key": "Set Contents", "value": "Compass, Divider, 15cm Scale, 2 Set Squares, Protractor, Pencil, Eraser, Sharpener"},
      {"key": "Box Material", "value": "Sturdy Powder-Coated Metal Tin"},
      {"key": "Scale Length", "value": "15 cm Transparent Precision Scale"},
      {"key": "Locking Mechanism", "value": "Die-Cast Self-Centering Compass Gear"},
      {"key": "Ideal For", "value": "School Students & Board Exam Geometry"},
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

  INSERT INTO public.product_variants (
    product_id, sku, variant_name, mrp, selling_price, is_default, is_active, is_archived, specifications
  ) VALUES (
    v_prod_id, 'CAM-SCH-GEO01', 'Standard Metal Tin Set', 145.00, 129.00, true, true, false,
    '[{"key": "Edition", "value": "Standard Metal Tin"}]'::jsonb
  )
  ON CONFLICT (sku) DO UPDATE SET is_active = true, is_archived = false
  RETURNING id INTO v_var_id;

  IF v_loc_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.inventory_balances WHERE variant_id = v_var_id AND location_id = v_loc_id
  ) THEN
    INSERT INTO public.inventory_balances (variant_id, location_id, quantity_on_hand, reserved_quantity, low_stock_threshold)
    VALUES (v_var_id, v_loc_id, 100, 0, 12) RETURNING id INTO v_bal_id;
    INSERT INTO public.inventory_movements (
      inventory_balance_id, variant_id, location_id, movement_type,
      quantity_delta, balance_before, balance_after, reason, reference_type, reference_id
    ) VALUES (
      v_bal_id, v_var_id, v_loc_id, 'initial_stock', 100, 0, 100,
      'Initial stock for Camlin Scholar Geometry Box', 'product', v_prod_id
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_prod_id) THEN
    INSERT INTO public.product_images (
      product_id, variant_id, storage_bucket, storage_path, public_url, alt_text, mime_type, sort_order, is_primary
    ) VALUES (
      v_prod_id, NULL, 'trenzo-products',
      'camlin/geometry-school/camlin-scholar-geometry-box/camlin-geometry-box.jpg',
      '/assets/products/camlin/geometry-school/camlin-scholar-geometry-box/camlin-geometry-box.jpg',
      'Camlin Scholar Mathematical Geometry Box', 'image/jpeg', 0, true
    );
  ELSE
    UPDATE public.product_images
    SET storage_path = 'camlin/geometry-school/camlin-scholar-geometry-box/camlin-geometry-box.jpg',
        public_url = '/assets/products/camlin/geometry-school/camlin-scholar-geometry-box/camlin-geometry-box.jpg',
        mime_type = 'image/jpeg'
    WHERE product_id = v_prod_id AND is_primary = true;
  END IF;

  -- ==========================================================================
  -- PRODUCT 5: Pilot V7 Hi-Tecpoint Cartridge Rollerball Pen (Pack of 3)
  -- ==========================================================================
  INSERT INTO public.products (
    title, slug, sku, summary, description,
    category_id, subcategory_id, brand_id, is_platform_owned, tax_category_id,
    currency, mrp, selling_price, weight_grams,
    status, moderation_status, is_featured, is_archived, specifications
  ) VALUES (
    'Pilot V7 Hi-Tecpoint Rollerball Pen (Pack of 3)',
    'pilot-v7-hi-tecpoint-pen',
    'PLT-V7-PK3',
    'Precision 0.7 mm liquid-ink rollerball pens with ATT flow regulator system and transparent ink window.',
    'Pilot V7 Hi-Tecpoint delivers skip-free, crisp liquid ink lines down to the very last drop thanks to its unique ink regulator and stainless steel 3-dimple needle tip. Includes refillable cartridge design for sustainable daily writing.',
    v_cat_id, v_subcat_pens, v_brand_pilot, true, v_tax_9608,
    'INR', 225.00, 199.00, 65,
    'active', 'approved', true, false,
    '[
      {"key": "Ink Color", "value": "Blue / Black Variants"},
      {"key": "Tip Size", "value": "0.7 mm Hi-Tecpoint Needle Tip"},
      {"key": "Pen Type", "value": "Liquid Ink Rollerball Pen"},
      {"key": "Body Material", "value": "Matte Barrel with Ink Level Window & Metal Clip"},
      {"key": "Refillable", "value": "Yes (Pilot V7 Cartridge System)"},
      {"key": "Pack Size", "value": "Pack of 3 Pens"},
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

  INSERT INTO public.product_variants (
    product_id, sku, variant_name, mrp, selling_price, is_default, is_active, is_archived, specifications
  ) VALUES (
    v_prod_id, 'PLT-V7-BLU-03', 'Blue Ink (Pack of 3)', 225.00, 199.00, true, true, false,
    '[{"key": "Ink Color", "value": "Blue"}]'::jsonb
  )
  ON CONFLICT (sku) DO UPDATE SET is_active = true, is_archived = false
  RETURNING id INTO v_var_id;

  IF v_loc_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.inventory_balances WHERE variant_id = v_var_id AND location_id = v_loc_id
  ) THEN
    INSERT INTO public.inventory_balances (variant_id, location_id, quantity_on_hand, reserved_quantity, low_stock_threshold)
    VALUES (v_var_id, v_loc_id, 100, 0, 10) RETURNING id INTO v_bal_id;
    INSERT INTO public.inventory_movements (
      inventory_balance_id, variant_id, location_id, movement_type,
      quantity_delta, balance_before, balance_after, reason, reference_type, reference_id
    ) VALUES (
      v_bal_id, v_var_id, v_loc_id, 'initial_stock', 100, 0, 100,
      'Initial stock for Pilot V7 Hi-Tecpoint Pen (Blue Pack of 3)', 'product', v_prod_id
    );
  END IF;

  INSERT INTO public.product_variants (
    product_id, sku, variant_name, mrp, selling_price, is_default, is_active, is_archived, specifications
  ) VALUES (
    v_prod_id, 'PLT-V7-BLK-03', 'Black Ink (Pack of 3)', 225.00, 199.00, false, true, false,
    '[{"key": "Ink Color", "value": "Black"}]'::jsonb
  )
  ON CONFLICT (sku) DO UPDATE SET is_active = true, is_archived = false
  RETURNING id INTO v_var_id;

  IF v_loc_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.inventory_balances WHERE variant_id = v_var_id AND location_id = v_loc_id
  ) THEN
    INSERT INTO public.inventory_balances (variant_id, location_id, quantity_on_hand, reserved_quantity, low_stock_threshold)
    VALUES (v_var_id, v_loc_id, 80, 0, 10) RETURNING id INTO v_bal_id;
    INSERT INTO public.inventory_movements (
      inventory_balance_id, variant_id, location_id, movement_type,
      quantity_delta, balance_before, balance_after, reason, reference_type, reference_id
    ) VALUES (
      v_bal_id, v_var_id, v_loc_id, 'initial_stock', 80, 0, 80,
      'Initial stock for Pilot V7 Hi-Tecpoint Pen (Black Pack of 3)', 'product', v_prod_id
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_prod_id) THEN
    INSERT INTO public.product_images (
      product_id, variant_id, storage_bucket, storage_path, public_url, alt_text, mime_type, sort_order, is_primary
    ) VALUES (
      v_prod_id, NULL, 'trenzo-products',
      'pilot/pens-writing/pilot-v7-hi-tecpoint-pen/pilot-v7-pen.jpg',
      '/assets/products/pilot/pens-writing/pilot-v7-hi-tecpoint-pen/pilot-v7-pen.jpg',
      'Pilot V7 Hi-Tecpoint Rollerball Pen (Pack of 3)', 'image/jpeg', 0, true
    );
  ELSE
    UPDATE public.product_images
    SET storage_path = 'pilot/pens-writing/pilot-v7-hi-tecpoint-pen/pilot-v7-pen.jpg',
        public_url = '/assets/products/pilot/pens-writing/pilot-v7-hi-tecpoint-pen/pilot-v7-pen.jpg',
        mime_type = 'image/jpeg'
    WHERE product_id = v_prod_id AND is_primary = true;
  END IF;
END
$$;
