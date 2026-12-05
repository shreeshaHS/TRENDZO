# BUGS_AND_ISSUES.md

> **Last Updated:** 2026-12-03

---

## Reference Conflicts, Missing Assets & Architectural Risks

| ID | Category | Description & Reproduction | Impact | Status | Proposed Resolution |
| --- | --- | --- | --- | --- | --- |
| ISS-001 | Missing Files | Three visual reference screenshots cited in `ref/DESIGN (1).md` and prompts (TechHaven, Market Masters, Daylog) are absent from `ref/`. | Visual composition details in `DESIGN (1).md` cannot be cross-checked against actual images. | Open | Owner supplies screenshots or confirms proceeding solely with `DESIGN (1).md` text specs. |
| ISS-002 | Filename Mismatch | Prompts expect `ref/DESIGN.md`, while actual disk file is `ref/DESIGN (1).md`. | Minor path/reference mismatch. | Open | Keep `ref/` read-only or rename `DESIGN (1).md` -> `DESIGN.md` with owner permission. |
| ISS-003 | Document Conflict | Both `MASTER_DEVELOPMENT_PROMPT.md` and `PHASE1_ADMIN_DATABASE_DEVELOPMENT_PROMPT.md` state `DESIGN.md` is branded `SmartBuy`, whereas `ref/DESIGN (1).md` is already branded `Trenzo` (0 occurrences of `SmartBuy`). Workspace folder is named `TRENDZO`. | Rebranding stop-gate appears already reflected in `DESIGN (1).md`, though folder spelling differs (`TRENDZO` vs `Trenzo`). | Open (Awaiting Confirmation) | Owner confirms `Trenzo` spelling and `DESIGN (1).md` adaptation. |
| ISS-004 | Logo & Palette Conflict | `PROJECT_OVERVIEW.md` says Logo: "Not provided", yet `ref/TRENZO Gold Monogram Logo.png` exists (metallic gold on solid white background), while `DESIGN (1).md` proposes dark graphite (`#0D0F12`) + orange (`#FF6A1A`). | White-background PNG clashes on dark headers; gold vs. orange primary accent must be harmonized. | Open (Awaiting Confirmation) | Owner confirms logo usage, transparent/dark variant, and final accent palette. |
| ISS-005 | Incomplete Design Spec | Dark + light themes with theme switch are required, but `DESIGN (1).md` defines dark-mode tokens only and no default theme. | Light-theme tokens and default theme cannot be finalized without approval. | Open | Owner confirms default theme and approves generating WCAG AA light-theme tokens. |
| ISS-006 | Stack Conflict | `PROJECT_OVERVIEW.md` & Master Prompt include **Node.js + Express**, while `PHASE1_ADMIN_DATABASE_DEVELOPMENT_PROMPT.md` specifies **React + Vite + JavaScript + Tailwind CSS + Supabase** without Express. Also Master Prompt assumed TypeScript (`packages/shared`), whereas Phase 1 explicitly specifies **JavaScript**. | Direct browser-to-Supabase cannot use `SUPABASE_SERVICE_ROLE_KEY` (affects admin user invitation/creation). | Open (Awaiting Confirmation) | Owner chooses Supabase-direct (+ Edge Function/manual invite) vs. keeping Express backend, and confirms JS vs. TS. |
| ISS-007 | Entity Terminology | Phase 1 introduces **Dealer/Supplier** management alongside **Marketplace Seller** and **Brand**. | Risk of conflating procurement suppliers with marketplace sellers or brands. | Open (Awaiting Confirmation) | Keep `sellers`, `suppliers`, and `brands` separate unless owner defines overlap; omit PO/GRN unless approved. |
| ISS-008 | Repo Hygiene | No `.git` repository is initialized in `c:\Users\asus\Desktop\TRENDZO`. | No commit/rollback history yet. | Open | Run `git init` and add `.gitignore` at the start of implementation. |
| ISS-009 | Unresolved Business Rules | Subcategories, inventory ownership/warehouses, product moderation/variants, MRP/discount policies, GSTIN/HSN/invoice issuer, Super Admin vs. Admin permissions, order statuses, and shipping/pincode rules are unconfirmed. | Blocks finalizing `database_setup.sql` constraints and module logic without inventing rules. | Open | Resolve via Phase 1 Clarification Gate before Step C/D. |
