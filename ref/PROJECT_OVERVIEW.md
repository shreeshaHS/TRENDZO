# PROJECT_OVERVIEW.md

> **Project:** Trenzo\
> **Tagline:** Everything You Need, All in One Place.\
> **Document status:** Initial requirements baseline (Draft v0.1)\
> **Basis:** User-submitted E-commerce Idea & Requirements
> Questionnaire\
> **Scope:** Business concept and initial requirements only. No code or
> development prompt.

## 1. Executive summary

Trenzo is planned as a Pan-India, multi-brand, multi-category e-commerce
marketplace. Its stated tagline is "Everything You Need, All in One
Place." The initial catalog will cover electronics, wearables, clothing
and fashion, home appliances, sports and fitness, gaming, and furniture.

The submitted business model combines multiple independent sellers,
sales by the admin/platform, and a commission-based marketplace
approach. Sellers set their own product prices. The precise hybrid
operating model, inventory ownership, seller onboarding workflow,
commission rules and seller settlement process remain to be confirmed.

The intended customer experience includes account registration and email
verification, product discovery, comparison, wishlist, cart, offers,
order placement and tracking, cancellations, returns/refunds,
notifications and customer support. Admin operations include customer,
seller, staff, catalog, inventory, order, payment, promotion,
commission, review, refund and reporting management.

The planned operating region is India-wide. English, Hindi and Kannada
are listed as supported languages. The owner states that GST
registration is active and GST invoices are required in PDF format.

Preferred technology direction: React + Vite, Node.js + Express,
Supabase and Vercel. This is a preference list, not yet a finalized
deployment architecture.

## 2. Brand identity

  -----------------------------------------------------------------------
  Item                                Current answer
  ----------------------------------- -----------------------------------
  Brand                               **Trenzo**

  Tagline                             **Everything You Need, All in One
                                      Place.**

  Store type                          Multi-brand marketplace

  Domain                              Not provided

  Logo availability                   Not provided

  Brand/design character              Premium modern, luxury-influenced,
                                      colourful and vibrant

  Theme                               Both dark and light, with a theme
                                      switch

  Palette                             Dark graphite/black with orange
                                      accents was suggested earlier, but
                                      not explicitly confirmed as final
  -----------------------------------------------------------------------

The brand should feel modern and premium while remaining suitable for a
broad marketplace. The final logo, palette, typography, default theme
and design tokens remain to be approved.

## 3. Store type and catalog

### 3.1 Store model

**Confirmed:** Multi-brand marketplace.

The questionnaire also lists multiple independent sellers,
admin/platform sales, commission-based marketplace operation and a
hybrid model. The working interpretation is a hybrid multi-vendor
marketplace, pending confirmation of the exact operational arrangement.

### 3.2 Main categories

1.  Electronics
2.  Wearables
3.  Clothing and Fashion
4.  Home Appliances
5.  Sports and Fitness
6.  Gaming
7.  Furniture

Subcategories have not yet been provided. They must be defined before
the catalog structure is finalized.

### 3.3 Seller and product participation

-   Multiple independent sellers are intended to list products.
-   Admin/platform product sales are also mentioned.
-   Sellers set their own product prices.
-   Seller registration is described as both admin-created accounts and
    seller applications with admin approval; how these two methods work
    together is unclear.
-   Inventory ownership and management responsibility are unspecified.
-   Excluded/prohibited product categories are unspecified.
-   Product attributes, SKU rules, image requirements, stock rules and
    listing approval workflow are not yet defined.

## 4. Target customers and operating region

### Target customers

The questionnaire includes students, working professionals, families,
general public, businesses and everyone. Since these options were pasted
without explicit selections, the final target segments are not
confirmed. No target age range was provided.

### Geography and languages

  Item                       Answer
  -------------------------- ----------------------------
  Country                    India
  Coverage                   Pan-India
  State/city limitations     Not specified
  Languages                  English, Hindi and Kannada
  International operations   Not specified

The platform should account for pincode-based serviceability and
delivery charges. The pincode data source, serviceable zones and
translation workflow remain open decisions.

## 5. Business model

### 5.1 Supplied model elements

-   Multi-brand marketplace.
-   Multiple independent sellers.
-   Admin/platform also sells products.
-   Commission-based marketplace.
-   Hybrid approach.
-   Sellers set their own product prices.

### 5.2 Working description

Trenzo is expected to provide a shared marketplace where independent
sellers list products and the platform/admin may also sell products
directly. Sellers determine their own selling prices. The platform is
expected to manage marketplace operations and may earn commission on
eligible seller transactions.

### 5.3 Decisions not supplied

-   Whether every seller listing requires admin approval.
-   Whether admin-owned products have separate inventory.
-   Who owns and maintains inventory for each product.
-   Commission percentage and calculation basis.
-   Whether commission varies by seller or category.
-   How discounts, shipping, taxes, refunds and payment fees affect
    commission.
-   Seller payout schedule and settlement method.
-   Who bears shipping, return and refund costs.
-   Whether sellers may fulfil orders themselves.

These are not assumed or finalized in this document.

## 6. Customer-facing features

The following capabilities were listed in the questionnaire and are
recorded as requested scope. Detailed workflows and rules remain to be
defined.

### Account and profile

-   Email/password registration and login.
-   Email OTP verification.
-   Forgot password.
-   Customer profile.
-   Multiple delivery addresses.

### Product discovery

-   Product search.
-   Category and subcategory browsing.
-   Filters and sorting.
-   Product comparison, including smart product comparison.
-   Wishlist.

### Shopping and promotions

-   Shopping cart.
-   Coupons and offers.
-   Product recommendations.
-   Flash sales and limited-time offers.
-   Personalized offers.
-   Automatic coupon generation.

### Orders and support

-   Order placement.
-   Order tracking.
-   Order cancellation.
-   Return/refund requests.
-   Notifications.
-   Customer support.

### Reviews and trust

-   Product reviews and ratings.
-   Product availability and stock information should be communicated
    clearly; exact display rules are not specified.

## 7. Admin features

The questionnaire lists these administration capabilities:

1.  Admin dashboard.
2.  Customer management.
3.  Seller management and approval.
4.  Delivery staff management.
5.  Product management.
6.  Category/subcategory management.
7.  Inventory management.
8.  Order management.
9.  Payment management.
10. Coupon/discount management.
11. Commission management.
12. Reports and analytics.
13. Website banners and promotions.
14. Review management.
15. Return/refund management.
16. Website settings and content management.

Workflows requiring later definition include seller approval, product
moderation, inventory adjustment, order fulfilment, refund approval,
coupon eligibility, commission configuration, campaign scheduling,
review moderation and audit history.

## 8. Staff roles and access

### Roles identified

-   Super Admin
-   Admin
-   Seller
-   Delivery Staff
-   Customer Support Staff

The questionnaire does not specify whether each role has a separate
dashboard, whether permissions differ, or whether admins can create
staff accounts. The exact role-permission matrix is therefore undecided.

**Planning recommendation, not a confirmed requirement:** use role-based
access with least-privilege permissions. Each role should only access
the functions and information needed for its responsibilities.

Possible responsibility areas (to be confirmed): - Super Admin: overall
platform configuration and high-level administration. - Admin:
day-to-day marketplace operations. - Seller: own listings, stock and
seller orders. - Delivery Staff: assigned deliveries and status
updates. - Customer Support Staff: customer queries and permitted
support workflows.

## 9. Payments

### Payment methods listed

-   Cash on Delivery (COD)
-   Razorpay
-   UPI
-   Debit/credit cards
-   Net banking
-   Wallet
-   QR code

Razorpay appears among the suggested choices, but a final gateway
selection was not explicitly confirmed. It is recorded as a
candidate/preference only. Some payment methods may be supported through
the selected gateway rather than requiring separate integrations.

### Decisions pending

-   Final gateway selection and account configuration.
-   Whether "wallet" means a Trenzo internal wallet, third-party wallet
    payments, or both.
-   COD eligibility and limits.
-   QR payment and reconciliation workflow.
-   Payment failure/retry behavior.
-   Refund handling.
-   Seller payout and settlement model.
-   Split-payment/commission settlement requirements.
-   Responsibility for gateway fees and chargebacks.

## 10. Delivery and shipping

### Supplied requirements

-   Pincode-based serviceability.
-   Dynamic delivery charges by pincode.
-   Charges based on pincode and order value.
-   First-order free delivery.
-   Delivery tracking.
-   Estimated delivery date.
-   Delivery staff assignment.
-   Delivery confirmation.

The questionnaire lists admin-managed delivery, third-party courier
integration, seller-managed shipping and hybrid fulfilment, but does not
clearly select one final model.

### Decisions pending

-   Final fulfilment model.
-   Preferred courier partner, if any.
-   Source and maintenance process for pincode serviceability.
-   Delivery-charge slabs/formula.
-   First-order offer eligibility and exclusions.
-   Whether the offer applies to every serviceable pincode.
-   Delivery assignment and status workflow.
-   Delivery confirmation/proof method.
-   Failed delivery, reattempt and return-to-origin rules.
-   Responsibility for return shipping charges.

## 11. GST and invoices

  Item                        Answer
  --------------------------- ---------------------------------
  GST registration            Registered (as stated by owner)
  GST invoice                 Required
  Format                      PDF
  Multi-seller GST handling   Not specified

The platform is expected to support GST invoices in PDF format.

Open GST/invoice decisions: - Legal entity and GSTIN configuration. -
Who issues invoices for platform-owned products. - Whether each
marketplace seller issues its own invoice. - Whether the platform
generates seller invoices, platform invoices or both. - Product tax
classification and applicable tax configuration. - Credit notes and
refund adjustments. - Invoice numbering and financial-year sequence. -
Required invoice fields and branding. - Whether e-invoicing or other
compliance workflows apply.

The questionnaire does not establish the GST treatment for marketplace
sellers. Confirm the model with a qualified GST professional before
launch.

## 12. Special features

The owner listed:

-   First-order free delivery.
-   Dynamic delivery charges by pincode.
-   Automatic coupon generation.
-   Email OTP.
-   WhatsApp notifications.
-   Product recommendations.
-   Flash sales.
-   Limited-time offers.
-   Advanced analytics.
-   Smart product comparison.
-   Low-stock notifications.
-   Personalized offers.

Further definition is required:

  -----------------------------------------------------------------------
  Feature                             Details still needed
  ----------------------------------- -----------------------------------
  First-order free delivery           Eligibility, exclusions and who
                                      funds the offer

  Pincode delivery charges            Rate table/formula and data source

  Automatic coupons                   Trigger, eligibility, limits and
                                      expiry

  WhatsApp notifications              Provider, consent, templates and
                                      event triggers

  Recommendations                     Rules and personalization scope

  Flash sales                         Scheduling, stock limits and seller
                                      participation

  Personalized offers                 Data rules, consent and eligibility

  Smart comparison                    Category-specific comparison
                                      attributes

  Low-stock alerts                    Threshold and notification
                                      recipients

  Advanced analytics                  Metrics, dashboards and export
                                      needs
  -----------------------------------------------------------------------

No additional unique feature description was supplied.

## 13. Business rules and policies

These fields were left blank and must not be invented:

  Rule                    Status
  ----------------------- --------------
  Minimum order value     Not provided
  Maximum order value     Not provided
  Return period           Not provided
  Cancellation rules      Not provided
  Discount rules          Not provided
  Commission percentage   Not provided
  Other business rules    Not provided

Additional policies to define include refund timelines, non-returnable
categories, partial cancellations, seller dispatch deadlines,
multi-seller cart/order splitting, shipping-fee allocation, coupon
stacking, stock reservation, overselling prevention and dispute
handling.

## 14. Technical preferences

  Layer                        Preferred technology
  ---------------------------- ----------------------
  Frontend                     React + Vite
  Backend                      Node.js + Express
  Database/platform services   Supabase
  Hosting                      Vercel

These are user preferences, not a finalized architecture.

Technical decisions still required: - Which Supabase services will be
used (database, authentication, storage, etc.). - Whether Express runs
as a separately hosted service or in a deployment-compatible serverless
arrangement. - Where the backend service will be hosted. - Product
image/media storage. - Email OTP and transactional email provider. -
WhatsApp messaging provider. - Payment and courier integrations. -
Logging, monitoring, backups and recovery. - Development, staging and
production environments. - Domain, DNS and SSL setup.

The Vercel + Express + Supabase combination needs an explicit deployment
design. The questionnaire does not establish where a persistent Express
server will run.

## 15. Future scope

The following were left unanswered: - Customer mobile application. -
Seller mobile application. - Additional languages. - International
expansion. - Other future plans.

These are undecided and are not treated as confirmed initial-release
requirements.

## 16. Competitive positioning and project priorities

The questionnaire asks what should make Trenzo different from Amazon and
Flipkart and what the biggest priority is, but no answers were supplied.

Smart comparison, broad product discovery, pincode-aware delivery and
seller experience are possible differentiation themes based on the
listed features. They are not confirmed unique selling propositions.

The owner must still identify the primary launch priority and the
intended competitive advantage.

## 17. Requirements status

### Supplied / established

-   Brand name Trenzo and stated tagline.
-   Multi-brand marketplace.
-   Seven main product categories.
-   India-wide operating coverage.
-   English, Hindi and Kannada.
-   Dark and light themes with a switch.
-   Premium modern, luxury-influenced, colourful and vibrant design
    preference.
-   Sellers set their own prices.
-   Independent sellers and admin/platform sales are both contemplated.
-   Customer feature list in Section 6.
-   Admin feature list in Section 7.
-   Five staff roles identified.
-   Payment methods listed in Section 9.
-   Pincode-based serviceability and dynamic delivery charges.
-   First-order free-delivery offer.
-   Tracking, estimated delivery, staff assignment and confirmation.
-   GST registration stated as registered; PDF GST invoices required.
-   Special features listed in Section 12.
-   Preferred stack: React + Vite, Node.js + Express, Supabase and
    Vercel.

### Partially specified

-   Hybrid marketplace operating rules.
-   Seller account creation and approval.
-   Inventory ownership.
-   Payment gateway selection.
-   Seller settlement and commission rules.
-   Delivery/fulfilment model.
-   Delivery charge calculation.
-   Multi-seller GST invoicing.
-   Staff dashboards and permissions.
-   Target customer groups.
-   Final visual palette and default theme.

### Not provided / undecided

-   Domain and logo status.
-   Product subcategories.
-   Target age group and confirmed customer segments.
-   Excluded product categories.
-   Inventory responsibility.
-   Staff account creation policy and permission matrix.
-   Final payment gateway and settlement model.
-   Preferred courier.
-   Minimum/maximum order values.
-   Return period and cancellation rules.
-   Discount rules and commission percentage.
-   Seller-wise GST/invoice responsibility.
-   Mobile app and international plans.
-   Unique selling proposition and launch priority.

## 18. Open decisions checklist

### Brand and catalog

-   [ ] Confirm brand name Trenzo and tagline.
-   [ ] Provide domain and logo status.
-   [ ] Define subcategories under all seven main categories.
-   [ ] Confirm target customer groups and age range.
-   [ ] List excluded product categories.
-   [ ] Confirm how admin-owned products differ from seller products.
-   [ ] Define inventory ownership and stock responsibility.

### Seller and staff operations

-   [ ] Decide whether sellers self-register, receive admin-created
    accounts, or both.
-   [ ] Define seller and product approval workflows.
-   [ ] Confirm separate dashboards for each role.
-   [ ] Define role permissions.
-   [ ] Confirm who can create staff accounts.

### Commercial and payments

-   [ ] Confirm payment gateway.
-   [ ] Define seller payout/settlement process.
-   [ ] Set commission percentage and calculation basis.
-   [ ] Define wallet and QR payment behavior.
-   [ ] Define COD rules and eligibility.

### Delivery and policies

-   [ ] Select fulfilment model and courier partners.
-   [ ] Define pincode data source.
-   [ ] Define delivery-charge formula.
-   [ ] Define first-order free-delivery eligibility.
-   [ ] Set return period and cancellation rules.
-   [ ] Define failed delivery and refund policies.

### GST and launch

-   [ ] Define invoice responsibility for platform and seller products.
-   [ ] Define seller GST information requirements.
-   [ ] Confirm invoice fields and numbering.
-   [ ] Review tax configuration with a GST professional.
-   [ ] Confirm launch-critical special features.
-   [ ] Define Trenzo's unique selling proposition.
-   [ ] Identify the biggest launch priority.
-   [ ] Decide future mobile-app and international plans.

## 19. Initial project scope statement

Trenzo is planned as a Pan-India, multi-brand, multi-category e-commerce
marketplace with a premium modern identity, dark/light theme support and
English, Hindi and Kannada language support. Its initial catalog is
expected to cover electronics, wearables, clothing and fashion, home
appliances, sports and fitness, gaming and furniture.

Independent sellers and admin/platform sales are both contemplated, with
sellers setting their own prices. The customer experience is expected to
include account access and email verification, product discovery,
comparison, wishlist, cart, offers, order management, tracking,
cancellation, returns/refunds, notifications and support.

The administration scope includes marketplace, catalog, inventory,
order, payment, promotion, commission, review, refund and reporting
management, with roles for Super Admin, Admin, Seller, Delivery Staff
and Customer Support Staff.

The platform is expected to support pincode-based delivery
serviceability and dynamic shipping charges, a first-order free-delivery
offer, delivery tracking and assignment, multiple payment methods, and
PDF GST invoices.

The preferred technology direction is React + Vite, Node.js + Express,
Supabase and Vercel. Final architecture and deployment responsibilities
remain open.

This document is an initial requirements baseline. It deliberately
distinguishes supplied answers from incomplete decisions and does not
invent commercial, tax, delivery, commission or policy values.

## 20. Document control

  Field       Value
  ----------- ------------------------------------------
  Document    `PROJECT_OVERVIEW.md`
  Project     Trenzo
  Version     0.1 --- Initial questionnaire analysis
  Status      Draft requirements baseline
  Source      User-submitted questionnaire
  Next step   Resolve open decisions and confirm scope

**End of `PROJECT_OVERVIEW.md`**
