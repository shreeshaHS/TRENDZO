# PROJECT_CONTEXT.md

> **Project:** Trenzo — Multi-brand, multi-category Pan-India e-commerce marketplace
> **Tagline:** Everything You Need, All in One Place.
> **Canonical Production URL (`VITE_APP_URL`):** `https://trendzo-brown.vercel.app`
> **Status:** Phases 1–4 Live; Phase 5 (Razorpay, Automatic Payment Verification, GST, Invoices, Production Config) Implemented & Ready for SQL Migration + Edge Function Secrets
> **Last Updated:** 2026-12-07

---

## 1. Source-of-Truth Hierarchy

Per `ref/MASTER_DEVELOPMENT_PROMPT.md`:
1. `ref/PROJECT_OVERVIEW.md` — business requirements and supplied project scope.
2. `ref/DESIGN (1).md` (referenced as `DESIGN.md`) — design direction and UI/UX requirements, subject to owner confirmation of brand/palette/light-theme gaps.
3. `.ai/PROJECT_CONTEXT.md` — consolidated context and constraints (this file).
4. `.ai/DECISIONS.md` — explicitly owner-approved decisions only.
5. `.ai/CURRENT_STATE.md` and `.ai/TASKS.md` — current execution status.

---

## 2. Confirmed vs. Unconfirmed Scope

### 2.1 Supplied / Confirmed Baseline (from `ref/PROJECT_OVERVIEW.md`)
- **Brand & Tagline:** Trenzo — *"Everything You Need, All in One Place."* (pending final confirmation due to workspace folder name `TRENDZO` and `SmartBuy` mention in prompt).
- **Store Model:** Multi-brand marketplace contemplating independent sellers, admin/platform sales, commission-based operation, and a hybrid approach; sellers set their own product prices.
- **Geography & Languages:** India (Pan-India); English, Hindi, and Kannada.
- **Main Categories (7):** Electronics, Wearables, Clothing and Fashion, Home Appliances, Sports and Fitness, Gaming, Furniture.
- **Themes & Design Character:** Both dark and light themes with a theme switch; premium modern, luxury-influenced, colourful and vibrant.
- **GST:** Owner states business is GST-registered; PDF GST invoices are required.
- **Customer Scope:** Email/password registration & login, email OTP verification, forgot password, profile & multiple addresses, search/browse/filter/sort, smart comparison, wishlist, cart, coupons/offers, recommendations, flash sales, limited-time offers, personalized offers, automatic coupon generation, first-order free delivery, order placement/tracking/cancellation, return/refund requests, notifications (including WhatsApp), customer support, reviews/ratings.
- **Admin & Staff Roles Identified:** Super Admin, Admin, Seller, Delivery Staff, Customer Support Staff.
- **Payments Mentioned:** COD, Razorpay (candidate only), UPI, debit/credit cards, net banking, wallet, QR code.
- **Delivery Requirements Mentioned:** Pincode serviceability, dynamic charges (pincode + order value), first-order free delivery, tracking, estimated delivery date, delivery-staff assignment, delivery confirmation.
- **Preferred Stack (Preference Only, Not Final):** React + Vite (frontend), Node.js + Express (backend), Supabase (database/platform), Vercel (frontend hosting; Express hosting undecided).

### 2.2 Evidence vs. Estimate vs. Inference Distinction (Design)
- **Observed in repository (`ref/`):**
  - [PROJECT_OVERVIEW.md](file:///c:/Users/asus/Desktop/TRENDZO/ref/PROJECT_OVERVIEW.md) (Draft v0.1).
  - [DESIGN (1).md](file:///c:/Users/asus/Desktop/TRENDZO/ref/DESIGN%20(1).md) (branded **Trenzo**, dark graphite `#0D0F12` + vivid orange `#FF6A1A` tokens).
  - [MASTER_DEVELOPMENT_PROMPT.md](file:///c:/Users/asus/Desktop/TRENDZO/ref/MASTER_DEVELOPMENT_PROMPT.md).
  - [PHASE1_ADMIN_DATABASE_DEVELOPMENT_PROMPT.md](file:///c:/Users/asus/Desktop/TRENDZO/ref/PHASE1_ADMIN_DATABASE_DEVELOPMENT_PROMPT.md) (Phase 1-only Admin Panel + consolidated `database_setup.sql` scope; React + Vite + JavaScript + Tailwind CSS + Supabase).
  - [TRENZO Gold Monogram Logo.png](file:///c:/Users/asus/Desktop/TRENDZO/ref/TRENZO%20Gold%20Monogram%20Logo.png) (gold metallic geometric `T` monogram + `TRENZO` wordmark on white background).
- **Missing from repository (`ref/`):**
  - The 3 reference screenshots cited in `DESIGN (1).md` and `MASTER_DEVELOPMENT_PROMPT.md` (TechHaven, Market Masters, Daylog) are **not present** in `ref/`, so visual claims from those screenshots cannot be independently verified from files on disk.
- **Estimates / Recommendations (not measured specs):**
  - All HEX color tokens, type scales, spacing/radius scales, breakpoints, shadows, and animation timings in `ref/DESIGN (1).md` are **proposed starting recommendations**, not measured CSS values.
  - No light-theme token palette exists yet in `ref/DESIGN (1).md`.

---

## 3. Identified Conflicts & Risks

1. **Workspace Name vs. Brand Name:** Workspace directory is `TRENDZO`, while all documents and the PNG logo use `Trenzo` / `TRENZO`.
2. **Prompt vs. Actual Design File (`SmartBuy` vs. `Trenzo`):** `MASTER_DEVELOPMENT_PROMPT.md` states `DESIGN.md` is branded `SmartBuy`, whereas the actual file `ref/DESIGN (1).md` is already branded `Trenzo` (0 occurrences of `SmartBuy`).
3. **Missing Reference Screenshots:** TechHaven, Market Masters, and Daylog screenshots are referenced but absent from `ref/`.
4. **Logo Asset vs. Overview & Palette:** `PROJECT_OVERVIEW.md` lists logo availability as "Not provided", yet `ref/TRENZO Gold Monogram Logo.png` exists. Its gold-on-white metallic style differs from the dark graphite + orange palette in `DESIGN (1).md` and needs a transparent/dark-mode variant if used on dark headers.
5. **Light Theme Gap:** Both dark and light themes are required, but `DESIGN (1).md` specifies dark-mode tokens only.
6. **Vercel + Express Architecture Risk:** Express cannot run as a persistent long-lived Node server directly on standard Vercel static/serverless hosting without adaptation (serverless functions vs. separate Node host).
7. **Unresolved Commercial/Legal Rules:** Commission rates, GST issuer (platform vs. seller), seller payouts, courier/fulfilment model, COD limits, return periods, and cancellation rules are blank and must not be invented.
