# TRENZO — PHASE 1 DEVELOPMENT PROMPT
## Admin Panel and Consolidated Supabase Database Setup

**Project:** Trenzo  
**Phase:** Phase 1 — Admin Panel & Database  
**Status:** Implementation-ready planning prompt; coding is not authorized by this document itself  
**Primary deliverable:** A functional admin panel and one consolidated `database_setup.sql` file  
**Database:** Supabase PostgreSQL  
**Frontend:** React + Vite + JavaScript + Tailwind CSS  
**Important:** The coding agent must inspect the real repository before modifying it.

---

# 0. Mandatory instructions and source-of-truth rules

Act as a senior full-stack engineer, PostgreSQL/Supabase database architect, React admin-dashboard engineer, security engineer and QA engineer.

Your task is to implement **Phase 1 only** for Trenzo: the admin panel and database preparation.

Do not build:
- Customer-facing storefront or shopping pages.
- Customer account/profile portal.
- Seller portal.
- Delivery staff portal.
- Customer support staff portal.
- Payment gateway integration or live payment processing.
- Checkout, customer cart or customer order placement flows.
- Mobile applications.

Admin screens may display customer, seller, order and payment records where needed for administration, but do not implement the separate customer/staff experiences or payment integrations.

## 0.1 Inspect before changing anything

Before writing code:

1. Identify the actual repository root.
2. Inspect all files and folders in `ref/`, including `DESIGN.md`, `PROJECT_OVERVIEW.md`, screenshots and additional references.
3. Inspect the actual `.ai/` folder and read every existing documentation file.
4. Inspect the current app source, `package.json`, lockfile, Tailwind/Vite configuration, environment examples, existing Supabase setup and migrations.
5. Identify existing work and preserve it. Do not overwrite or recreate a working project without justification.
6. Produce an exact file inventory and a short audit report.
7. Record conflicts and unknowns in `.ai/BUGS_AND_ISSUES.md` and `.ai/DECISIONS.md`.
8. Do not claim that a local folder, source file, migration or Supabase object exists unless you have verified it.

The previously generated handoff ZIP contains starter `.ai/` documents, but it is not proof that those files have been copied into the actual project. If the actual repository has no `.ai/`, initialize it using the documentation list in Section 13. Do not replace existing documents blindly.

## 0.2 Source-of-truth priority

Use this order:
1. Actual repository state and files.
2. Actual `ref/PROJECT_OVERVIEW.md` for business requirements.
3. Actual `ref/DESIGN.md` for visual requirements, after the brand mismatch is resolved.
4. Existing `.ai/` approved decisions and current state.
5. This prompt for Phase 1 scope and acceptance criteria.

Do not invent commercial rules, tax rates, stock policies, permissions, seller workflows or other missing requirements.

## 0.3 Known reference conflicts

- The supplied design document is titled **SmartBuy**, while the business project is **Trenzo**. Use Trenzo as the project name in new application labels only after confirming the brand identity. Ask the owner whether the SmartBuy design system should be adapted to Trenzo. Until confirmed, use the existing design tokens as a provisional visual reference, not as approved final brand assets.
- The previous architecture documents list React + Vite, Node.js + Express and Supabase, with Vercel as a hosting preference. This Phase 1 request explicitly lists React, Vite, JavaScript, HTML/CSS, Tailwind CSS and Supabase, but does not mention Express. Inspect the repository and ask whether Express remains part of the architecture or whether this phase should use the Supabase client with RLS directly. Do not silently remove an existing backend or add a second backend.
- Vercel hosting is a preference, not a complete deployment decision.

Proceed with independent setup/audit tasks while awaiting answers, but do not implement the affected brand/backend-dependent decisions until clarified.

---

# 1. Project understanding

Trenzo is planned as an India-wide multi-brand marketplace with both independent sellers and admin/platform sales contemplated.

## 1.1 Confirmed project facts from the requirements questionnaire

- Brand/project name: Trenzo.
- Tagline: “Everything You Need, All in One Place.”
- Store type: multi-brand marketplace.
- Region: India, Pan-India.
- Languages requested: English, Hindi and Kannada.
- Theme preference: dark and light themes with a theme switch.
- Design character: premium modern, luxury-influenced, colourful and vibrant.
- Main categories:
  1. Electronics
  2. Wearables
  3. Clothing and Fashion
  4. Home Appliances
  5. Sports and Fitness
  6. Gaming
  7. Furniture
- Multiple independent sellers are intended.
- Admin/platform sales are also contemplated.
- Sellers set their own product prices.
- GST registration is stated as registered by the owner.
- GST invoices are required in PDF format.
- Preferred database/platform: Supabase PostgreSQL.
- Frontend preference for this phase: React + Vite + JavaScript + Tailwind CSS.

## 1.2 Phase 1 admin scope requested

- Dashboard and business statistics.
- Admin authentication and role permissions.
- Product management and multiple product images.
- Product color and other variants.
- Brand management.
- Category and subcategory management.
- Dealer/supplier management.
- Inventory and stock management.
- Pricing, MRP and discounts.
- GST, CGST, SGST and IGST configuration.
- Coupon and promotional management.
- Orders and order management.
- Customer management.
- Staff management.
- Banners and homepage content management.
- Shipping settings.
- Website settings.
- Notifications and activity logs.

Build only those workflows that belong to administration in this phase.

---

# 2. Phase 1 clarification gate

Create a concise clarification report before implementing workflows affected by unknown business rules.

At minimum, identify and request owner decisions for the following:

## 2.1 Brand and design
- Confirm that Trenzo is the final brand name.
- Confirm whether SmartBuy's graphite/orange design direction should be adapted to Trenzo.
- Confirm the default theme: dark, light or remember the last selection.
- Confirm whether the final light theme palette is already defined.

## 2.2 Seller, dealer and supplier terminology
The questionnaire describes independent marketplace sellers. This Phase 1 request additionally asks for dealer/supplier management.

Do not assume these terms represent the same entity:
- Marketplace seller: a party that lists and sells products on Trenzo.
- Supplier/dealer: a party from whom inventory may be procured.
- Brand: the product brand/manufacturer label.

Ask whether:
1. Dealer/supplier is a separate procurement entity.
2. A marketplace seller can also be a supplier.
3. Admin-owned stock is purchased from suppliers.
4. Products can be linked to multiple suppliers.
5. Purchase orders and goods-received records are required in this phase.

If the owner has not clarified, keep seller, supplier and brand as distinct concepts in the proposed schema. Do not create purchase-order or procurement workflows unless approved.

## 2.3 Inventory
- Who owns and updates stock for seller-listed products?
- Is inventory tracked per seller, warehouse/location, SKU or product variant?
- Is there one warehouse or multiple?
- Should stock changes require a reason and create an immutable movement history?
- What low-stock threshold should be used? If unknown, make it configurable and do not invent a business default.

## 2.4 Product and catalog
- Define subcategories for each of the seven main categories.
- Confirm product listing approval/moderation.
- Confirm required product fields and SKU/barcode policy.
- Confirm whether product attributes are category-specific.
- Confirm whether variants require independent SKUs, prices and stock.
- Confirm allowed image formats, image count and size limits.

## 2.5 Pricing and discounts
- Sellers set their own product prices.
- Confirm whether MRP and selling price are mandatory.
- Confirm who may set platform discounts.
- Confirm whether seller discounts and platform-funded discounts must be tracked separately.
- Confirm coupon stacking, validity, usage limits and eligibility rules.
- Do not hardcode discount rules that have not been approved.

## 2.6 GST and invoices
- Confirm legal entity details and GSTIN configuration.
- Confirm seller-wise GSTIN and invoice responsibility.
- Confirm whether Trenzo issues invoices for platform-owned goods and whether each marketplace seller issues its own invoice.
- Confirm product HSN/SAC classification and tax-rate management workflow.
- Confirm invoice numbering and financial-year sequence.
- Confirm whether credit notes, e-invoicing or other compliance workflows are required.

The application must not invent tax rates or claim legal compliance. Make tax settings configurable and have the owner validate the final tax treatment with a qualified GST professional.

## 2.7 Roles and staff
Roles named in the project:
- Super Admin
- Admin
- Seller
- Delivery Staff
- Customer Support Staff

This phase implements admin authentication and the administrative role/permission foundation only. Do not build seller, delivery or support dashboards. Confirm:
- Who can create admin accounts?
- Can an Admin create another Admin?
- Which actions are Super Admin-only?
- Is there a custom permission matrix?
- Can a user have multiple roles?

Do not allow public self-registration to grant administrative access.

## 2.8 Orders, shipping and settings
- Define order statuses and allowed transitions.
- Confirm whether orders are split by seller.
- Confirm cancellation/return/refund statuses for admin visibility.
- Confirm shipping fulfilment model and courier integration plans.
- Confirm pincode data source, shipping slabs and rate formula.
- Confirm first-order free-delivery eligibility.
- Define notification channels and event triggers.
- Define which website settings are editable in admin.

Where answers are unavailable, implement only neutral configuration structures and mark the workflow as pending. Do not invent production business rules.

---

# 3. Admin application architecture and UX

## 3.1 Application foundation

Use the existing project structure if it is already established. Do not force a new folder architecture over working code.

If the repository is empty, propose a clean React + Vite JavaScript structure with:
- `src/app/` — app bootstrap, routing and providers.
- `src/components/` — reusable UI components.
- `src/layouts/` — admin shell and page layouts.
- `src/pages/` — admin route pages.
- `src/features/` — feature-specific UI, data access and validation.
- `src/lib/` — Supabase client and shared utilities.
- `src/hooks/` — reusable hooks.
- `src/styles/` — global styles and theme tokens.
- `src/assets/` — local assets.
- `src/config/` — navigation and app configuration.

Keep database access consistent. Do not scatter ad hoc Supabase queries throughout presentational components. Use feature-level data services/hooks and centralized validation/error handling.

## 3.2 Responsive admin shell

Create a professional admin dashboard shell with:
- Collapsible left sidebar.
- Trenzo brand area (subject to brand confirmation).
- Main top bar.
- Breadcrumbs.
- Page title and contextual actions.
- Search or quick navigation where useful.
- Notification indicator only if backed by real notification records.
- Admin profile/menu.
- Dark/light theme switch.
- Main content area.
- Responsive sidebar drawer on small screens.

Use clear navigation groups, for example:
- Overview
- Catalog
  - Products
  - Categories
  - Brands
  - Variants/Attributes
- Inventory
  - Stock overview
  - Stock movements
  - Suppliers/Dealers (only with clarified meaning)
- Sales Operations
  - Orders
  - Customers
- Marketing
  - Coupons
  - Promotions
  - Banners
- Finance Configuration
  - Tax settings
  - Shipping settings
- Administration
  - Admin users
  - Roles and permissions
  - Activity logs
- Website
  - Homepage content
  - General settings

Do not display links to unfinished features as if they work. Mark pending modules clearly or hide them until implemented.

## 3.3 Design direction

Use `ref/DESIGN.md` as the visual reference only after handling the SmartBuy/Trenzo mismatch.

The supplied design document proposes:
- Graphite/charcoal dark surfaces.
- Orange action accents.
- Warm white primary text and muted secondary text.
- Compact navigation.
- Structured cards and tables.
- Fine borders and restrained shadows.
- Premium but practical product-focused presentation.

The supplied tokens include proposed values such as `#0D0F12` for the main background, `#15191E` and `#1C2229` for surfaces, and `#FF6A1A` for the accent. These are estimates/recommendations, not exact sampled screenshot values. Reuse them only if the owner approves the direction.

Admin UI requirements:
- Premium, restrained and professional.
- Strong hierarchy and readable data tables.
- Avoid excessive gradients, glow and glass effects.
- Use orange for primary actions and selected states, not every element.
- Include consistent spacing, typography, radii and component states.
- Support dark and light themes.
- Keep form layouts readable and efficient.
- Use skeleton/loading, empty, error, success and disabled states.
- Provide confirmation for destructive actions.
- Provide accessible focus states and keyboard navigation.

---

# 4. Admin modules and functional requirements

Every module must be connected to real Supabase data operations or be clearly marked as pending. Do not create decorative buttons or fake dashboard metrics.

## 4.1 Admin authentication and authorization

Implement:
- Admin sign-in.
- Sign-out.
- Session persistence and expiration handling using the chosen Supabase Auth setup.
- Protected admin routes.
- Role/permission-aware navigation.
- Unauthorized and session-expired screens.
- Admin profile display.
- Secure admin user provisioning instructions.

Security rules:
- Never grant admin role from public signup, client-side metadata or a browser-controlled form.
- Do not trust a role stored only in local storage or client state.
- Enforce authorization in PostgreSQL RLS and, if used, trusted server-side API code.
- Do not expose Supabase service-role keys in Vite/client environment variables.
- Use least privilege.
- Log privileged changes.
- Test direct unauthorized database/API access, not only hidden buttons.

If using Supabase Auth, document the manual creation/invitation of the first Super Admin. Do not create a hardcoded public bootstrap password or a universal default admin account.

## 4.2 Dashboard and business statistics

Create dashboard cards and charts for available, verified data:
- Product count.
- Active/inactive product count.
- Category count.
- Customer count.
- Seller count, if seller records exist.
- Order count and order status summary.
- Revenue/order value only if the underlying order/payment definitions are approved and records exist.
- Low-stock product count.
- Recent orders.
- Recent admin activity.
- Recent product updates.
- Pending approval counts only where an approval workflow exists.

Rules:
- Never insert fake metrics or hardcoded chart values.
- Handle the no-data state gracefully.
- Clearly label gross order value, paid amount, refunds and net figures; do not conflate them.
- Do not display revenue as actual collected revenue without verified payment status.
- Use date filters only when the underlying timestamp semantics are clear.

## 4.3 Product management

Implement admin CRUD and list/detail views for products:
- Create product.
- View product details.
- Edit product.
- Archive/deactivate product.
- Delete only when safe and permitted; prefer archival for products referenced by historical records.
- Search, filter, sort and paginate.
- Status management.
- Product slug/handle uniqueness if used.
- SKU uniqueness according to the approved SKU scope.
- Product title, description and summary.
- Category and subcategory.
- Brand.
- Seller/owner association where applicable.
- Product media/images.
- MRP, selling price and discount representation.
- Product tax classification reference.
- Weight/dimensions only if required by shipping.
- SEO fields only if in scope and approved.
- Created/updated timestamps.

Product image requirements:
- Support multiple images per product.
- Store image metadata and storage object path in the database.
- Upload image bytes to an approved Supabase Storage bucket.
- Validate file type and size.
- Show upload progress and failure states.
- Allow image ordering and primary image selection.
- Support safe image replacement/removal.
- Do not store raw image blobs in PostgreSQL.
- Never expose private storage objects publicly unless the owner explicitly chooses public product media.
- Do not treat a database row deletion as proof the Storage object was deleted; implement safe cleanup or a documented orphan cleanup process.

## 4.4 Product variants and attributes

Support:
- Color variants where relevant.
- Size variants where relevant.
- Other category-specific attributes (for example capacity, storage, material or dimensions) only where configured.
- Variant-level SKU where applicable.
- Variant-level price and stock only if the owner confirms.
- Variant images where useful.
- Active/inactive variant state.

Do not force clothing-style size/color selectors on electronics or furniture. Use a normalized attribute/variant model that can support different categories.

Avoid duplicating the entire product row for every variant. Define product-level data separately from variant-level data and document the chosen model.

## 4.5 Brand management

Implement:
- Brand list, search and pagination.
- Create/edit brand.
- Brand name and unique slug.
- Logo/image if required.
- Description/status.
- Product association.
- Archive behavior for brands referenced by products.

Do not assume a brand is the same as a seller or supplier.

## 4.6 Category and subcategory management

Implement:
- Main category CRUD.
- Subcategory CRUD.
- Parent-child relationship.
- Unique slugs within the chosen scope.
- Display order.
- Active/inactive status.
- Optional category image/icon.
- Product counts based on actual records.
- Prevent invalid hierarchy and accidental deletion of categories with dependent products.

Seed only the seven supplied top-level categories if owner approval is clear. Do not invent subcategories. Use the exact names:
Electronics, Wearables, Clothing and Fashion, Home Appliances, Sports and Fitness, Gaming, Furniture.

## 4.7 Dealer/supplier management

First resolve the distinction between supplier/dealer and marketplace seller.

If approved as a separate procurement concept, manage:
- Supplier/dealer business name.
- Contact person.
- Email and phone.
- Business address.
- GSTIN and business tax details where applicable.
- Status.
- Notes.
- Linked products or supplied inventory where defined.

Do not implement procurement purchase orders, goods receipt or supplier payment accounting unless explicitly approved. Do not merge seller and supplier records merely to simplify implementation.

## 4.8 Inventory and stock management

Implement only the approved stock ownership model.

Recommended database principles:
- Maintain current stock in a well-defined inventory balance record.
- Record every adjustment in a stock movement ledger.
- Store quantity delta, movement type, reason, reference, actor and timestamp.
- Prevent negative stock unless an explicit policy allows it.
- Use transactions/atomic database functions for stock updates.
- Prevent concurrent updates from silently overwriting each other.
- Keep historical movements immutable; corrections should create reversing/adjustment entries rather than rewriting history.
- Low-stock threshold must be configurable.
- Do not assume warehouse count or seller inventory model.

Admin UI:
- Stock overview.
- Search/filter by product, variant, seller or location where supported.
- Adjust stock with reason.
- View stock movement history.
- Low-stock status and threshold configuration.
- Clear validation and confirmation.

## 4.9 Pricing, MRP and discounts

Support product pricing fields and validation:
- MRP.
- Selling price.
- Discount amount/percentage derived from MRP and selling price.
- Currency (INR as the project operating currency, subject to confirmation).
- Validity dates only for time-bound price overrides if approved.
- Seller-owned price vs platform-funded promotion distinction if required.

Do not accept client-calculated totals as trusted values. Validate price relationships on the trusted side. Do not invent a minimum/maximum discount or platform pricing policy.

Historical order items must retain a snapshot of product title, SKU/variant description, unit price, discount, tax basis and other legally/business-relevant values at order time. Future product edits must not change historical orders/invoices.

## 4.10 GST and tax configuration

Create a configurable tax administration foundation, not hardcoded tax law.

Possible configuration concepts:
- Tax category/rate record.
- HSN code reference where required.
- Tax label and percentage/rate.
- Effective-from/effective-to dates.
- Active status.
- Intra-state/inter-state treatment mapping.
- CGST, SGST and IGST components as appropriate to the approved tax model.
- Seller GST details where the seller invoice workflow requires them.
- Platform GST identity/settings.
- Tax calculation rule version/reference attached to a transaction snapshot.

Important:
- Do not hardcode tax rates based on assumptions.
- Do not automatically apply a rate based only on broad product category.
- Do not assume a product's tax classification.
- Tax calculations must use approved configuration and applicable transaction location/business rules.
- Store the tax result snapshot on historical order/invoice records.
- Do not edit old invoice tax values when tax configuration changes.
- Clarify rounding and invoice issuer.
- Have the owner validate tax rules with a qualified GST professional.

This phase may provide admin screens for tax configuration and schema support. Do not build PDF invoice generation unless specifically confirmed as part of Phase 1; the project overview requires PDF GST invoices but does not define issuer/workflow.

## 4.11 Coupon and promotional management

Implement admin CRUD for:
- Coupon code.
- Description.
- Discount type (fixed or percentage, if approved).
- Discount value.
- Valid-from and valid-until.
- Usage limit and per-customer limit if approved.
- Minimum order value if approved.
- Applicable products/categories/sellers if approved.
- Active/inactive state.
- Campaign association if required.

Do not invent coupon stacking, automatic coupon generation triggers, discount caps or eligibility. Make unsupported rules explicit and leave them pending.

## 4.12 Orders and order management

This phase includes an admin order management view and order record preparation, not customer checkout or payment gateway implementation.

Admin order list/detail may support:
- Order number.
- Customer reference.
- Order date.
- Seller/order grouping where the marketplace model requires it.
- Items and historical item snapshots.
- Quantities.
- Price/discount/tax/shipping totals.
- Order status and status history.
- Admin notes.
- Cancellation/return/refund request visibility if records exist.
- Search/filter/sort/pagination.

Rules:
- Do not invent final status names or transitions; propose and obtain approval.
- Keep order status history.
- Do not rewrite historical product/pricing/tax snapshots.
- Payment status must not be marked paid merely because an order exists.
- Do not integrate or simulate payment gateway calls.
- Do not create customer checkout in this phase.
- Do not create seller or delivery staff operational dashboards.

## 4.13 Customer management

Admin-only customer directory:
- View customer records.
- Search by permitted fields.
- Filter and paginate.
- View account status and created date.
- View associated orders where permitted.
- Update only explicitly allowed administrative fields.
- Deactivate/suspend only if policy and permission are approved.
- Record administrative action in audit logs.

Do not expose password hashes, OTP secrets, authentication tokens or unnecessary personal information. Do not let admins impersonate customers unless a separately approved, fully audited workflow exists.

## 4.14 Staff/admin account management

Phase 1 covers the admin access foundation and admin account management only.

- Super Admin and Admin roles.
- Role/permission matrix.
- Invite/create admin account workflow using a secure supported method.
- Activate/deactivate admin access.
- Role assignment restricted to authorized users.
- Audit log for account and permission changes.

Seller, Delivery Staff and Customer Support Staff roles may be represented as future role definitions if needed for the database foundation, but their dashboards and operational permissions must not be implemented in Phase 1 unless explicitly approved.

Do not grant privileged roles through client-side profile edits. Use a trusted administrative process.

## 4.15 Banners and homepage content

Admin content management may include:
- Banner title.
- Subtitle/description.
- Image/media reference.
- CTA label and destination.
- Display order.
- Start/end schedule if approved.
- Active/inactive status.
- Desktop/mobile image references if required.

The customer homepage itself is out of scope. Only its admin-managed content records and CRUD are in scope.

Validate destinations and uploaded media. Do not allow arbitrary unsafe scripts or HTML injection in editable content.

## 4.16 Shipping settings

This phase may provide administrative configuration records for:
- Pincode/serviceability rules.
- Delivery zones or regions.
- Shipping charge configuration.
- Order-value-based slabs if owner confirms.
- First-order free-shipping configuration if owner confirms.
- Estimated delivery configuration if the data model is approved.

Do not integrate a courier or build delivery staff workflows. Do not invent pincode lists or shipping prices. If the formula/provider is undecided, create only the approved neutral settings foundation and document the unfinished behavior.

## 4.17 Website settings

Provide controlled admin settings for approved items such as:
- Site name and tagline.
- Logo/favicon references.
- Theme defaults if owner approves.
- Support contact details.
- Currency/display preferences.
- Enabled language list.
- Social links.
- General site notices.

Do not expose arbitrary code injection, JavaScript snippets or unrestricted HTML fields. Validate all settings and audit sensitive changes.

## 4.18 Notifications and activity logs

Activity logs:
- Actor/admin ID.
- Action.
- Entity type and ID.
- Timestamp.
- Safe before/after metadata where appropriate.
- Request/context metadata only when privacy-safe.

Notifications:
- Store admin-facing in-app notification records for real events.
- Read/unread state.
- Created time and relevant entity link.
- Do not claim email/WhatsApp notifications are sent unless a provider integration is implemented and tested.
- Do not store secrets or excessive personal data in notification payloads.

---

# 5. Database design requirements

Create exactly one consolidated SQL setup file:

`database_setup.sql`

Do not split the setup into multiple SQL files. Do not create disconnected schema fragments.

The file must be suitable for manual execution by the owner in Supabase SQL Editor.

## 5.1 SQL file organization

Use numbered sections and clear comments. Suggested order:

1. Header, purpose, prerequisites and execution warnings.
2. Extensions (only if required and supported).
3. Custom enum types or lookup tables.
4. Shared timestamp/update helper functions.
5. Core profile and role/permission tables.
6. Admin users/role assignment foundations.
7. Sellers and seller business profiles (only required foundation).
8. Brands.
9. Categories and subcategories.
10. Product attributes/attribute options.
11. Products.
12. Product variants.
13. Product images/media metadata.
14. Suppliers/dealers (after their role is clarified).
15. Inventory locations/balances (only approved model).
16. Inventory movement ledger.
17. Tax configuration and product tax classification.
18. Coupons and promotions.
19. Customers/customer profile references as appropriate to Auth.
20. Orders and order item snapshots.
21. Order status history.
22. Shipping/serviceability/settings tables.
23. Banners and homepage content.
24. Website/platform settings.
25. Notifications.
26. Activity/audit logs.
27. Foreign keys, unique constraints, check constraints and indexes not already defined inline.
28. Updated-at triggers.
29. Security helper functions.
30. Enable Row Level Security on all exposed tables.
31. RLS policies.
32. Storage bucket setup and storage object policies where supported by Supabase SQL.
33. Essential seed records (only confirmed categories and safe neutral settings).
34. Verification queries and expected results.
35. Manual post-execution dashboard steps and limitations.

The actual order may be adjusted to satisfy dependencies, but the file must be executable from top to bottom in a fresh intended Supabase project.

## 5.2 Normalization and historical integrity

Design a normalized relational model:
- Avoid repeated brand/category/seller text in every product record when a foreign key is appropriate.
- Separate product master data from variants.
- Separate product images from product rows.
- Separate current inventory balance from inventory movement history.
- Separate coupon definition from any usage/redemption records needed later.
- Separate tax configuration from transaction tax snapshots.
- Separate order headers from order item snapshots.
- Separate order status history from current order status.
- Separate role definitions from user-role assignments and permissions where needed.
- Avoid storing multiple values in comma-separated fields.
- Use appropriate unique constraints and foreign keys.

Historical records must remain accurate:
- Order item snapshots must preserve product title, SKU, variant description, quantity, unit price, discount, tax values and other approved transaction values at the time of purchase.
- Invoice records, if included, must preserve invoice number, issuer identity, buyer/seller details, tax identifiers, line items, tax breakup, totals and issue date as immutable issued-document snapshots.
- Product, brand, supplier, seller or tax configuration changes must not rewrite old orders or invoices.
- Prefer archive/soft-delete for referenced master records.
- Use explicit `ON DELETE` behavior; do not cascade-delete financial history.

## 5.3 Keys, data types and constraints

- Prefer UUID primary keys for application entities unless the existing project has a consistent approved key strategy.
- Use `timestamptz` for event timestamps.
- Use `numeric`, not floating-point types, for money and tax calculations.
- Define currency explicitly; INR is the expected operating currency but confirm if required.
- Use check constraints for nonnegative quantities and valid monetary ranges.
- Use unique constraints for identifiers such as SKU, slug, coupon code and invoice number within the correct scope.
- Use foreign keys for relationships.
- Add indexes for foreign keys and common admin filtering/search fields where useful.
- Avoid over-indexing every column.
- Document nullable fields and deletion behavior.

## 5.4 Supabase Auth integration

Do not create a separate password table. Do not store plaintext passwords or OTPs.

If using Supabase Auth:
- Reference `auth.users` using the supported schema relationship pattern.
- Store app profile information in public application tables.
- Keep privileged role assignment in protected database structures.
- Do not trust `user_metadata` or client-submitted role fields for authorization.
- Provide a secure first-Super-Admin provisioning procedure.
- Explain which action must be performed manually in Supabase Dashboard/Auth.
- Never seed a default email/password credential.

The exact Auth configuration and email provider setup may require manual dashboard configuration. List it separately.

## 5.5 Role and permission model

Implement a least-privilege authorization model suitable for:
- Super Admin.
- Admin.

Future role names from the project may be documented, but Phase 1 must not expose unimplemented staff portals.

Recommended structure may include:
- roles
- permissions
- role_permissions
- user_roles
- admin/profile linkage

The final table design is the agent's responsibility, subject to the owner-approved permission matrix.

Security:
- RLS must be enabled on every exposed application table.
- Policies must explicitly define SELECT/INSERT/UPDATE/DELETE access.
- Deny by default.
- Do not create broad policies such as `USING (true)` for private/admin tables.
- Do not rely only on React route guards.
- Do not let a user update their own role or grant themselves permissions.
- Carefully secure `SECURITY DEFINER` functions: set a safe `search_path`, qualify object names and restrict execute grants.
- Avoid recursive RLS policy logic.
- Test with anonymous, normal authenticated, Admin and Super Admin contexts.
- Use server-only service-role access only when required and never in the browser.

## 5.6 Triggers and functions

Use triggers only for clear database responsibilities:
- `updated_at` maintenance.
- Safe audit event capture where appropriate.
- Controlled stock movement/balance updates if designed transactionally.
- Other approved invariants.

Avoid triggers that hide complex business logic from developers. Document each function, trigger, security mode, execution permissions and dependencies.

## 5.7 Supabase Storage

If product/banner/brand media uses Supabase Storage:
- Create only the approved buckets through supported SQL mechanisms.
- Choose public/private access intentionally.
- Add storage object policies for authorized upload/update/delete.
- Restrict writes to authorized admins.
- Validate object paths and file metadata in the application.
- Do not assume SQL can configure every dashboard setting.
- Document any manual bucket/dashboard configuration separately.
- Never expose private media by making a bucket public merely to simplify rendering.

---

# 6. Consolidated SQL deliverable

The coding agent must create exactly:

`database_setup.sql`

Requirements:
- One file contains the full database setup in dependency order.
- Clearly numbered sections.
- Comments explain the purpose of tables, constraints, indexes, functions, triggers and policies.
- Safe to execute in a fresh intended Supabase project.
- Avoid destructive reset statements.
- Avoid dropping existing user data.
- Make the script rerunnable only where it is safe and practical; clearly document any non-idempotent sections.
- Do not silently swallow errors with broad exception handling.
- Include verification queries at the end.
- Include a clear statement that the script has not been run in the user's Supabase project.
- Do not create a second SQL file for seed data, RLS or storage.
- Do not execute the SQL against Supabase.
- Do not claim tables, buckets, policies or triggers exist until the owner runs the script and verifies them.

If the project already has schema objects, first compare them with the proposed script. Do not blindly execute conflicting `CREATE TABLE` statements or overwrite existing structures. Prepare a safe, reviewed migration strategy within the single consolidated file or ask for approval before destructive/ambiguous changes.

## 6.1 Manual execution instructions to include

The agent must provide:
1. Supabase project prerequisites.
2. How to open SQL Editor.
3. How to paste/upload `database_setup.sql`.
4. Whether to run all statements in one execution or in documented stages within that one file.
5. How to read and resolve SQL errors.
6. Verification queries for tables, indexes, constraints, functions, triggers, RLS and policies.
7. Storage bucket verification.
8. Manual Dashboard tasks not achievable through SQL.
9. How to provision the first Super Admin safely.
10. What output/results the owner should report back.

Do not require the coding agent to log into Supabase or execute the SQL.

---

# 7. Supabase integration in the admin application

Use the approved connection architecture after resolving the Express conflict.

If the owner approves direct browser-to-Supabase access:
- Use the Supabase publishable/anon key only in the browser.
- Enforce RLS for every exposed table and Storage bucket.
- Do not put service-role credentials in `VITE_*` variables.
- Validate all form inputs before submission and rely on database constraints/RLS as the final boundary.
- Use centralized query services/hooks.

If Express remains in the architecture:
- Browser calls the approved API for privileged workflows.
- Express validates the authenticated user and permission.
- Express uses only necessary server-side credentials.
- Keep database RLS as defense in depth.
- Do not duplicate business logic inconsistently between frontend and backend.

Environment:
- Provide `.env.example` with variable names and safe placeholders.
- Validate required environment variables at startup.
- Do not commit real secrets.
- Explain which variables are browser-safe and which are server-only.

---

# 8. Admin pages and functional acceptance

Create the pages only for approved Phase 1 scope. Suggested routes (adapt to existing router):

- `/admin/login`
- `/admin`
- `/admin/products`
- `/admin/products/new`
- `/admin/products/:id`
- `/admin/categories`
- `/admin/brands`
- `/admin/attributes`
- `/admin/inventory`
- `/admin/inventory/movements`
- `/admin/suppliers` (only if clarified)
- `/admin/orders`
- `/admin/orders/:id`
- `/admin/customers`
- `/admin/admin-users`
- `/admin/roles`
- `/admin/coupons`
- `/admin/promotions`
- `/admin/banners`
- `/admin/tax-settings`
- `/admin/shipping-settings`
- `/admin/notifications`
- `/admin/activity-logs`
- `/admin/settings`

For every list page:
- Search.
- Filters.
- Sorting.
- Pagination.
- Loading state.
- Empty state.
- Error state.
- Clear/reset filters.
- Row actions subject to permission.

For every form:
- Required-field validation.
- Correct data types and ranges.
- Clear inline errors.
- Submit loading state.
- Success/error feedback.
- Cancel/back behavior.
- Unsaved-change protection where appropriate.
- Permission-aware controls.

For destructive actions:
- Confirmation dialog.
- Explain the effect.
- Prefer archive/deactivate where history depends on the record.
- Log the action.

No fake save buttons, nonfunctional filters, static mock metrics or placeholder CRUD should be presented as complete functionality.

---

# 9. Testing and verification

The agent must create a testing plan and run available local tests. It must not claim the database is live or has been created.

## 9.1 Frontend
- Clean install.
- Vite development server starts.
- Production build succeeds.
- Lint/type checks if configured.
- Admin routes render.
- Responsive sidebar and forms.
- Theme switch works.
- Loading/empty/error/success states work.
- Keyboard navigation and focus states are checked.

## 9.2 Authentication and authorization
- Signed-out user cannot access admin pages.
- Authenticated non-admin cannot access admin records.
- Admin cannot perform Super Admin-only actions.
- User cannot assign themselves a privileged role.
- Direct Supabase/API access is blocked by policy where unauthorized.
- Session expiration is handled.
- No secrets appear in browser bundles or logs.

## 9.3 Data operations
- Product create/read/update/archive.
- Multiple product images upload and ordering.
- Variant CRUD.
- Brand/category/subcategory CRUD.
- Supplier CRUD only if approved.
- Inventory adjustment and movement history.
- Price/MRP validation.
- Tax configuration CRUD with no invented rates.
- Coupon CRUD.
- Order list/detail and status-history handling.
- Customer list/detail permissions.
- Banner/settings CRUD.
- Activity log records.

## 9.4 Database verification

Provide SQL verification queries for:
- Expected tables.
- Primary/foreign keys.
- Unique/check constraints.
- Indexes.
- Functions and triggers.
- RLS enabled state.
- Policies per table.
- Storage buckets and policies.
- Essential seed categories.

The owner will execute `database_setup.sql` in Supabase SQL Editor and return the actual result. Record database setup as `PENDING OWNER EXECUTION` until then.

---

# 10. Security and data integrity requirements

- RLS enabled for all exposed tables.
- Least-privilege role permissions.
- No public admin registration.
- No hardcoded admin password.
- No service-role key in client code.
- No plaintext passwords or OTPs.
- Validate all user input.
- Protect against SQL injection, XSS, IDOR and privilege escalation.
- Secure Storage policies.
- Use audit logs for privileged changes.
- Preserve historical order/invoice snapshots.
- Use numeric precision for monetary/tax fields.
- Use transaction-safe stock adjustments.
- Prevent negative inventory unless explicitly approved.
- Do not trust client-supplied prices/tax totals.
- Do not expose unnecessary customer personal information.
- Do not create broad RLS policies for convenience.
- Do not store payment card data.
- Payment integration is explicitly out of scope.

---

# 11. Out-of-scope boundary

Do not implement these in Phase 1:
- Customer storefront.
- Customer registration/login UI.
- Customer profile and address management UI.
- Product browsing/search UI for shoppers.
- Cart, wishlist or comparison UI for shoppers.
- Checkout or order placement.
- Payment gateway, Razorpay, UPI, COD processing or webhooks.
- Seller portal.
- Delivery staff portal.
- Customer support staff portal.
- Courier API integration.
- Email/WhatsApp sending integrations.
- PDF invoice generation unless separately approved as an explicit Phase 1 addition.
- Mobile application.

Admin may manage and inspect the corresponding configuration/records where included in scope, but must not implement the excluded user journeys.

---

# 12. Phase 1 completion criteria

Phase 1 is complete only when all applicable items below are verified:

1. Actual repository and reference files audited.
2. Brand and architecture conflicts resolved or explicitly documented as blockers.
3. Admin layout and responsive navigation implemented.
4. Secure admin authentication implemented.
5. Role/permission checks enforced beyond the UI.
6. Dashboard metrics come from actual database records.
7. All approved catalog modules have working CRUD.
8. Multiple product images use Supabase Storage correctly.
9. Product variants/attributes use a documented normalized model.
10. Brand/category/subcategory administration works.
11. Supplier/dealer module follows the owner-confirmed meaning.
12. Inventory changes are traceable and transaction-safe.
13. Pricing and tax configuration validate input.
14. Coupon/promotion management follows approved rules.
15. Admin order/customer views use real records and preserve history.
16. Admin account management follows least privilege.
17. Banner, shipping and website settings work within approved scope.
18. Notifications/activity logs are backed by real records.
19. One complete `database_setup.sql` exists.
20. SQL includes tables, relationships, constraints, indexes, functions, triggers, RLS, roles/permissions, storage setup and seed records as applicable.
21. Manual Supabase execution and verification instructions are documented.
22. SQL has not been falsely reported as executed.
23. Tests are run and exact outcomes recorded.
24. `.ai/` documentation is updated.
25. No excluded customer/staff/payment integration scope has been started.

If a requirement is blocked by missing owner input, mark it `BLOCKED` and explain the exact decision required. Do not mark the phase complete while critical security or data-integrity criteria remain unverified.

---

# 13. Required `.ai/` documentation maintenance

Maintain these files in the actual repository:

- `.ai/PROJECT_CONTEXT.md`
- `.ai/CURRENT_STATE.md`
- `.ai/PROGRESS.md`
- `.ai/TASKS.md`
- `.ai/ARCHITECTURE.md`
- `.ai/DATABASE_SCHEMA.md`
- `.ai/FILE_MAP.md`
- `.ai/DEVELOPMENT_LOG.md`
- `.ai/BUGS_AND_ISSUES.md`
- `.ai/DECISIONS.md`
- `.ai/TESTING.md`
- `.ai/DEPLOYMENT.md`
- `.ai/DEVELOPMENT_RULES.md`
- `.ai/REFERENCE_AUDIT.md`

Update:
- `PROJECT_CONTEXT.md` with the verified Trenzo scope and phase boundaries.
- `CURRENT_STATE.md` with the exact phase, what is complete, what remains, blockers and one precise next action.
- `PROGRESS.md` with verified completed/in-progress/pending items.
- `TASKS.md` with task IDs, status, dependencies and acceptance criteria.
- `ARCHITECTURE.md` with the approved frontend/database/API topology.
- `DATABASE_SCHEMA.md` with every table, field, relationship, constraint, index, RLS policy, function, trigger and migration section.
- `FILE_MAP.md` whenever files are created, modified, moved or deleted.
- `DEVELOPMENT_LOG.md` with dated changes, commands and test outcomes.
- `BUGS_AND_ISSUES.md` with reproduction, impact, status and resolution.
- `DECISIONS.md` with approved decisions only; keep proposals and unanswered questions separate.
- `TESTING.md` with exact commands, environment and results.
- `DEPLOYMENT.md` with verified hosting/environment information.
- `DEVELOPMENT_RULES.md` with any new project-specific rules.
- `REFERENCE_AUDIT.md` with actual files inspected and any conflicts.

At the end of every meaningful task:
1. Update all affected `.ai/` files.
2. Record created/modified/deleted files.
3. Record SQL changes and the matching schema documentation.
4. Record tests that passed, failed, were blocked or were not run.
5. Record owner decisions still needed.
6. Update `CURRENT_STATE.md` with one exact next action.

Never claim SQL was executed in Supabase unless the owner reports execution results or an authorized tool verifies it. Never claim deployment is live without verification.

---

# 14. Required implementation workflow

Follow this sequence:

## Step A — Audit
Inspect repository, `ref/`, `.ai/`, current code and existing database assets. Report exact findings.

## Step B — Clarify
Ask only the decisions that block safe implementation. Record unresolved matters.

## Step C — Database design
Prepare a table/relationship plan and RLS matrix before writing SQL. Review it against project requirements and historical-data needs.

## Step D — Create the one SQL file
Create `database_setup.sql` only after schema and permission decisions are sufficiently clear. Include comments and verification queries. Do not execute it in Supabase.

## Step E — Build admin foundation
Implement app shell, authentication, navigation, role guards and theme foundation.

## Step F — Implement admin modules
Build and verify catalog, product media/variants, inventory, pricing/tax configuration, coupons/promotions, orders/customers, admin users, banners, shipping/site settings and activity logs in dependency order.

## Step G — Connect and verify
Connect each UI operation to the actual schema. Test RLS and all CRUD paths. Do not leave mock data in production-facing pages.

## Step H — Document and report
Update `.ai/` and provide a phase report with files, schema, tests, blockers and next action.

---

# 15. First response required from the coding agent

Before writing code, respond with:

1. Exact repository root and project inventory.
2. Exact files found in `ref/`.
3. Exact files found in `.ai/`.
4. Whether `database_setup.sql` or existing migrations already exist.
5. Existing frontend/backend/Supabase setup.
6. Design identity conflict: SmartBuy vs Trenzo.
7. Technology conflict: Express architecture vs Supabase-direct Phase 1 stack.
8. Seller vs supplier/dealer distinction.
9. Unresolved inventory, tax, permissions and order rules.
10. Proposed normalized schema domains and relationship overview.
11. Proposed admin module sequence.
12. Any questions that must be answered before implementation.

Do not start implementation until the owner provides the required authorization. This prompt is intended to be handed to the coding agent; it is not permission for this assistant to start coding in this conversation.

**End of Phase 1 development prompt.**
