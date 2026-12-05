# ARCHITECTURE.md

> **Status:** PHASE 1 (Admin) + PHASE 2 (Customer Website) + PHASE 3 (Staff Panel & Management System) IMPLEMENTED
> **Last Updated:** 2026-12-04

---

## 1. Unified Frontend + Supabase Topology
- **Frontend:** Single React 18 + Vite 7 + JavaScript + Tailwind CSS 3 application sharing one design system (`src/styles/index.css`) and one Supabase client (`src/lib/supabase.js`).
- **Three Isolated Route Experiences:**
  - **Customer Website (`/`, `/shop`, `/search`, `/category/:slug`, `/brands`, `/brands/:slug`, `/product/:slug`, `/login`, `/register`, `/cart`, `/wishlist`, `/checkout`, `/order-success/:orderId`, `/account/*`):** Wrapped in `StoreLayout`, `CartProvider`, `WishlistProvider`, and `StoreProtectedRoute`.
  - **Staff Panel (`/staff/login`, `/staff/*`):** Wrapped in `StaffProtectedRoute` (`isAuthorizedStaff` + `isAccountActive` + granular `hasPermission`) and `StaffLayout`. Supports 5 staff-tier roles (`operations_manager`, `inventory_staff`, `order_staff`, `support_staff`, `delivery_staff`) plus optional read/admin cross-entry via active `isAuthorizedStaff`.
  - **Phase 1 Admin Panel (`/admin/*`):** Wrapped in `ProtectedRoute` (`isAuthorizedAdmin` + `hasPermission`) and `AdminLayout` — preserved and extended with staff role/override management and `/admin/staff-tasks`.
- **RBAC Resolution Precedence (`src/lib/rbac.js` + `useAuth.jsx` + `has_permission` RPC):**
  - Inactive profiles or inactive role assignments receive `[]`.
  - `super_admin` receives all permissions.
  - Otherwise: `role_permissions` + per-user `grant` overrides (`user_permission_overrides`), minus per-user `deny` overrides (`deny` > `grant` > role).
- **Trusted Business Logic Boundary:** Sensitive operations (atomic stock adjustments, validated order state transitions, shipment status + immutable event recording, coupon validation, idempotent customer checkout, role assignment, permission checks, staff member listing) execute inside `SECURITY DEFINER` PostgreSQL RPCs with RLS enforcement.

---

## 2. Phase 2 Additions (`src/`)
- `src/features/store/storeService.js` — Centralized Supabase storefront queries, search suggestions, server-side catalog filters/pagination, product detail, pincode delivery checker.
- `src/hooks/useCart.jsx` — Persistent customer DB cart (`carts` + `cart_items`) with `localStorage` guest-cart merge on login.
- `src/hooks/useWishlist.jsx` — Authenticated customer wishlist (`wishlists`).
- `src/layouts/StoreLayout.jsx` — Storefront shell and footer.
- `src/components/store/` — `ProductCard.jsx`, `StoreProtectedRoute.jsx`.
- `src/pages/store/` — 12 storefront/account pages.

---

## 3. Phase 3 Additions (`src/`)
- `src/lib/rbac.js` — Canonical role tiers (`ADMIN_ROLE_CODES`, `STAFF_ROLE_CODES`), `ORDER_TRANSITIONS`, `SHIPMENT_STATUSES`, `resolveEffectivePermissions`, `isValidOrderTransition`.
- `src/hooks/useAuth.jsx` — Dual Admin/Staff authorization (`isAuthorizedAdmin`, `isAuthorizedStaff`, `isStaffTier`, `isAccountActive`, `overrides`) with tolerance if `user_permission_overrides` table has not yet been migrated.
- `src/app/StaffProtectedRoute.jsx` — Route guard isolating `/staff/*` to active staff/authorized members and validating per-route permission codes.
- `src/layouts/StaffLayout.jsx` — Dedicated Staff Operations workspace shell with role-filtered navigation (`STAFF_NAV_GROUPS`), unread notification count, and theme toggle.
- `src/pages/StaffTasksAdminPage.jsx` — Admin `/admin/staff-tasks` controller for task assignment and tracking.
- `src/pages/staff/` — `StaffLoginPage.jsx`, `StaffDashboardPage.jsx`, `StaffTasksPage.jsx`, `StaffOrdersPage.jsx`, `StaffProductsPage.jsx`, `StaffSupportPage.jsx`, `StaffDeliveriesPage.jsx`, `StaffReportsPage.jsx`, `StaffActivityPage.jsx`, `StaffProfilePage.jsx` (plus reused `InventoryPage`, `InventoryMovementsPage`, `NotificationsPage`).
