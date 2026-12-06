-- ============================================================================
-- TRENZO — PHASE 4: COMPLETE END-TO-END DELIVERY & SHIPMENT TRACKING MIGRATION
-- Target: Supabase PostgreSQL (idempotent; safe to run after Phase 1-3 scripts)
-- Adds:
--   1. Delivery proof/failure/COD columns on public.shipments
--   2. Customer RLS policies so buyers can track shipments & shipment_events
--      for their own orders
--   3. create_shipment_safe() & reassign_shipment_staff() trusted RPCs
--   4. Enhanced update_shipment_status_safe() that records shipment_events,
--      COD collection, failure reasons, and automatically syncs parent
--      orders.status + order_status_history + payment_status
--   5. Enhanced get_my_assigned_deliveries() returning order totals, payment
--      status, assigned driver details, COD state, and failure reasons
-- ============================================================================

-- 1. Extend public.shipments safely
ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS proof_note text,
  ADD COLUMN IF NOT EXISTS failure_reason text,
  ADD COLUMN IF NOT EXISTS cod_collected boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cod_collected_at timestamptz;

-- 2. Customer + Staff/Admin RLS policies on shipments and shipment_events
DROP POLICY IF EXISTS shipments_select ON public.shipments;
CREATE POLICY shipments_select ON public.shipments
  FOR SELECT TO authenticated
  USING (
    (public.has_permission('delivery.read') AND assigned_delivery_staff_id = auth.uid())
    OR public.has_permission('delivery.assign')
    OR public.has_permission('orders.read')
    OR public.is_admin_or_super()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS shipment_events_select ON public.shipment_events;
CREATE POLICY shipment_events_select ON public.shipment_events
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shipments s
      JOIN public.orders o ON o.id = s.order_id
      WHERE s.id = shipment_id
        AND (
          (public.has_permission('delivery.read') AND s.assigned_delivery_staff_id = auth.uid())
          OR public.has_permission('delivery.assign')
          OR public.has_permission('orders.read')
          OR public.is_admin_or_super()
          OR o.customer_id = auth.uid()
        )
    )
  );

-- 3. Trusted Shipment Creation RPC (records initial shipment_events + audit + notification)
DROP FUNCTION IF EXISTS public.create_shipment_safe(uuid, uuid, text, text);
CREATE OR REPLACE FUNCTION public.create_shipment_safe(
  p_order_id uuid,
  p_assigned_delivery_staff_id uuid DEFAULT NULL,
  p_tracking_code text DEFAULT NULL,
  p_carrier_name text DEFAULT 'Trenzo Fleet'
)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders;
  v_ship public.shipments;
  v_tracking text;
  v_carrier text;
BEGIN
  IF NOT (public.has_permission('delivery.assign') OR public.is_admin_or_super()) THEN
    RAISE EXCEPTION 'Unauthorized: missing delivery.assign permission.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  IF v_order.status IN ('cancelled', 'returned') THEN
    RAISE EXCEPTION 'Cannot create shipment for a % order.', v_order.status;
  END IF;

  v_tracking := upper(NULLIF(trim(COALESCE(p_tracking_code, '')), ''));
  IF v_tracking IS NULL THEN
    v_tracking := 'TRZ-SHP-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  END IF;

  v_carrier := COALESCE(NULLIF(trim(COALESCE(p_carrier_name, '')), ''), 'Trenzo Fleet');

  INSERT INTO public.shipments (
    order_id,
    assigned_delivery_staff_id,
    tracking_code,
    carrier_name,
    status,
    created_by
  ) VALUES (
    p_order_id,
    p_assigned_delivery_staff_id,
    v_tracking,
    v_carrier,
    'pending',
    auth.uid()
  )
  RETURNING * INTO v_ship;

  INSERT INTO public.shipment_events (shipment_id, from_status, to_status, note, actor_id)
  VALUES (
    v_ship.id,
    NULL,
    'pending',
    format('Shipment created under %s', v_carrier),
    auth.uid()
  );

  IF p_assigned_delivery_staff_id IS NOT NULL THEN
    INSERT INTO public.notifications (recipient_user_id, title, message, severity, entity_type, entity_id, action_url)
    VALUES (
      p_assigned_delivery_staff_id,
      'Delivery Assigned',
      format('Shipment %s for order %s assigned to you.', v_tracking, v_order.order_number),
      'info',
      'shipment',
      v_ship.id,
      '/staff/deliveries'
    );
  END IF;

  PERFORM public.log_admin_activity(
    'shipment.created',
    'shipment',
    v_ship.id::text,
    jsonb_build_object(
      'order_id', p_order_id,
      'order_number', v_order.order_number,
      'tracking_code', v_tracking,
      'assigned_delivery_staff_id', p_assigned_delivery_staff_id
    )
  );

  RETURN v_ship;
END;
$$;

-- 4. Reassign Delivery Staff RPC
DROP FUNCTION IF EXISTS public.reassign_shipment_staff(uuid, uuid);
CREATE OR REPLACE FUNCTION public.reassign_shipment_staff(
  p_shipment_id uuid,
  p_assigned_delivery_staff_id uuid DEFAULT NULL
)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ship public.shipments;
  v_order public.orders;
BEGIN
  IF NOT (public.has_permission('delivery.assign') OR public.is_admin_or_super()) THEN
    RAISE EXCEPTION 'Unauthorized: missing delivery.assign permission.';
  END IF;

  UPDATE public.shipments
  SET assigned_delivery_staff_id = p_assigned_delivery_staff_id
  WHERE id = p_shipment_id
  RETURNING * INTO v_ship;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Shipment not found.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = v_ship.order_id;

  IF p_assigned_delivery_staff_id IS NOT NULL THEN
    INSERT INTO public.notifications (recipient_user_id, title, message, severity, entity_type, entity_id, action_url)
    VALUES (
      p_assigned_delivery_staff_id,
      'Delivery Assigned',
      format('Shipment %s for order %s assigned to you.', v_ship.tracking_code, COALESCE(v_order.order_number, v_ship.order_id::text)),
      'info',
      'shipment',
      v_ship.id,
      '/staff/deliveries'
    );
  END IF;

  PERFORM public.log_admin_activity(
    'shipment.reassigned',
    'shipment',
    v_ship.id::text,
    jsonb_build_object(
      'tracking_code', v_ship.tracking_code,
      'assigned_delivery_staff_id', p_assigned_delivery_staff_id
    )
  );

  RETURN v_ship;
END;
$$;

-- 5. Enhanced Atomic Shipment Status RPC (syncs orders.status, order_status_history, COD payment_status)
DROP FUNCTION IF EXISTS public.update_shipment_status_safe(uuid, public.shipment_status_enum, text);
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
  v_target_order_status public.order_status_enum;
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

  -- Sync parent order status & COD settlement cleanly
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
      UPDATE public.orders
      SET status = v_target_order_status,
          payment_status = CASE
            WHEN p_new_status = 'delivered'
             AND COALESCE(p_cod_collected, false) = true
             AND payment_status IN ('pending', 'authorized')
              THEN 'paid'::public.payment_status_enum
            ELSE payment_status
          END
      WHERE id = v_order.id;

      INSERT INTO public.order_status_history (order_id, from_status, to_status, changed_by, note)
      VALUES (
        v_order.id,
        v_order.status,
        v_target_order_status,
        auth.uid(),
        format('Synced from shipment %s (%s)', v_ship.tracking_code, replace(p_new_status::text, '_', ' '))
      );
    ELSIF p_new_status = 'delivered'
      AND COALESCE(p_cod_collected, false) = true
      AND v_order.payment_status IN ('pending', 'authorized') THEN
      UPDATE public.orders
      SET payment_status = 'paid'::public.payment_status_enum
      WHERE id = v_order.id;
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

-- 6. Enhanced Scoped Delivery Queue RPC
DROP FUNCTION IF EXISTS public.get_my_assigned_deliveries();
CREATE OR REPLACE FUNCTION public.get_my_assigned_deliveries()
RETURNS TABLE (
  shipment_id uuid,
  order_id uuid,
  order_number text,
  order_status public.order_status_enum,
  payment_status public.payment_status_enum,
  grand_total numeric,
  tracking_code text,
  carrier_name text,
  shipment_status public.shipment_status_enum,
  delivery_notes text,
  proof_note text,
  failure_reason text,
  cod_collected boolean,
  assigned_delivery_staff_id uuid,
  assigned_staff_name text,
  assigned_staff_email text,
  recipient_name text,
  recipient_phone text,
  delivery_address jsonb,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    s.id AS shipment_id,
    o.id AS order_id,
    o.order_number,
    o.status AS order_status,
    o.payment_status,
    o.grand_total,
    s.tracking_code,
    s.carrier_name,
    s.status AS shipment_status,
    s.delivery_notes,
    s.proof_note,
    s.failure_reason,
    s.cod_collected,
    s.assigned_delivery_staff_id,
    ap.full_name AS assigned_staff_name,
    ap.email AS assigned_staff_email,
    o.shipping_address_snapshot ->> 'recipient_name' AS recipient_name,
    o.shipping_address_snapshot ->> 'phone' AS recipient_phone,
    o.shipping_address_snapshot AS delivery_address,
    s.dispatched_at,
    s.delivered_at,
    s.created_at,
    s.updated_at
  FROM public.shipments s
  JOIN public.orders o ON o.id = s.order_id
  LEFT JOIN public.profiles ap ON ap.id = s.assigned_delivery_staff_id
  WHERE (
    public.has_permission('delivery.read')
    OR public.has_permission('delivery.assign')
    OR public.is_admin_or_super()
  )
    AND (
      s.assigned_delivery_staff_id = auth.uid()
      OR public.has_permission('delivery.assign')
      OR public.is_admin_or_super()
    )
  ORDER BY s.updated_at DESC;
$$;

REVOKE ALL ON FUNCTION public.create_shipment_safe(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_shipment_safe(uuid, uuid, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.reassign_shipment_staff(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reassign_shipment_staff(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.update_shipment_status_safe(uuid, public.shipment_status_enum, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_shipment_status_safe(uuid, public.shipment_status_enum, text, text, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_assigned_deliveries() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_assigned_deliveries() TO authenticated;
