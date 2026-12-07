# CURRENT_STATE.md

> **Last Updated:** 2026-12-07
> **Current Phase:** Phase 5 Implemented (Razorpay Payments, Auto Verification, Webhooks, Refunds, GST Engine, PDF Tax Invoices, Shipping/Business Settings & Production Env Config)

---

## Status Summary

- **Live Supabase Database (`jaeqgzfbiazpcsmrvvra.supabase.co`):** Verified Phases 1–4 SQL migrations (`database_setup.sql`, `database_phase2_migration.sql`, `database_phase3_migration.sql`, `database_phase4_delivery_migration.sql`) are **executed and live**.
- **Phase 5 Migration (`database_phase5_payments_gst_invoices.sql`):** Created and awaiting owner execution in Supabase SQL Editor (`payments` and `invoices` confirmed `404` / not yet applied on live DB).
- **Supabase Edge Functions (`supabase/functions/`):** Implemented (`checkout-create-order`, `razorpay-verify-payment`, `razorpay-webhook`, `razorpay-refund`, `payment-reconcile`); pending deployment and Razorpay/SMTP secret configuration by the owner.

## Implemented & Verified in Code
- Canonical URL `VITE_APP_URL` configured in [`src/config/env.js`](../src/config/env.js) and [`.env.example`](../.env.example).
- Integer-paise GST calculation engine ([`src/lib/gst.js`](../src/lib/gst.js)) + unit tests ([`src/lib/__tests__/gst.test.js`](../src/lib/__tests__/gst.test.js)).
- Razorpay Checkout & Edge Function client ([`src/lib/razorpay.js`](../src/lib/razorpay.js)), Checkout Razorpay/COD selector + GST summary + retry/failure flow ([`CheckoutPage.jsx`](../src/pages/store/CheckoutPage.jsx)), [`OrderSuccessPage.jsx`](../src/pages/store/OrderSuccessPage.jsx), and [`CustomerOrdersPage.jsx`](../src/pages/store/CustomerOrdersPage.jsx).
- Tax Invoice PDF generator ([`src/lib/invoices.js`](../src/lib/invoices.js)) + unit tests ([`src/lib/__tests__/invoices.test.js`](../src/lib/__tests__/invoices.test.js)).
- Admin Payments Dashboard, Transaction Details & Refunds, Webhook Logs, Tax Invoices, Tax Slab/Toggle Controls, Shipping Rule/Pincode Toggles, Business/GST/Gateway/SMTP/Production Health Settings (`PaymentsPage.jsx`, `PaymentDetailPage.jsx`, `InvoicesPage.jsx`, `OrderDetailPage.jsx`, `TaxSettingsPage.jsx`, `ShippingSettingsPage.jsx`, `WebsiteSettingsPage.jsx`).
- Staff Panel order payment status badges, COD due indicator, and permitted tax invoice access (`StaffOrdersPage.jsx`, `StaffDeliveriesPage.jsx`).

## Pending Owner Actions / External Credentials
1. Execute `database_phase5_payments_gst_invoices.sql` in Supabase SQL Editor.
2. Deploy the 5 Edge Functions (`supabase functions deploy ...`) and configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `ALLOWED_ORIGIN`, and `SMTP_*` secrets in Supabase.
3. Configure Razorpay Dashboard webhook URL (`https://<project-ref>.supabase.co/functions/v1/razorpay-webhook`) and Supabase Auth redirect URLs for `https://trendzo-brown.vercel.app`.
4. Populate registered business name, GSTIN, state, state code, and address in `/admin/settings` and review GST classifications with a qualified tax professional before switching to Live mode.
