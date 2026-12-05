# DECISIONS.md

> **Rule:** Record ONLY explicitly owner-approved decisions here.
> **Last Updated:** 2026-12-03

---

## Approved Decisions (2026-12-03 — Owner Confirmed)

1. **DEC-001 — Brand Identity, Palette, Logo & Theme:**
   - Brand name: **Trenzo** (with tagline *"Everything You Need, All in One Place."*).
   - Design direction: Adapt `ref/DESIGN (1).md` (**Graphite `#0D0F12` / `#15191E` / `#1C2229` + Vivid Orange `#FF6A1A`**) as the core palette.
   - Logo: Use `ref/TRENZO Gold Monogram Logo.png` adapted cleanly for dark/light headers (plus crisp header mark/wordmark styling).
   - Theme: **Dark theme default**, paired with a **WCAG AA Light theme** and persistent theme switcher.
2. **DEC-002 — Phase 1 Stack & Architecture:**
   - **Supabase-direct** from **React + Vite + JavaScript + Tailwind CSS** using Supabase Auth + PostgreSQL RLS.
   - No Node.js/Express server in Phase 1; zero `SUPABASE_SERVICE_ROLE_KEY` in client code.
   - Admin account invitations/creation handled via manual Supabase Dashboard invitation / optional Edge Function + SQL role assignment, never via public signup or browser service-role keys.
3. **DEC-003 — Supabase Storage Access:**
   - **Public-read** Storage buckets for catalog product images, brand logos, and promotional banners, with **admin-only write/update/delete** enforced via `storage.objects` RLS policies.
4. **DEC-004 — Sellers, Suppliers/Dealers & Inventory Model:**
   - Keep **Marketplace Sellers (`sellers`)**, **Procurement Suppliers/Dealers (`suppliers`)**, and **Brands (`brands`)** as separate normalized entities.
   - Purchase orders (POs) and goods-received notes (GRNs) remain excluded from Phase 1.
   - Track inventory **per product variant** in a **single default location** (`inventory_locations` table included for clean future multi-warehouse expansion), with **negative stock blocked** and an **immutable `inventory_movements` ledger** updated atomically via RPC.
5. **DEC-005 — Admin Permissions & Order Statuses:**
   - **Super Admin-only** authority to create/edit/deactivate Admin accounts and modify role permissions.
   - **One primary role per user** enforced via `user_roles`.
   - Standard order status set: `pending`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled`, `returned`.
6. **DEC-006 — Phase 1 Scope & Execution Authorization:**
   - Authorized to proceed through **Step C to Step H**: produce consolidated `database_setup.sql` (seeding the 7 root categories only; no invented subcategories; defer PDF GST invoice generation past Phase 1) and build the full Phase 1 Admin Panel.

---

## Pending Post-Phase 1 Decisions
- Subcategories under the 7 main categories, seller onboarding/moderation rules, commission %, payout schedule, payment gateway (Razorpay candidate), pincode data source & shipping formula, GST invoice issuer (platform vs. seller) & HSN mappings, and Hindi/Kannada translation copy (for Phases 2–5).
