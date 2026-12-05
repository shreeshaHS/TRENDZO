# TESTING.md

> **Last Updated:** 2026-12-05

---

## 1. Verified Local Checks (Run After Final Edit)

| Check | Command | Outcome | Notes |
| --- | --- | --- | --- |
| ESLint | `npm run lint` | **Passed** (exit 0) | 0 errors, 5 pre-existing fast-refresh warnings (`Badge.jsx`, `useAuth.jsx`, `useCart.jsx`, `useToast.jsx`, `useWishlist.jsx`) |
| Unit & Scope Tests | `npm test` (`vitest run`) | **Passed** (exit 0) | 4 test files, **22/22 tests passed** (`rbac.test.js` 7/7, `validators.test.js` 7/7, `scope.test.js` 2/2, `storeService.test.js` 6/6) |
| Production Build | `npm run build` (`vite build`) | **Passed** (exit 0) | 1,721 modules transformed; `dist/assets/index-CPFfxhof.js` 831.24 kB |
| Client Bundle Secret & Gateway Scan | `Select-String -Path "dist\assets\*.js" -Pattern "service_role\|rzp_live\|razorpay"` | **Passed** (0 matches) | Verified no secrets or payment gateway tokens in built client bundle |

## 2. Live Supabase & Browser Checks (Pending SQL Migration Execution)

| Check | Status | Blocker / Next Step |
| --- | --- | --- |
| `database_phase2_migration.sql` execution | **PENDING OWNER EXECUTION** | Owner runs `database_phase2_migration.sql` in Supabase SQL Editor |
| `database_phase3_migration.sql` execution | **PENDING OWNER EXECUTION** | Owner runs `database_phase3_migration.sql` after Phase 2 migration and verifies Section 10 output |
| Live Staff Login, Role/Override RBAC, Tasks, Support Tickets, Deliveries, Orders & RLS Isolation | `not run` | Pending `database_phase2_migration.sql` and `database_phase3_migration.sql` execution |
| Phase 1 Admin & Phase 2 Customer Regression (in browser) | `not run` | Pending live verification after migrations |
