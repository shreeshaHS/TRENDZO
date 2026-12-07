-- ============================================================================
-- TRENZO — PHASE 5: RAZORPAY PAYMENTS, GST ENGINE, INVOICES & PRODUCTION CONFIG
-- Target: Supabase PostgreSQL (additive & idempotent after Phases 1–4 SQL)
-- IMPORTANT: Does NOT drop or reset existing tables, enums, or historical orders.
-- ============================================================================

-- 1. Additive columns on public.orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'cod',
  ADD COLUMN IF NOT EXISTS razorpay_order_id text,
  ADD COLUMN IF NOT EXISTS razorpay_payment_id text,
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS tax_mode text NOT NULL DEFAULT 'exclusive',
  ADD COLUMN IF NOT EXISTS taxable_amount numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cgst_total numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst_total numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS igst_total numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shipping_tax_amount numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS business_state_snapshot text,
  ADD COLUMN IF NOT EXISTS place_of_supply_state text,
  ADD COLUMN IF NOT EXISTS stock_state text NOT NULL DEFAULT 'deducted',
  ADD COLUMN IF NOT EXISTS cod_collected_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cod_collected_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_payment_method_check') THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_payment_method_check
      CHECK (payment_method IN ('razorpay', 'cod'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_tax_mode_check') THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_tax_mode_check
      CHECK (tax_mode IN ('exclusive', 'inclusive'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_stock_state_check') THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_stock_state_check
      CHECK (stock_state IN ('reserved', 'deducted', 'released'));
  END IF;
END
$$;

-- 2. Additive snapshot columns on public.order_items
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS taxable_value numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_mode_snapshot text NOT NULL DEFAULT 'exclusive';

-- 3. Additive non-secret Business, GST, Invoice, Gateway & Email Settings on public.website_settings
ALTER TABLE public.website_settings
  ADD COLUMN IF NOT EXISTS platform_state text,
  ADD COLUMN IF NOT EXISTS platform_state_code text,
  ADD COLUMN IF NOT EXISTS platform_pan text,
  ADD COLUMN IF NOT EXISTS gst_pricing_mode text NOT NULL DEFAULT 'inclusive',
  ADD COLUMN IF NOT EXISTS shipping_tax_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS shipping_gst_rate numeric(5,2) NOT NULL DEFAULT 18,
  ADD COLUMN IF NOT EXISTS shipping_sac_code text NOT NULL DEFAULT '996812',
  ADD COLUMN IF NOT EXISTS invoice_prefix text NOT NULL DEFAULT 'TRZ',
  ADD COLUMN IF NOT EXISTS invoice_next_seq integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS invoice_fy_aware boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS invoice_generation_event text NOT NULL DEFAULT 'payment_confirmed',
  ADD COLUMN IF NOT EXISTS invoice_terms text DEFAULT 'Subject to jurisdiction of registered business location. Computer-generated tax invoice.',
  ADD COLUMN IF NOT EXISTS razorpay_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS razorpay_mode text NOT NULL DEFAULT 'test',
  ADD COLUMN IF NOT EXISTS razorpay_key_id_public text,
  ADD COLUMN IF NOT EXISTS razorpay_secret_configured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS razorpay_webhook_configured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cod_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_confirm_paid_orders boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS supported_payment_methods text[] NOT NULL DEFAULT ARRAY['upi','qr_code','card','netbanking','wallet']::text[],
  ADD COLUMN IF NOT EXISTS smtp_provider text DEFAULT 'custom',
  ADD COLUMN IF NOT EXISTS smtp_host text,
  ADD COLUMN IF NOT EXISTS smtp_port integer DEFAULT 587,
  ADD COLUMN IF NOT EXISTS smtp_sender_name text DEFAULT 'TRENZO',
  ADD COLUMN IF NOT EXISTS smtp_sender_email text,
  ADD COLUMN IF NOT EXISTS smtp_secret_configured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notify_order_confirmation boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_payment_confirmation boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_payment_failed boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_refund_status boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_invoice_ready boolean NOT NULL DEFAULT true;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'website_settings_gst_mode_check') THEN
    ALTER TABLE public.website_settings ADD CONSTRAINT website_settings_gst_mode_check
      CHECK (gst_pricing_mode IN ('exclusive', 'inclusive'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'website_settings_inv_event_check') THEN
    ALTER TABLE public.website_settings ADD CONSTRAINT website_settings_inv_event_check
      CHECK (invoice_generation_event IN ('payment_confirmed', 'order_dispatched', 'order_delivered'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'website_settings_rzp_mode_check') THEN
    ALTER TABLE public.website_settings ADD CONSTRAINT website_settings_rzp_mode_check
      CHECK (razorpay_mode IN ('test', 'live'));
  END IF;
END
$$;

-- 4. New Tables: payments, payment_attempts, refunds, webhook_events, invoices
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  customer_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  provider text NOT NULL DEFAULT 'razorpay' CHECK (provider IN ('razorpay', 'cod')),
  razorpay_order_id text,
  razorpay_qr_id text,
  razorpay_payment_id text,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  refunded_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
  currency char(3) NOT NULL DEFAULT 'INR',
  payment_method text,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'authorized', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded')
  ),
  signature_verified boolean NOT NULL DEFAULT false,
  captured_at timestamptz,
  provider_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS razorpay_qr_id text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_rzp_order_unique
  ON public.payments(razorpay_order_id) WHERE razorpay_order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_rzp_qr_unique
  ON public.payments(razorpay_qr_id) WHERE razorpay_qr_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_rzp_payment_unique
  ON public.payments(razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON public.payments(order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_customer_status ON public.payments(customer_id, status);

CREATE TABLE IF NOT EXISTS public.payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  payment_id uuid REFERENCES public.payments(id) ON DELETE CASCADE,
  attempt_number integer NOT NULL CHECK (attempt_number >= 1),
  razorpay_order_id text,
  razorpay_qr_id text,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  status text NOT NULL DEFAULT 'created' CHECK (
    status IN ('created', 'pending', 'authorized', 'paid', 'failed', 'cancelled')
  ),
  failure_code text,
  failure_reason text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  completed_at timestamptz,
  CONSTRAINT payment_attempts_order_attempt_unique UNIQUE (order_id, attempt_number)
);

ALTER TABLE public.payment_attempts ADD COLUMN IF NOT EXISTS razorpay_qr_id text;
CREATE INDEX IF NOT EXISTS idx_payment_attempts_rzp_order ON public.payment_attempts(razorpay_order_id);
CREATE INDEX IF NOT EXISTS idx_payment_attempts_rzp_qr ON public.payment_attempts(razorpay_qr_id);

CREATE TABLE IF NOT EXISTS public.refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  razorpay_refund_id text UNIQUE,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'failed')),
  reason text,
  initiated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  provider_reference jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  processed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_refunds_order_id ON public.refunds(order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_refunds_payment_id ON public.refunds(payment_id);

CREATE TABLE IF NOT EXISTS public.webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'razorpay',
  provider_event_id text NOT NULL,
  event_type text NOT NULL,
  razorpay_order_id text,
  razorpay_payment_id text,
  processing_status text NOT NULL DEFAULT 'received' CHECK (
    processing_status IN ('received', 'processed', 'ignored', 'failed')
  ),
  retry_count integer NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  error_message text,
  received_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  processed_at timestamptz,
  CONSTRAINT webhook_events_provider_event_unique UNIQUE (provider, provider_event_id)
);

CREATE INDEX IF NOT EXISTS idx_webhook_events_type_status ON public.webhook_events(event_type, processing_status, received_at DESC);

CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE RESTRICT,
  invoice_number text NOT NULL UNIQUE,
  financial_year text NOT NULL,
  invoice_date date NOT NULL DEFAULT CURRENT_DATE,
  invoice_status text NOT NULL DEFAULT 'issued' CHECK (invoice_status IN ('issued', 'cancelled', 'credit_note')),
  trigger_event text NOT NULL DEFAULT 'payment_confirmed',
  business_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  customer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  items_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  tax_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  subtotal_amount numeric(12,2) NOT NULL DEFAULT 0,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0,
  taxable_amount numeric(12,2) NOT NULL DEFAULT 0,
  cgst_total numeric(12,2) NOT NULL DEFAULT 0,
  sgst_total numeric(12,2) NOT NULL DEFAULT 0,
  igst_total numeric(12,2) NOT NULL DEFAULT 0,
  shipping_amount numeric(12,2) NOT NULL DEFAULT 0,
  shipping_tax_amount numeric(12,2) NOT NULL DEFAULT 0,
  tax_total numeric(12,2) NOT NULL DEFAULT 0,
  grand_total numeric(12,2) NOT NULL DEFAULT 0,
  currency char(3) NOT NULL DEFAULT 'INR',
  storage_ref text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- Updated-at triggers on mutable financial tables
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['payments', 'refunds']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', tbl, tbl);
  END LOOP;
END
$$;

-- Protect immutable financial snapshots on issued invoices
CREATE OR REPLACE FUNCTION public.protect_invoice_snapshots()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Invoices cannot be deleted once issued; cancel or issue a credit note instead.';
  END IF;
  IF OLD.invoice_number IS DISTINCT FROM NEW.invoice_number
     OR OLD.order_id IS DISTINCT FROM NEW.order_id
     OR OLD.grand_total IS DISTINCT FROM NEW.grand_total
     OR OLD.items_snapshot IS DISTINCT FROM NEW.items_snapshot
     OR OLD.business_snapshot IS DISTINCT FROM NEW.business_snapshot
     OR OLD.tax_snapshot IS DISTINCT FROM NEW.tax_snapshot THEN
    RAISE EXCEPTION 'Historical invoice snapshots are immutable.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_invoices_immutable ON public.invoices;
CREATE TRIGGER trg_invoices_immutable
  BEFORE UPDATE OR DELETE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.protect_invoice_snapshots();

-- 5. Seed New Permissions
INSERT INTO public.permissions (code, module, description)
VALUES
  ('payments.read', 'finance', 'View Razorpay transactions, payment attempts, and webhook logs'),
  ('payments.refund', 'finance', 'Initiate and manage Razorpay refunds'),
  ('invoices.read', 'finance', 'View and download customer tax invoices'),
  ('invoices.write', 'finance', 'Generate or cancel tax invoices')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN ('payments.read', 'payments.refund', 'invoices.read', 'invoices.write')
WHERE r.code IN ('super_admin', 'admin')
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN ('invoices.read')
WHERE r.code IN ('operations_manager', 'order_staff')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 6. Indian Financial Year Helper (Apr 1 - Mar 31)
CREATE OR REPLACE FUNCTION public.get_indian_financial_year(p_date date DEFAULT CURRENT_DATE)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_year integer := EXTRACT(YEAR FROM p_date)::integer;
  v_month integer := EXTRACT(MONTH FROM p_date)::integer;
  v_start integer;
  v_end integer;
BEGIN
  IF v_month >= 4 THEN
    v_start := v_year;
    v_end := (v_year + 1) % 100;
  ELSE
    v_start := v_year - 1;
    v_end := v_year % 100;
  END IF;
  RETURN format('%s-%s', v_start, lpad(v_end::text, 2, '0'));
END;
$$;

-- 7. Shared Checkout Pricing, Tax & Eligibility Preview RPC
--    Ensures Checkout UI matches place_customer_order() down to the paise.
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
  v_business_state := lower(trim(COALESCE(v_settings.platform_state, '')));
  v_customer_state := lower(trim(COALESCE(v_address.state, '')));
  v_is_intra := (v_business_state <> '' AND v_customer_state <> '' AND v_business_state = v_customer_state);

  SELECT id INTO v_default_loc_id FROM public.inventory_locations WHERE is_default = true LIMIT 1;

  -- Pass 1: Collect live active prices, HSN & GST rates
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
        SELECT * INTO v_balance FROM public.inventory_balances
        WHERE variant_id = v_item.variant_id AND location_id = v_default_loc_id;
        IF NOT FOUND OR (v_balance.quantity_on_hand - v_balance.reserved_quantity) < v_item.quantity THEN
          RAISE EXCEPTION 'Insufficient stock for "% (%)"', v_item.product_title, v_item.variant_name;
        END IF;
      END IF;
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

  -- Pincode & Shipping evaluation
  SELECT * INTO v_pincode_rec FROM public.serviceable_pincodes WHERE pincode = v_address.pincode LIMIT 1;
  IF FOUND AND NOT v_pincode_rec.is_serviceable THEN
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
    'business_state', NULLIF(COALESCE(v_settings.platform_state, ''), ''),
    'place_of_supply_state', v_address.state,
    'is_intra_state', v_is_intra,
    'coupon_code', v_coupon_applied,
    'subtotal_amount', v_subtotal,
    'discount_amount', v_discount_total,
    'taxable_amount', v_taxable_total,
    'cgst_total', v_cgst_total,
    'sgst_total', v_sgst_total,
    'igst_total', v_igst_total,
    'shipping_amount', v_shipping_base,
    'shipping_tax_amount', v_shipping_tax,
    'tax_amount', v_tax_total,
    'grand_total', v_grand_total,
    'cod_allowed', v_cod_allowed,
    'razorpay_enabled', COALESCE(v_settings.razorpay_enabled, true),
    'estimated_days_min', v_days_min,
    'estimated_days_max', v_days_max,
    'items', v_items
  );
END;
$$;

-- 8. Sequential Invoice Generation RPC (Concurrency-safe, Immutable Snapshots)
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
  SELECT * INTO v_existing FROM public.invoices WHERE order_id = p_order_id LIMIT 1;
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found for invoice generation.';
  END IF;

  -- Authorization guard when called directly by an authenticated user
  IF auth.uid() IS NOT NULL AND current_setting('role', true) IS DISTINCT FROM 'service_role' THEN
    IF NOT (
      public.has_permission('invoices.write')
      OR public.has_permission('orders.write')
      OR public.has_permission('delivery.write')
      OR public.is_admin_or_super()
    ) THEN
      RAISE EXCEPTION 'Unauthorized: missing permission to issue invoice.';
    END IF;
  END IF;

  SELECT * INTO v_settings FROM public.website_settings WHERE setting_key = 'global' FOR UPDATE;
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

-- 9. Updated Atomic Customer Order Placement (Supports Razorpay reservation & COD deduction)
DROP FUNCTION IF EXISTS public.place_customer_order(uuid, text, text);
DROP FUNCTION IF EXISTS public.place_customer_order(uuid, text, text, text);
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

  v_pricing := public.calculate_order_pricing_preview(p_address_id, p_coupon_code, v_method);

  IF v_method = 'cod' AND NOT COALESCE((v_pricing ->> 'cod_allowed')::boolean, false) THEN
    RAISE EXCEPTION 'Cash on Delivery is unavailable for this delivery pincode or currently disabled.';
  END IF;

  SELECT * INTO v_address FROM public.customer_addresses WHERE id = p_address_id AND user_id = v_user_id;
  SELECT * INTO v_cart FROM public.carts WHERE user_id = v_user_id;
  SELECT id INTO v_default_loc_id FROM public.inventory_locations WHERE is_default = true LIMIT 1;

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

    IF v_variant_id IS NOT NULL AND v_default_loc_id IS NOT NULL THEN
      SELECT * INTO v_balance
      FROM public.inventory_balances
      WHERE variant_id = v_variant_id AND location_id = v_default_loc_id
      FOR UPDATE;

      IF FOUND THEN
        IF (v_balance.quantity_on_hand - v_balance.reserved_quantity) < v_qty THEN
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
      END IF;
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

  IF v_pricing ->> 'coupon_code' IS NOT NULL THEN
    SELECT * INTO v_coupon FROM public.coupons WHERE code = v_pricing ->> 'coupon_code' FOR UPDATE;
    IF FOUND THEN
      INSERT INTO public.coupon_redemptions (coupon_id, user_id, order_id, discount_amount)
      VALUES (v_coupon.id, v_user_id, v_order.id, (v_pricing ->> 'discount_amount')::numeric);

      UPDATE public.coupons SET used_count = used_count + 1 WHERE id = v_coupon.id;
    END IF;
  END IF;

  DELETE FROM public.cart_items WHERE cart_id = v_cart.id;
  RETURN v_order;
END;
$$;

-- 10. Trusted Service-Role Transaction RPCs (Called only by Edge Functions)
DROP FUNCTION IF EXISTS public.confirm_razorpay_payment_tx(uuid, text, text, text, numeric, boolean, jsonb, text);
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

  -- Idempotency check
  IF v_order.payment_status = 'paid' AND v_order.razorpay_payment_id = p_razorpay_payment_id THEN
    RETURN v_order;
  END IF;

  SELECT * INTO v_settings FROM public.website_settings WHERE setting_key = 'global' LIMIT 1;
  SELECT id INTO v_default_loc_id FROM public.inventory_locations WHERE is_default = true LIMIT 1;

  -- Upsert payment record atomically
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

  -- Convert reserved stock into deducted stock atomically once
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

DROP FUNCTION IF EXISTS public.mark_razorpay_payment_failed_tx(uuid, text, text, text, text, text);
CREATE OR REPLACE FUNCTION public.mark_razorpay_payment_failed_tx(
  p_order_id uuid,
  p_razorpay_order_id text DEFAULT NULL,
  p_razorpay_payment_id text DEFAULT NULL,
  p_failure_code text DEFAULT NULL,
  p_failure_reason text DEFAULT NULL,
  p_target_status text DEFAULT 'failed',
  p_razorpay_qr_id text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders;
  v_safe_status text := CASE WHEN p_target_status IN ('failed', 'cancelled') THEN p_target_status ELSE 'failed' END;
  v_clean_rzp_order_id text := NULLIF(trim(COALESCE(p_razorpay_order_id, '')), '');
  v_clean_qr_id text := NULLIF(trim(COALESCE(p_razorpay_qr_id, '')), '');
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.payment_status = 'paid' THEN
    RETURN;
  END IF;

  UPDATE public.payments
  SET status = v_safe_status,
      razorpay_payment_id = COALESCE(p_razorpay_payment_id, razorpay_payment_id),
      provider_metadata = provider_metadata || jsonb_build_object('failure_code', p_failure_code, 'failure_reason', p_failure_reason)
  WHERE order_id = p_order_id
    AND (
      (v_clean_rzp_order_id IS NOT NULL AND razorpay_order_id = v_clean_rzp_order_id)
      OR (v_clean_qr_id IS NOT NULL AND razorpay_qr_id = v_clean_qr_id)
    )
    AND status NOT IN ('paid', 'refunded', 'partially_refunded');

  UPDATE public.payment_attempts
  SET status = v_safe_status,
      failure_code = p_failure_code,
      failure_reason = p_failure_reason,
      completed_at = COALESCE(completed_at, timezone('utc', now()))
  WHERE order_id = p_order_id
    AND (
      (v_clean_rzp_order_id IS NOT NULL AND razorpay_order_id = v_clean_rzp_order_id)
      OR (v_clean_qr_id IS NOT NULL AND razorpay_qr_id = v_clean_qr_id)
    )
    AND status <> 'paid';

  IF v_safe_status = 'failed' THEN
    UPDATE public.orders
    SET payment_status = 'failed'
    WHERE id = p_order_id AND payment_status = 'pending';
  END IF;
END;
$$;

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
  v_total_processed numeric(12,2);
  v_next_pay_status text;
  v_order_pay_status public.payment_status_enum;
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
      payment_id, order_id, razorpay_refund_id, amount, status, reason, initiated_by, provider_reference, processed_at
    ) VALUES (
      v_payment.id, v_payment.order_id, p_razorpay_refund_id, p_amount, p_refund_status, p_reason, p_actor_id,
      COALESCE(p_provider_ref, '{}'::jsonb),
      CASE WHEN p_refund_status = 'processed' THEN timezone('utc', now()) ELSE NULL END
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

  RETURN v_refund;
END;
$$;

-- 11. Extend update_order_status_safe & update_shipment_status_safe for Stock Release + Auto Invoice
DROP FUNCTION IF EXISTS public.update_order_status_safe(uuid, public.order_status_enum, text);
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
  v_default_loc_id uuid;
  v_item record;
  v_balance public.inventory_balances;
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

  IF p_new_status = 'cancelled' AND v_order.stock_state IN ('reserved', 'deducted') THEN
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
                format('Order %s cancelled; stock restored', v_order.order_number),
                'order', v_order.id, auth.uid()
              );
            END IF;
          END IF;
        END IF;
      END LOOP;
    END IF;
  END IF;

  UPDATE public.orders
  SET status = p_new_status,
      stock_state = CASE WHEN p_new_status = 'cancelled' THEN 'released' ELSE stock_state END
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, changed_by, note)
  VALUES (p_order_id, v_old_status, p_new_status, auth.uid(), p_note);

  SELECT * INTO v_settings FROM public.website_settings WHERE setting_key = 'global' LIMIT 1;
  IF (p_new_status = 'shipped' AND v_settings.invoice_generation_event = 'order_dispatched')
     OR (p_new_status = 'delivered' AND v_settings.invoice_generation_event IN ('order_dispatched', 'order_delivered')) THEN
    PERFORM public.generate_invoice_for_order(v_order.id, v_settings.invoice_generation_event);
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

-- Extend update_shipment_status_safe to track COD staff collection + payment record + invoice trigger
DROP FUNCTION IF EXISTS public.update_shipment_status_safe(uuid, public.shipment_status_enum, text, text, boolean);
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

  IF p_new_status = 'failed_attempt' AND v_failure_clean IS NULL AND v_note_clean IS NULL THEN
    RAISE EXCEPTION 'Provide a failure reason or delivery remark for a failed delivery attempt.';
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
      cod_collected = COALESCE(p_cod_collected, cod_collected),
      cod_collected_at = CASE
        WHEN COALESCE(p_cod_collected, false) = true AND cod_collected_at IS NULL THEN timezone('utc', now())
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

  SELECT * INTO v_order FROM public.orders WHERE id = v_ship.order_id FOR UPDATE;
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

    IF v_target_order_status IS NOT NULL AND v_target_order_status IS DISTINCT FROM v_order.status THEN
      v_prev_order_status := v_order.status;
      UPDATE public.orders
      SET status = v_target_order_status,
          payment_status = CASE
            WHEN p_new_status = 'delivered'
             AND COALESCE(p_cod_collected, false) = true
             AND payment_status IN ('pending', 'authorized')
              THEN 'paid'::public.payment_status_enum
            ELSE payment_status
          END,
          cod_collected_by = CASE
            WHEN p_new_status = 'delivered' AND COALESCE(p_cod_collected, false) = true THEN auth.uid()
            ELSE cod_collected_by
          END,
          cod_collected_at = CASE
            WHEN p_new_status = 'delivered' AND COALESCE(p_cod_collected, false) = true THEN COALESCE(cod_collected_at, timezone('utc', now()))
            ELSE cod_collected_at
          END,
          paid_at = CASE
            WHEN p_new_status = 'delivered' AND COALESCE(p_cod_collected, false) = true THEN COALESCE(paid_at, timezone('utc', now()))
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
      AND COALESCE(p_cod_collected, false) = true
      AND v_order.payment_status IN ('pending', 'authorized') THEN
      UPDATE public.orders
      SET payment_status = 'paid'::public.payment_status_enum,
          cod_collected_by = auth.uid(),
          cod_collected_at = COALESCE(cod_collected_at, timezone('utc', now())),
          paid_at = COALESCE(paid_at, timezone('utc', now()))
      WHERE id = v_order.id;
    END IF;

    IF p_new_status = 'delivered' AND COALESCE(p_cod_collected, false) = true THEN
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
       OR (p_new_status = 'delivered' AND COALESCE(p_cod_collected, false) = true AND v_settings.invoice_generation_event = 'payment_confirmed') THEN
      PERFORM public.generate_invoice_for_order(v_order.id, CASE WHEN p_new_status = 'delivered' THEN 'order_delivered' ELSE 'order_dispatched' END);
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

-- 12. RLS Policies on Financial & Invoice Tables
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS payments_select ON public.payments;
CREATE POLICY payments_select ON public.payments
  FOR SELECT TO authenticated
  USING (
    customer_id = auth.uid()
    OR public.has_permission('payments.read')
    OR public.is_admin_or_super()
  );

DROP POLICY IF EXISTS payment_attempts_select ON public.payment_attempts;
CREATE POLICY payment_attempts_select ON public.payment_attempts
  FOR SELECT TO authenticated
  USING (
    public.has_permission('payments.read')
    OR public.is_admin_or_super()
    OR EXISTS (
      SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.customer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS refunds_select ON public.refunds;
CREATE POLICY refunds_select ON public.refunds
  FOR SELECT TO authenticated
  USING (
    public.has_permission('payments.read')
    OR public.is_admin_or_super()
    OR EXISTS (
      SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.customer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS webhook_events_admin_select ON public.webhook_events;
CREATE POLICY webhook_events_admin_select ON public.webhook_events
  FOR SELECT TO authenticated
  USING (public.has_permission('payments.read') OR public.is_admin_or_super());

DROP POLICY IF EXISTS invoices_select ON public.invoices;
CREATE POLICY invoices_select ON public.invoices
  FOR SELECT TO authenticated
  USING (
    public.has_permission('invoices.read')
    OR public.has_permission('orders.read')
    OR public.is_admin_or_super()
    OR EXISTS (
      SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.customer_id = auth.uid()
    )
  );

-- 13. Grants & Privileges
REVOKE ALL ON FUNCTION public.calculate_order_pricing_preview(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.calculate_order_pricing_preview(uuid, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.place_customer_order(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_customer_order(uuid, text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.generate_invoice_for_order(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generate_invoice_for_order(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.update_order_status_safe(uuid, public.order_status_enum, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_order_status_safe(uuid, public.order_status_enum, text) TO authenticated;

REVOKE ALL ON FUNCTION public.update_shipment_status_safe(uuid, public.shipment_status_enum, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_shipment_status_safe(uuid, public.shipment_status_enum, text, text, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.confirm_razorpay_payment_tx(uuid, text, text, text, numeric, boolean, jsonb, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_razorpay_payment_tx(uuid, text, text, text, numeric, boolean, jsonb, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.mark_razorpay_payment_failed_tx(uuid, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_razorpay_payment_failed_tx(uuid, text, text, text, text, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.apply_refund_tx(uuid, text, numeric, text, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_refund_tx(uuid, text, numeric, text, text, uuid, jsonb) TO service_role;
