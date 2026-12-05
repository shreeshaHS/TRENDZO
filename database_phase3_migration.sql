-- ============================================================================
-- TRENZO — PHASE 3 ADDITIVE DATABASE MIGRATION (STAFF PANEL & MANAGEMENT)
-- ============================================================================
-- Purpose:      Extends Phase 1 & Phase 2 database with operational Staff roles,
--               granular permissions, per-user permission overrides, order
--               assignment & status-transition enforcement, staff tasks,
--               customer support tickets, delivery shipments, and staff
--               self-scoped audit/notification/performance RPCs & RLS.
-- Execution:    NOT YET EXECUTED. Additive & non-destructive; run top-to-bottom
--               in Supabase SQL Editor AFTER database_setup.sql and
--               database_phase2_migration.sql.
-- Compatibility: 100% backward-compatible with Phase 1 Admin & Phase 2 Store.
-- ============================================================================

-- ============================================================================
-- SECTION 1: EXPAND ROLES FOR STAFF TIER & ADD STAFF PERMISSIONS
-- ============================================================================
ALTER TABLE public.roles
  ADD COLUMN IF NOT EXISTS is_staff_tier boolean NOT NULL DEFAULT false;

-- Replace narrow Phase 1 role code check constraint safely to include operational staff roles.
ALTER TABLE public.roles DROP CONSTRAINT IF EXISTS roles_code_check;
ALTER TABLE public.roles
  ADD CONSTRAINT roles_code_check CHECK (
    code IN (
      'super_admin',
      'admin',
      'operations_manager',
      'inventory_staff',
      'order_staff',
      'support_staff',
      'delivery_staff',
      'seller',
      'customer'
    )
  );

UPDATE public.roles
SET is_staff_tier = true
WHERE code IN ('support_staff', 'delivery_staff');

INSERT INTO public.roles (code, name, description, is_system, is_admin_tier, is_staff_tier)
VALUES
  ('operations_manager', 'Operations Manager', 'Coordinates orders, inventory, tasks, support, and operational reporting', true, false, true),
  ('inventory_staff', 'Inventory Staff', 'Manages stock balances, low-stock alerts, and warehouse movement logs', true, false, true),
  ('order_staff', 'Order Management Staff', 'Processes, confirms, assigns, and updates customer orders', true, false, true)
ON CONFLICT (code) DO UPDATE
  SET is_staff_tier = true;

-- Per-user permission overrides (Admin/Super Admin controlled; explicit deny > explicit grant > role default)
CREATE TABLE IF NOT EXISTS public.user_permission_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  effect text NOT NULL CHECK (effect IN ('grant', 'deny')),
  reason text,
  granted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT user_permission_overrides_unique UNIQUE (user_id, permission_id)
);

-- Additional granular permissions for Staff Panel modules
INSERT INTO public.permissions (code, module, description)
VALUES
  ('staff_dashboard.read', 'staff', 'Access Staff Panel workspace and operational summary'),
  ('orders.assign', 'orders', 'Assign orders to operational staff'),
  ('orders.cancel', 'orders', 'Cancel eligible customer orders'),
  ('support.read', 'support', 'View customer support tickets and permitted customer lookup'),
  ('support.write', 'support', 'Create, reply to, and update customer support tickets'),
  ('support.assign', 'support', 'Assign support tickets to support staff'),
  ('delivery.read', 'delivery', 'View assigned delivery shipments'),
  ('delivery.write', 'delivery', 'Update delivery status and proof/notes for assigned shipments'),
  ('delivery.assign', 'delivery', 'Create and assign delivery shipments to delivery staff'),
  ('tasks.read', 'tasks', 'View assigned staff tasks'),
  ('tasks.write', 'tasks', 'Start, update, comment on, and complete own tasks'),
  ('tasks.manage', 'tasks', 'Create, assign, and monitor staff tasks across team'),
  ('reports.read', 'reports', 'View operational performance reports'),
  ('reports.export', 'reports', 'Export operational report CSVs'),
  ('staff_admin.read', 'administration', 'View staff directory and staff performance in Admin'),
  ('staff_admin.write', 'administration', 'Manage staff accounts, staff roles, and overrides in Admin')
ON CONFLICT (code) DO NOTHING;

-- Grant Super Admin & Admin all new permissions (except Admin cannot grant admin_users.write)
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

-- Default permission mappings for each Staff role (configurable in Admin Roles & Permissions)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'staff_dashboard.read', 'catalog.read', 'inventory.read', 'inventory.write',
  'orders.read', 'orders.write', 'orders.assign', 'orders.cancel',
  'customers.read', 'support.read', 'support.write', 'support.assign',
  'delivery.read', 'delivery.write', 'delivery.assign',
  'tasks.read', 'tasks.write', 'tasks.manage', 'reports.read', 'reports.export'
)
WHERE r.code = 'operations_manager'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'staff_dashboard.read', 'catalog.read', 'inventory.read', 'inventory.write',
  'tasks.read', 'tasks.write'
)
WHERE r.code = 'inventory_staff'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'staff_dashboard.read', 'catalog.read', 'orders.read', 'orders.write',
  'customers.read', 'delivery.read', 'delivery.assign', 'tasks.read', 'tasks.write'
)
WHERE r.code = 'order_staff'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'staff_dashboard.read', 'orders.read', 'customers.read',
  'support.read', 'support.write', 'tasks.read', 'tasks.write'
)
WHERE r.code = 'support_staff'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'staff_dashboard.read', 'delivery.read', 'delivery.write', 'tasks.read', 'tasks.write'
)
WHERE r.code = 'delivery_staff'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- ============================================================================
-- SECTION 2: ORDER ASSIGNMENT & OPERATIONAL TABLES (TASKS, SUPPORT, SHIPMENTS)
-- ============================================================================
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS specifications jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS specifications jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS assigned_staff_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_orders_assigned_staff ON public.orders(assigned_staff_id);

-- 2.1 Staff Tasks
CREATE TABLE IF NOT EXISTS public.staff_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(trim(title)) > 0),
  description text,
  assigned_to uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  due_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  related_entity_type text,
  related_entity_id text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.staff_task_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.staff_tasks(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  comment text NOT NULL CHECK (length(trim(comment)) > 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- 2.2 Customer Support Tickets & Messages
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number text NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  subject text NOT NULL CHECK (length(trim(subject)) > 0),
  category text NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'order_issue', 'delivery', 'product_query', 'cancellation', 'account')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.support_ticket_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_internal_note boolean NOT NULL DEFAULT false,
  message text NOT NULL CHECK (length(trim(message)) > 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- 2.3 Delivery Shipments & Events
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'shipment_status_enum' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.shipment_status_enum AS ENUM (
      'pending',
      'packed',
      'dispatched',
      'in_transit',
      'out_for_delivery',
      'delivered',
      'failed_attempt',
      'returned'
    );
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  assigned_delivery_staff_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  tracking_code text NOT NULL UNIQUE,
  carrier_name text NOT NULL DEFAULT 'Trenzo Fleet',
  status public.shipment_status_enum NOT NULL DEFAULT 'pending',
  delivery_notes text,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.shipment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id uuid NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  from_status public.shipment_status_enum,
  to_status public.shipment_status_enum NOT NULL,
  note text,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_staff_tasks_assigned_to ON public.staff_tasks(assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_support_tickets_assigned_to ON public.support_tickets(assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_support_tickets_customer ON public.support_tickets(customer_id);
CREATE INDEX IF NOT EXISTS idx_shipments_delivery_staff ON public.shipments(assigned_delivery_staff_id, status);
CREATE INDEX IF NOT EXISTS idx_shipments_order_id ON public.shipments(order_id);

-- Updated-at triggers
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['user_permission_overrides', 'staff_tasks', 'support_tickets', 'shipments']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', tbl, tbl);
  END LOOP;
END
$$;

-- Immutable shipment events
DROP TRIGGER IF EXISTS trg_shipment_events_immutable ON public.shipment_events;
CREATE TRIGGER trg_shipment_events_immutable
  BEFORE UPDATE OR DELETE ON public.shipment_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_row_mutation();

-- ============================================================================
-- SECTION 3: UPDATED RBAC SECURITY HELPERS & TRUSTED OPERATIONAL RPCS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_staff_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = auth.uid()
      AND ur.is_active = true
      AND p.is_active = true
      AND (r.is_admin_tier = true OR r.is_staff_tier = true)
  );
$$;

-- Updated permission resolver supporting:
-- 1) super_admin -> full access
-- 2) inactive profile/role -> deny
-- 3) explicit per-user 'deny' override -> deny
-- 4) explicit per-user 'grant' override -> grant
-- 5) role_permissions for active admin/staff tier role
CREATE OR REPLACE FUNCTION public.has_permission(p_permission_code text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN public.is_super_admin() THEN true
    WHEN NOT public.is_staff_or_admin() THEN false
    WHEN EXISTS (
      SELECT 1
      FROM public.user_permission_overrides upo
      JOIN public.permissions perm ON perm.id = upo.permission_id
      WHERE upo.user_id = auth.uid()
        AND perm.code = p_permission_code
        AND upo.effect = 'deny'
    ) THEN false
    WHEN EXISTS (
      SELECT 1
      FROM public.user_permission_overrides upo
      JOIN public.permissions perm ON perm.id = upo.permission_id
      WHERE upo.user_id = auth.uid()
        AND perm.code = p_permission_code
        AND upo.effect = 'grant'
    ) THEN true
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
        AND (r.is_admin_tier = true OR r.is_staff_tier = true)
        AND perm.code = p_permission_code
    )
  END;
$$;

-- Allow both active Staff and Admins to record audit logs with their verified actor identity.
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
  IF NOT public.is_staff_or_admin() THEN
    RAISE EXCEPTION 'Unauthorized: staff or admin access required to record activity.';
  END IF;

  SELECT email INTO v_actor_email FROM public.profiles WHERE id = auth.uid();
  v_actor_role := public.current_user_role_code();

  INSERT INTO public.audit_logs (actor_id, actor_email, actor_role, action, entity_type, entity_id, metadata)
  VALUES (auth.uid(), v_actor_email, v_actor_role, p_action, p_entity_type, p_entity_id, COALESCE(p_metadata, '{}'::jsonb))
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

-- Align profile admin-field trigger with staff_admin.write & customers.write while protecting
-- admin-tier targets and blocking self-modification of is_active/admin_notes.
CREATE OR REPLACE FUNCTION public.protect_profile_admin_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_target_role public.roles;
BEGIN
  IF auth.uid() IS NOT NULL AND (
    NEW.is_active IS DISTINCT FROM OLD.is_active
    OR NEW.admin_notes IS DISTINCT FROM OLD.admin_notes
  ) THEN
    IF public.is_super_admin() THEN
      RETURN NEW;
    END IF;

    SELECT r.* INTO v_target_role
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = OLD.id
    LIMIT 1;

    -- Non-super-admin users can never suspend/modify Admin/Super Admin profiles or themselves
    IF OLD.id = auth.uid() OR COALESCE(v_target_role.is_admin_tier, false) THEN
      RAISE EXCEPTION 'Unauthorized: cannot modify administrative profile fields.';
    END IF;

    IF COALESCE(v_target_role.is_staff_tier, false) THEN
      IF NOT (public.has_permission('staff_admin.write') OR public.is_admin_or_super()) THEN
        RAISE EXCEPTION 'Unauthorized: missing staff_admin.write permission.';
      END IF;
    ELSE
      IF NOT (public.has_permission('customers.write') OR public.has_permission('staff_admin.write') OR public.is_admin_or_super()) THEN
        RAISE EXCEPTION 'Unauthorized: missing permission to update profile status or notes.';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Extend assign_user_role so Admins with staff_admin.write can manage STAFF-tier roles,
-- while ONLY Super Admin can assign/modify Admin or Super Admin roles.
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
  v_target_role public.roles;
  v_existing_role public.roles;
  v_result public.user_roles;
BEGIN
  SELECT * INTO v_target_role FROM public.roles WHERE code = p_role_code;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid role code: %', p_role_code;
  END IF;

  SELECT r.* INTO v_existing_role
  FROM public.user_roles ur
  JOIN public.roles r ON r.id = ur.role_id
  WHERE ur.user_id = p_target_user_id;

  IF NOT public.is_super_admin() THEN
    IF NOT public.has_permission('staff_admin.write') THEN
      RAISE EXCEPTION 'Unauthorized: missing role management permission.';
    END IF;
    IF v_target_role.is_admin_tier OR COALESCE(v_existing_role.is_admin_tier, false) THEN
      RAISE EXCEPTION 'Unauthorized: only Super Admin can create or modify Admin/Super Admin roles.';
    END IF;
  END IF;

  IF p_target_user_id = auth.uid() AND (p_role_code <> 'super_admin' OR p_is_active = false) THEN
    RAISE EXCEPTION 'Safety block: cannot demote or deactivate your own access.';
  END IF;

  INSERT INTO public.user_roles (user_id, role_id, assigned_by, is_active)
  VALUES (p_target_user_id, v_target_role.id, auth.uid(), p_is_active)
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

-- Validated order status transitions (enforced at database level)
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
BEGIN
  IF p_new_status = 'cancelled' THEN
    IF NOT (public.has_permission('orders.cancel') OR public.has_permission('orders.write')) THEN
      RAISE EXCEPTION 'Unauthorized: missing orders.cancel permission.';
    END IF;
  ELSIF NOT public.has_permission('orders.write') THEN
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
    jsonb_build_object('order_number', v_order.order_number, 'from', v_old_status, 'to', p_new_status, 'note', p_note)
  );

  RETURN v_order;
END;
$$;

-- Order assignment RPC (orders.assign)
CREATE OR REPLACE FUNCTION public.assign_order_to_staff(
  p_order_id uuid,
  p_staff_user_id uuid
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders;
BEGIN
  IF NOT public.has_permission('orders.assign') THEN
    RAISE EXCEPTION 'Unauthorized: missing orders.assign permission.';
  END IF;

  UPDATE public.orders
  SET assigned_staff_id = p_staff_user_id,
      assigned_at = CASE WHEN p_staff_user_id IS NULL THEN NULL ELSE timezone('utc', now()) END
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found.', p_order_id;
  END IF;

  IF p_staff_user_id IS NOT NULL THEN
    INSERT INTO public.notifications (recipient_user_id, title, message, severity, entity_type, entity_id, action_url)
    VALUES (
      p_staff_user_id,
      'Order Assigned',
      format('Order %s has been assigned to you.', v_order.order_number),
      'info',
      'order',
      v_order.id,
      format('/staff/orders/%s', v_order.id)
    );
  END IF;

  PERFORM public.log_admin_activity(
    'order.assigned',
    'order',
    v_order.id::text,
    jsonb_build_object('order_number', v_order.order_number, 'assigned_staff_id', p_staff_user_id)
  );

  RETURN v_order;
END;
$$;

-- Delivery Staff scoped shipment list RPC (prevents exposing full customer DB or unrelated orders)
CREATE OR REPLACE FUNCTION public.get_my_assigned_deliveries()
RETURNS TABLE (
  shipment_id uuid,
  order_id uuid,
  order_number text,
  tracking_code text,
  carrier_name text,
  shipment_status public.shipment_status_enum,
  delivery_notes text,
  recipient_name text,
  recipient_phone text,
  delivery_address jsonb,
  dispatched_at timestamptz,
  delivered_at timestamptz,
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
    s.tracking_code,
    s.carrier_name,
    s.status AS shipment_status,
    s.delivery_notes,
    o.shipping_address_snapshot ->> 'recipient_name' AS recipient_name,
    o.shipping_address_snapshot ->> 'phone' AS recipient_phone,
    o.shipping_address_snapshot AS delivery_address,
    s.dispatched_at,
    s.delivered_at,
    s.updated_at
  FROM public.shipments s
  JOIN public.orders o ON o.id = s.order_id
  WHERE public.has_permission('delivery.read')
    AND (
      s.assigned_delivery_staff_id = auth.uid()
      OR public.has_permission('delivery.assign')
      OR public.is_admin_or_super()
    )
  ORDER BY s.updated_at DESC;
$$;

-- Atomic shipment status transition RPC
CREATE OR REPLACE FUNCTION public.update_shipment_status_safe(
  p_shipment_id uuid,
  p_new_status public.shipment_status_enum,
  p_note text DEFAULT NULL
)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ship public.shipments;
  v_old public.shipment_status_enum;
BEGIN
  IF NOT public.has_permission('delivery.write') THEN
    RAISE EXCEPTION 'Unauthorized: missing delivery.write permission.';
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
  IF v_old = p_new_status AND (p_note IS NULL OR length(trim(p_note)) = 0) THEN
    RETURN v_ship;
  END IF;

  UPDATE public.shipments
  SET status = p_new_status,
      delivery_notes = COALESCE(NULLIF(trim(COALESCE(p_note, '')), ''), delivery_notes),
      dispatched_at = CASE WHEN p_new_status IN ('dispatched', 'in_transit', 'out_for_delivery') AND dispatched_at IS NULL THEN timezone('utc', now()) ELSE dispatched_at END,
      delivered_at = CASE WHEN p_new_status = 'delivered' THEN timezone('utc', now()) ELSE delivered_at END
  WHERE id = p_shipment_id
  RETURNING * INTO v_ship;

  INSERT INTO public.shipment_events (shipment_id, from_status, to_status, note, actor_id)
  VALUES (p_shipment_id, v_old, p_new_status, NULLIF(trim(COALESCE(p_note, '')), ''), auth.uid());

  PERFORM public.log_admin_activity(
    'shipment.status_updated',
    'shipment',
    p_shipment_id::text,
    jsonb_build_object('tracking_code', v_ship.tracking_code, 'from', v_old, 'to', p_new_status)
  );

  RETURN v_ship;
END;
$$;

-- Staff-safe directory lookup for dropdowns (assigning orders, tasks, tickets, deliveries)
CREATE OR REPLACE FUNCTION public.list_active_staff_members()
RETURNS TABLE (
  user_id uuid,
  email text,
  full_name text,
  role_code text,
  role_name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.id, p.email, p.full_name, r.code, r.name
  FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.id
  JOIN public.roles r ON r.id = ur.role_id
  WHERE public.is_staff_or_admin()
    AND p.is_active = true
    AND ur.is_active = true
    AND (r.is_staff_tier = true OR r.is_admin_tier = true)
  ORDER BY r.name, p.full_name, p.email;
$$;

REVOKE ALL ON FUNCTION public.assign_order_to_staff(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_order_to_staff(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_assigned_deliveries() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_assigned_deliveries() TO authenticated;

REVOKE ALL ON FUNCTION public.update_shipment_status_safe(uuid, public.shipment_status_enum, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_shipment_status_safe(uuid, public.shipment_status_enum, text) TO authenticated;

REVOKE ALL ON FUNCTION public.list_active_staff_members() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_active_staff_members() TO authenticated;

-- ============================================================================
-- SECTION 4: ENABLE RLS & GRANULAR STAFF POLICIES
-- ============================================================================
ALTER TABLE public.user_permission_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_task_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_events ENABLE ROW LEVEL SECURITY;

-- User permission overrides: users can read own overrides; Super Admin / staff_admin.read can view; Super Admin / staff_admin.write (staff tier only) writes.
DROP POLICY IF EXISTS user_perm_overrides_select ON public.user_permission_overrides;
CREATE POLICY user_perm_overrides_select ON public.user_permission_overrides
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.has_permission('admin_users.read')
    OR public.has_permission('staff_admin.read')
  );

DROP POLICY IF EXISTS user_perm_overrides_write ON public.user_permission_overrides;
CREATE POLICY user_perm_overrides_write ON public.user_permission_overrides
  FOR ALL TO authenticated
  USING (
    public.is_super_admin()
    OR (
      public.has_permission('staff_admin.write')
      AND user_id <> auth.uid()
      AND EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = user_permission_overrides.user_id
          AND r.is_staff_tier = true
          AND r.is_admin_tier = false
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.permissions perm
        WHERE perm.id = user_permission_overrides.permission_id
          AND perm.code IN ('admin_users.read', 'admin_users.write', 'staff_admin.write', 'settings.write')
      )
    )
  )
  WITH CHECK (
    public.is_super_admin()
    OR (
      public.has_permission('staff_admin.write')
      AND user_id <> auth.uid()
      AND EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = user_permission_overrides.user_id
          AND r.is_staff_tier = true
          AND r.is_admin_tier = false
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.permissions perm
        WHERE perm.id = user_permission_overrides.permission_id
          AND perm.code IN ('admin_users.read', 'admin_users.write', 'staff_admin.write', 'settings.write')
      )
    )
  );

-- Update roles, permissions, role_permissions, user_roles SELECT so staff can read their own role/permissions cleanly
DROP POLICY IF EXISTS roles_select_admin ON public.roles;
CREATE POLICY roles_select_admin ON public.roles
  FOR SELECT TO authenticated
  USING (public.is_staff_or_admin());

DROP POLICY IF EXISTS permissions_select_admin ON public.permissions;
CREATE POLICY permissions_select_admin ON public.permissions
  FOR SELECT TO authenticated
  USING (public.is_staff_or_admin());

DROP POLICY IF EXISTS role_permissions_select_admin ON public.role_permissions;
CREATE POLICY role_permissions_select_admin ON public.role_permissions
  FOR SELECT TO authenticated
  USING (public.is_staff_or_admin());

DROP POLICY IF EXISTS user_roles_select_policy ON public.user_roles;
CREATE POLICY user_roles_select_policy ON public.user_roles
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.has_permission('admin_users.read')
    OR public.has_permission('staff_admin.read')
  );

DROP POLICY IF EXISTS profiles_select_policy ON public.profiles;
CREATE POLICY profiles_select_policy ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.has_permission('customers.read')
    OR public.has_permission('admin_users.read')
    OR public.has_permission('staff_admin.read')
  );

DROP POLICY IF EXISTS profiles_update_self_or_admin ON public.profiles;
CREATE POLICY profiles_update_self_or_admin ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    id = auth.uid()
    OR public.has_permission('customers.write')
    OR public.has_permission('staff_admin.write')
    OR public.is_super_admin()
  )
  WITH CHECK (
    id = auth.uid()
    OR public.has_permission('customers.write')
    OR public.has_permission('staff_admin.write')
    OR public.is_super_admin()
  );

-- Notifications: allow active staff & admins to read/update their own or role-targeted notifications
DROP POLICY IF EXISTS notifications_admin_select ON public.notifications;
CREATE POLICY notifications_admin_select ON public.notifications
  FOR SELECT TO authenticated
  USING (
    public.is_staff_or_admin() AND (
      recipient_user_id = auth.uid()
      OR (recipient_user_id IS NULL AND (target_role_code IS NULL OR target_role_code = public.current_user_role_code()))
    )
  );

DROP POLICY IF EXISTS notifications_admin_update ON public.notifications;
CREATE POLICY notifications_admin_update ON public.notifications
  FOR UPDATE TO authenticated
  USING (public.is_staff_or_admin() AND (recipient_user_id = auth.uid() OR recipient_user_id IS NULL))
  WITH CHECK (public.is_staff_or_admin() AND (recipient_user_id = auth.uid() OR recipient_user_id IS NULL));

DROP POLICY IF EXISTS notifications_admin_insert ON public.notifications;
CREATE POLICY notifications_admin_insert ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (public.is_staff_or_admin());

-- Audit logs: Admins with audit.read see all; Staff see ONLY their own actor_id activity!
DROP POLICY IF EXISTS audit_logs_admin_select ON public.audit_logs;
CREATE POLICY audit_logs_admin_select ON public.audit_logs
  FOR SELECT TO authenticated
  USING (
    public.has_permission('audit.read')
    OR (public.is_staff_or_admin() AND actor_id = auth.uid())
  );

-- Staff Tasks & Comments
DROP POLICY IF EXISTS staff_tasks_select ON public.staff_tasks;
CREATE POLICY staff_tasks_select ON public.staff_tasks
  FOR SELECT TO authenticated
  USING (
    public.has_permission('tasks.manage')
    OR public.has_permission('staff_admin.read')
    OR (public.has_permission('tasks.read') AND assigned_to = auth.uid())
  );

DROP POLICY IF EXISTS staff_tasks_insert ON public.staff_tasks;
CREATE POLICY staff_tasks_insert ON public.staff_tasks
  FOR INSERT TO authenticated
  WITH CHECK (public.has_permission('tasks.manage') OR public.is_admin_or_super());

DROP POLICY IF EXISTS staff_tasks_update ON public.staff_tasks;
CREATE POLICY staff_tasks_update ON public.staff_tasks
  FOR UPDATE TO authenticated
  USING (
    public.has_permission('tasks.manage')
    OR public.is_admin_or_super()
    OR (public.has_permission('tasks.write') AND assigned_to = auth.uid())
  )
  WITH CHECK (
    public.has_permission('tasks.manage')
    OR public.is_admin_or_super()
    OR (public.has_permission('tasks.write') AND assigned_to = auth.uid())
  );

DROP POLICY IF EXISTS staff_task_comments_select ON public.staff_task_comments;
CREATE POLICY staff_task_comments_select ON public.staff_task_comments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.staff_tasks t
      WHERE t.id = task_id
        AND (t.assigned_to = auth.uid() OR public.has_permission('tasks.manage') OR public.is_admin_or_super())
    )
  );

DROP POLICY IF EXISTS staff_task_comments_insert ON public.staff_task_comments;
CREATE POLICY staff_task_comments_insert ON public.staff_task_comments
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.staff_tasks t
      WHERE t.id = task_id
        AND (
          (t.assigned_to = auth.uid() AND public.has_permission('tasks.write'))
          OR public.has_permission('tasks.manage')
          OR public.is_admin_or_super()
        )
    )
  );

-- Support Tickets & Messages
DROP POLICY IF EXISTS support_tickets_select ON public.support_tickets;
CREATE POLICY support_tickets_select ON public.support_tickets
  FOR SELECT TO authenticated
  USING (
    customer_id = auth.uid()
    OR public.has_permission('support.read')
  );

DROP POLICY IF EXISTS support_tickets_insert ON public.support_tickets;
CREATE POLICY support_tickets_insert ON public.support_tickets
  FOR INSERT TO authenticated
  WITH CHECK (
    customer_id = auth.uid()
    OR public.has_permission('support.write')
  );

DROP POLICY IF EXISTS support_tickets_update ON public.support_tickets;
CREATE POLICY support_tickets_update ON public.support_tickets
  FOR UPDATE TO authenticated
  USING (public.has_permission('support.write') OR public.has_permission('support.assign'))
  WITH CHECK (public.has_permission('support.write') OR public.has_permission('support.assign'));

DROP POLICY IF EXISTS support_ticket_messages_select ON public.support_ticket_messages;
CREATE POLICY support_ticket_messages_select ON public.support_ticket_messages
  FOR SELECT TO authenticated
  USING (
    public.has_permission('support.read')
    OR (
      is_internal_note = false
      AND EXISTS (
        SELECT 1 FROM public.support_tickets st
        WHERE st.id = ticket_id AND st.customer_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS support_ticket_messages_insert ON public.support_ticket_messages;
CREATE POLICY support_ticket_messages_insert ON public.support_ticket_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND (
      public.has_permission('support.write')
      OR (
        is_internal_note = false
        AND EXISTS (
          SELECT 1 FROM public.support_tickets st
          WHERE st.id = ticket_id AND st.customer_id = auth.uid()
        )
      )
    )
  );

-- Shipments & Shipment Events
DROP POLICY IF EXISTS shipments_select ON public.shipments;
CREATE POLICY shipments_select ON public.shipments
  FOR SELECT TO authenticated
  USING (
    (public.has_permission('delivery.read') AND assigned_delivery_staff_id = auth.uid())
    OR public.has_permission('delivery.assign')
    OR public.has_permission('orders.read')
  );

DROP POLICY IF EXISTS shipments_insert ON public.shipments;
CREATE POLICY shipments_insert ON public.shipments
  FOR INSERT TO authenticated
  WITH CHECK (public.has_permission('delivery.assign') OR public.is_admin_or_super());

DROP POLICY IF EXISTS shipments_update ON public.shipments;
CREATE POLICY shipments_update ON public.shipments
  FOR UPDATE TO authenticated
  USING (public.has_permission('delivery.assign') OR public.is_admin_or_super())
  WITH CHECK (public.has_permission('delivery.assign') OR public.is_admin_or_super());

DROP POLICY IF EXISTS shipment_events_select ON public.shipment_events;
CREATE POLICY shipment_events_select ON public.shipment_events
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_id
        AND (
          (public.has_permission('delivery.read') AND s.assigned_delivery_staff_id = auth.uid())
          OR public.has_permission('delivery.assign')
          OR public.has_permission('orders.read')
        )
    )
  );

-- ============================================================================
-- SECTION 5: VERIFICATION QUERIES (RUN AFTER EXECUTION)
-- ============================================================================
-- SELECT code, name, is_admin_tier, is_staff_tier FROM public.roles ORDER BY is_admin_tier DESC, is_staff_tier DESC, code;
-- SELECT tablename, rowsecurity FROM pg_tables
-- WHERE schemaname = 'public'
--   AND tablename IN ('user_permission_overrides', 'staff_tasks', 'staff_task_comments', 'support_tickets', 'support_ticket_messages', 'shipments', 'shipment_events')
-- ORDER BY tablename;
-- ============================================================================
