# TESTING.md

> **Last Updated:** 2026-12-30

---

## 1. Verified Local Checks (Run After Final Edit)

| Check | Command | Outcome | Notes |
| --- | --- | --- | --- |
| ESLint | `npm run lint` | **Passed** (exit 0) | 0 errors, 5 pre-existing fast-refresh warnings (`Badge.jsx`, `useAuth.jsx`, `useCart.jsx`, `useToast.jsx`, `useWishlist.jsx`) |
| Unit & Scope Tests | `npm test` (`vitest run`) | **Passed** (exit 0) | 10 test files, **49/49 tests passed** (`rbac.test.js` 10, `validators.test.js` 9, `storeService.test.js` 7, `returns.test.js` 6, `gst.test.js` 5, `analytics.test.js` 3, `categorySpecifications.test.js` 3, `delivery.test.js` 3, `scope.test.js` 2, `invoices.test.js` 1) |
| Production Build | `npm run build` (`vite build`) | **Passed** (exit 0) | 1,987 modules transformed; `dist/assets/index-Y1LVdSO2.js` **148.65 kB** (40.01 kB gzipped), `Charts-CPP0OHPz.js` **12.68 kB**, 0 chunk-size warnings |
| Client Bundle Secret Scan | `Select-String -Path "dist\assets\*.js" -Pattern "service_role\|rzp_live\|RAZORPAY_KEY_SECRET\|RAZORPAY_WEBHOOK_SECRET\|SMTP_PASSWORD"` | **Passed** (0 matches) | Verified no secrets or backend credentials in built client bundle |
| Dependency Audit | `npm audit` | **Passed** (exit 0) | **0 vulnerabilities** (`vitest` upgraded to `^4.1.12`) |

---

## 2. Live Supabase & External Checks (Pending Owner Actions)

| Check | Status | Blocker / Next Step |
| --- | --- | --- |
| Unpause Supabase project `jaeqgzfbiazpcsmrvvra` | **PENDING OWNER ACTION** | Restore paused Free Tier project in Supabase Dashboard |
| `database_phase6_return_policy.sql` execution | **PENDING OWNER EXECUTION** | Run in Supabase SQL Editor after unpausing |
| `database_phase7_security_fixes.sql` execution | **PENDING OWNER EXECUTION** | Run in Supabase SQL Editor immediately after Phase 6 |
| Edge Functions redeploy (`checkout-create-order`, `razorpay-verify-payment`, `razorpay-refund`, `payment-reconcile`, `razorpay-webhook`) | **PENDING REDEPLOY** | Redeploy updated functions after unpausing Supabase |
| Business GSTIN / state / shipping pincodes / `EMAIL_WEBHOOK_URL` | **PENDING CONFIGURATION** | Populate real business details in `/admin/settings` and set HTTP email relay secret |
| Live E2E Checkout, Webhook, Cancellation, Return & Credit Note Verification | `not run` | Run after unpausing, migrating DB, and redeploying Edge Functions |
