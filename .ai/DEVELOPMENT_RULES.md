# DEVELOPMENT_RULES.md

> **Last Updated:** 2026-12-03

---

## 1. Mandatory Process Rules
1. Follow source-of-truth order: `ref/PROJECT_OVERVIEW.md` -> `ref/DESIGN (1).md` -> `.ai/PROJECT_CONTEXT.md` -> `.ai/DECISIONS.md` -> `.ai/CURRENT_STATE.md` & `.ai/TASKS.md`.
2. Never invent commercial rates, GST tax percentages, commission percentages, shipping slabs, return periods, or legal claims. Ask the owner and record approved rules in `.ai/DECISIONS.md`.
3. Never silently resolve conflicting documents; log conflicts in `.ai/BUGS_AND_ISSUES.md` and ask the owner.
4. Work phase by phase (Phases 1–6). At each phase boundary, run verification, update all `.ai/` docs, report in the 10-point phase format, and wait for owner sign-off unless explicitly told to continue.
5. Never claim a file was read or a test passed unless directly observed in tool output. Distinguish `not run`, `blocked`, `failed`, and `passed`.

## 2. Architecture & Code Quality Rules
- Keep functions small, cohesive, and single-purpose with early returns and shallow nesting.
- Share types and Zod validation schemas via `packages/shared` (if monorepo approved) rather than duplicating contracts.
- Never trust client-supplied totals, prices, discounts, tax amounts, shipping fees, or user roles.
- Enforce authorization on the server AND via Supabase RLS.
- Wrap multi-step order, inventory, payment, and refund state changes in database transactions.
- Require idempotency keys for payment callbacks, webhooks, and retryable order actions.
- Log sensitive admin/staff actions to `audit_logs`; never log passwords, OTPs, JWTs, secrets, or raw card/payment data.

## 3. UI & Accessibility Rules
- Maintain design tokens as the single source of truth; avoid hardcoded one-off colors/spacing.
- Implement loading, empty, error, success, and disabled states for every data-driven view and form.
- Do not rely on hover alone for essential actions (touch parity required).
- Respect `prefers-reduced-motion` and target WCAG 2.2 AA contrast, keyboard navigation, and accessible labels.
- Never fabricate metrics, testimonials, ratings, or payment/security badges.
