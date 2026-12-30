# TASKS.md

> **Last Updated:** 2026-12-30

---

## Phase 4 — Auth & End-to-End Delivery

| ID | Task | Owner | Status | Notes |
| --- | --- | --- | --- | --- |
| P4-A1 | Auth `/forgot-password`, `/auth/callback` recovery, Staff temp password & mandatory change | AI | Done | Verified via Vitest & Vite build |
| P4-D1 | `database_phase4_delivery_migration.sql`, order-shipment auto-sync, Customer/Admin/Staff tracking | AI / Owner | Done & Live | Probed live on Supabase |

## Phase 5 — Razorpay Payments, GST, Invoices & Production Config

| ID | Task | Owner | Status | Notes |
| --- | --- | --- | --- | --- |
| P5-S1 | Project audit + live Supabase DB inspection | AI | Done | Confirmed Phases 1–4 live; `payments`/`invoices` missing |
| P5-S2 | Prepare `database_phase5_payments_gst_invoices.sql` | AI | Done | Additive financial tables, GST engine RPCs, invoice snapshots, RLS |
| P5-S2b | Execute `database_phase5_payments_gst_invoices.sql` in Supabase SQL Editor | Owner | Done | Executed on live project prior to Free Tier pause |
| P5-S3 | Build Edge Functions (`checkout-create-order`, `razorpay-verify-payment`, `razorpay-webhook`, `razorpay-refund`, `payment-reconcile`) | AI | Done | Deployed & hardened in Phase 7; redeploy after unpause |
| P5-S4 | Fix `VITE_APP_URL` (`env.js`), build GST engine (`gst.js`), PDF generator (`invoices.js`), Razorpay helper (`razorpay.js`) | AI | Done | Unit tested with Vitest |
| P5-S5 | Extend Customer Checkout, OrderSuccess, CustomerOrders & Admin Payments/Invoices/Settings + Staff views | AI | Done | ESLint, Vitest, Vite build & secret scan |
| P5-S6 | Unpause Supabase, run `database_phase6_return_policy.sql` & `database_phase7_security_fixes.sql`, redeploy Edge Functions, configure `EMAIL_WEBHOOK_URL` & GSTIN | Owner + AI | Pending | Requires unpausing `jaeqgzfbiazpcsmrvvra` in Supabase Dashboard |
| P6-R1 | Legal policy pages, return eligibility rules, `ReturnsPage`, `database_phase6_return_policy.sql` | AI | Done | Pending DB migration execution |
| P7-S1 | Fix audit findings (reviews/settings/coupons RLS, variant stock, expiry TTL, COD/shipment guards, webhook 500, GST credit notes, cancel order, Cart GST fix, lazy routes, compressed logo, CI) | AI | Done | Verified locally via lint, Vitest, Vite build & npm audit |
| P8-C1 | Create `database_phase8_mumbai_shipping_config.sql` (Maharashtra state code 27 + Mumbai/MH/Metro shipping zones, rules & starter pincodes) | AI | Done | Pending execution in Supabase SQL Editor after Phase 7 |
