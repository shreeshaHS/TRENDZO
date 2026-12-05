# TASKS.md

> **Last Updated:** 2026-12-04

---

## Phase 2 — Customer Website

| ID | Task | Owner | Status | Notes |
| --- | --- | --- | --- | --- |
| P2-S1 | Inspect Phase 1 codebase & SQL; prepare `database_phase2_migration.sql` | AI | Done | Additive, non-destructive SQL migration created |
| P2-S1b | Execute `database_phase2_migration.sql` in Supabase SQL Editor | Owner | Pending | Required for public browsing, carts, wishlists, reviews & `place_customer_order` |
| P2-S2..S8 | Build Customer Storefront, Auth, Cart, Checkout, Orders & `.ai/` docs | AI | Done | Verified via ESLint, Vitest, Vite build & secret scan |

## Phase 3 — Staff Panel & Management System

| ID | Task | Owner | Status | Notes |
| --- | --- | --- | --- | --- |
| P3-S1 | Inspect Phase 1 & Phase 2 code + SQL; design & write `database_phase3_migration.sql` + update `DATABASE_SCHEMA.md` | AI | Done | Additive SQL migration (`user_permission_overrides`, `staff_tasks`, `staff_task_comments`, `support_tickets`, `support_ticket_messages`, `shipments`, `shipment_events`, RPCs & RLS) |
| P3-S1b | Execute `database_phase3_migration.sql` in Supabase SQL Editor (after `database_phase2_migration.sql`) | Owner | Pending | Required for staff-tier `has_permission`, overrides, tasks, tickets, shipments & `orders.assigned_staff_id` |
| P3-S2 | Upgrade RBAC (`src/lib/rbac.js`, `useAuth.jsx`, `StaffProtectedRoute.jsx`) & Admin Staff/Role/Task controls (`AdminUsersPage.jsx`, `RolesPage.jsx`, `StaffTasksAdminPage.jsx`) | AI | Done | Preserves Admin & Customer boundaries |
| P3-S3 | Build `StaffLayout`, `StaffLoginPage`, `StaffDashboardPage`, `StaffOrdersPage`, `StaffProductsPage`, `StaffSupportPage`, `StaffDeliveriesPage` | AI | Done | Zero seller/payment logic; non-cost catalog access |
| P3-S4 | Build `StaffTasksPage`, `StaffReportsPage`, `StaffActivityPage`, `StaffProfilePage`; wire `/staff/*` & `/admin/staff-tasks` in `App.jsx` & `PageHeader.jsx` | AI | Done | Reuses `InventoryPage`, `InventoryMovementsPage`, `NotificationsPage` |
| P3-S5 | Add `src/lib/__tests__/rbac.test.js`, run ESLint + Vitest + Vite build + secret scan, update `.ai/` docs | AI | Done | Live Supabase/browser test awaits `P3-S1b` |
