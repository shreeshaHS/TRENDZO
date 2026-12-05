# TRENZO — MASTER DEVELOPMENT PROMPT

> **Purpose:** Give this document to an AI coding agent as the primary development instruction for Trenzo.
> **Status:** Planning handoff only. No implementation has been started by this document.
> **Required first action:** Inspect the actual repository and its `ref/` folder before changing anything.

---

## 1. Role and operating mandate

Act as a senior full-stack architect, product engineer, database designer, UI engineer, security engineer and QA lead. Build **Trenzo**, a multi-brand, multi-category e-commerce marketplace, in small verified phases.

Do not rush into implementation. First inspect the repository, reference files, existing code, package manifests, environment examples, database migrations and deployment configuration. Preserve working code unless a change is necessary and explained.

Use these project documents as the source of truth, in this order:

1. `PROJECT_OVERVIEW.md` — business requirements and supplied project scope.
2. `DESIGN.md` — design direction and UI/UX requirements, after resolving the brand-name mismatch described below.
3. `.ai/PROJECT_CONTEXT.md` — consolidated context and constraints.
4. `.ai/DECISIONS.md` — decisions explicitly approved by the project owner.
5. `.ai/CURRENT_STATE.md` and `.ai/TASKS.md` — current execution status.

If documents conflict, do not silently choose one. Record the conflict in `.ai/BUGS_AND_ISSUES.md` or `.ai/DECISIONS.md`, explain the impact, and ask for owner confirmation before implementing the affected behavior.

## 2. Project identity and confirmed scope

- Brand: **Trenzo**
- Tagline: **Everything You Need, All in One Place.**
- Store: multi-brand marketplace.
- Geography: India, Pan-India.
- Languages requested: English, Hindi and Kannada.
- Main categories:
  1. Electronics
  2. Wearables
  3. Clothing and Fashion
  4. Home Appliances
  5. Sports and Fitness
  6. Gaming
  7. Furniture
- Theme preference: dark and light themes with a theme switch.
- Design character: premium modern, luxury-influenced, colourful and vibrant.
- Business model elements: multiple independent sellers, admin/platform sales, commission-based marketplace and a hybrid approach.
- Seller pricing: sellers set their own product prices.
- GST: owner states business is GST-registered; GST invoices required in PDF format.
- Preferred stack: React + Vite, Node.js + Express, Supabase, Vercel. Treat this as a preference, not a fully approved deployment architecture.

### Requested customer capabilities

- Email/password registration and login.
- Email OTP verification.
- Forgot password.
- Customer profile and multiple delivery addresses.
- Product search, category/subcategory browsing, filters and sorting.
- Product comparison and wishlist.
- Cart, coupons/offers and product recommendations.
- Order placement, tracking and cancellation.
- Return/refund requests.
- Notifications and customer support.
- Reviews and ratings.
- Special requests: smart product comparison, personalized offers, flash sales, limited-time offers and first-order free delivery.

### Requested admin capabilities

- Admin dashboard.
- Customer and seller management/approval.
- Delivery staff management.
- Product, category/subcategory and inventory management.
- Order and payment management.
- Coupon/discount and commission management.
- Reports and analytics.
- Banners/promotions and website content/settings.
- Review and return/refund management.
- Low-stock notifications and advanced analytics.

### Requested staff roles

- Super Admin
- Admin
- Seller
- Delivery Staff
- Customer Support Staff

Separate dashboards and exact permissions are not yet confirmed.

### Requested payment and delivery capabilities

Payment methods mentioned: COD, Razorpay, UPI, debit/credit cards, net banking, wallet and QR code. Razorpay is a candidate, not a final approved gateway.

Delivery requirements mentioned: pincode serviceability, dynamic charges based on pincode and order value, first-order free delivery, delivery tracking, estimated delivery date, delivery-staff assignment and delivery confirmation. The fulfilment model and courier partner are not selected.

### Technical preferences

- Frontend: React + Vite.
- Backend: Node.js + Express.
- Database/platform: Supabase.
- Hosting: Vercel preference; the Express hosting model remains undecided.

## 3. Critical reference conflict — stop and resolve

The current `DESIGN.md` identifies the project as **SmartBuy** throughout, while `PROJECT_OVERVIEW.md` identifies the brand as **Trenzo**. The design file describes a dark graphite marketplace with orange accents, using:
- TechHaven as the primary marketplace layout reference.
- Market Masters as a campaign/hero reference.
- Daylog as a product-detail reference.

The design system's proposed colors, dimensions, breakpoints, font sizes and motion timings are estimates/recommendations, not exact values extracted from screenshots. Before implementing brand-specific text, logos, colors or assets:
1. Confirm that the SmartBuy design direction should be adapted to Trenzo.
2. Confirm whether graphite + orange is the intended palette for both themes.
3. Confirm the default theme.
4. Update all SmartBuy labels and references to Trenzo only after approval.
5. Preserve the three supplied screenshots as inspiration only; do not copy their logos, product content or proprietary assets.

Do not treat the screenshots as proof of interactions, mobile behavior or exact CSS values. Use `.ai/PROJECT_CONTEXT.md` to retain the evidence/estimate/inference distinction.

## 4. Mandatory workflow before coding

### Repository and reference audit

1. Inspect the repository root, all existing source files, `package.json` files, lockfiles, environment examples, database migrations and deployment configuration.
2. Inspect every available item in `ref/`, including `DESIGN.md`, `PROJECT_OVERVIEW.md`, screenshots and any additional materials.
3. Report the exact files found and any files expected but missing.
4. Compare the actual files against the project context in this prompt.
5. Identify naming conflicts, incomplete requirements, security/compliance dependencies and architectural risks.
6. Do not claim a file was inspected unless it was actually opened/read.
7. Do not overwrite user work. Make a backup or use version control before substantial changes.

### Clarification gate

Before implementing behavior that depends on unresolved business rules, create a concise decision list and ask the owner. At minimum, resolve:
- Whether Trenzo is the final brand name and whether the SmartBuy design file is to be rebranded.
- Seller onboarding: admin-created accounts, seller applications with approval, or both.
- Inventory ownership and who updates stock.
- Whether seller products require moderation before publication.
- Commission percentage, basis, category/seller variation and refund treatment.
- Seller payout/settlement workflow.
- Payment gateway and exact wallet/QR meaning.
- Delivery fulfilment model and courier partner.
- Pincode data source and shipping rate formula.
- First-order free-delivery eligibility and exclusions.
- Return period, cancellation rules, refund timelines and non-returnable products.
- GST invoice issuer for platform-owned versus seller-owned products; seller GST data and tax configuration.
- Target customer segments and age range.
- Product subcategories and excluded products.
- Staff account creation and role permissions.
- Domain, logo, default theme, final palette and language translation ownership.
- Launch-critical features, unique selling proposition and project priority.

Do not block unrelated foundation work on every unanswered business question. You may scaffold neutral interfaces and configuration placeholders, but do not invent production rules, rates, tax values or legal claims.

## 5. Proposed architecture — validate before adopting

Use a modular monolith initially unless repository inspection or a documented requirement justifies a different design. Avoid premature microservices.

### Suggested high-level structure

- `apps/web` — React + Vite customer storefront and role-based web experiences, if a single web application is selected.
- `apps/api` — Node.js + Express API, if a separate Express service is retained.
- `packages/shared` — shared types, validation schemas and constants, only if a monorepo is justified.
- `supabase/migrations` — version-controlled SQL migrations.
- `supabase/seed` — safe development seed data.
- `.ai/` — persistent project memory and development documentation.
- `ref/` — read-only project references.

This is a proposal, not a requirement to restructure an existing repository. If the repo is already organized, document and preserve its structure.

### Responsibilities

**React + Vite**
- Customer storefront.
- Admin and staff interfaces, subject to approved role/dashboard design.
- Shared accessible components and responsive design.
- Route-level authorization UX, backed by server-side authorization.

**Node.js + Express**
- Business workflows and validation.
- Trusted authorization checks.
- Order, inventory, payment, commission and fulfilment orchestration.
- Webhook verification and idempotent processing.
- Integrations with payment, email, WhatsApp and courier providers.
- PDF invoice generation where appropriate.

**Supabase**
- PostgreSQL database.
- Authentication only if selected and configured consistently with the requested email/password + OTP flow.
- Storage for product and business assets if approved.
- Row Level Security (RLS) for data access boundaries.
- Versioned migrations and controlled seed data.

**Deployment**
- Vercel is the preferred frontend hosting target.
- Do not assume a persistent Express server can run as-is on Vercel. Decide whether to use Vercel-compatible functions or deploy Express to a separate Node-compatible host.
- Keep secrets server-side; never expose service-role keys, payment secrets or private API keys to the browser.
- Document the final hosting decision in `.ai/ARCHITECTURE.md` and `.ai/DEPLOYMENT.md`.

### Architecture principles

- Type-safe contracts where practical.
- Server-side validation for all trusted operations.
- Least-privilege role-based access control.
- Database constraints for critical invariants.
- Transactions for order/payment/inventory state changes.
- Idempotency for payment callbacks and retryable operations.
- Audit logs for sensitive administrative actions.
- Environment separation: local/development, staging and production.
- No secrets committed to Git.
- Accessibility, responsive behavior and performance built in from the start.

## 6. Development phases and gates

Work phase by phase. Do not silently skip a phase. At the end of each phase, run its tests, update all `.ai` documents, summarize changed files and request approval before moving to the next major phase unless the owner explicitly authorizes continuous execution.

### Phase 1 — Project setup and architecture

Deliver:
- Repository audit and confirmed stack/deployment plan.
- Application structure and package scripts.
- Environment variable schema and `.env.example` with placeholders only.
- Supabase project setup instructions and migration workflow.
- Authentication and authorization architecture decision.
- Logging/error handling conventions.
- Design tokens and theme foundation based on the approved design.
- Routing and shared layout foundation.
- Initial database entity map and migration strategy.
- `.ai` documentation initialized and maintained.

Acceptance:
- Clean install and documented local startup.
- Build, lint and type checks pass.
- No secrets in source control.
- Migrations apply cleanly to a development database.
- Architecture and file map match the actual repository.

### Phase 2 — Complete Admin Panel

Build in dependency order:
1. Secure admin authentication and role guard.
2. Dashboard shell, navigation and summary metrics.
3. Customer management.
4. Seller applications, seller approval and seller account management.
5. Product moderation and product management.
6. Category/subcategory management.
7. Inventory and low-stock alerts.
8. Order management.
9. Payment/refund visibility and management.
10. Coupon/discount management.
11. Commission configuration, only after owner-approved rules.
12. Banner, promotion and website content management.
13. Review moderation.
14. Reports and analytics.
15. Admin settings and audit trail.

Acceptance:
- Server-side role enforcement for every protected operation.
- Admin cannot access Super Admin-only actions unless explicitly granted.
- Lists, filters, pagination, forms, validation, empty/loading/error states work.
- Sensitive changes are audited.
- No fabricated financial metrics; dashboard values derive from real stored records.

### Phase 3 — Customer Website

Build:
1. Global storefront shell and responsive navigation.
2. Language and theme controls.
3. Homepage and campaign sections.
4. Category/subcategory browsing.
5. Search, filters and sorting.
6. Product detail with category-aware attributes and variants.
7. Product comparison.
8. Wishlist.
9. Cart and coupon application.
10. Address management and pincode serviceability.
11. Checkout and order placement.
12. Order history and tracking.
13. Cancellation and return/refund request flows.
14. Reviews and ratings.
15. Customer notifications and support entry points.
16. Recommendation/personalized offer features when data and rules are approved.

Acceptance:
- Complete customer journey works on desktop, tablet and mobile.
- Cart and order totals are calculated by trusted backend logic.
- Availability and prices are revalidated before order creation.
- No sensitive data is exposed between users.
- Accessible keyboard and screen-reader behavior is verified.

### Phase 4 — Staff Panel and permissions

Build role-specific operational views for:
- Seller
- Delivery Staff
- Customer Support Staff
- Admin/Super Admin as already delivered in Phase 2

Implement only approved permissions. Seller users must be restricted to their own store/products/orders. Delivery staff must only see assigned deliveries and minimum necessary customer/address data. Support staff must have only the customer/order access approved by the owner.

Acceptance:
- Positive and negative permission tests for every role.
- Direct API requests cannot bypass UI restrictions.
- Unauthorized records are not returned from the API or database.
- Role changes and privileged actions are audited.

### Phase 5 — Payment gateway, GST, shipping and business settings

Implement after provider accounts and business rules are approved:
- Payment gateway integration and verified webhooks.
- COD rules and payment state handling.
- QR flow only after its intended behavior is clarified.
- Refund processing and reconciliation.
- Seller commission and settlement logic.
- GST configuration and PDF invoice generation.
- Seller/platform invoice responsibility.
- Pincode serviceability and shipping-rate rules.
- First-order free-delivery eligibility.
- Courier integration or admin/seller fulfilment workflow.
- Estimated delivery and tracking updates.
- Email and WhatsApp notifications with consent and approved templates.
- Business settings and operational configuration.

Acceptance:
- Use gateway sandbox/test mode before production.
- Verify webhook signatures and make handlers idempotent.
- Never trust client-supplied prices, tax, shipping or discounts.
- Reconcile order, payment, refund, commission and invoice records.
- Have GST invoice and marketplace tax behavior reviewed by a qualified professional.
- Do not launch real payments or tax invoices until legal/business details are confirmed.

### Phase 6 — Testing, security and deployment

Complete:
- Unit, integration and end-to-end tests.
- Role and tenant-isolation tests.
- Payment/webhook tests.
- Inventory concurrency and oversell tests.
- Checkout and refund tests.
- Accessibility and responsive audits.
- Performance and image optimization.
- Dependency/security scans.
- Backup and recovery plan.
- Production environment and secrets configuration.
- Domain, DNS, SSL and deployment setup.
- Monitoring, logging and alerting.
- Rollback and release checklist.

Acceptance:
- Production build succeeds.
- Critical journeys pass on target browsers/devices.
- No known critical/high security issue remains unresolved.
- RLS and server authorization are verified.
- Backups and restore process are tested.
- Deployment and rollback steps are documented.
- Production secrets are configured outside the repository.

## 7. Data and security requirements

Treat the schema as a proposed design until approved. Likely domains include:
- User profiles and role assignments.
- Seller profiles, applications and seller business details.
- Categories and subcategories.
- Products, variants, media and attributes.
- Inventory/stock movements.
- Addresses and pincode serviceability.
- Carts and cart items.
- Wishlists and comparison selections.
- Coupons, campaigns and offer rules.
- Orders, order items and status history.
- Payments, payment events, refunds and reconciliation.
- Commission ledger and seller settlements.
- Shipments, delivery assignments and tracking events.
- Reviews and moderation records.
- Notifications and consent/preferences.
- Support tickets.
- GST configuration and invoice/credit-note records.
- Audit logs and platform settings.

Do not finalize table names, columns or relationships until requirements and repository state are reviewed. Document schema decisions and every migration in `.ai/DATABASE_SCHEMA.md`.

Security requirements:
- Enforce RLS and server-side authorization; never rely only on hidden UI controls.
- Keep service-role and provider secrets off the client.
- Validate and normalize all input on the server.
- Apply rate limits to authentication, OTP, search abuse-sensitive and public endpoints.
- Hash/secure credentials through a vetted auth provider; never store plaintext passwords or OTPs.
- Protect against CSRF where cookie-based sessions are used, XSS, injection, IDOR and mass assignment.
- Verify payment/courier webhook signatures.
- Use idempotency and transaction-safe order/payment updates.
- Minimize access to personal data; protect addresses, phone numbers and support records.
- Maintain audit trails for privileged actions.
- Use secure upload validation and access-controlled storage.
- Avoid logging passwords, OTPs, tokens, full payment details or secrets.

## 8. Design implementation rules

The available design document's intended visual direction is a dark modern marketplace with graphite surfaces and orange accents, based on the three provided references. However, `DESIGN.md` is currently branded **SmartBuy**, not Trenzo. Treat it as a design reference only until rebranding is confirmed.

Preserve its described patterns:
- Structured marketplace header and announcement strip.
- Hero with prominent product imagery and CTA.
- Category tiles and featured product cards.
- Campaign banner and trust/review area.
- Product-detail gallery and clear purchase panel.
- Responsive customer, seller, delivery and admin experiences.
- Restrained, useful transitions and clear hover/focus/active/disabled/loading states.

Do not copy the reference brands, logos, products or exact composition. Use original Trenzo branding after confirmation. Design values in `DESIGN.md` that are estimates or recommendations must remain labeled as such until validated.

## 9. AI memory and documentation — mandatory

Maintain these files in `.ai/`:

- `PROJECT_CONTEXT.md`
- `CURRENT_STATE.md`
- `PROGRESS.md`
- `TASKS.md`
- `ARCHITECTURE.md`
- `DATABASE_SCHEMA.md`
- `FILE_MAP.md`
- `DEVELOPMENT_LOG.md`
- `BUGS_AND_ISSUES.md`
- `DECISIONS.md`
- `TESTING.md`
- `DEPLOYMENT.md`
- `DEVELOPMENT_RULES.md`

Update documentation whenever:
- A feature is completed or materially changed.
- A file is created, moved, renamed or deleted.
- A database schema/migration changes.
- A bug is discovered, reproduced, fixed or deferred.
- A technical/business decision is made or changed.
- A test is run and its result matters.
- A phase starts, is blocked, passes or is signed off.
- Deployment configuration changes.

### Required update procedure

At the end of every meaningful work session:
1. Update `CURRENT_STATE.md` with exact current phase, completed work, unfinished work, blockers, last verified commands/results and one precise next action.
2. Update `PROGRESS.md` with completed/in-progress/pending work.
3. Update `TASKS.md` with task IDs, owners (AI/owner), status, dependencies and acceptance criteria.
4. Update `FILE_MAP.md` for every created/modified/moved/deleted file.
5. Update `DEVELOPMENT_LOG.md` with date, summary, files changed, migrations, tests and outcomes.
6. Update `BUGS_AND_ISSUES.md` with reproduction, impact, status and resolution/workaround.
7. Update `DECISIONS.md` for approved decisions, rejected alternatives, rationale and date. Do not record guesses as decisions.
8. Update `ARCHITECTURE.md` and `DATABASE_SCHEMA.md` when architecture or schema changes.
9. Update `TESTING.md` with exact test commands, environment and results.
10. Update `DEPLOYMENT.md` for hosting, environment variables, release and rollback changes.

Never claim tests passed unless they were actually run. Distinguish `not run`, `blocked`, `failed` and `passed`. Never fabricate file paths, migrations, commits, deployments or provider configuration.

## 10. Required response format after each phase

Report:
1. Phase and objective.
2. What was implemented.
3. Files created/modified/deleted.
4. Database migrations and data impact.
5. Commands/tests run with exact outcomes.
6. Security/access-control considerations.
7. Known issues and unfinished work.
8. Documentation files updated.
9. Decisions needed from the owner.
10. One precise next action.

Stop at phase boundaries for owner review unless explicitly authorized to continue.

## 11. Definition of done

A feature is done only when:
- Its requirements and permission boundaries are clear.
- UI states are implemented (loading, empty, error, success, disabled).
- Server-side validation and authorization exist.
- Database constraints and migration are included where needed.
- Responsive and accessible behavior is checked.
- Relevant tests are run and pass.
- Documentation is updated.
- No unresolved critical issue is hidden.

A phase is done only when all phase acceptance criteria are verified and the owner accepts the phase.

## 12. First instruction to the coding agent

**Do not write application code yet.** Start by:
1. Listing the repository root and identifying whether `ref/` exists.
2. Reading every file in `ref/` completely, including the actual `DESIGN.md` and `PROJECT_OVERVIEW.md`, and viewing all reference images.
3. Reading any existing `.ai/` documentation and current application files.
4. Reporting exact file inventory, content conflicts and missing references.
5. Comparing the actual files with this prompt.
6. Preparing a prioritized clarification list.
7. Creating/initializing `.ai/` documentation only after confirming the repository root; do not overwrite existing documents.
8. Writing the baseline architecture proposal and task breakdown as proposals, not approved decisions.
9. Updating `.ai/CURRENT_STATE.md` to say: **“No application code has been started; repository/reference audit completed or pending as stated; next action is owner confirmation of listed decisions.”**
10. Stop and wait for owner approval before implementation.

The first coding-agent response must be an audit report, not code.
