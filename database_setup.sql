-- ============================================================================
-- TRENZO — CONSOLIDATED SUPABASE POSTGRESQL DATABASE SETUP (PHASE 1)
-- ============================================================================
-- File:         database_setup.sql
-- Project:      Trenzo ("Everything You Need, All in One Place.")
-- Scope:        Phase 1 — Admin Panel & Database Foundation
-- Execution:    NOT YET EXECUTED. Intended for manual execution by the owner
--               in the Supabase Dashboard -> SQL Editor on a fresh project.
--
-- IMPORTANT WARNINGS:
-- 1. Do NOT run destructive resets (DROP SCHEMA / TRUNCATE) on live data.
-- 2. Sections 1–33 are designed to run top-to-bottom on a fresh Supabase DB.
--    Tables, indexes, functions, triggers, and seeds use IF NOT EXISTS /
--    CREATE OR REPLACE / ON CONFLICT DO NOTHING where practical.
--    RLS policies use DROP POLICY IF EXISTS + CREATE POLICY for clean reruns.
-- 3. Section 34 contains read-only verification queries (run after setup).
-- 4. Section 35 contains manual Supabase Dashboard steps and the secure
--    first-Super-Admin provisioning SQL template (never commit real creds).
-- ============================================================================

-- ============================================================================
-- SECTION 1: PREREQUISITES & SESSION SETTINGS
-- ============================================================================
SET statement_timeout = 0;
SET lock_timeout = 0;

-- ============================================================================
-- SECTION 2: EXTENSIONS
-- ============================================================================
-- pgcrypto provides gen_random_uuid() fallback if needed on older PG setups.
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ============================================================================
-- SECTION 3: CUSTOM ENUM TYPES
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'product_status_enum' AND n.nspname = 'public') THEN
    CREATE TYPE public.product_status_enum AS ENUM ('draft', 'active', 'inactive', 'archived');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'approval_status_enum' AND n.nspname = 'public') THEN
    CREATE TYPE public.approval_status_enum AS ENUM ('pending', 'approved', 'rejected');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'inventory_movement_type_enum' AND n.nspname = 'public') THEN
    CREATE TYPE public.inventory_movement_type_enum AS ENUM (
      'initial_stock',
      'restock',
      'manual_adjustment',
      'sale_reservation',
      'sale_release',
      'order_deduction',
      'return_restock',
      'damage_writeoff'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'discount_type_enum' AND n.nspname = 'public') THEN
    CREATE TYPE public.discount_type_enum AS ENUM ('percentage', 'fixed_amount');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'order_status_enum' AND n.nspname = 'public') THEN
    CREATE TYPE public.order_status_enum AS ENUM (
      'pending',
      'confirmed',
      'processing',
      'shipped',
      'delivered',
      'cancelled',
      'returned'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'payment_status_enum' AND n.nspname = 'public') THEN
    CREATE TYPE public.payment_status_enum AS ENUM (
      'pending',
      'authorized',
      'paid',
      'failed',
      'refunded',
      'partially_refunded'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'shipping_rule_type_enum' AND n.nspname = 'public') THEN
    CREATE TYPE public.shipping_rule_type_enum AS ENUM ('flat', 'order_value_slab', 'pincode_zone', 'custom_pending');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'notification_severity_enum' AND n.nspname = 'public') THEN
    CREATE TYPE public.notification_severity_enum AS ENUM ('info', 'success', 'warning', 'error');
  END IF;
END
$$;

-- ============================================================================
-- SECTION 4: SHARED TIMESTAMP & IMMUTABILITY HELPER FUNCTIONS
-- ============================================================================
-- Automatically updates updated_at before row modifications.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

-- Prevents UPDATE or DELETE on immutable historical/ledger/audit tables.
CREATE OR REPLACE FUNCTION public.prevent_row_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Records in % are immutable and cannot be %.', TG_TABLE_NAME, TG_OP;
END;
$$;

-- ============================================================================
-- SECTION 5: CORE PROFILES & ROLE/PERMISSION TABLES
-- ============================================================================
-- Application user profile linked 1:1 to Supabase auth.users.
-- Never stores passwords, OTPs, or authoritative role claims.
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  phone text,
  avatar_url text,
  preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'kn')),
  preferred_theme text NOT NULL DEFAULT 'dark' CHECK (preferred_theme IN ('dark', 'light')),
  is_active boolean NOT NULL DEFAULT true,
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT profiles_email_unique UNIQUE (email)
);

-- Role definitions (Phase 1 authorizes super_admin & admin; future staff roles reserved).
CREATE TABLE IF NOT EXISTS public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code IN ('super_admin', 'admin', 'seller', 'delivery_staff', 'support_staff', 'customer')),
  name text NOT NULL,
  description text,
  is_system boolean NOT NULL DEFAULT true,
  is_admin_tier boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- Granular permissions catalog.
CREATE TABLE IF NOT EXISTS public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  module text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- Role-to-permission junction table.
CREATE TABLE IF NOT EXISTS public.role_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT role_permissions_unique UNIQUE (role_id, permission_id)
);

-- ============================================================================
-- SECTION 6: ADMIN USERS & ROLE ASSIGNMENT FOUNDATIONS
-- ============================================================================
-- Enforces one primary role per user (DEC-005).
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT user_roles_one_per_user UNIQUE (user_id)
);

-- ============================================================================
-- SECTION 7: MARKETPLACE SELLERS (FOUNDATION — DISTINCT FROM SUPPLIERS & BRANDS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.sellers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  business_name text NOT NULL,
  slug text NOT NULL UNIQUE,
  contact_name text,
  email text,
  phone text,
  gstin text,
  approval_status public.approval_status_enum NOT NULL DEFAULT 'pending',
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- SECTION 8: BRANDS (MANUFACTURER / PRODUCT BRANDS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  logo_bucket text,
  logo_path text,
  logo_url text,
  is_active boolean NOT NULL DEFAULT true,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- SECTION 9: CATEGORIES & SUBCATEGORIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES public.categories(id) ON DELETE RESTRICT,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  image_bucket text,
  image_path text,
  image_url text,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT categories_no_self_parent CHECK (parent_id IS NULL OR parent_id <> id)
);

-- ============================================================================
-- SECTION 10: PRODUCT ATTRIBUTES & CATEGORY-AWARE OPTIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.attributes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text NOT NULL UNIQUE,
  input_type text NOT NULL DEFAULT 'select' CHECK (input_type IN ('select', 'color_swatch', 'text', 'number')),
  is_filterable boolean NOT NULL DEFAULT true,
  is_variant_axis boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.attribute_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attribute_id uuid NOT NULL REFERENCES public.attributes(id) ON DELETE CASCADE,
  label text NOT NULL,
  value text NOT NULL,
  swatch_hex text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT attribute_options_unique UNIQUE (attribute_id, value)
);

CREATE TABLE IF NOT EXISTS public.category_attributes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  attribute_id uuid NOT NULL REFERENCES public.attributes(id) ON DELETE CASCADE,
  is_required boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  CONSTRAINT category_attributes_unique UNIQUE (category_id, attribute_id)
);

-- ============================================================================
-- SECTION 11: TAX CONFIGURATION (REFERENCED BY PRODUCTS & ORDER SNAPSHOTS)
-- ============================================================================
-- Configurable GST/HSN categories — zero hardcoded legal rates.
CREATE TABLE IF NOT EXISTS public.tax_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  hsn_sac_code text,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.tax_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_category_id uuid NOT NULL REFERENCES public.tax_categories(id) ON DELETE CASCADE,
  label text NOT NULL,
  gst_percentage numeric(5,2) NOT NULL CHECK (gst_percentage >= 0 AND gst_percentage <= 100),
  cgst_percentage numeric(5,2) NOT NULL DEFAULT 0 CHECK (cgst_percentage >= 0 AND cgst_percentage <= 100),
  sgst_percentage numeric(5,2) NOT NULL DEFAULT 0 CHECK (sgst_percentage >= 0 AND sgst_percentage <= 100),
  igst_percentage numeric(5,2) NOT NULL DEFAULT 0 CHECK (igst_percentage >= 0 AND igst_percentage <= 100),
  effective_from date NOT NULL DEFAULT CURRENT_DATE,
  effective_to date,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT tax_rates_effective_dates CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

-- ============================================================================
-- SECTION 12: PRODUCTS (MASTER CATALOG RECORD)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  sku text UNIQUE,
  barcode text,
  summary text,
  description text,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  subcategory_id uuid REFERENCES public.categories(id) ON DELETE RESTRICT,
  brand_id uuid REFERENCES public.brands(id) ON DELETE RESTRICT,
  seller_id uuid REFERENCES public.sellers(id) ON DELETE RESTRICT,
  is_platform_owned boolean NOT NULL DEFAULT true,
  tax_category_id uuid REFERENCES public.tax_categories(id) ON DELETE SET NULL,
  currency char(3) NOT NULL DEFAULT 'INR',
  mrp numeric(12,2) NOT NULL CHECK (mrp >= 0),
  selling_price numeric(12,2) NOT NULL CHECK (selling_price >= 0 AND selling_price <= mrp),
  weight_grams integer CHECK (weight_grams IS NULL OR weight_grams >= 0),
  dimensions_cm jsonb,
  status public.product_status_enum NOT NULL DEFAULT 'draft',
  moderation_status public.approval_status_enum NOT NULL DEFAULT 'approved',
  is_featured boolean NOT NULL DEFAULT false,
  is_archived boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT products_seller_or_platform CHECK (is_platform_owned = true OR seller_id IS NOT NULL),
  CONSTRAINT products_distinct_subcategory CHECK (subcategory_id IS NULL OR subcategory_id <> category_id)
);

-- ============================================================================
-- SECTION 13: PRODUCT VARIANTS & ATTRIBUTE VALUES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku text NOT NULL UNIQUE,
  barcode text,
  variant_name text NOT NULL,
  mrp numeric(12,2) CHECK (mrp IS NULL OR mrp >= 0),
  selling_price numeric(12,2) CHECK (selling_price IS NULL OR selling_price >= 0),
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT product_variants_price_order CHECK (mrp IS NULL OR selling_price IS NULL OR selling_price <= mrp)
);

CREATE TABLE IF NOT EXISTS public.variant_attribute_values (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  attribute_id uuid NOT NULL REFERENCES public.attributes(id) ON DELETE RESTRICT,
  attribute_option_id uuid REFERENCES public.attribute_options(id) ON DELETE RESTRICT,
  custom_value text,
  CONSTRAINT variant_attr_unique UNIQUE (variant_id, attribute_id),
  CONSTRAINT variant_attr_has_value CHECK (attribute_option_id IS NOT NULL OR (custom_value IS NOT NULL AND length(trim(custom_value)) > 0))
);

-- ============================================================================
-- SECTION 14: PRODUCT IMAGES / MEDIA METADATA
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  storage_bucket text NOT NULL DEFAULT 'trenzo-products',
  storage_path text NOT NULL,
  public_url text NOT NULL,
  alt_text text,
  mime_type text,
  file_size_bytes integer CHECK (file_size_bytes IS NULL OR file_size_bytes > 0),
  sort_order integer NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- SECTION 15: SUPPLIERS / DEALERS (PROCUREMENT — DISTINCT FROM SELLERS/BRANDS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name text NOT NULL,
  contact_person text,
  email text,
  phone text,
  address_line1 text,
  address_line2 text,
  city text,
  state text,
  pincode text,
  gstin text,
  pan text,
  is_active boolean NOT NULL DEFAULT true,
  is_archived boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.product_suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  supplier_sku text,
  is_preferred boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT product_suppliers_unique UNIQUE (product_id, supplier_id)
);

-- ============================================================================
-- SECTION 16: INVENTORY LOCATIONS, BALANCES & IMMUTABLE MOVEMENT LEDGER
-- ============================================================================
-- Single default location seeded in Section 33; supports future multi-warehouse.
CREATE TABLE IF NOT EXISTS public.inventory_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  city text,
  state text,
  pincode text,
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- Tracks stock per product variant + location; negative stock blocked (DEC-004).
CREATE TABLE IF NOT EXISTS public.inventory_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.inventory_locations(id) ON DELETE RESTRICT,
  quantity_on_hand integer NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  reserved_quantity integer NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0 AND reserved_quantity <= quantity_on_hand),
  low_stock_threshold integer NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT inventory_balances_variant_location_unique UNIQUE (variant_id, location_id)
);

-- Immutable stock movement ledger. Updates/deletes blocked by trigger.
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inventory_balance_id uuid NOT NULL REFERENCES public.inventory_balances(id) ON DELETE RESTRICT,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  location_id uuid NOT NULL REFERENCES public.inventory_locations(id) ON DELETE RESTRICT,
  movement_type public.inventory_movement_type_enum NOT NULL,
  quantity_delta integer NOT NULL CHECK (quantity_delta <> 0),
  balance_before integer NOT NULL CHECK (balance_before >= 0),
  balance_after integer NOT NULL CHECK (balance_after >= 0),
  reason text NOT NULL CHECK (length(trim(reason)) > 0),
  reference_type text,
  reference_id uuid,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- SECTION 17: COUPONS & PROMOTIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  description text,
  discount_type public.discount_type_enum NOT NULL,
  discount_value numeric(12,2) NOT NULL CHECK (discount_value > 0),
  max_discount_amount numeric(12,2) CHECK (max_discount_amount IS NULL OR max_discount_amount >= 0),
  min_order_amount numeric(12,2) CHECK (min_order_amount IS NULL OR min_order_amount >= 0),
  usage_limit_total integer CHECK (usage_limit_total IS NULL OR usage_limit_total > 0),
  usage_limit_per_customer integer CHECK (usage_limit_per_customer IS NULL OR usage_limit_per_customer > 0),
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  valid_from timestamptz,
  valid_until timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT coupons_valid_dates CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until >= valid_from),
  CONSTRAINT coupons_pct_cap CHECK (discount_type <> 'percentage' OR discount_value <= 100)
);

CREATE TABLE IF NOT EXISTS public.promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  promotion_type text NOT NULL DEFAULT 'campaign' CHECK (promotion_type IN ('campaign', 'flash_sale', 'limited_time', 'bundle')),
  coupon_id uuid REFERENCES public.coupons(id) ON DELETE SET NULL,
  discount_type public.discount_type_enum,
  discount_value numeric(12,2) CHECK (discount_value IS NULL OR discount_value > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT promotions_valid_dates CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at)
);

-- ============================================================================
-- SECTION 18: CUSTOMERS (ADMIN DIRECTORY REFERENCES)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Home',
  recipient_name text NOT NULL,
  phone text NOT NULL,
  address_line1 text NOT NULL,
  address_line2 text,
  landmark text,
  city text NOT NULL,
  state text NOT NULL,
  pincode text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- SECTION 19: ORDERS, IMMUTABLE ITEM SNAPSHOTS & STATUS HISTORY
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  customer_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  status public.order_status_enum NOT NULL DEFAULT 'pending',
  payment_status public.payment_status_enum NOT NULL DEFAULT 'pending',
  currency char(3) NOT NULL DEFAULT 'INR',
  subtotal_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
  discount_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  shipping_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (shipping_amount >= 0),
  grand_total numeric(12,2) NOT NULL DEFAULT 0 CHECK (grand_total >= 0),
  coupon_code_snapshot text,
  shipping_address_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  billing_address_snapshot jsonb,
  admin_notes text,
  placed_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- Immutable order item snapshots: future product/price/tax edits never alter history.
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  seller_id uuid REFERENCES public.sellers(id) ON DELETE SET NULL,
  product_title_snapshot text NOT NULL,
  sku_snapshot text NOT NULL,
  variant_description_snapshot text,
  hsn_sac_snapshot text,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_mrp numeric(12,2) NOT NULL CHECK (unit_mrp >= 0),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  discount_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_rate_snapshot numeric(5,2) NOT NULL DEFAULT 0 CHECK (tax_rate_snapshot >= 0),
  cgst_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (cgst_amount >= 0),
  sgst_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (sgst_amount >= 0),
  igst_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (igst_amount >= 0),
  tax_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  line_total numeric(12,2) NOT NULL CHECK (line_total >= 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- Immutable status change history.
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  from_status public.order_status_enum,
  to_status public.order_status_enum NOT NULL,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- SECTION 20: SHIPPING & SERVICEABILITY CONFIGURATION (NEUTRAL)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.shipping_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  states text[] NOT NULL DEFAULT '{}'::text[],
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.shipping_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid REFERENCES public.shipping_zones(id) ON DELETE CASCADE,
  name text NOT NULL,
  rule_type public.shipping_rule_type_enum NOT NULL DEFAULT 'custom_pending',
  min_order_value numeric(12,2) CHECK (min_order_value IS NULL OR min_order_value >= 0),
  max_order_value numeric(12,2) CHECK (max_order_value IS NULL OR max_order_value >= 0),
  charge_amount numeric(12,2) CHECK (charge_amount IS NULL OR charge_amount >= 0),
  estimated_days_min integer CHECK (estimated_days_min IS NULL OR estimated_days_min >= 0),
  estimated_days_max integer CHECK (estimated_days_max IS NULL OR estimated_days_max >= 0),
  first_order_free_enabled boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT shipping_rules_order_range CHECK (max_order_value IS NULL OR min_order_value IS NULL OR max_order_value >= min_order_value)
);

CREATE TABLE IF NOT EXISTS public.serviceable_pincodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pincode text NOT NULL UNIQUE CHECK (pincode ~ '^[0-9]{6}$'),
  city text,
  state text,
  zone_id uuid REFERENCES public.shipping_zones(id) ON DELETE SET NULL,
  is_serviceable boolean NOT NULL DEFAULT true,
  is_cod_available boolean NOT NULL DEFAULT false,
  estimated_days integer CHECK (estimated_days IS NULL OR estimated_days >= 0),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- SECTION 21: BANNERS & HOMEPAGE CONTENT (ADMIN-MANAGED)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text,
  placement text NOT NULL DEFAULT 'homepage_hero' CHECK (placement IN ('homepage_hero', 'homepage_promo', 'category_top', 'announcement')),
  desktop_image_bucket text DEFAULT 'trenzo-banners',
  desktop_image_path text,
  desktop_image_url text,
  mobile_image_path text,
  mobile_image_url text,
  cta_label text,
  cta_url text,
  display_order integer NOT NULL DEFAULT 0,
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT banners_valid_dates CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at)
);

-- ============================================================================
-- SECTION 22: WEBSITE / PLATFORM SETTINGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.website_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  setting_key text NOT NULL UNIQUE DEFAULT 'global',
  site_name text NOT NULL DEFAULT 'Trenzo',
  tagline text NOT NULL DEFAULT 'Everything You Need, All in One Place.',
  default_theme text NOT NULL DEFAULT 'dark' CHECK (default_theme IN ('dark', 'light')),
  default_currency char(3) NOT NULL DEFAULT 'INR',
  enabled_languages text[] NOT NULL DEFAULT ARRAY['en', 'hi', 'kn']::text[],
  support_email text,
  support_phone text,
  platform_legal_name text,
  platform_gstin text,
  platform_address text,
  announcement_text text,
  announcement_active boolean NOT NULL DEFAULT false,
  social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  default_low_stock_threshold integer NOT NULL DEFAULT 5 CHECK (default_low_stock_threshold >= 0),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- SECTION 23: ADMIN NOTIFICATIONS & IMMUTABLE AUDIT LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_role_code text,
  title text NOT NULL,
  message text NOT NULL,
  severity public.notification_severity_enum NOT NULL DEFAULT 'info',
  entity_type text,
  entity_id uuid,
  action_url text,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email text,
  actor_role text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- SECTION 24: INDEXES & PARTIAL UNIQUE CONSTRAINTS
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_user_roles_role_id ON public.user_roles(role_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_role_id ON public.role_permissions(role_id);
CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON public.categories(parent_id);
CREATE INDEX IF NOT EXISTS idx_products_category_id ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_brand_id ON public.products(brand_id);
CREATE INDEX IF NOT EXISTS idx_products_seller_id ON public.products(seller_id);
CREATE INDEX IF NOT EXISTS idx_products_status ON public.products(status) WHERE is_archived = false;
CREATE INDEX IF NOT EXISTS idx_product_variants_product_id ON public.product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON public.product_images(product_id, sort_order);
-- At most one primary image per product.
CREATE UNIQUE INDEX IF NOT EXISTS idx_product_images_one_primary ON public.product_images(product_id) WHERE is_primary = true;
-- At most one default inventory location.
CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_locations_one_default ON public.inventory_locations(is_default) WHERE is_default = true;
CREATE INDEX IF NOT EXISTS idx_inventory_balances_variant ON public.inventory_balances(variant_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_variant_created ON public.inventory_movements(variant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON public.orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status_placed ON public.orders(status, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_status_history_order_id ON public.order_status_history(order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON public.notifications(recipient_user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_id, created_at DESC);

-- ============================================================================
-- SECTION 25: UPDATED-AT, AUTH-PROFILE & IMMUTABILITY TRIGGERS
-- ============================================================================
-- Attach updated_at triggers safely (drop if exists then create).
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles', 'roles', 'user_roles', 'sellers', 'brands', 'categories',
    'attributes', 'tax_categories', 'tax_rates', 'products', 'product_variants',
    'suppliers', 'inventory_locations', 'inventory_balances', 'coupons',
    'promotions', 'customer_addresses', 'orders', 'shipping_zones',
    'shipping_rules', 'serviceable_pincodes', 'banners', 'website_settings'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', tbl, tbl);
  END LOOP;
END
$$;

-- Enforce immutability on ledger, history, and audit log tables.
DROP TRIGGER IF EXISTS trg_inventory_movements_immutable ON public.inventory_movements;
CREATE TRIGGER trg_inventory_movements_immutable
  BEFORE UPDATE OR DELETE ON public.inventory_movements
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

DROP TRIGGER IF EXISTS trg_order_status_history_immutable ON public.order_status_history;
CREATE TRIGGER trg_order_status_history_immutable
  BEFORE UPDATE OR DELETE ON public.order_status_history
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

-- Prevent non-admin users from altering administrative profile fields (is_active, admin_notes).
CREATE OR REPLACE FUNCTION public.protect_profile_admin_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin_or_super() THEN
    IF NEW.is_active IS DISTINCT FROM OLD.is_active OR NEW.admin_notes IS DISTINCT FROM OLD.admin_notes THEN
      RAISE EXCEPTION 'Unauthorized: cannot modify administrative profile fields.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_protect_admin_fields ON public.profiles;
CREATE TRIGGER trg_profiles_protect_admin_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_admin_fields();

-- Ensure inventory quantity_on_hand/reserved_quantity changes only occur via trusted RPCs.
CREATE OR REPLACE FUNCTION public.enforce_inventory_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_setting('trenzo.allow_stock_mutation', true) IS DISTINCT FROM 'on' THEN
    IF TG_OP = 'INSERT' AND (NEW.quantity_on_hand <> 0 OR NEW.reserved_quantity <> 0) THEN
      RAISE EXCEPTION 'Direct stock initialization forbidden; use adjust_inventory_stock().';
    ELSIF TG_OP = 'UPDATE' AND (
      NEW.quantity_on_hand IS DISTINCT FROM OLD.quantity_on_hand
      OR NEW.reserved_quantity IS DISTINCT FROM OLD.reserved_quantity
    ) THEN
      RAISE EXCEPTION 'Direct stock mutation forbidden; use adjust_inventory_stock().';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_inventory_balances_ledger_guard ON public.inventory_balances;
CREATE TRIGGER trg_inventory_balances_ledger_guard
  BEFORE INSERT OR UPDATE ON public.inventory_balances
  FOR EACH ROW EXECUTE FUNCTION public.enforce_inventory_ledger_mutation();

-- Automatically create a non-privileged profile & 'customer' role when an auth.users record is created.
-- NEVER grants admin or super_admin from signup metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_customer_role_id uuid;
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')
  )
  ON CONFLICT (id) DO NOTHING;

  SELECT id INTO v_customer_role_id
  FROM public.roles
  WHERE code = 'customer'
  LIMIT 1;

  IF v_customer_role_id IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role_id)
    VALUES (NEW.id, v_customer_role_id)
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- SECTION 26: SECURITY HELPER FUNCTIONS & TRANSACTIONAL RPCS
-- ============================================================================
-- Non-recursive SECURITY DEFINER helpers for RLS policies.
CREATE OR REPLACE FUNCTION public.current_user_role_code()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT r.code
  FROM public.user_roles ur
  JOIN public.roles r ON r.id = ur.role_id
  JOIN public.profiles p ON p.id = ur.user_id
  WHERE ur.user_id = auth.uid()
    AND ur.is_active = true
    AND p.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(public.current_user_role_code() = 'super_admin', false);
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_super()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(public.current_user_role_code() IN ('super_admin', 'admin'), false);
$$;

CREATE OR REPLACE FUNCTION public.has_permission(p_permission_code text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN public.is_super_admin() THEN true
    ELSE EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      JOIN public.profiles p ON p.id = ur.user_id
      JOIN public.role_permissions rp ON rp.role_id = r.id
      JOIN public.permissions perm ON perm.id = rp.permission_id
      WHERE ur.user_id = auth.uid()
        AND ur.is_active = true
        AND p.is_active = true
        AND r.is_admin_tier = true
        AND perm.code = p_permission_code
    )
  END;
$$;

-- Write a safe audit log entry for the current authenticated admin.
CREATE OR REPLACE FUNCTION public.log_admin_activity(
  p_action text,
  p_entity_type text,
  p_entity_id text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_email text;
  v_actor_role text;
  v_log_id uuid;
BEGIN
  IF NOT public.is_admin_or_super() THEN
    RAISE EXCEPTION 'Unauthorized: admin access required to record activity.';
  END IF;

  SELECT email INTO v_actor_email FROM public.profiles WHERE id = auth.uid();
  v_actor_role := public.current_user_role_code();

  INSERT INTO public.audit_logs (actor_id, actor_email, actor_role, action, entity_type, entity_id, metadata)
  VALUES (auth.uid(), v_actor_email, v_actor_role, p_action, p_entity_type, p_entity_id, COALESCE(p_metadata, '{}'::jsonb))
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

-- Atomic, concurrency-safe inventory adjustment RPC (blocks negative stock per DEC-004).
CREATE OR REPLACE FUNCTION public.adjust_inventory_stock(
  p_variant_id uuid,
  p_quantity_delta integer,
  p_movement_type public.inventory_movement_type_enum,
  p_reason text,
  p_location_id uuid DEFAULT NULL,
  p_reference_type text DEFAULT 'admin_manual',
  p_reference_id uuid DEFAULT NULL
)
RETURNS public.inventory_balances
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_location_id uuid;
  v_balance public.inventory_balances;
  v_before integer;
  v_after integer;
BEGIN
  IF NOT public.has_permission('inventory.write') THEN
    RAISE EXCEPTION 'Unauthorized: missing inventory.write permission.';
  END IF;

  IF p_quantity_delta IS NULL OR p_quantity_delta = 0 THEN
    RAISE EXCEPTION 'Quantity delta must be non-zero.';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Stock adjustment requires a non-empty reason.';
  END IF;

  IF p_location_id IS NULL THEN
    SELECT id INTO v_location_id FROM public.inventory_locations WHERE is_default = true LIMIT 1;
  ELSE
    v_location_id := p_location_id;
  END IF;

  IF v_location_id IS NULL THEN
    RAISE EXCEPTION 'No inventory location found.';
  END IF;

  -- Authorize guarded balance mutation inside this transaction.
  PERFORM set_config('trenzo.allow_stock_mutation', 'on', true);

  -- Ensure balance row exists before locking.
  INSERT INTO public.inventory_balances (variant_id, location_id, quantity_on_hand, reserved_quantity)
  VALUES (p_variant_id, v_location_id, 0, 0)
  ON CONFLICT (variant_id, location_id) DO NOTHING;

  SELECT * INTO v_balance
  FROM public.inventory_balances
  WHERE variant_id = p_variant_id AND location_id = v_location_id
  FOR UPDATE;

  v_before := v_balance.quantity_on_hand;
  v_after := v_before + p_quantity_delta;

  IF v_after < 0 THEN
    RAISE EXCEPTION 'Insufficient stock: resulting balance (%) cannot be negative.', v_after;
  END IF;

  IF v_after < v_balance.reserved_quantity THEN
    RAISE EXCEPTION 'Stock (%) cannot drop below reserved quantity (%).', v_after, v_balance.reserved_quantity;
  END IF;

  UPDATE public.inventory_balances
  SET quantity_on_hand = v_after
  WHERE id = v_balance.id
  RETURNING * INTO v_balance;

  INSERT INTO public.inventory_movements (
    inventory_balance_id, variant_id, location_id, movement_type,
    quantity_delta, balance_before, balance_after, reason,
    reference_type, reference_id, actor_id
  ) VALUES (
    v_balance.id, p_variant_id, v_location_id, p_movement_type,
    p_quantity_delta, v_before, v_after, trim(p_reason),
    p_reference_type, p_reference_id, auth.uid()
  );

  PERFORM public.log_admin_activity(
    'inventory.adjusted',
    'product_variant',
    p_variant_id::text,
    jsonb_build_object('delta', p_quantity_delta, 'before', v_before, 'after', v_after, 'reason', trim(p_reason))
  );

  RETURN v_balance;
END;
$$;

-- Atomic order status update RPC preserving status history & audit trail.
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
BEGIN
  IF NOT public.has_permission('orders.write') THEN
    RAISE EXCEPTION 'Unauthorized: missing orders.write permission.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found.', p_order_id;
  END IF;

  v_old_status := v_order.status;
  IF v_old_status = p_new_status THEN
    RETURN v_order;
  END IF;

  UPDATE public.orders
  SET status = p_new_status
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, changed_by, note)
  VALUES (p_order_id, v_old_status, p_new_status, auth.uid(), p_note);

  PERFORM public.log_admin_activity(
    'order.status_updated',
    'order',
    p_order_id::text,
    jsonb_build_object('from', v_old_status, 'to', p_new_status, 'note', p_note)
  );

  RETURN v_order;
END;
$$;

-- Super Admin-only role assignment RPC (prevents self-lockout and privilege escalation).
CREATE OR REPLACE FUNCTION public.assign_user_role(
  p_target_user_id uuid,
  p_role_code text,
  p_is_active boolean DEFAULT true
)
RETURNS public.user_roles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role_id uuid;
  v_result public.user_roles;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Unauthorized: only Super Admin can assign or modify user roles.';
  END IF;

  IF p_target_user_id = auth.uid() AND (p_role_code <> 'super_admin' OR p_is_active = false) THEN
    RAISE EXCEPTION 'Safety block: Super Admin cannot demote or deactivate their own access.';
  END IF;

  SELECT id INTO v_role_id FROM public.roles WHERE code = p_role_code;
  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'Invalid role code: %', p_role_code;
  END IF;

  INSERT INTO public.user_roles (user_id, role_id, assigned_by, is_active)
  VALUES (p_target_user_id, v_role_id, auth.uid(), p_is_active)
  ON CONFLICT (user_id) DO UPDATE
  SET role_id = EXCLUDED.role_id,
      assigned_by = EXCLUDED.assigned_by,
      is_active = EXCLUDED.is_active
  RETURNING * INTO v_result;

  PERFORM public.log_admin_activity(
    'user_role.assigned',
    'profile',
    p_target_user_id::text,
    jsonb_build_object('role_code', p_role_code, 'is_active', p_is_active)
  );

  RETURN v_result;
END;
$$;

-- Restrict RPC execute grants strictly to authenticated users (functions enforce RBAC internally).
REVOKE ALL ON FUNCTION public.log_admin_activity(text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_admin_activity(text, text, text, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.adjust_inventory_stock(uuid, integer, public.inventory_movement_type_enum, text, uuid, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.adjust_inventory_stock(uuid, integer, public.inventory_movement_type_enum, text, uuid, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.update_order_status_safe(uuid, public.order_status_enum, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_order_status_safe(uuid, public.order_status_enum, text) TO authenticated;

REVOKE ALL ON FUNCTION public.assign_user_role(uuid, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_user_role(uuid, text, boolean) TO authenticated;

-- ============================================================================
-- SECTION 27: ENABLE ROW LEVEL SECURITY ON ALL EXPOSED TABLES
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attribute_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.category_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.variant_attribute_values ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.serviceable_pincodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- SECTION 28: GRANULAR RLS POLICIES (DENY BY DEFAULT)
-- ============================================================================
-- Profiles: users can view their own profile; Admins with customers.read can view profiles;
-- Super Admins can update admin_notes/is_active; users cannot escalate roles.
DROP POLICY IF EXISTS profiles_select_policy ON public.profiles;
CREATE POLICY profiles_select_policy ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_permission('customers.read') OR public.has_permission('admin_users.read'));

DROP POLICY IF EXISTS profiles_update_self_or_admin ON public.profiles;
CREATE POLICY profiles_update_self_or_admin ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.has_permission('customers.write') OR public.is_super_admin())
  WITH CHECK (id = auth.uid() OR public.has_permission('customers.write') OR public.is_super_admin());

-- Roles, Permissions, Role_Permissions, User_Roles: Admin read, Super Admin-only write.
DROP POLICY IF EXISTS roles_select_admin ON public.roles;
CREATE POLICY roles_select_admin ON public.roles
  FOR SELECT TO authenticated
  USING (public.is_admin_or_super());

DROP POLICY IF EXISTS permissions_select_admin ON public.permissions;
CREATE POLICY permissions_select_admin ON public.permissions
  FOR SELECT TO authenticated
  USING (public.is_admin_or_super());

DROP POLICY IF EXISTS role_permissions_select_admin ON public.role_permissions;
CREATE POLICY role_permissions_select_admin ON public.role_permissions
  FOR SELECT TO authenticated
  USING (public.is_admin_or_super());

DROP POLICY IF EXISTS role_permissions_write_super ON public.role_permissions;
CREATE POLICY role_permissions_write_super ON public.role_permissions
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Users may read their own role mapping; Admin/Super Admin may read all; only Super Admin mutates (via RPC or direct).
DROP POLICY IF EXISTS user_roles_select_policy ON public.user_roles;
CREATE POLICY user_roles_select_policy ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_permission('admin_users.read'));

DROP POLICY IF EXISTS user_roles_write_super ON public.user_roles;
CREATE POLICY user_roles_write_super ON public.user_roles
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Sellers
DROP POLICY IF EXISTS sellers_admin_select ON public.sellers;
CREATE POLICY sellers_admin_select ON public.sellers
  FOR SELECT TO authenticated USING (public.has_permission('sellers.read'));
DROP POLICY IF EXISTS sellers_admin_insert ON public.sellers;
CREATE POLICY sellers_admin_insert ON public.sellers
  FOR INSERT TO authenticated WITH CHECK (public.has_permission('sellers.write'));
DROP POLICY IF EXISTS sellers_admin_update ON public.sellers;
CREATE POLICY sellers_admin_update ON public.sellers
  FOR UPDATE TO authenticated USING (public.has_permission('sellers.write')) WITH CHECK (public.has_permission('sellers.write'));
DROP POLICY IF EXISTS sellers_admin_delete ON public.sellers;
CREATE POLICY sellers_admin_delete ON public.sellers
  FOR DELETE TO authenticated USING (public.is_super_admin());

-- Brands
DROP POLICY IF EXISTS brands_admin_select ON public.brands;
CREATE POLICY brands_admin_select ON public.brands
  FOR SELECT TO authenticated USING (public.has_permission('catalog.read'));
DROP POLICY IF EXISTS brands_admin_insert ON public.brands;
CREATE POLICY brands_admin_insert ON public.brands
  FOR INSERT TO authenticated WITH CHECK (public.has_permission('catalog.write'));
DROP POLICY IF EXISTS brands_admin_update ON public.brands;
CREATE POLICY brands_admin_update ON public.brands
  FOR UPDATE TO authenticated USING (public.has_permission('catalog.write')) WITH CHECK (public.has_permission('catalog.write'));
DROP POLICY IF EXISTS brands_admin_delete ON public.brands;
CREATE POLICY brands_admin_delete ON public.brands
  FOR DELETE TO authenticated USING (public.has_permission('catalog.delete'));

-- Categories
DROP POLICY IF EXISTS categories_admin_select ON public.categories;
CREATE POLICY categories_admin_select ON public.categories
  FOR SELECT TO authenticated USING (public.has_permission('catalog.read'));
DROP POLICY IF EXISTS categories_admin_insert ON public.categories;
CREATE POLICY categories_admin_insert ON public.categories
  FOR INSERT TO authenticated WITH CHECK (public.has_permission('catalog.write'));
DROP POLICY IF EXISTS categories_admin_update ON public.categories;
CREATE POLICY categories_admin_update ON public.categories
  FOR UPDATE TO authenticated USING (public.has_permission('catalog.write')) WITH CHECK (public.has_permission('catalog.write'));
DROP POLICY IF EXISTS categories_admin_delete ON public.categories;
CREATE POLICY categories_admin_delete ON public.categories
  FOR DELETE TO authenticated USING (public.has_permission('catalog.delete'));

-- Attributes, Attribute Options, Category Attributes
DROP POLICY IF EXISTS attributes_admin_select ON public.attributes;
CREATE POLICY attributes_admin_select ON public.attributes
  FOR SELECT TO authenticated USING (public.has_permission('catalog.read'));
DROP POLICY IF EXISTS attributes_admin_write ON public.attributes;
CREATE POLICY attributes_admin_write ON public.attributes
  FOR ALL TO authenticated USING (public.has_permission('catalog.write')) WITH CHECK (public.has_permission('catalog.write'));

DROP POLICY IF EXISTS attribute_options_admin_select ON public.attribute_options;
CREATE POLICY attribute_options_admin_select ON public.attribute_options
  FOR SELECT TO authenticated USING (public.has_permission('catalog.read'));
DROP POLICY IF EXISTS attribute_options_admin_write ON public.attribute_options;
CREATE POLICY attribute_options_admin_write ON public.attribute_options
  FOR ALL TO authenticated USING (public.has_permission('catalog.write')) WITH CHECK (public.has_permission('catalog.write'));

DROP POLICY IF EXISTS category_attributes_admin_select ON public.category_attributes;
CREATE POLICY category_attributes_admin_select ON public.category_attributes
  FOR SELECT TO authenticated USING (public.has_permission('catalog.read'));
DROP POLICY IF EXISTS category_attributes_admin_write ON public.category_attributes;
CREATE POLICY category_attributes_admin_write ON public.category_attributes
  FOR ALL TO authenticated USING (public.has_permission('catalog.write')) WITH CHECK (public.has_permission('catalog.write'));

-- Tax Categories & Tax Rates
DROP POLICY IF EXISTS tax_categories_admin_select ON public.tax_categories;
CREATE POLICY tax_categories_admin_select ON public.tax_categories
  FOR SELECT TO authenticated USING (public.has_permission('tax.read'));
DROP POLICY IF EXISTS tax_categories_admin_write ON public.tax_categories;
CREATE POLICY tax_categories_admin_write ON public.tax_categories
  FOR ALL TO authenticated USING (public.has_permission('tax.write')) WITH CHECK (public.has_permission('tax.write'));

DROP POLICY IF EXISTS tax_rates_admin_select ON public.tax_rates;
CREATE POLICY tax_rates_admin_select ON public.tax_rates
  FOR SELECT TO authenticated USING (public.has_permission('tax.read'));
DROP POLICY IF EXISTS tax_rates_admin_write ON public.tax_rates;
CREATE POLICY tax_rates_admin_write ON public.tax_rates
  FOR ALL TO authenticated USING (public.has_permission('tax.write')) WITH CHECK (public.has_permission('tax.write'));

-- Products, Variants, Variant Attribute Values, Product Images
DROP POLICY IF EXISTS products_admin_select ON public.products;
CREATE POLICY products_admin_select ON public.products
  FOR SELECT TO authenticated USING (public.has_permission('catalog.read'));
DROP POLICY IF EXISTS products_admin_insert ON public.products;
CREATE POLICY products_admin_insert ON public.products
  FOR INSERT TO authenticated WITH CHECK (public.has_permission('catalog.write'));
DROP POLICY IF EXISTS products_admin_update ON public.products;
CREATE POLICY products_admin_update ON public.products
  FOR UPDATE TO authenticated USING (public.has_permission('catalog.write')) WITH CHECK (public.has_permission('catalog.write'));
DROP POLICY IF EXISTS products_admin_delete ON public.products;
CREATE POLICY products_admin_delete ON public.products
  FOR DELETE TO authenticated USING (public.has_permission('catalog.delete'));

DROP POLICY IF EXISTS product_variants_admin_select ON public.product_variants;
CREATE POLICY product_variants_admin_select ON public.product_variants
  FOR SELECT TO authenticated USING (public.has_permission('catalog.read'));
DROP POLICY IF EXISTS product_variants_admin_write ON public.product_variants;
CREATE POLICY product_variants_admin_write ON public.product_variants
  FOR ALL TO authenticated USING (public.has_permission('catalog.write')) WITH CHECK (public.has_permission('catalog.write'));

DROP POLICY IF EXISTS variant_attr_values_admin_select ON public.variant_attribute_values;
CREATE POLICY variant_attr_values_admin_select ON public.variant_attribute_values
  FOR SELECT TO authenticated USING (public.has_permission('catalog.read'));
DROP POLICY IF EXISTS variant_attr_values_admin_write ON public.variant_attribute_values;
CREATE POLICY variant_attr_values_admin_write ON public.variant_attribute_values
  FOR ALL TO authenticated USING (public.has_permission('catalog.write')) WITH CHECK (public.has_permission('catalog.write'));

DROP POLICY IF EXISTS product_images_admin_select ON public.product_images;
CREATE POLICY product_images_admin_select ON public.product_images
  FOR SELECT TO authenticated USING (public.has_permission('catalog.read'));
DROP POLICY IF EXISTS product_images_admin_write ON public.product_images;
CREATE POLICY product_images_admin_write ON public.product_images
  FOR ALL TO authenticated USING (public.has_permission('catalog.write')) WITH CHECK (public.has_permission('catalog.write'));

-- Suppliers & Product Suppliers
DROP POLICY IF EXISTS suppliers_admin_select ON public.suppliers;
CREATE POLICY suppliers_admin_select ON public.suppliers
  FOR SELECT TO authenticated USING (public.has_permission('suppliers.read'));
DROP POLICY IF EXISTS suppliers_admin_write ON public.suppliers;
CREATE POLICY suppliers_admin_write ON public.suppliers
  FOR ALL TO authenticated USING (public.has_permission('suppliers.write')) WITH CHECK (public.has_permission('suppliers.write'));

DROP POLICY IF EXISTS product_suppliers_admin_select ON public.product_suppliers;
CREATE POLICY product_suppliers_admin_select ON public.product_suppliers
  FOR SELECT TO authenticated USING (public.has_permission('suppliers.read'));
DROP POLICY IF EXISTS product_suppliers_admin_write ON public.product_suppliers;
CREATE POLICY product_suppliers_admin_write ON public.product_suppliers
  FOR ALL TO authenticated USING (public.has_permission('suppliers.write')) WITH CHECK (public.has_permission('suppliers.write'));

-- Inventory Locations, Balances & Movements
DROP POLICY IF EXISTS inventory_locations_admin_select ON public.inventory_locations;
CREATE POLICY inventory_locations_admin_select ON public.inventory_locations
  FOR SELECT TO authenticated USING (public.has_permission('inventory.read'));
DROP POLICY IF EXISTS inventory_locations_admin_write ON public.inventory_locations;
CREATE POLICY inventory_locations_admin_write ON public.inventory_locations
  FOR ALL TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS inventory_balances_admin_select ON public.inventory_balances;
CREATE POLICY inventory_balances_admin_select ON public.inventory_balances
  FOR SELECT TO authenticated USING (public.has_permission('inventory.read'));
-- Direct threshold updates allowed for inventory.write; quantity adjustments go through adjust_inventory_stock() RPC.
DROP POLICY IF EXISTS inventory_balances_admin_write ON public.inventory_balances;
CREATE POLICY inventory_balances_admin_write ON public.inventory_balances
  FOR ALL TO authenticated USING (public.has_permission('inventory.write')) WITH CHECK (public.has_permission('inventory.write'));

DROP POLICY IF EXISTS inventory_movements_admin_select ON public.inventory_movements;
CREATE POLICY inventory_movements_admin_select ON public.inventory_movements
  FOR SELECT TO authenticated USING (public.has_permission('inventory.read'));

-- Coupons & Promotions
DROP POLICY IF EXISTS coupons_admin_select ON public.coupons;
CREATE POLICY coupons_admin_select ON public.coupons
  FOR SELECT TO authenticated USING (public.has_permission('marketing.read'));
DROP POLICY IF EXISTS coupons_admin_write ON public.coupons;
CREATE POLICY coupons_admin_write ON public.coupons
  FOR ALL TO authenticated USING (public.has_permission('marketing.write')) WITH CHECK (public.has_permission('marketing.write'));

DROP POLICY IF EXISTS promotions_admin_select ON public.promotions;
CREATE POLICY promotions_admin_select ON public.promotions
  FOR SELECT TO authenticated USING (public.has_permission('marketing.read'));
DROP POLICY IF EXISTS promotions_admin_write ON public.promotions;
CREATE POLICY promotions_admin_write ON public.promotions
  FOR ALL TO authenticated USING (public.has_permission('marketing.write')) WITH CHECK (public.has_permission('marketing.write'));

-- Customer Addresses
DROP POLICY IF EXISTS customer_addresses_select ON public.customer_addresses;
CREATE POLICY customer_addresses_select ON public.customer_addresses
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_permission('customers.read'));

-- Orders, Order Items, Order Status History
DROP POLICY IF EXISTS orders_admin_select ON public.orders;
CREATE POLICY orders_admin_select ON public.orders
  FOR SELECT TO authenticated USING (public.has_permission('orders.read'));
DROP POLICY IF EXISTS orders_admin_update ON public.orders;
CREATE POLICY orders_admin_update ON public.orders
  FOR UPDATE TO authenticated USING (public.has_permission('orders.write')) WITH CHECK (public.has_permission('orders.write'));

DROP POLICY IF EXISTS order_items_admin_select ON public.order_items;
CREATE POLICY order_items_admin_select ON public.order_items
  FOR SELECT TO authenticated USING (public.has_permission('orders.read'));

DROP POLICY IF EXISTS order_status_history_admin_select ON public.order_status_history;
CREATE POLICY order_status_history_admin_select ON public.order_status_history
  FOR SELECT TO authenticated USING (public.has_permission('orders.read'));

-- Shipping Settings
DROP POLICY IF EXISTS shipping_zones_admin_select ON public.shipping_zones;
CREATE POLICY shipping_zones_admin_select ON public.shipping_zones
  FOR SELECT TO authenticated USING (public.has_permission('shipping.read'));
DROP POLICY IF EXISTS shipping_zones_admin_write ON public.shipping_zones;
CREATE POLICY shipping_zones_admin_write ON public.shipping_zones
  FOR ALL TO authenticated USING (public.has_permission('shipping.write')) WITH CHECK (public.has_permission('shipping.write'));

DROP POLICY IF EXISTS shipping_rules_admin_select ON public.shipping_rules;
CREATE POLICY shipping_rules_admin_select ON public.shipping_rules
  FOR SELECT TO authenticated USING (public.has_permission('shipping.read'));
DROP POLICY IF EXISTS shipping_rules_admin_write ON public.shipping_rules;
CREATE POLICY shipping_rules_admin_write ON public.shipping_rules
  FOR ALL TO authenticated USING (public.has_permission('shipping.write')) WITH CHECK (public.has_permission('shipping.write'));

DROP POLICY IF EXISTS serviceable_pincodes_admin_select ON public.serviceable_pincodes;
CREATE POLICY serviceable_pincodes_admin_select ON public.serviceable_pincodes
  FOR SELECT TO authenticated USING (public.has_permission('shipping.read'));
DROP POLICY IF EXISTS serviceable_pincodes_admin_write ON public.serviceable_pincodes;
CREATE POLICY serviceable_pincodes_admin_write ON public.serviceable_pincodes
  FOR ALL TO authenticated USING (public.has_permission('shipping.write')) WITH CHECK (public.has_permission('shipping.write'));

-- Banners & Website Settings
DROP POLICY IF EXISTS banners_admin_select ON public.banners;
CREATE POLICY banners_admin_select ON public.banners
  FOR SELECT TO authenticated USING (public.has_permission('content.read'));
DROP POLICY IF EXISTS banners_admin_write ON public.banners;
CREATE POLICY banners_admin_write ON public.banners
  FOR ALL TO authenticated USING (public.has_permission('content.write')) WITH CHECK (public.has_permission('content.write'));

DROP POLICY IF EXISTS website_settings_admin_select ON public.website_settings;
CREATE POLICY website_settings_admin_select ON public.website_settings
  FOR SELECT TO authenticated USING (public.has_permission('settings.read'));
DROP POLICY IF EXISTS website_settings_admin_write ON public.website_settings;
CREATE POLICY website_settings_admin_write ON public.website_settings
  FOR ALL TO authenticated USING (public.has_permission('settings.write')) WITH CHECK (public.has_permission('settings.write'));

-- Notifications (scoped to admin user or admin role)
DROP POLICY IF EXISTS notifications_admin_select ON public.notifications;
CREATE POLICY notifications_admin_select ON public.notifications
  FOR SELECT TO authenticated
  USING (
    public.is_admin_or_super() AND (
      recipient_user_id = auth.uid()
      OR (recipient_user_id IS NULL AND (target_role_code IS NULL OR target_role_code = public.current_user_role_code()))
    )
  );
DROP POLICY IF EXISTS notifications_admin_update ON public.notifications;
CREATE POLICY notifications_admin_update ON public.notifications
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_super() AND (recipient_user_id = auth.uid() OR recipient_user_id IS NULL))
  WITH CHECK (public.is_admin_or_super() AND (recipient_user_id = auth.uid() OR recipient_user_id IS NULL));
DROP POLICY IF EXISTS notifications_admin_insert ON public.notifications;
CREATE POLICY notifications_admin_insert ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_super());

-- Audit Logs (read-only for authorized admins; inserts via log_admin_activity RPC or authorized admin)
DROP POLICY IF EXISTS audit_logs_admin_select ON public.audit_logs;
CREATE POLICY audit_logs_admin_select ON public.audit_logs
  FOR SELECT TO authenticated USING (public.has_permission('audit.read'));

-- ============================================================================
-- SECTION 29: SUPABASE STORAGE BUCKETS & POLICIES (DEC-003)
-- ============================================================================
-- Public-read catalog/brand/banner buckets with 5MB size cap & image MIME types.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('trenzo-products', 'trenzo-products', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('trenzo-brands', 'trenzo-brands', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']),
  ('trenzo-banners', 'trenzo-banners', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
ON CONFLICT (id) DO NOTHING;

-- Note: storage.objects already has RLS enabled by Supabase platform.
DROP POLICY IF EXISTS trenzo_storage_public_read ON storage.objects;
CREATE POLICY trenzo_storage_public_read ON storage.objects
  FOR SELECT TO public
  USING (bucket_id IN ('trenzo-products', 'trenzo-brands', 'trenzo-banners'));

DROP POLICY IF EXISTS trenzo_storage_admin_insert ON storage.objects;
CREATE POLICY trenzo_storage_admin_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('trenzo-products', 'trenzo-brands', 'trenzo-banners')
    AND (public.has_permission('catalog.write') OR public.has_permission('content.write'))
  );

DROP POLICY IF EXISTS trenzo_storage_admin_update ON storage.objects;
CREATE POLICY trenzo_storage_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id IN ('trenzo-products', 'trenzo-brands', 'trenzo-banners')
    AND (public.has_permission('catalog.write') OR public.has_permission('content.write'))
  )
  WITH CHECK (
    bucket_id IN ('trenzo-products', 'trenzo-brands', 'trenzo-banners')
    AND (public.has_permission('catalog.write') OR public.has_permission('content.write'))
  );

DROP POLICY IF EXISTS trenzo_storage_admin_delete ON storage.objects;
CREATE POLICY trenzo_storage_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('trenzo-products', 'trenzo-brands', 'trenzo-banners')
    AND (public.has_permission('catalog.write') OR public.has_permission('content.write'))
  );

-- ============================================================================
-- SECTION 30: ESSENTIAL SEED RECORDS (CONFIRMED ITEMS ONLY — NO FAKE DATA)
-- ============================================================================
-- 30.1 Roles
INSERT INTO public.roles (code, name, description, is_system, is_admin_tier)
VALUES
  ('super_admin', 'Super Admin', 'Full platform authority including admin account and permission management', true, true),
  ('admin', 'Admin', 'Day-to-day marketplace administration per assigned permissions', true, true),
  ('seller', 'Seller', 'Independent marketplace seller (portal deferred past Phase 1)', true, false),
  ('delivery_staff', 'Delivery Staff', 'Fulfilment personnel (portal deferred past Phase 1)', true, false),
  ('support_staff', 'Customer Support Staff', 'Customer support personnel (portal deferred past Phase 1)', true, false),
  ('customer', 'Customer', 'Registered shopper (storefront deferred past Phase 1)', true, false)
ON CONFLICT (code) DO NOTHING;

-- 30.2 Permissions
INSERT INTO public.permissions (code, module, description)
VALUES
  ('dashboard.read', 'overview', 'View admin dashboard statistics'),
  ('catalog.read', 'catalog', 'View products, variants, categories, brands, attributes'),
  ('catalog.write', 'catalog', 'Create and update products, variants, categories, brands, attributes'),
  ('catalog.delete', 'catalog', 'Delete unreferenced catalog records'),
  ('inventory.read', 'inventory', 'View inventory balances and movement history'),
  ('inventory.write', 'inventory', 'Adjust stock balances and thresholds'),
  ('suppliers.read', 'suppliers', 'View procurement suppliers and dealers'),
  ('suppliers.write', 'suppliers', 'Create and update suppliers and dealers'),
  ('sellers.read', 'sellers', 'View marketplace seller profiles'),
  ('sellers.write', 'sellers', 'Manage marketplace seller profiles'),
  ('orders.read', 'orders', 'View orders and status history'),
  ('orders.write', 'orders', 'Update order statuses and admin notes'),
  ('customers.read', 'customers', 'View customer directory'),
  ('customers.write', 'customers', 'Update permitted customer admin fields/status'),
  ('marketing.read', 'marketing', 'View coupons and promotions'),
  ('marketing.write', 'marketing', 'Create and update coupons and promotions'),
  ('content.read', 'content', 'View banners and homepage content'),
  ('content.write', 'content', 'Manage banners and homepage content'),
  ('tax.read', 'finance', 'View GST/HSN tax configuration'),
  ('tax.write', 'finance', 'Manage GST/HSN tax configuration'),
  ('shipping.read', 'finance', 'View shipping zones, rules, and pincodes'),
  ('shipping.write', 'finance', 'Manage shipping settings'),
  ('settings.read', 'website', 'View website settings'),
  ('settings.write', 'website', 'Modify website settings'),
  ('admin_users.read', 'administration', 'View admin user directory'),
  ('admin_users.write', 'administration', 'Create/modify admin users and permissions (Super Admin)'),
  ('audit.read', 'administration', 'View immutable admin audit logs')
ON CONFLICT (code) DO NOTHING;

-- Grant Super Admin all permissions, and Admin operational permissions (excluding admin_users.write).
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.code = 'super_admin'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.code = 'admin'
  AND p.code <> 'admin_users.write'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 30.3 Default single inventory location (DEC-004)
INSERT INTO public.inventory_locations (code, name, is_default, is_active)
VALUES ('DEFAULT', 'Primary Warehouse', true, true)
ON CONFLICT (code) DO NOTHING;

-- 30.4 Exact 7 confirmed root categories (NO invented subcategories)
INSERT INTO public.categories (parent_id, name, slug, display_order, is_active)
VALUES
  (NULL, 'Electronics', 'electronics', 1, true),
  (NULL, 'Wearables', 'wearables', 2, true),
  (NULL, 'Clothing and Fashion', 'clothing-and-fashion', 3, true),
  (NULL, 'Home Appliances', 'home-appliances', 4, true),
  (NULL, 'Sports and Fitness', 'sports-and-fitness', 5, true),
  (NULL, 'Gaming', 'gaming', 6, true),
  (NULL, 'Furniture', 'furniture', 7, true)
ON CONFLICT (slug) DO NOTHING;

-- 30.5 Neutral platform settings baseline
INSERT INTO public.website_settings (
  setting_key, site_name, tagline, default_theme, default_currency, enabled_languages
)
VALUES (
  'global',
  'Trenzo',
  'Everything You Need, All in One Place.',
  'dark',
  'INR',
  ARRAY['en', 'hi', 'kn']::text[]
)
ON CONFLICT (setting_key) DO NOTHING;

-- ============================================================================
-- SECTION 31: VERIFICATION QUERIES (RUN AFTER EXECUTION & REPORT OUTPUT)
-- ============================================================================
-- Highlight and run these read-only checks after running Sections 1–30:

-- 1) Verify all expected public tables exist and have RLS enabled:
-- SELECT tablename, rowsecurity
-- FROM pg_tables
-- WHERE schemaname = 'public'
-- ORDER BY tablename;

-- 2) Verify policies exist per table:
-- SELECT tablename, COUNT(*) AS policy_count
-- FROM pg_policies
-- WHERE schemaname = 'public'
-- GROUP BY tablename
-- ORDER BY tablename;

-- 3) Verify storage buckets:
-- SELECT id, name, public, file_size_limit FROM storage.buckets
-- WHERE id IN ('trenzo-products', 'trenzo-brands', 'trenzo-banners');

-- 4) Verify seeded roles, 7 root categories, default warehouse, and global settings:
-- SELECT code, name, is_admin_tier FROM public.roles ORDER BY code;
-- SELECT name, slug, display_order FROM public.categories WHERE parent_id IS NULL ORDER BY display_order;
-- SELECT code, name, is_default FROM public.inventory_locations;
-- SELECT setting_key, site_name, default_theme, default_currency, enabled_languages FROM public.website_settings;

-- ============================================================================
-- SECTION 32: MANUAL POST-EXECUTION STEPS & FIRST SUPER ADMIN PROVISIONING
-- ============================================================================
-- 1. In Supabase Dashboard -> Authentication -> Providers:
--    Enable Email provider (and optionally configure SMTP for email invites/OTP).
-- 2. In Supabase Dashboard -> Authentication -> Users:
--    Click "Add user" -> "Create new user" (or "Invite user") for your first Super Admin email.
--    Note: The on_auth_user_created trigger will automatically create their profile and
--    default 'customer' role.
-- 3. Promote ONLY that specific initial account to 'super_admin' by running this snippet
--    in Supabase SQL Editor (replace <SUPER_ADMIN_EMAIL> with the exact email you created):
--
--    INSERT INTO public.user_roles (user_id, role_id, is_active)
--    SELECT p.id, r.id, true
--    FROM public.profiles p
--    CROSS JOIN public.roles r
--    WHERE p.email = '<SUPER_ADMIN_EMAIL>'
--      AND r.code = 'super_admin'
--    ON CONFLICT (user_id) DO UPDATE
--      SET role_id = EXCLUDED.role_id,
--          is_active = true;
--
-- 4. Never commit real Supabase URLs, anon keys, or service_role keys to Git.
-- ============================================================================
