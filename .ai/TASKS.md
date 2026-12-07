# TASKS.md

> **Last Updated:** 2026-12-07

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
| P5-S2b | Execute `database_phase5_payments_gst_invoices.sql` in Supabase SQL Editor | Owner | Pending | Required before live Edge Function checkout/verify calls |
| P5-S3 | Build Edge Functions (`checkout-create-order`, `razorpay-verify-payment`, `razorpay-webhook`, `razorpay-refund`, `payment-reconcile`) | AI | Done | Deploy via Supabase CLI + configure secrets |
| P5-S4 | Fix `VITE_APP_URL` (`env.js`), build GST engine (`gst.js`), PDF generator (`invoices.js`), Razorpay helper (`razorpay.js`) | AI | Done | Unit tested with Vitest |
| P5-S5 | Extend Customer Checkout, OrderSuccess, CustomerOrders & Admin Payments/Invoices/Settings + Staff views | AI | Done | ESLint, Vitest, Vite build & secret scan |
| P5-S6 | Deploy Edge Functions, configure Razorpay Test keys & webhook, run live E2E test transactions | Owner + AI | Pending | Requires owner Razorpay Test credentials & Supabase CLI deploy |
