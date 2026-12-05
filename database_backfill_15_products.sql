-- ============================================================================
-- TRENZO: IDEMPOTENT BACKFILL FOR THE 15 EXISTING CATALOG PRODUCTS
-- Safe to run multiple times in Supabase Dashboard -> SQL Editor.
-- Does NOT modify prices, SKUs, inventory balances, or orders.
-- Prerequisites: database_setup.sql + database_phase3_migration.sql (adds specifications columns).
-- ============================================================================

-- Ensure specifications JSONB columns exist if not yet added
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS specifications jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS specifications jsonb NOT NULL DEFAULT '[]'::jsonb;

-- ============================================================================
-- 1. CREATE SUBCATEGORIES UNDER THE 7 ROOT CATEGORIES
-- ============================================================================
WITH root_map AS (
  SELECT id, name FROM public.categories WHERE parent_id IS NULL
),
sub_defs (root_name, name, slug, description, display_order) AS (
  VALUES
    ('Electronics', 'Headphones & Audio', 'headphones-audio', 'Wireless headphones, earbuds and personal audio gear', 1),
    ('Electronics', 'Smartphones', 'smartphones', '5G and 4G smartphones across leading brands', 2),
    ('Wearables', 'Smartwatches', 'smartwatches', 'AMOLED and fitness smartwatches', 1),
    ('Clothing and Fashion', 'T-Shirts', 't-shirts', 'Casual and everyday T-shirts', 1),
    ('Clothing and Fashion', 'Jeans', 'jeans', 'Denim jeans across slim and regular fits', 2),
    ('Home Appliances', 'Refrigerators', 'refrigerators', 'Single-door and multi-door home refrigerators', 1),
    ('Home Appliances', 'Washing Machines', 'washing-machines', 'Automatic and semi-automatic washing machines', 2),
    ('Sports and Fitness', 'Weights & Dumbbells', 'weights-dumbbells', 'Adjustable dumbbells and strength equipment', 1),
    ('Sports and Fitness', 'Yoga Mats', 'yoga-mats', 'Exercise and yoga mats', 2),
    ('Gaming', 'Gaming Mice', 'gaming-mice', 'Precision wired and wireless gaming mice', 1),
    ('Gaming', 'Gaming Keyboards', 'gaming-keyboards', 'Mechanical and RGB gaming keyboards', 2),
    ('Furniture', 'Study Tables', 'study-tables', 'Work-from-home and study desks', 1),
    ('Furniture', 'Storage Cabinets', 'storage-cabinets', 'Modular and household storage cabinets', 2)
)
INSERT INTO public.categories (parent_id, name, slug, description, display_order, is_active, is_archived)
SELECT r.id, sd.name, sd.slug, sd.description, sd.display_order, true, false
FROM sub_defs sd
JOIN root_map r ON r.name = sd.root_name
ON CONFLICT (slug) DO UPDATE SET
  parent_id = EXCLUDED.parent_id,
  name = EXCLUDED.name,
  is_active = true,
  is_archived = false;

-- ============================================================================
-- 2. ASSIGN SUBCATEGORIES + STRUCTURED PRODUCT SPECIFICATIONS (ALL 15 PRODUCTS)
-- ============================================================================
UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'headphones-audio' LIMIT 1),
  specifications = '[
    {"key": "Type", "value": "Over-Ear Wireless ANC Headphones"},
    {"key": "Connectivity", "value": "Bluetooth 5.2 (Multipoint) + 3.5mm Aux"},
    {"key": "Noise Cancellation", "value": "Multi-Microphone Active Noise Cancellation"},
    {"key": "Charging Port", "value": "USB Type-C Fast Charging"},
    {"key": "Weight", "value": "250 g"}
  ]'::jsonb
WHERE p.slug = 'sony-wh-1000xm5-wireless-headphones';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'smartphones' LIMIT 1),
  specifications = '[
    {"key": "Display", "value": "6.6-inch Super AMOLED, 120Hz Refresh Rate"},
    {"key": "Rear Camera", "value": "50 MP Main Camera"},
    {"key": "Battery", "value": "6000 mAh"},
    {"key": "Network", "value": "5G Dual-SIM"},
    {"key": "Weight", "value": "222 g"}
  ]'::jsonb
WHERE p.slug = 'samsung-galaxy-m35-5g';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'headphones-audio' LIMIT 1),
  specifications = '[
    {"key": "Form Factor", "value": "True Wireless In-Ear Earbuds (TWS)"},
    {"key": "Connectivity", "value": "Bluetooth Wireless"},
    {"key": "Microphone", "value": "Built-in Mic for Voice Calls"},
    {"key": "Controls", "value": "Touch Controls"},
    {"key": "Weight", "value": "45 g"}
  ]'::jsonb
WHERE p.slug = 'boat-airdopes-141';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'smartwatches' LIMIT 1),
  specifications = '[
    {"key": "Display", "value": "AMOLED Display"},
    {"key": "Calling Support", "value": "Bluetooth Calling"},
    {"key": "Health Sensors", "value": "Heart Rate & Activity Tracking"},
    {"key": "Sports Modes", "value": "Multiple Built-in Sports Modes"},
    {"key": "Weight", "value": "45 g"}
  ]'::jsonb
WHERE p.slug = 'noise-colorfit-pro-5';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'smartwatches' LIMIT 1),
  specifications = '[
    {"key": "Display", "value": "Large HD Lifestyle Display"},
    {"key": "Navigation", "value": "Built-in GPS Support"},
    {"key": "Health Tracking", "value": "Heart Rate & Activity Tracking"},
    {"key": "Compatibility", "value": "Android & iOS Smartphones"},
    {"key": "Weight", "value": "40 g"}
  ]'::jsonb
WHERE p.slug = 'amazfit-bip-5';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 't-shirts' LIMIT 1),
  specifications = '[
    {"key": "Fabric / Material", "value": "Soft Cotton"},
    {"key": "Fit Type", "value": "Regular Fit"},
    {"key": "Occasion", "value": "Casual / Everyday Wear"},
    {"key": "Wash Care", "value": "Machine Wash Cold"},
    {"key": "Weight", "value": "220 g"}
  ]'::jsonb
WHERE p.slug = 'roadster-classic-cotton-tshirt';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'jeans' LIMIT 1),
  specifications = '[
    {"key": "Material", "value": "Denim"},
    {"key": "Fit Type", "value": "Slim Fit"},
    {"key": "Pockets", "value": "Functional Front & Back Pockets"},
    {"key": "Occasion", "value": "Everyday Casual Wear"},
    {"key": "Weight", "value": "550 g"}
  ]'::jsonb
WHERE p.slug = 'highlander-slim-fit-jeans';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'refrigerators' LIMIT 1),
  specifications = '[
    {"key": "Capacity", "value": "190 Litres"},
    {"key": "Door Type", "value": "Single Door"},
    {"key": "Cooling Technology", "value": "Direct Cool"},
    {"key": "Storage", "value": "Multi-Shelf & Bottle Racks"},
    {"key": "Weight", "value": "32 kg"}
  ]'::jsonb
WHERE p.slug = 'lg-190l-single-door-refrigerator';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'washing-machines' LIMIT 1),
  specifications = '[
    {"key": "Capacity", "value": "7 kg"},
    {"key": "Operation Type", "value": "Fully Automatic"},
    {"key": "Wash Programs", "value": "Multiple Everyday Wash Programs"},
    {"key": "Ideal Usage", "value": "Household Laundry"},
    {"key": "Weight", "value": "30 kg"}
  ]'::jsonb
WHERE p.slug = 'whirlpool-7kg-automatic-washing-machine';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'weights-dumbbells' LIMIT 1),
  specifications = '[
    {"key": "Category Type", "value": "Adjustable Strength Dumbbells"},
    {"key": "Resistance", "value": "Adjustable Weight Plates"},
    {"key": "Suitable For", "value": "Home Strength Training"},
    {"key": "Design", "value": "Compact Storage-Friendly"},
    {"key": "Weight", "value": "10 kg"}
  ]'::jsonb
WHERE p.slug = 'decathlon-domyos-adjustable-dumbbells';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'yoga-mats' LIMIT 1),
  specifications = '[
    {"key": "Product Type", "value": "Lightweight Exercise & Yoga Mat"},
    {"key": "Thickness", "value": "6 mm"},
    {"key": "Suitable For", "value": "Yoga, Stretching, Meditation & Home Workouts"},
    {"key": "Weight", "value": "850 g"}
  ]'::jsonb
WHERE p.slug = 'boldfit-yoga-mat';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'gaming-mice' LIMIT 1),
  specifications = '[
    {"key": "Connectivity", "value": "Wired USB"},
    {"key": "Sensitivity", "value": "Adjustable DPI Gaming Sensor"},
    {"key": "Buttons", "value": "Programmable Gaming Buttons"},
    {"key": "Lighting", "value": "Customizable RGB Lighting"},
    {"key": "Weight", "value": "85 g"}
  ]'::jsonb
WHERE p.slug = 'logitech-g102-gaming-mouse';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'gaming-keyboards' LIMIT 1),
  specifications = '[
    {"key": "Keyboard Type", "value": "Mechanical Gaming Keyboard"},
    {"key": "Layout", "value": "Compact Tenkeyless Layout"},
    {"key": "Backlighting", "value": "Customizable LED Lighting"},
    {"key": "Construction", "value": "Durable Frame"},
    {"key": "Weight", "value": "950 g"}
  ]'::jsonb
WHERE p.slug = 'redragon-k552-mechanical-keyboard';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'study-tables' LIMIT 1),
  specifications = '[
    {"key": "Primary Material", "value": "Engineered Wood"},
    {"key": "Design", "value": "Spacious Working Surface"},
    {"key": "Ideal For", "value": "Students & Home Offices"},
    {"key": "Weight", "value": "18 kg"}
  ]'::jsonb
WHERE p.slug = 'wakefit-engineered-wood-study-table';

UPDATE public.products p
SET
  subcategory_id = (SELECT id FROM public.categories WHERE slug = 'storage-cabinets' LIMIT 1),
  specifications = '[
    {"key": "Material", "value": "Durable Plastic"},
    {"key": "Suitable For", "value": "Household Essentials & Everyday Accessories"},
    {"key": "Weight", "value": "8.5 kg"}
  ]'::jsonb
WHERE p.slug = 'nilkamal-plastic-storage-cabinet';

-- ============================================================================
-- 3. NORMALIZED ATTRIBUTES, OPTIONS & VARIANT-LEVEL SPECIFICATIONS
-- ============================================================================
INSERT INTO public.attributes (name, code, input_type, is_filterable, is_variant_axis, is_active)
VALUES
  ('Color', 'color', 'color_swatch', true, true, true),
  ('Storage', 'storage', 'select', true, true, true),
  ('Size', 'size', 'select', true, true, true),
  ('Switch Type', 'switch_type', 'select', true, true, true),
  ('Edition', 'edition', 'select', true, true, true)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  input_type = EXCLUDED.input_type,
  is_active = true;

-- Color Options (covering all color variants in the 15 products)
WITH color_attr AS (SELECT id FROM public.attributes WHERE code = 'color' LIMIT 1),
opts (label, value, swatch_hex, sort_order) AS (
  VALUES
    ('Black', 'black', '#171717', 1),
    ('Midnight Black', 'midnight-black', '#111827', 2),
    ('Jet Black', 'jet-black', '#0F172A', 3),
    ('Soft Black', 'soft-black', '#262626', 4),
    ('White', 'white', '#F8FAFC', 5),
    ('Cream White', 'cream-white', '#FEFCE8', 6),
    ('White Finish', 'white-finish', '#F1F5F9', 7),
    ('Silver Grey', 'silver-grey', '#94A3B8', 8),
    ('Grey', 'grey', '#64748B', 9),
    ('Navy Blue', 'navy-blue', '#1E3A8A', 10),
    ('Light Blue', 'light-blue', '#60A5FA', 11),
    ('Blue', 'blue', '#2563EB', 12),
    ('Blue Euphoria', 'blue-euphoria', '#1D4ED8', 13),
    ('Scarlet Euphoria', 'scarlet-euphoria', '#B91C1C', 14),
    ('Purple', 'purple', '#7C3AED', 15),
    ('Walnut Finish', 'walnut-finish', '#78350F', 16),
    ('Brown', 'brown', '#7C2D12', 17)
)
INSERT INTO public.attribute_options (attribute_id, label, value, swatch_hex, sort_order, is_active)
SELECT ca.id, o.label, o.value, o.swatch_hex, o.sort_order, true
FROM opts o CROSS JOIN color_attr ca
ON CONFLICT (attribute_id, value) DO UPDATE SET
  label = EXCLUDED.label,
  swatch_hex = EXCLUDED.swatch_hex,
  is_active = true;

-- Storage Options
WITH attr AS (SELECT id FROM public.attributes WHERE code = 'storage' LIMIT 1)
INSERT INTO public.attribute_options (attribute_id, label, value, sort_order, is_active)
SELECT a.id, v.label, v.value, v.sort_order, true
FROM attr a
CROSS JOIN (VALUES ('128 GB', '128gb', 1), ('256 GB', '256gb', 2)) AS v(label, value, sort_order)
ON CONFLICT (attribute_id, value) DO UPDATE SET label = EXCLUDED.label, is_active = true;

-- Size Options
WITH attr AS (SELECT id FROM public.attributes WHERE code = 'size' LIMIT 1)
INSERT INTO public.attribute_options (attribute_id, label, value, sort_order, is_active)
SELECT a.id, v.label, v.value, v.sort_order, true
FROM attr a
CROSS JOIN (VALUES ('Medium', 'medium', 1), ('Large', 'large', 2), ('32', '32', 3), ('34', '34', 4)) AS v(label, value, sort_order)
ON CONFLICT (attribute_id, value) DO UPDATE SET label = EXCLUDED.label, is_active = true;

-- Switch Type Options
WITH attr AS (SELECT id FROM public.attributes WHERE code = 'switch_type' LIMIT 1)
INSERT INTO public.attribute_options (attribute_id, label, value, sort_order, is_active)
SELECT a.id, v.label, v.value, v.sort_order, true
FROM attr a
CROSS JOIN (VALUES ('Red Switch', 'red-switch', 1), ('Blue Switch', 'blue-switch', 2)) AS v(label, value, sort_order)
ON CONFLICT (attribute_id, value) DO UPDATE SET label = EXCLUDED.label, is_active = true;

-- Edition Options
WITH attr AS (SELECT id FROM public.attributes WHERE code = 'edition' LIMIT 1)
INSERT INTO public.attribute_options (attribute_id, label, value, sort_order, is_active)
SELECT a.id, v.label, v.value, v.sort_order, true
FROM attr a
CROSS JOIN (VALUES ('Standard', 'standard', 1), ('Premium', 'premium', 2)) AS v(label, value, sort_order)
ON CONFLICT (attribute_id, value) DO UPDATE SET label = EXCLUDED.label, is_active = true;

-- Map Attributes to Categories (category_attributes)
INSERT INTO public.category_attributes (category_id, attribute_id, is_required, sort_order)
SELECT c.id, a.id, false, 1
FROM public.categories c
JOIN public.attributes a ON a.code = 'color'
WHERE c.parent_id IS NULL
ON CONFLICT (category_id, attribute_id) DO NOTHING;

INSERT INTO public.category_attributes (category_id, attribute_id, is_required, sort_order)
SELECT c.id, a.id, false, 2
FROM public.categories c
JOIN public.attributes a ON a.code = 'storage'
WHERE c.name IN ('Electronics', 'Smartphones')
ON CONFLICT (category_id, attribute_id) DO NOTHING;

INSERT INTO public.category_attributes (category_id, attribute_id, is_required, sort_order)
SELECT c.id, a.id, false, 2
FROM public.categories c
JOIN public.attributes a ON a.code = 'size'
WHERE c.name IN ('Clothing and Fashion', 'T-Shirts', 'Jeans')
ON CONFLICT (category_id, attribute_id) DO NOTHING;

INSERT INTO public.category_attributes (category_id, attribute_id, is_required, sort_order)
SELECT c.id, a.id, false, 2
FROM public.categories c
JOIN public.attributes a ON a.code = 'switch_type'
WHERE c.name IN ('Gaming', 'Gaming Keyboards')
ON CONFLICT (category_id, attribute_id) DO NOTHING;

-- ============================================================================
-- 4. LINK variant_attribute_values + VARIANT SPECIFICATIONS FOR ALL VARIANTS
-- ============================================================================
DO $$
DECLARE
  v_map record;
  v_var_id uuid;
  v_attr_id uuid;
  v_opt_id uuid;
BEGIN
  FOR v_map IN
    SELECT * FROM (VALUES
      -- SKU, attribute_code, option_value
      ('TRZ-ELEC-XM5-001-V1', 'color', 'midnight-black'),
      ('TRZ-ELE-001-V1', 'color', 'navy-blue'),
      ('TRZ-ELE-001-V1', 'storage', '128gb'),
      ('TRZ-ELE-001-V2', 'color', 'light-blue'),
      ('TRZ-ELE-001-V2', 'storage', '256gb'),
      ('TRZ-ELE-002-V1', 'color', 'black'),
      ('TRZ-ELE-002-V2', 'color', 'white'),
      ('TRZ-WEA-001-V1', 'color', 'jet-black'),
      ('TRZ-WEA-001-V2', 'color', 'silver-grey'),
      ('TRZ-WEA-002-V1', 'color', 'soft-black'),
      ('TRZ-WEA-002-V2', 'color', 'cream-white'),
      ('TRZ-CLT-001-V1', 'color', 'black'),
      ('TRZ-CLT-001-V1', 'size', 'medium'),
      ('TRZ-CLT-001-V2', 'color', 'navy-blue'),
      ('TRZ-CLT-001-V2', 'size', 'large'),
      ('TRZ-CLT-002-V1', 'color', 'blue'),
      ('TRZ-CLT-002-V1', 'size', '32'),
      ('TRZ-CLT-002-V2', 'color', 'black'),
      ('TRZ-CLT-002-V2', 'size', '34'),
      ('TRZ-HOM-001-V1', 'color', 'scarlet-euphoria'),
      ('TRZ-HOM-001-V2', 'color', 'blue-euphoria'),
      ('TRZ-HOM-002-V1', 'color', 'grey'),
      ('TRZ-HOM-002-V2', 'color', 'white'),
      ('TRZ-SPT-001-V1', 'edition', 'standard'),
      ('TRZ-SPT-001-V2', 'edition', 'premium'),
      ('TRZ-SPT-002-V1', 'color', 'purple'),
      ('TRZ-SPT-002-V2', 'color', 'blue'),
      ('TRZ-GAM-001-V1', 'color', 'black'),
      ('TRZ-GAM-001-V2', 'color', 'white'),
      ('TRZ-GAM-002-V1', 'switch_type', 'red-switch'),
      ('TRZ-GAM-002-V1', 'color', 'black'),
      ('TRZ-GAM-002-V2', 'switch_type', 'blue-switch'),
      ('TRZ-GAM-002-V2', 'color', 'black'),
      ('TRZ-FUR-001-V1', 'color', 'walnut-finish'),
      ('TRZ-FUR-001-V2', 'color', 'white-finish'),
      ('TRZ-FUR-002-V1', 'color', 'brown'),
      ('TRZ-FUR-002-V2', 'color', 'white')
    ) AS t(sku, attr_code, opt_val)
  LOOP
    SELECT id INTO v_var_id FROM public.product_variants WHERE sku = v_map.sku LIMIT 1;
    SELECT id INTO v_attr_id FROM public.attributes WHERE code = v_map.attr_code LIMIT 1;
    SELECT id INTO v_opt_id FROM public.attribute_options WHERE attribute_id = v_attr_id AND value = v_map.opt_val LIMIT 1;

    IF v_var_id IS NOT NULL AND v_attr_id IS NOT NULL AND v_opt_id IS NOT NULL THEN
      INSERT INTO public.variant_attribute_values (variant_id, attribute_id, attribute_option_id)
      VALUES (v_var_id, v_attr_id, v_opt_id)
      ON CONFLICT (variant_id, attribute_id) DO UPDATE SET
        attribute_option_id = EXCLUDED.attribute_option_id;
    END IF;
  END LOOP;
END $$;

-- Per-variant non-duplicate details where variants differ functionally
UPDATE public.product_variants
SET specifications = '[{"key": "Variant Configuration", "value": "Standard 128 GB Tier"}]'::jsonb
WHERE sku = 'TRZ-ELE-001-V1';

UPDATE public.product_variants
SET specifications = '[{"key": "Variant Configuration", "value": "Expanded 256 GB Tier"}]'::jsonb
WHERE sku = 'TRZ-ELE-001-V2';

UPDATE public.product_variants
SET specifications = '[{"key": "Finish Tier", "value": "Standard Training Set"}]'::jsonb
WHERE sku = 'TRZ-SPT-001-V1';

UPDATE public.product_variants
SET specifications = '[{"key": "Finish Tier", "value": "Premium Training Set"}]'::jsonb
WHERE sku = 'TRZ-SPT-001-V2';

UPDATE public.product_variants
SET specifications = '[{"key": "Actuation Feel", "value": "Linear Quiet Mechanical Feedback"}]'::jsonb
WHERE sku = 'TRZ-GAM-002-V1';

UPDATE public.product_variants
SET specifications = '[{"key": "Actuation Feel", "value": "Tactile Clicky Mechanical Feedback"}]'::jsonb
WHERE sku = 'TRZ-GAM-002-V2';

-- Link single-variant product image (Sony WH-1000XM5) to its Midnight Black variant
UPDATE public.product_images pi
SET variant_id = pv.id
FROM public.products p
JOIN public.product_variants pv ON pv.product_id = p.id
WHERE p.slug = 'sony-wh-1000xm5-wireless-headphones'
  AND pi.product_id = p.id
  AND pi.variant_id IS NULL;

-- ============================================================================
-- 5. VERIFICATION OUTPUT
-- ============================================================================
SELECT
  p.title,
  c.name AS category,
  sc.name AS subcategory,
  jsonb_array_length(p.specifications) AS spec_count,
  COUNT(DISTINCT pv.id) AS variant_count,
  COUNT(DISTINCT vav.id) AS linked_variant_attrs
FROM public.products p
JOIN public.categories c ON c.id = p.category_id
LEFT JOIN public.categories sc ON sc.id = p.subcategory_id
LEFT JOIN public.product_variants pv ON pv.product_id = p.id AND pv.is_archived = false
LEFT JOIN public.variant_attribute_values vav ON vav.variant_id = pv.id
GROUP BY p.id, p.title, c.name, sc.name
ORDER BY p.created_at;
