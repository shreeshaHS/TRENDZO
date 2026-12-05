# DATABASE_SCHEMA.md

> **Status:**
> - `database_setup.sql` (Phase 1) — Executed by owner in Supabase.
> - `database_phase2_migration.sql` (Phase 2 Additive Migration) — Created for owner execution.
> - `database_phase3_migration.sql` (Phase 3 Staff Panel Additive Migration) — **CREATED / PENDING OWNER EXECUTION**.
> **Last Updated:** 2026-12-04

---

## Phase 3 Schema Gaps & Additive Migration (`database_phase3_migration.sql`)

Inspecting Phase 1 & Phase 2 schemas revealed the following gaps for **Phase 3 Staff Panel & Management**:

1. **Staff Roles & `is_staff_tier` Flag:**
   - Phase 1 `roles.code` `CHECK` constraint excluded `operations_manager`, `inventory_staff`, `order_staff`, and `has_permission()` only checked `r.is_admin_tier = true`.
   - Added `roles.is_staff_tier` (`boolean`), expanded `roles_code_check`, seeded `operations_manager`, `inventory_staff`, `order_staff` (alongside `support_staff` and `delivery_staff`), and updated `has_permission()` + `is_staff_or_admin()`.
2. **Granular Staff Permissions & Per-User Overrides:**
   - Added 16 permissions (`staff_dashboard.read`, `orders.assign`, `orders.cancel`, `support.*`, `delivery.*`, `tasks.*`, `reports.*`, `staff_admin.*`).
   - Added `user_permission_overrides` (`effect: 'grant' | 'deny'`) evaluated in `has_permission()` with strict precedence: `super_admin` -> explicit `deny` -> explicit `grant` -> `role_permissions`.
3. **Order Assignment & State Transition Guard:**
   - Added `orders.assigned_staff_id` + `orders.assigned_at` and `assign_order_to_staff(...)` RPC.
   - Strengthened `update_order_status_safe(...)` to enforce valid transitions across `order_status_enum` and separate `orders.cancel` permission.
4. **Staff Operational Tables (All RLS-Protected):**
   - `staff_tasks` & `staff_task_comments` (Admin/manager creates & assigns; staff updates own tasks).
   - `support_tickets` & `support_ticket_messages` (`is_internal_note` keeps internal staff notes hidden from customers).
   - `shipments` & immutable `shipment_events` (`get_my_assigned_deliveries()` & `update_shipment_status_safe()` restrict Delivery Staff strictly to assigned shipments and minimal delivery address info).
5. **Audit & Notification Isolation:**
   - `audit_logs` SELECT allows `audit.read` (Admins) OR `is_staff_or_admin() AND actor_id = auth.uid()` (Staff see only their own activity).
   - `notifications` policies updated to `is_staff_or_admin()`.
