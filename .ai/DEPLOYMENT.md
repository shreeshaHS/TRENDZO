# DEPLOYMENT.md — TRENDZO Production & Environment Guide

> **Last Updated:** 2026-12-30
> **Hosting:** Vercel (Frontend SPA) + Supabase Cloud (PostgreSQL, Auth, Storage, Edge Functions) + Razorpay

---

## 1. Canonical Public Website URL
- **Canonical URL Variable:** `VITE_APP_URL`
- Resolved centrally via [`src/config/env.js`](../src/config/env.js) (`getAppUrl()` / `getAuthRedirectUrl()`), trailing-slash normalized, with `VITE_SITE_URL` and `window.location.origin` fallbacks for local development.
- Configured Vercel origin (from `.env.local`): `https://trendzo-brown.vercel.app`

---

## 2. Environment Variables (Use Placeholders Here — Never Commit Secrets)

### 2.1 Frontend (Vercel & `.env.local` — Browser-Safe `VITE_*` Only)
```dotenv
VITE_APP_URL=https://trendzo-brown.vercel.app
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-supabase-publishable-key>
```
> **Security Rule:** NEVER place `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, or `SMTP_PASSWORD` in any `VITE_*` variable.

### 2.2 Backend (Supabase Edge Function Secrets — Server-Only)
Set via Supabase Dashboard → **Edge Functions → Secrets** (or `supabase secrets set`):
```dotenv
SUPABASE_URL=https://<your-project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<your-supabase-service-role-key>
SUPABASE_ANON_KEY=<your-supabase-anon-or-publishable-key>

ALLOWED_ORIGIN=https://trendzo-brown.vercel.app
ALLOWED_ORIGINS=https://trendzo-brown.vercel.app

RAZORPAY_KEY_ID=<rzp_test_or_live_key_id>
RAZORPAY_KEY_SECRET=<rzp_test_or_live_key_secret>
RAZORPAY_WEBHOOK_SECRET=<your_razorpay_webhook_secret>

SMTP_HOST=<smtp-host>
SMTP_PORT=465
SMTP_USER=<smtp-username>
SMTP_PASSWORD=<smtp-password>
SMTP_SENDER_NAME=TRENDZO
SMTP_SENDER_EMAIL=<verified-sender-email>
# Recommended on Supabase Edge Functions (ports 25/587 are blocked by default):
# EMAIL_WEBHOOK_URL=https://<relay-endpoint>
```

---

## 3. Database Migrations Checklist
Live verification against `jaeqgzfbiazpcsmrvvra.supabase.co` on 2026-12-07 confirmed:
1. `database_setup.sql` (Phase 1) — **Executed & Verified Live**
2. `database_phase2_migration.sql` (Phase 2 Storefront & Checkout) — **Executed & Verified Live**
3. `database_phase3_migration.sql` (Phase 3 Staff Operations & RBAC) — **Executed & Verified Live**
4. `database_phase4_delivery_migration.sql` (Phase 4 Delivery Sync & Tracking) — **Executed & Verified Live**
5. `database_phase5_payments_gst_invoices.sql` (Phase 5 Razorpay Payments, GST Engine, Invoices & Settings) — **Executed Live**
6. `database_phase6_return_policy.sql` (Phase 6 Return Policy Settings & Return Requests) — **PENDING EXECUTION** (after unpausing Supabase project `jaeqgzfbiazpcsmrvvra`)
7. `database_phase7_security_fixes.sql` (Phase 7 Security, RLS, Stock/Coupon Expiry, Unlisted Pincode, Credit Notes & Hardening) — **PENDING EXECUTION** (run immediately after Phase 6)
8. `database_phase8_mumbai_shipping_config.sql` (Phase 8 Mumbai / Maharashtra Origin State & Shipping Zones/Rules/Pincodes) — **PENDING EXECUTION** (run after Phase 7)

---

## 4. Supabase Auth Dashboard Configuration
In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL:** `https://trendzo-brown.vercel.app`
- **Additional Redirect URLs:**
  - `https://trendzo-brown.vercel.app/auth/callback`
  - `https://trendzo-brown.vercel.app/auth/callback?**`
  - `https://trendzo-brown.vercel.app/forgot-password`
  - `http://localhost:5173/auth/callback`
  - `http://localhost:5173/auth/callback?**`

---

## 5. Supabase Edge Function Deployment & CORS
Deploy the 5 Edge Functions from repo root (`supabase/config.toml` already configures `verify_jwt = true` for user/admin endpoints and `verify_jwt = false` for `razorpay-webhook`):
```bash
supabase functions deploy checkout-create-order
supabase functions deploy razorpay-verify-payment
supabase functions deploy razorpay-refund
supabase functions deploy payment-reconcile
supabase functions deploy razorpay-webhook --no-verify-jwt
```
- **CORS:** [`supabase/functions/_shared/cors.ts`](../supabase/functions/_shared/cors.ts) restricts `Access-Control-Allow-Origin` to `ALLOWED_ORIGIN` (`https://trendzo-brown.vercel.app`) plus localhost dev origins (`http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:4173`) — no wildcard `*` on payment/admin routes.

---

## 6. Razorpay Test & Live Configuration
1. **Test Mode Verification First:** Configure `RAZORPAY_KEY_ID` (`rzp_test_*`), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in Supabase Secrets and set **Razorpay Mode = Test Mode** in `/admin/settings`.
2. **Webhook Endpoint in Razorpay Dashboard → Webhooks:**
   - **Webhook URL:** `https://<your-project-ref>.supabase.co/functions/v1/razorpay-webhook`
   - **Secret:** Matches `RAZORPAY_WEBHOOK_SECRET`
   - **Subscribe to Events:** `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `qr_code.credited`, `refund.created`, `refund.processed`, `refund.failed`
3. **Go-Live Cutover:** Only after owner signs off test transactions, GST classifications/GSTIN/registered state, and SMTP sender:
   - Swap `RAZORPAY_KEY_ID` (`rzp_live_*`), `RAZORPAY_KEY_SECRET`, and live `RAZORPAY_WEBHOOK_SECRET`.
   - Switch **Razorpay Mode = Live** in `/admin/settings` and run **Check Backend Health** to confirm status flags.

---

## 7. Production Verification & Rollback Checklist
1. Verify Signup, Email Verification, Login, Forgot Password, and `/auth/callback` redirects on `https://trendzo-brown.vercel.app`.
2. Verify `/admin/settings` **Check Backend Health** shows green status for Razorpay Key ID, Key Secret, Webhook Secret, and SMTP.
3. Run a **Razorpay Test Mode** checkout (UPI/card test), failure/cancel retry, webhook delivery (`webhook_events`), refund (`razorpay-refund`), and tax invoice PDF download.
4. Test COD order placement -> Staff delivery confirmation (`cod_collected = true`) -> auto order `paid` sync + invoice issuance.
5. **Rollback:** Disable Razorpay/COD toggles immediately in `/admin/settings` (`razorpay_enabled = false` / `cod_enabled = false`) without dropping any historical orders, payments, or invoices.
