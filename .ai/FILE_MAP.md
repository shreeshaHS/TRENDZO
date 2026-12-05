# FILE_MAP.md

> **Last Updated:** 2026-12-04
> **Workspace Root:** `c:\Users\asus\Desktop\TRENDZO`

---

## Database SQL Files
- `database_setup.sql` — Phase 1 consolidated setup (executed by owner)
- `database_phase2_migration.sql` — Phase 2 additive migration (**PENDING OWNER EXECUTION**)
- `database_phase3_migration.sql` — Phase 3 additive migration (**PENDING OWNER EXECUTION**)

## Phase 2 Customer Website Files (`src/`)
- `src/features/store/storeService.js` — Storefront catalog, search, product detail, pincode & coupon queries
- `src/features/store/__tests__/storeService.test.js` — Unit tests for product summary, variant stock & reviews
- `src/hooks/useCart.jsx` — DB-persisted cart + guest cart merge
- `src/hooks/useWishlist.jsx` — Authenticated wishlist state
- `src/layouts/StoreLayout.jsx` — Storefront shell
- `src/components/store/ProductCard.jsx` — Reusable product card
- `src/components/store/StoreProtectedRoute.jsx` — Customer auth route guard
- `src/pages/store/HomePage.jsx` — Dynamic marketplace homepage
- `src/pages/store/CatalogPage.jsx` — Shop, Category/Subcategory & Search Results
- `src/pages/store/BrandsDirectoryPage.jsx` — Brand directory & brand product page
- `src/pages/store/ProductDetailPage.jsx` — Product detail, gallery, variants, GST, pincode checker, reviews
- `src/pages/store/CustomerAuthPages.jsx` — Customer `/login` & `/register`
- `src/pages/store/WishlistPage.jsx` — Wishlist management & Move to Cart
- `src/pages/store/CartPage.jsx` — Cart management & trusted coupon application
- `src/pages/store/CheckoutPage.jsx` — Address selection & atomic `place_customer_order` RPC
- `src/pages/store/OrderSuccessPage.jsx` — Order confirmation summary
- `src/pages/store/AccountPage.jsx` — Profile management & quick account links
- `src/pages/store/AddressesPage.jsx` — Delivery address CRUD & default selector
- `src/pages/store/CustomerOrdersPage.jsx` — Order history & tracking timeline detail

## Phase 3 Staff Panel & Admin Staff-Management Files (`src/`)
- `src/lib/rbac.js` — Role tier constants, order transition map, shipment statuses, permission resolver
- `src/lib/__tests__/rbac.test.js` — Unit tests for `resolveEffectivePermissions` and `isValidOrderTransition`
- `src/hooks/useAuth.jsx` — Updated with Staff-tier auth, active status enforcement & per-user permission overrides
- `src/config/navigation.js` — Added `STAFF_NAV_GROUPS` and `/admin/staff-tasks`
- `src/layouts/PageHeader.jsx` — Context-aware root breadcrumb (`/staff` vs `/admin`)
- `src/layouts/StaffLayout.jsx` — Staff workspace shell with permission-filtered sidebar
- `src/app/StaffProtectedRoute.jsx` — Staff workspace route & permission guard
- `src/app/App.jsx` — Wired `/admin/staff-tasks`, `/staff/login`, and `/staff/*` routes
- `src/pages/AdminUsersPage.jsx` — Extended with staff-tier role filtering, profile/suspend edits, password reset trigger, permission overrides, and staff tasks/activity inspection
- `src/pages/RolesPage.jsx` — Extended to display and edit permissions across both Admin-tier and Staff-tier roles
- `src/pages/StaffTasksAdminPage.jsx` — Admin `/admin/staff-tasks` assignment & monitoring page
- `src/pages/staff/StaffLoginPage.jsx` — Dedicated `/staff/login` authentication gate
- `src/pages/staff/StaffDashboardPage.jsx` — Permission-scoped Staff operational overview
- `src/pages/staff/StaffTasksPage.jsx` — Assigned task lifecycle (`Start`, `Complete`) & task comments
- `src/pages/staff/StaffOrdersPage.jsx` — Staff order queue, validated transitions (`update_order_status_safe`), and fulfillment assignment (`assign_order_to_staff`)
- `src/pages/staff/StaffProductsPage.jsx` — Non-cost product catalog view & limited catalog updates
- `src/pages/staff/StaffSupportPage.jsx` — Customer support ticket queue, customer/internal replies, status updates & ticket assignment
- `src/pages/staff/StaffDeliveriesPage.jsx` — Shipment assignment, tracking timeline & validated status updates (`update_shipment_status_safe`)
- `src/pages/staff/StaffReportsPage.jsx` — Personal operational counts, `reports.read` team summary, and `reports.export` safe CSV download
- `src/pages/staff/StaffActivityPage.jsx` — Staff member's own immutable `audit_logs` history (`actor_id = user.id`)
- `src/pages/staff/StaffProfilePage.jsx` — Staff profile preferences, password reset trigger & read-only RBAC/override summary

*(Phase 1 Admin pages remain intact in `src/pages/`, `src/layouts/AdminLayout.jsx`, and `src/app/ProtectedRoute.jsx`.)*
