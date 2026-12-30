-- ============================================================================
-- TRENDZO — PHASE 8: MUMBAI ORIGIN BUSINESS STATE & SHIPPING CONFIGURATION
-- Target: Supabase PostgreSQL (idempotent & additive; run AFTER Phases 1-7)
-- Notes:
--   - Sets confirmed Maharashtra (code 27) origin state and non-secret store defaults.
--   - Leaves Legal Name, GSTIN, PAN, Full Street Address, and Support Email/Phone
--     untouched until owner enters real legal details in /admin/settings.
--   - Seeds Mumbai, Maharashtra, Metro Hubs, and Rest-of-India shipping zones,
--     order-value shipping rules, and starter serviceable pincodes with COD.
-- ============================================================================

-- 1. Update Website Settings with confirmed Mumbai / Maharashtra origin & store defaults
UPDATE public.website_settings
SET
  site_name = 'TRENDZO',
  tagline = 'Everything You Need, All in One Place.',
  default_currency = 'INR',
  platform_state = 'Maharashtra',
  platform_state_code = '27',
  gst_pricing_mode = 'inclusive',
  shipping_tax_enabled = false,
  shipping_gst_rate = 18,
  shipping_sac_code = '996812',
  invoice_prefix = 'TRZ',
  invoice_fy_aware = true,
  invoice_generation_event = 'payment_confirmed',
  razorpay_enabled = true,
  cod_enabled = true,
  auto_confirm_paid_orders = true,
  smtp_sender_name = 'TRENDZO',
  returns_enabled = true,
  return_window_days = 7,
  refund_processing_days = 5
WHERE setting_key = 'global';

-- 2. Seed Shipping Zones (idempotent via unique zone name)
INSERT INTO public.shipping_zones (name, description, states, is_active)
VALUES
  (
    'Mumbai & MMR',
    'Mumbai, Navi Mumbai, and Thane local fulfillment zone (1-2 day delivery)',
    ARRAY['Maharashtra']::text[],
    true
  ),
  (
    'Maharashtra (Rest of State)',
    'Pune, Nagpur, Nashik, and regional Maharashtra (2-4 day delivery)',
    ARRAY['Maharashtra']::text[],
    true
  ),
  (
    'Metro Hubs',
    'Major Indian metro cities outside Maharashtra (3-5 day delivery)',
    ARRAY['Delhi', 'Karnataka', 'Telangana', 'Tamil Nadu', 'West Bengal', 'Gujarat', 'Rajasthan']::text[],
    true
  ),
  (
    'Rest of India',
    'Pan-India fallback zone (4-7 day delivery)',
    ARRAY[]::text[],
    true
  )
ON CONFLICT (name) DO UPDATE
SET
  description = EXCLUDED.description,
  states = EXCLUDED.states,
  is_active = true;

-- 3. Seed Order-Value Shipping Rules (idempotent via rule name check)
DO $$
DECLARE
  v_mumbai_zone uuid;
  v_mh_zone uuid;
  v_metro_zone uuid;
BEGIN
  SELECT id INTO v_mumbai_zone FROM public.shipping_zones WHERE name = 'Mumbai & MMR' LIMIT 1;
  SELECT id INTO v_mh_zone FROM public.shipping_zones WHERE name = 'Maharashtra (Rest of State)' LIMIT 1;
  SELECT id INTO v_metro_zone FROM public.shipping_zones WHERE name = 'Metro Hubs' LIMIT 1;

  -- Mumbai & MMR rules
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

  -- Rest of Maharashtra rules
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

  -- Metro Hubs rules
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

  -- All-zones fallback rules (zone_id IS NULL)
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

-- 4. Seed Starter Serviceable Pincodes (Mumbai + MMR, Maharashtra, & Major Metros)
WITH pin_seed(pincode, city, state, zone_name, is_serviceable, is_cod_available, estimated_days) AS (
  VALUES
    ('400001', 'Mumbai', 'Maharashtra', 'Mumbai & MMR', true, true, 2),
    ('400013', 'Mumbai', 'Maharashtra', 'Mumbai & MMR', true, true, 2),
    ('400050', 'Mumbai', 'Maharashtra', 'Mumbai & MMR', true, true, 2),
    ('400053', 'Mumbai', 'Maharashtra', 'Mumbai & MMR', true, true, 2),
    ('400058', 'Mumbai', 'Maharashtra', 'Mumbai & MMR', true, true, 2),
    ('400064', 'Mumbai', 'Maharashtra', 'Mumbai & MMR', true, true, 2),
    ('400070', 'Mumbai', 'Maharashtra', 'Mumbai & MMR', true, true, 2),
    ('400076', 'Mumbai', 'Maharashtra', 'Mumbai & MMR', true, true, 2),
    ('400092', 'Mumbai', 'Maharashtra', 'Mumbai & MMR', true, true, 2),
    ('400601', 'Thane', 'Maharashtra', 'Mumbai & MMR', true, true, 2),
    ('400602', 'Thane', 'Maharashtra', 'Mumbai & MMR', true, true, 2),
    ('400703', 'Navi Mumbai', 'Maharashtra', 'Mumbai & MMR', true, true, 2),
    ('400705', 'Navi Mumbai', 'Maharashtra', 'Mumbai & MMR', true, true, 2),
    ('411001', 'Pune', 'Maharashtra', 'Maharashtra (Rest of State)', true, true, 3),
    ('411038', 'Pune', 'Maharashtra', 'Maharashtra (Rest of State)', true, true, 3),
    ('422001', 'Nashik', 'Maharashtra', 'Maharashtra (Rest of State)', true, true, 3),
    ('431001', 'Chhatrapati Sambhajinagar', 'Maharashtra', 'Maharashtra (Rest of State)', true, true, 4),
    ('440001', 'Nagpur', 'Maharashtra', 'Maharashtra (Rest of State)', true, true, 4),
    ('110001', 'New Delhi', 'Delhi', 'Metro Hubs', true, true, 4),
    ('110016', 'New Delhi', 'Delhi', 'Metro Hubs', true, true, 4),
    ('560001', 'Bengaluru', 'Karnataka', 'Metro Hubs', true, true, 4),
    ('560038', 'Bengaluru', 'Karnataka', 'Metro Hubs', true, true, 4),
    ('500001', 'Hyderabad', 'Telangana', 'Metro Hubs', true, true, 4),
    ('600001', 'Chennai', 'Tamil Nadu', 'Metro Hubs', true, true, 4),
    ('700001', 'Kolkata', 'West Bengal', 'Metro Hubs', true, true, 5),
    ('380001', 'Ahmedabad', 'Gujarat', 'Metro Hubs', true, true, 3),
    ('302001', 'Jaipur', 'Rajasthan', 'Metro Hubs', true, true, 4)
)
INSERT INTO public.serviceable_pincodes (
  pincode, city, state, zone_id, is_serviceable, is_cod_available, estimated_days
)
SELECT
  ps.pincode,
  ps.city,
  ps.state,
  sz.id,
  ps.is_serviceable,
  ps.is_cod_available,
  ps.estimated_days
FROM pin_seed ps
LEFT JOIN public.shipping_zones sz ON sz.name = ps.zone_name
ON CONFLICT (pincode) DO UPDATE
SET
  city = EXCLUDED.city,
  state = EXCLUDED.state,
  zone_id = EXCLUDED.zone_id,
  is_serviceable = EXCLUDED.is_serviceable,
  is_cod_available = EXCLUDED.is_cod_available,
  estimated_days = EXCLUDED.estimated_days;
