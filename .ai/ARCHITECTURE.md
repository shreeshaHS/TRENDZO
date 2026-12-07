# ARCHITECTURE.md

> **Status:** PHASES 1–4 COMPLETE + PHASE 5 PAYMENTS, GST ENGINE, INVOICES & PRODUCTION CONFIG IMPLEMENTED
> **Last Updated:** 2026-12-07

---

## 1. Unified Frontend + Supabase + Edge Functions Topology
- **Frontend:** React 18 + Vite 7 + JavaScript + Tailwind CSS 3 hosted statically on Vercel (`vercel.json`), sharing one design system (`src/styles/index.css`) and centralized env module (`src/config/env.js`, prioritizing `VITE_APP_URL`).
- **Trusted Backend (`supabase/functions/`):**
  - `_shared/cors.ts` — Origin allowlist from `ALLOWED_ORIGIN` + localhost dev origins.
  - `_shared/crypto.ts` — Constant-time Web Crypto HMAC-SHA256 verification.
  - `_shared/razorpay.ts` — Server-side Razorpay REST client (`RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`).
  - `_shared/email.ts` — Transactional SMTP / email webhook dispatcher (`SMTP_*`).
  - Endpoints: `checkout-create-order`, `razorpay-verify-payment`, `razorpay-webhook` (`verify_jwt = false` + raw-body HMAC signature check), `razorpay-refund`, `payment-reconcile`.
- **Three Portal Routes (`src/app/App.jsx`):**
  - **Customer Storefront (`/`, `/shop`, `/checkout`, `/order-success/:orderId`, `/account/orders/:id`, `/forgot-password`, ...)**
  - **Admin Panel (`/admin/login`, `/admin/*`, `/admin/payments`, `/admin/payments/:id`, `/admin/invoices`, `/admin/deliveries`, `/admin/tax-settings`, `/admin/shipping-settings`, `/admin/settings`)**
  - **Staff Panel (`/staff/login`, `/staff/*`)** — Role-scoped order/delivery/COD collection and permitted invoice access without gateway secrets or refunds.

---

## 2. GST, Payment State & Idempotency Design
- **GST Calculation (`src/lib/gst.js` + `calculate_order_pricing_preview()`):**
  - Supports **GST-Inclusive** and **GST-Exclusive** pricing via integer-paise arithmetic.
  - Allocates coupon discounts proportionally across line items with remainder correction so totals reconcile strictly.
  - Determines intra-state (`CGST` + `SGST`) vs inter-state (`IGST`) from `website_settings.platform_state` vs `customer_addresses.state`.
  - Applies configurable shipping GST when enabled.
- **Payment State Transitions & Inventory Safety:**
  - Razorpay orders reserve stock (`orders.stock_state = 'reserved'`) on creation; `confirm_razorpay_payment_tx()` atomically converts reserved stock to `order_deduction`, records `payments`, transitions order status per `auto_confirm_paid_orders`, and calls `generate_invoice_for_order()`.
  - Cancelled unpaid orders release `reserved_quantity` cleanly in `update_order_status_safe()`.
  - COD orders deduct inventory immediately (`stock_state = 'deducted'`), verify pincode/global COD eligibility on the backend, and settle `payments.status = 'paid'` + `orders.cod_collected_by` when Staff confirms delivery with `cod_collected = true`.
  - Duplicate/delayed webhooks and retries are guarded via unique `(provider, provider_event_id)` on `webhook_events` and row locks (`FOR UPDATE`).

---

## 3. Invoice Snapshots & PDF Generation
- `generate_invoice_for_order()` issues sequential FY-aware invoice numbers (`<PREFIX>/<YYYY-YY>/<NNNNN>`) under row locking (`website_settings FOR UPDATE`).
- `public.invoices` stores immutable JSONB `business_snapshot`, `customer_snapshot`, `items_snapshot`, and `tax_snapshot` guarded by `protect_invoice_snapshots()`.
- [`src/lib/invoices.js`](../src/lib/invoices.js) renders downloadable PDF invoices directly via `jsPDF` from verified `invoices` rows gated by customer/admin/staff RLS.
