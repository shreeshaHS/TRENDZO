# DEPLOYMENT.md

> **Last Updated:** 2026-12-03

---

## 1. Phase 1 Hosting & Environment Model
- **Frontend:** React + Vite + JavaScript + Tailwind CSS (`vite build` outputs `dist/`), suitable for Vercel static SPA hosting (configure SPA rewrite `/(.*) -> /index.html` when deploying to Vercel).
- **Database / Auth / Storage:** Supabase Cloud (`database_setup.sql`).

## 2. Environment Variables
Committed template: `.env.example` (placeholders only):
- `VITE_SUPABASE_URL` — Browser-safe Supabase project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Browser-safe Supabase publishable key (`VITE_SUPABASE_ANON_KEY` also supported as fallback).

**Local Configuration:** `.env.local` created locally (excluded from Git via `.gitignore`).
**Security Rule:** Never expose `SUPABASE_SERVICE_ROLE_KEY`, SMTP passwords, or payment secrets in `VITE_*` variables or commit `.env` / `.env.local` to Git.

## 3. Remaining Manual Setup Checklist
1. Execute `database_setup.sql` in Supabase Dashboard → SQL Editor (if not already run).
2. Run Section 31 verification queries to confirm tables, RLS, policies, buckets, and seeds.
3. Create first Super Admin user in Supabase Dashboard → Authentication → Users and promote via Section 32 SQL snippet.
4. Run `npm run dev` to launch the Admin Panel locally.
