-- ============================================================================
-- TRENZO — PHASE 6: RETURN POLICY SETTINGS, RETURN REQUESTS & LEGAL WORKFLOW
-- Idempotent, additive migration built on top of Phases 1-5.
-- ============================================================================

-- 1. Extend website_settings with configurable Return & Refund Policy settings
ALTER TABLE public.website_settings
  ADD COLUMN IF NOT EXISTS returns_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS return_window_days integer NOT NULL DEFAULT 7,
  ADD COLUMN IF NOT EXISTS refund_processing_days integer NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS return_policy_summary text DEFAULT 'Eligible delivered items can be returned within the active return window in unused original condition with intact packaging, tags, and accessories.';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'website_settings_return_window_check') THEN
    ALTER TABLE public.website_settings
      ADD CONSTRAINT website_settings_return_window_check
      CHECK (return_window_days >= 0 AND return_window_days <= 90);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'website_settings_refund_days_check') THEN
    ALTER TABLE public.website_settings
      ADD CONSTRAINT website_settings_refund_days_check
      CHECK (refund_processing_days >= 1 AND refund_processing_days <= 30);
  END IF;
END
$$;

UPDATE public.website_settings
SET
  returns_enabled = COALESCE(returns_enabled, true),
  return_window_days = COALESCE(return_window_days, 7),
  refund_processing_days = COALESCE(refund_processing_days, 5),
  return_policy_summary = COALESCE(
    NULLIF(trim(return_policy_summary), ''),
    'Eligible delivered items can be returned within the active return window in unused original condition with intact packaging, tags, and accessories.'
  )
WHERE setting_key = 'global';

-- 2. Extend products with return eligibility flag
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS is_returnable boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS return_window_days_override integer;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_return_window_override_check') THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_return_window_override_check
      CHECK (return_window_days_override IS NULL OR (return_window_days_override >= 0 AND return_window_days_override <= 90));
  END IF;
END
$$;

-- 3. Create return_requests table
CREATE TABLE IF NOT EXISTS public.return_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number text NOT NULL UNIQUE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'requested' CHECK (
    status IN ('requested', 'approved', 'rejected', 'pickup_scheduled', 'received', 'refunded', 'cancelled')
  ),
  reason_code text NOT NULL CHECK (
    reason_code IN ('damaged', 'defective', 'wrong_item', 'size_fit', 'quality_issue', 'no_longer_needed', 'other')
  ),
  customer_note text,
  items_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  requested_refund_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (requested_refund_amount >= 0),
  resolution_note text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  received_at timestamptz,
  refund_id uuid REFERENCES public.refunds(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_return_requests_order_id ON public.return_requests(order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_return_requests_customer_id ON public.return_requests(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_return_requests_status ON public.return_requests(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_return_requests_updated_at ON public.return_requests;
CREATE TRIGGER trg_return_requests_updated_at
  BEFORE UPDATE ON public.return_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. RLS policies for return_requests
ALTER TABLE public.return_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS return_requests_select ON public.return_requests;
CREATE POLICY return_requests_select ON public.return_requests
  FOR SELECT TO authenticated
  USING (
    customer_id = auth.uid()
    OR public.has_permission('orders.read')
    OR public.has_permission('payments.read')
    OR public.has_permission('support.read')
    OR public.is_admin_or_super()
  );

-- 5. Customer RPC: submit_return_request
DROP FUNCTION IF EXISTS public.submit_return_request(uuid, text, text);
CREATE OR REPLACE FUNCTION public.submit_return_request(
  p_order_id uuid,
  p_reason_code text,
  p_customer_note text DEFAULT NULL
)
RETURNS public.return_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_order public.orders;
  v_settings public.website_settings;
  v_reason text := lower(trim(COALESCE(p_reason_code, '')));
  v_delivered_at timestamptz;
  v_window_days integer;
  v_existing public.return_requests;
  v_items jsonb;
  v_has_non_returnable boolean := false;
  v_req_number text;
  v_created public.return_requests;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit a return request.';
  END IF;

  IF v_reason NOT IN ('damaged', 'defective', 'wrong_item', 'size_fit', 'quality_issue', 'no_longer_needed', 'other') THEN
    RAISE EXCEPTION 'Please select a valid return reason.';
  END IF;

  SELECT * INTO v_settings FROM public.website_settings WHERE setting_key = 'global' LIMIT 1;
  IF NOT COALESCE(v_settings.returns_enabled, true) THEN
    RAISE EXCEPTION 'Online return requests are currently disabled. Please contact customer support.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id AND customer_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found or unauthorized.';
  END IF;

  IF v_order.status <> 'delivered' THEN
    RAISE EXCEPTION 'Only delivered orders are eligible for a return request (current status: %).', v_order.status;
  END IF;

  -- Prevent duplicate active requests for the same order
  SELECT * INTO v_existing
  FROM public.return_requests
  WHERE order_id = v_order.id
    AND status NOT IN ('rejected', 'cancelled')
  ORDER BY created_at DESC
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'A return request (%) is already active for this order.', v_existing.request_number;
  END IF;

  -- Check if any purchased item is explicitly marked non-returnable
  SELECT EXISTS (
    SELECT 1
    FROM public.order_items oi
    JOIN public.products p ON p.id = oi.product_id
    WHERE oi.order_id = v_order.id
      AND COALESCE(p.is_returnable, true) = false
  ) INTO v_has_non_returnable;

  IF v_has_non_returnable THEN
    RAISE EXCEPTION 'One or more items in this order are marked non-returnable under our return policy.';
  END IF;

  -- Determine effective return window (minimum product override if set, else global policy)
  SELECT COALESCE(MIN(p.return_window_days_override), COALESCE(v_settings.return_window_days, 7))
  INTO v_window_days
  FROM public.order_items oi
  LEFT JOIN public.products p ON p.id = oi.product_id
  WHERE oi.order_id = v_order.id;

  v_window_days := COALESCE(v_window_days, COALESCE(v_settings.return_window_days, 7));

  IF v_window_days <= 0 THEN
    RAISE EXCEPTION 'Items in this order have a 0-day return policy.';
  END IF;

  -- Determine exact delivery timestamp (shipment delivered_at -> order status history -> order updated_at)
  SELECT COALESCE(
    (SELECT MAX(s.delivered_at) FROM public.shipments s WHERE s.order_id = v_order.id AND s.delivered_at IS NOT NULL),
    (SELECT MAX(h.created_at) FROM public.order_status_history h WHERE h.order_id = v_order.id AND h.to_status = 'delivered'),
    v_order.updated_at
  ) INTO v_delivered_at;

  IF timezone('utc', now()) > v_delivered_at + make_interval(days => v_window_days) THEN
    RAISE EXCEPTION 'The %-day return window for this order has expired.', v_window_days;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'order_item_id', oi.id,
        'product_id', oi.product_id,
        'variant_id', oi.variant_id,
        'title', oi.product_title_snapshot,
        'sku', oi.sku_snapshot,
        'variant', oi.variant_description_snapshot,
        'quantity', oi.quantity,
        'unit_price', oi.unit_price,
        'line_total', oi.line_total
      )
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.order_items oi
  WHERE oi.order_id = v_order.id;

  v_req_number := 'RET-' || to_char(timezone('utc', now()), 'YYYYMMDD') || '-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.return_requests (
    request_number,
    order_id,
    customer_id,
    status,
    reason_code,
    customer_note,
    items_snapshot,
    requested_refund_amount
  ) VALUES (
    v_req_number,
    v_order.id,
    v_user_id,
    'requested',
    v_reason,
    NULLIF(trim(COALESCE(p_customer_note, '')), ''),
    v_items,
    v_order.grand_total
  )
  RETURNING * INTO v_created;

  INSERT INTO public.notifications (recipient_user_id, title, message, severity, entity_type, entity_id, action_url)
  VALUES (
    v_user_id,
    'Return Request Received',
    format('Return request %s for order %s has been submitted for review.', v_req_number, v_order.order_number),
    'info'::public.notification_severity_enum,
    'return_request',
    v_created.id,
    format('/account/orders/%s', v_order.id)
  );

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    v_user_id,
    'customer',
    'return_request.submitted',
    'return_request',
    v_created.id::text,
    jsonb_build_object(
      'request_number', v_req_number,
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'reason_code', v_reason
    )
  );

  RETURN v_created;
END;
$$;

-- 6. Customer RPC: cancel_return_request (only while pending review)
DROP FUNCTION IF EXISTS public.cancel_return_request(uuid);
CREATE OR REPLACE FUNCTION public.cancel_return_request(p_request_id uuid)
RETURNS public.return_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_req public.return_requests;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_req
  FROM public.return_requests
  WHERE id = p_request_id AND customer_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Return request not found or unauthorized.';
  END IF;

  IF v_req.status <> 'requested' THEN
    RAISE EXCEPTION 'Only pending return requests can be cancelled by the customer.';
  END IF;

  UPDATE public.return_requests
  SET status = 'cancelled'
  WHERE id = v_req.id
  RETURNING * INTO v_req;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    v_user_id,
    'customer',
    'return_request.cancelled',
    'return_request',
    v_req.id::text,
    jsonb_build_object('request_number', v_req.request_number, 'order_id', v_req.order_id)
  );

  RETURN v_req;
END;
$$;

-- 7. Admin/Staff RPC: process_return_request
DROP FUNCTION IF EXISTS public.process_return_request(uuid, text, text, uuid);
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
AS $$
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
    WHEN 'approved' THEN v_target IN ('pickup_scheduled', 'received', 'rejected', 'refunded')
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

  -- When item is received back (or marked refunded from approved), transition delivered order -> returned (auto-restocks)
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
$$;

REVOKE ALL ON FUNCTION public.submit_return_request(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_return_request(uuid, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_return_request(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_return_request(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.process_return_request(uuid, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_return_request(uuid, text, text, uuid) TO authenticated;
