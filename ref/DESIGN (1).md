# Trenzo --- Design System & UI/UX Blueprint

> **Document:** `DESIGN.md`\
> **Project:** Trenzo --- Multi-category e-commerce marketplace\
> **Purpose:** Primary visual and interaction specification for future
> implementation\
> **Status:** Design direction derived from three user-provided
> reference screenshots\
> **Scope:** Design only. This document does not contain website code or
> a development prompt.

------------------------------------------------------------------------

## 0. Executive design decision

### Selected direction

**Dark Modern Marketplace with Precision Orange Accents**

Trenzo should combine the structure and product-discovery strengths of
the TechHaven marketplace screenshot with selected presentation ideas
from the other two references:

  -----------------------------------------------------------------------
  Reference               Role in Trenzo        Adopt
  ----------------------- ----------------------- -----------------------
  TechHaven               Primary marketplace     Dark graphite
                          reference               foundation, orange
                                                  action color, compact
                                                  utility strip,
                                                  horizontal navigation,
                                                  category tiles, product
                                                  cards, campaign banner,
                                                  reviews and structured
                                                  footer

  Market Masters          Secondary campaign      Strong campaign color
                          reference               fields, oversized
                                                  product imagery,
                                                  concise editorial
                                                  headline, focused call
                                                  to action and generous
                                                  hero composition

  Daylog                  Secondary               Rich product gallery,
                          product-detail          clear purchase
                          reference               information, variant
                                                  selectors, stock state,
                                                  delivery/trust
                                                  information and related
                                                  products
  -----------------------------------------------------------------------

The references are inspiration, not assets or templates to reproduce.
Trenzo must use its own logo, brand voice, photography, content,
component proportions and page composition.

### Design goals

1.  Make a multi-category marketplace feel curated rather than crowded.
2.  Make product discovery, comparison and purchase straightforward.
3.  Use a dark, premium visual identity without sacrificing readability.
4.  Use orange selectively to guide attention toward actions, offers and
    important highlights.
5.  Keep the experience consistent across electronics, fashion, home,
    lifestyle and other categories.
6.  Provide a coherent visual system for customer, seller, delivery and
    admin experiences.
7.  Make desktop layouts information-rich while keeping mobile shopping
    simple and focused.

### Design principles

-   **Clarity before decoration:** users should understand what a
    section does at a glance.
-   **Product-first presentation:** product imagery and essential buying
    information receive priority.
-   **Controlled contrast:** dark surfaces, light text and orange
    actions must have clear roles.
-   **Consistent behavior:** similar controls should look and behave the
    same across pages.
-   **Useful motion:** animation confirms actions or communicates
    hierarchy; it should not delay tasks.
-   **Responsive by design:** mobile is a first-class shopping
    experience, not a compressed desktop page.
-   **Trust at decision points:** delivery, returns, payment and seller
    information should be easy to find.

------------------------------------------------------------------------

## 1. Screenshot analysis: evidence, estimates and inference

### 1.1 Reference 1 --- TechHaven marketplace

**Directly visible**

-   A dark charcoal/near-black page background with slightly lighter
    section and card surfaces.
-   A narrow top announcement strip communicating free shipping and a
    help contact.
-   A brand mark and wordmark at the left of the main navigation.
-   Horizontal navigation with Home, Shop, Categories, Deals, New
    Arrivals, Blog and Contact.
-   Search, account and cart icons on the right.
-   A large hero carousel with a two-line uppercase headline, short
    supporting copy, small trust/service indicators and an orange CTA.
-   Product imagery arranged prominently on the right side of the hero.
-   Carousel position indicators near the lower edge of the hero.
-   A category section containing compact image tiles.
-   A featured-products section with a multi-column product-card row.
-   Product cards containing image, title, price, rating/review
    information and orange add-to-cart controls.
-   A promotional banner with discount messaging, countdown-style
    blocks, CTA and product imagery.
-   A customer review section with quote marks, star ratings, short
    review text and customer identity.
-   A multi-column footer with brand summary, shopping links,
    customer-service links, company links, newsletter field, social
    links and payment marks.
-   Orange is used for CTAs, selected navigation detail, small
    headings/section accents and offer labels.

**Estimated, not measured**

-   The screenshot is a narrow portrait capture of a full-page
    desktop-oriented composition. It appears approximately 736 px wide
    in the supplied image, but that is the image width, not a verified
    CSS viewport.
-   The underlying design likely uses a centered content container,
    consistent horizontal gutters and a multi-column grid.
-   The product cards appear to have modest corner rounding, thin
    borders or subtle surface separation.
-   The page uses a compact sans-serif family, with a distinctive
    display face for the hero headline.
-   The background is likely a range of dark neutrals rather than one
    flat black.
-   The orange appears close to a vivid burnt orange, but exact sampled
    values are not available from the screenshot and the values in this
    document are proposed design tokens.

**Inferred behavior --- not verifiable from a static screenshot**

-   Navigation dropdowns, search suggestions, cart updates, account
    navigation and category links.
-   Carousel auto-advance, swipe and manual arrow behavior.
-   Product-card hover states, quick actions and image transitions.
-   Add-to-cart feedback, cart drawer or cart-page navigation.
-   Countdown timer behavior.
-   Responsive menu transformation on smaller screens.
-   Newsletter validation and review navigation.

### 1.2 Reference 2 --- Market Masters fashion campaign

**Directly visible**

-   A saturated orange outer background.
-   A large inset campaign panel with rounded corners and a warm, darker
    orange/brown surface.
-   A compact centered pill-shaped navigation group.
-   Small brand identity on the left and compact utility icons on the
    right.
-   A large two-line headline aligned on the left.
-   A short descriptive paragraph and a light CTA beneath it.
-   A large isolated orange puffer-jacket image as the central visual
    focus.
-   Price, previous price and size choices positioned to the right.
-   Small social icons and a short campaign phrase along the bottom.
-   The composition is intentionally sparse compared with the
    marketplace screenshot.

**Estimated, not measured**

-   The outer orange is approximately a vivid orange family; the inset
    panel uses a darker translucent or tonal orange treatment.
-   The panel has a large radius and a soft shadow or glow against the
    outer background.
-   The navigation may use a translucent surface, but transparency
    cannot be established conclusively from the flattened image.
-   The hero is likely arranged with a three-part composition: copy,
    product, purchase/variant details.

**Inferred behavior**

-   Size selection updates the selected state and potentially
    availability.
-   Navigation pill items route to collections or information pages.
-   CTA opens a product or collection.
-   Social icons open external social profiles.
-   Hero product and background may have subtle motion or parallax, but
    this is not proven by the screenshot.

**Trenzo adaptation**

Use this reference for occasional campaign landings, seasonal promotions
and category-specific editorial banners. Do not use its saturated orange
as the default background for the entire marketplace. Large orange
fields should be reserved for deliberate campaign moments.

### 1.3 Reference 3 --- Daylog luxury product detail

**Directly visible**

-   A dark near-black product-detail interface.
-   A left vertical category sidebar with brand mark, category
    navigation and a promotional editorial card.
-   A search field near the top of the main content.
-   Wishlist and shopping-bag icons in the upper-right area.
-   A product gallery with a large central product image and a vertical
    strip of thumbnails.
-   A discount badge above the gallery.
-   A product information panel on the right.
-   Product title, short description, star rating, review count, sale
    price, previous price and discount badge.
-   An in-stock indicator.
-   Color swatches and size selectors.
-   Quantity controls, wishlist/share icons, Add to Bag and Buy Now
    actions.
-   A row of product benefits such as premium fabric, breathability,
    lightweight construction and durability.
-   Shipping, returns and payment reassurance.
-   A related-products row beneath the primary purchase details.
-   Muted gold/beige accents on a dark background.

**Estimated, not measured**

-   The page appears to use a three-column desktop composition: category
    navigation, gallery and purchase details.
-   The gallery and details panels use rounded, slightly elevated dark
    surfaces.
-   Thin warm borders and subtle gold highlights provide separation.
-   The display type appears more editorial/serif-like for the product
    title, while supporting UI is compact sans-serif.
-   The product image is treated as a premium focal point with
    controlled lighting and a dark stage.

**Inferred behavior**

-   Thumbnail selection changes the main image.
-   Color and size options update selected states and may change the
    product image or availability.
-   Quantity controls update the selected quantity.
-   Wishlist and share actions respond to user input.
-   Add to Bag updates cart state and provides confirmation.
-   Related products navigate to other product pages.
-   The 360-degree control may open an interactive product viewer; its
    actual behavior is not visible.

**Trenzo adaptation**

Adopt the information hierarchy and gallery/purchase split, but make it
flexible enough for electronics, home goods, accessories and fashion.
Not every category needs size selectors, color swatches or fabric
benefits. Product attributes must be category-aware.

### 1.4 Confidence labels used in this document

-   **Visible:** directly observed in one or more supplied screenshots.
-   **Estimate:** proposed numeric value or visual interpretation; not
    an exact measurement from the source.
-   **Recommendation:** a design choice proposed for Trenzo.
-   **Inferred:** behavior suggested by a static visual but not
    demonstrated.

All numeric tokens below are proposed starting values for the Trenzo
design system, not measurements extracted from the screenshots.

------------------------------------------------------------------------

## 2. Brand identity and visual direction

### 2.1 Brand character

Trenzo should feel:

-   Modern
-   Confident
-   Dependable
-   Product-focused
-   Accessible
-   Efficient
-   Premium without feeling exclusive or intimidating

### 2.2 Visual signature

The signature visual language is:

-   Graphite and charcoal surfaces.
-   Warm white text with carefully controlled muted text.
-   Bright orange action accents.
-   Product photography with accurate color and clean cutouts where
    appropriate.
-   Fine separators and restrained shadows.
-   Compact marketplace navigation.
-   Clear section headings with a small orange accent mark or line.
-   Strong, concise promotional typography.
-   Consistent iconography.

### 2.3 Avoid

-   Using pure black for every surface.
-   Making every button, label and icon orange.
-   Excessive neon glow.
-   Overly dense product cards.
-   Too many gradients competing with product images.
-   Large decorative animations that delay shopping.
-   Fashion-specific editorial styling on every category page.
-   Glassmorphism on every card.
-   Low-contrast grey text on dark backgrounds.
-   Unnecessary carousels for ordinary product lists.

------------------------------------------------------------------------

## 3. Color system

### 3.1 Core palette

The following HEX values are **proposed Trenzo tokens**, visually
informed by the screenshots. They are not claimed to be exact sampled
colors.

  ------------------------------------------------------------------------
  Token                    HEX                     Intended use
  ------------------------ ----------------------- -----------------------
  `color-bg`               `#0D0F12`               Main page background

  `color-surface-1`        `#15191E`               Primary cards and
                                                   panels

  `color-surface-2`        `#1C2229`               Raised cards,
                                                   navigation and drawers

  `color-surface-3`        `#252C34`               Hovered/selected
                                                   surfaces

  `color-border`           `#303943`               Standard separators and
                                                   borders

  `color-border-strong`    `#46515D`               Stronger outlines and
                                                   focus-adjacent borders

  `color-text-primary`     `#F5F6F7`               Main text and headings

  `color-text-secondary`   `#B5BDC6`               Supporting text

  `color-text-muted`       `#87919C`               Metadata and tertiary
                                                   labels

  `color-accent`           `#FF6A1A`               Primary actions and
                                                   brand accent

  `color-accent-hover`     `#E9570B`               Hover/pressed action
                                                   state

  `color-accent-soft`      `#3A2117`               Subtle accent
                                                   background

  `color-accent-text`      `#FFFFFF`               Text/icons on orange
                                                   buttons

  `color-success`          `#36B37E`               In-stock and successful
                                                   states

  `color-warning`          `#F2B84B`               Caution, limited stock
                                                   and pending states

  `color-danger`           `#E45B5B`               Errors, destructive
                                                   actions and unavailable
                                                   state

  `color-info`             `#62A8E5`               Informational messages

  `color-rating`           `#F5B942`               Rating stars
  ------------------------------------------------------------------------

### 3.2 Color usage rules

-   Orange is the primary action color, not a general decoration color.
-   Use orange for the main CTA, selected navigation indicator, sale
    emphasis and small section accents.
-   Use warm white for important text, not pure white everywhere.
-   Use secondary text for descriptions and metadata; ensure it remains
    readable.
-   Keep product photography as close to its real colors as possible.
-   Never communicate status through color alone; pair color with text
    or an icon.
-   Success green is reserved for positive status such as "In stock" or
    "Payment successful."
-   Red is reserved for errors, destructive actions and unavailable
    states.
-   Use gold/yellow primarily for ratings, limited-time offer emphasis
    and carefully selected premium details.

### 3.3 Optional campaign palette

For special seasonal or category campaigns only:

  Token                    HEX         Use
  ------------------------ ----------- ---------------------------
  `campaign-orange`        `#FF650A`   Large campaign field
  `campaign-orange-deep`   `#C84608`   Tonal depth
  `campaign-amber`         `#FF9B45`   Highlight
  `campaign-cream`         `#FFF3E8`   Light campaign text/panel

The Market Masters reference inspires this campaign treatment. It should
not replace the core dark marketplace palette.

### 3.4 Contrast and accessibility

-   Check all text/background combinations against WCAG 2.2 AA contrast
    targets.
-   Normal text should target at least 4.5:1 contrast.
-   Large text should target at least 3:1.
-   Essential UI boundaries and graphical controls should remain
    distinguishable.
-   Do not use muted text tokens for critical price, delivery, error or
    action information if contrast is insufficient.
-   Re-test contrast for hover, disabled, selected and overlay states.

------------------------------------------------------------------------

## 4. Typography system

### 4.1 Font direction

**Recommended primary family: Inter.**\
**Recommended display alternative: Manrope.**

Use one primary sans-serif family across most of the marketplace.
Manrope may be used for large display headings if it is loaded
consistently and does not create visual inconsistency.

Do not reproduce the exact display typeface from the reference without
identifying its license and availability. The TechHaven hero appears
geometric and condensed/display-oriented, but the exact font cannot be
established from the screenshot.

### 4.2 Type scale

Proposed desktop scale:

  Style               Size     Weight   Line height Usage
  ------------ ----------- ---------- ------------- ---------------------------
  Display XL     48--56 px   700--800     1.0--1.08 Homepage hero
  Display L      40--48 px   700--800          1.05 Campaign heading
  H1             32--40 px        700      1.1--1.2 Page title
  H2             24--30 px   650--700           1.2 Section heading
  H3             18--22 px   600--700          1.25 Card/panel heading
  Body large     16--18 px   400--500           1.5 Introductory copy
  Body           14--16 px        400     1.45--1.6 Main content
  Body small     12--14 px   400--500           1.4 Product metadata
  Label          11--12 px        600           1.2 Badges and compact labels
  Button         13--15 px   600--700      1.0--1.2 Actions

These are starting ranges, not screenshot measurements.

### 4.3 Typography rules

-   Use sentence case for most navigation and UI labels.
-   Reserve uppercase text for small labels, campaign eyebrows and
    selected hero treatments.
-   Avoid long all-uppercase paragraphs.
-   Keep line lengths comfortable; avoid overly wide descriptive text
    blocks.
-   Use tabular numerals for prices, quantities, ratings and countdown
    values where supported.
-   Use consistent currency formatting throughout the store.
-   Product titles should be easy to scan and should not be visually
    louder than prices or primary actions.
-   Avoid mixing more than two font families.

------------------------------------------------------------------------

## 5. Spacing, sizing and layout system

### 5.1 Spacing scale

Use a consistent 4 px base spacing scale.

  Token          Value Typical use
  ------------ ------- ----------------------------
  `space-1`       4 px Icon/text micro-gap
  `space-2`       8 px Compact control spacing
  `space-3`      12 px Card internal gaps
  `space-4`      16 px Standard padding
  `space-5`      20 px Content grouping
  `space-6`      24 px Card/section padding
  `space-8`      32 px Section spacing
  `space-10`     40 px Large content gap
  `space-12`     48 px Section separation
  `space-16`     64 px Major page spacing
  `space-20`     80 px Hero/large section spacing

### 5.2 Content container

Proposed desktop content width:

-   Maximum content width: approximately 1280--1360 px.
-   Wide desktop gutters: 32--48 px.
-   Tablet gutters: 24 px.
-   Mobile gutters: 16 px.
-   Center the main content area when the viewport is wider than the
    maximum content width.

### 5.3 Grid rules

-   Use a consistent 12-column mental grid for desktop page composition.
-   Use 4--8 columns for product grids depending on available width and
    card minimum width.
-   Keep product card widths consistent within the same grid.
-   Use 16--24 px gutters between product cards.
-   Do not force six product cards into a narrow viewport if the text
    and actions become cramped.
-   Keep category tiles visually consistent in a row.
-   Use a clear vertical rhythm between page sections.

### 5.4 Corner radius scale

Proposed values:

  Token             Radius Use
  --------------- -------- -------------------------------
  `radius-xs`         4 px Tiny labels and compact chips
  `radius-sm`         6 px Inputs and small controls
  `radius-md`        10 px Standard cards and buttons
  `radius-lg`        14 px Large cards and panels
  `radius-xl`        20 px Hero/campaign panels
  `radius-pill`     999 px Pills and circular controls

Use moderate rounding. Avoid making every component pill-shaped.

------------------------------------------------------------------------

## 6. Global page structure

### 6.1 Global shell

The public marketplace should generally follow this order:

1.  Announcement/shipping strip.
2.  Main brand and navigation header.
3.  Optional secondary category/navigation row.
4.  Main page content.
5.  Contextual campaign or service reassurance sections where relevant.
6.  Footer.

The header should remain visually consistent across the public-facing
shopping experience.

### 6.2 Announcement strip

**Visible inspiration:** TechHaven has a thin top strip for shipping
information and customer help.

**Trenzo specification:**

-   Height estimate: 28--34 px desktop.
-   Background: darkest surface or slightly differentiated graphite.
-   Text: 11--12 px.
-   Content: one short delivery/offer message on the left or centered;
    support link on the opposite side on wide screens.
-   Do not place multiple competing messages in a tiny strip.
-   On mobile, show one concise message; avoid horizontal text overflow.
-   If the strip is dismissible, preserve the user's dismissal for the
    current session or use a clearly defined product preference.

### 6.3 Main navigation header

**Desktop layout**

-   Brand/logo at the left.
-   Primary links in the center or immediately after the logo.
-   Search, account, wishlist (if enabled) and cart on the right.
-   Height estimate: 64--76 px.
-   Surface: `color-surface-1` or `color-bg`.
-   Bottom separator: `color-border`.
-   Header content aligned to the main page container.

**Navigation items**

-   Home
-   Shop / All Products
-   Categories
-   Deals
-   New Arrivals
-   Optional editorial/blog link
-   Help/Contact may move to footer or utility navigation if space is
    limited.

**Interaction recommendations**

-   Dropdowns open on click/tap and support keyboard operation.
-   Hover may preview a dropdown on desktop, but click must also work.
-   Active page receives a clear underline, accent marker or text
    treatment.
-   Search should have a visible focus state.
-   Cart icon should expose an accessible label and item count.
-   Do not rely on icon-only controls without accessible names.

### 6.4 Search experience

-   Search field should be prominent enough to locate quickly.
-   Placeholder should be concise, e.g. "Search products, brands and
    categories".
-   Search suggestions may include products, categories and recent
    searches.
-   Show a clear empty state and no-results state.
-   Keyboard users must be able to reach and select suggestions.
-   Mobile search should be easy to access, ideally in a dedicated row
    or expanded search view.
-   Avoid showing a large suggestion panel that obscures the whole page
    without a clear close action.

### 6.5 Footer

Use a structured multi-column footer inspired by TechHaven:

1.  Brand mark and short brand statement.
2.  Shop links.
3.  Customer service links.
4.  Company/policy links.
5.  Newsletter or updates area.
6.  Social links and payment/security marks.
7.  Copyright and legal information.

On mobile, convert columns into stacked groups or accessible accordions.
Do not shrink desktop columns until the text becomes unreadable.

------------------------------------------------------------------------

## 7. Homepage design specification

### 7.1 Homepage content order

Recommended order:

1.  Announcement strip.
2.  Main header.
3.  Hero/campaign section.
4.  Shop-by-category section.
5.  Featured products.
6.  Promotional campaign banner.
7.  Trending or best-selling products.
8.  Value/trust strip.
9.  Customer reviews or testimonials.
10. Recently viewed/recommended products where useful.
11. Footer.

Not every section needs to appear on every visit. Keep the homepage
purposeful and avoid repeating product grids without a clear reason.

### 7.2 Hero section

**Primary reference:** TechHaven.\
**Secondary inspiration:** Market Masters.

**Desktop composition**

-   Text block on the left.
-   Product/lifestyle composition on the right.
-   One clear headline.
-   Short supporting copy.
-   One primary CTA; optional secondary link.
-   Optional small service/trust indicators below the copy.
-   Optional slide indicators only if the hero is genuinely a carousel.

**Visual treatment**

-   Dark graphite background.
-   Subtle radial or directional lighting behind the product.
-   Orange accent used in one headline phrase, CTA or decorative edge.
-   Product image should have enough space and must not be cropped
    awkwardly.
-   Use a high-resolution, category-relevant image with consistent
    lighting.

**Content guidance**

-   Headline should communicate a value proposition, not just "Welcome".
-   Keep supporting copy to approximately 1--3 short lines.
-   CTA label should describe the next action.
-   Avoid more than one primary action in the hero.

**Carousel behavior**

-   Prefer a static hero if there is only one strong campaign.
-   If multiple slides are used, provide previous/next controls and
    indicators.
-   Do not auto-advance rapidly.
-   Pause automatic motion when the user interacts or when reduced
    motion is enabled.
-   Ensure slide text and CTA remain readable at all breakpoints.

### 7.3 Shop by category

-   Use image-led category tiles.
-   Each tile includes a clear category image and concise label.
-   Desktop may show 6--8 tiles depending on width.
-   Tablet may show 4--5.
-   Mobile may use a two-column grid or horizontal scroll with visible
    affordance.
-   Keep image framing and tile height consistent.
-   Avoid mixing unrelated image styles.
-   Category labels must remain readable without hover.

### 7.4 Featured product section

-   Section heading on the left.
-   "View all" link on the right.
-   Product grid below.
-   Desktop target: 4--6 cards depending on width and card density.
-   Tablet: 3 cards where practical.
-   Mobile: 2 cards if card content remains usable; otherwise 1-column
    list for narrow screens or dense products.
-   Keep card actions visible and reachable on touch devices.

### 7.5 Promotional banner

Inspired by the TechHaven sale strip and Market Masters campaign panel.

-   Use a single clear promotional message.
-   Use a contrasting but brand-consistent surface.
-   Include one CTA.
-   Product/campaign imagery should support the message.
-   Countdown should only appear for a genuine time-limited campaign and
    must show an accurate end time.
-   Avoid false urgency or resetting timers.
-   On mobile, stack the message and imagery; preserve CTA visibility.

### 7.6 Reviews and trust section

-   Use short review excerpts only when genuine and authorized.
-   Show rating context and reviewer identity only as permitted.
-   Avoid fake testimonials, invented customer photos or fabricated
    ratings.
-   Keep cards readable and consistent.
-   Use a link to view all reviews where applicable.
-   Provide non-visual rating text for assistive technology.

------------------------------------------------------------------------

## 8. Product listing and category pages

### 8.1 Page layout

Desktop:

-   Breadcrumbs.
-   Category title and short description.
-   Result count and sorting control.
-   Filter sidebar.
-   Product grid.
-   Pagination or progressive loading.
-   Optional category-specific editorial strip.

Mobile:

-   Breadcrumbs may be shortened.
-   Category title and result count remain visible.
-   Filters open in a drawer or full-screen sheet.
-   Sorting is accessible near the top.
-   Product grid uses two columns only when product cards remain legible
    and usable.

### 8.2 Filters

Possible filters:

-   Category/subcategory.
-   Brand.
-   Price range.
-   Rating.
-   Availability.
-   Discount.
-   Product-specific attributes.

Only show relevant filters for the current category. For example, screen
size is relevant to laptops/monitors, while clothing size is relevant to
apparel.

### 8.3 Sorting

Use clear labels such as:

-   Recommended
-   Price: Low to High
-   Price: High to Low
-   Newest
-   Customer Rating
-   Best Selling

Selected sorting must be visible and announced to assistive technology.

### 8.4 Product grid behavior

-   Maintain stable card dimensions within a row.
-   Avoid layout shifts when images load.
-   Use a consistent image container ratio.
-   Product names should clamp to a predictable number of lines, but
    full names must remain available on the product page.
-   Price and discount information should be visually distinct.
-   Ratings should not be fabricated or displayed when unavailable.
-   Clearly communicate out-of-stock status.
-   Wishlist and quick actions must be keyboard and touch accessible.

------------------------------------------------------------------------

## 9. Product card specification

### 9.1 Card anatomy

1.  Image container.
2.  Optional badge: New, Sale, Bestseller or Limited Stock.
3.  Optional wishlist control.
4.  Product title.
5.  Price.
6.  Optional previous price and discount.
7.  Optional rating and review count.
8.  Primary quick action, if appropriate.

### 9.2 Visual design

-   Surface: `color-surface-1`.
-   Border: 1 px `color-border`.
-   Radius: 10--14 px.
-   Padding estimate: 12--14 px.
-   Image area should occupy the largest visual share.
-   Use `object-fit: contain` for isolated product photography such as
    electronics.
-   Use `object-fit: cover` for lifestyle/editorial imagery where
    cropping is intentional.
-   Keep image backgrounds consistent within a category collection.
-   Do not force every product category into the same crop behavior.

### 9.3 Product imagery ratio

Recommended starting ratios:

-   Electronics and packaged products: 1:1 image stage.
-   Fashion/lifestyle: 4:5 or 3:4 where portrait product imagery is
    available.
-   Wide devices or furniture: allow category-specific framing.
-   Promotional campaign cards: 16:9 or a deliberate editorial crop.

These are recommendations, not dimensions measured from the reference.

### 9.4 Product card states

-   Default.
-   Hover/focus.
-   Wishlist selected.
-   Adding to cart.
-   Added/confirmation.
-   Out of stock.
-   Loading/skeleton.
-   Unavailable/disabled.

Do not make hover the only way to reveal essential controls. Touch users
need equivalent visible controls.

------------------------------------------------------------------------

## 10. Product detail page specification

### 10.1 Desktop layout

Use Daylog's gallery-and-purchase-information structure as inspiration,
adapted to a marketplace.

Suggested arrangement:

-   Breadcrumb row.
-   Main content split into product gallery and product information.
-   Optional compact category/sidebar navigation only on suitable wide
    layouts.
-   Trust/delivery information near the purchase controls.
-   Product details/specifications.
-   Reviews and questions.
-   Related products.

### 10.2 Product gallery

-   Large primary image.
-   Thumbnail rail or thumbnail row.
-   Clear selected-thumbnail state.
-   Zoom capability where image quality supports it.
-   Keyboard support for image navigation.
-   Mobile: swipe gallery with visible position indicator and accessible
    controls.
-   Avoid autoplaying product videos.
-   Do not use 360-degree controls unless a real 360-degree asset and
    interaction are available.

### 10.3 Product information hierarchy

Recommended order:

1.  Brand (if applicable).
2.  Product title.
3.  Rating and review count (when genuine).
4.  Price.
5.  Discount and previous price (when valid).
6.  Availability.
7.  Variant selectors.
8.  Delivery estimate/checker.
9.  Quantity control if appropriate.
10. Add to Cart.
11. Buy Now, if supported.
12. Returns, payment and seller trust information.

### 10.4 Category-aware attributes

The Daylog screenshot displays color and size selectors because it
presents apparel. Trenzo must adapt attributes based on product type.

Examples:

-   Electronics: storage, RAM, screen size, color, connectivity, model.
-   Fashion: size, color, fit, material.
-   Home: dimensions, material, finish, capacity.
-   Accessories: color, compatibility, material.
-   Books: format, language, edition.

Do not show irrelevant selectors on a product page.

### 10.5 Purchase controls

-   Primary CTA: orange, high contrast, clear label.
-   Secondary CTA: outlined or neutral surface.
-   Selected variant: visible border/fill and text state.
-   Disabled variant: visibly unavailable and not selectable.
-   Quantity controls must have accessible labels and sensible limits.
-   Provide clear feedback after Add to Cart.
-   Avoid ambiguous button labels such as "Go" or "Continue" when a
    specific action is possible.

### 10.6 Product detail lower sections

-   Overview/description.
-   Specifications.
-   Delivery and returns.
-   Seller information.
-   Reviews and ratings.
-   Questions and answers where supported.
-   Related/recommended products.

Use tabs only when they improve scanning. On mobile, stacked sections or
accordions may be easier to use.

------------------------------------------------------------------------

## 11. Cart, checkout and order experience

### 11.1 Cart

-   Clear page title and item count.
-   Product thumbnail, name, selected variant and seller.
-   Quantity controls.
-   Unit price and line total.
-   Remove/save-for-later actions.
-   Delivery information.
-   Order summary with subtotal, discounts, delivery fee, taxes if
    applicable and final total.
-   Prominent checkout CTA.
-   Empty-cart state with a route back to shopping.

### 11.2 Checkout

Use a focused, low-distraction layout. Do not use the full promotional
homepage composition during checkout.

Recommended sequence:

1.  Delivery address.
2.  Delivery method/estimate where applicable.
3.  Order review.
4.  Payment method.
5.  Final confirmation.

Show progress clearly. Preserve entered information when moving between
steps where technically and securely appropriate.

### 11.3 Payment and trust

-   Explain payment methods in plain language.
-   Show secure-payment reassurance only when accurate.
-   Do not display security badges or payment-provider marks unless the
    integration is genuine and authorized.
-   Clearly communicate failed, pending and successful payment states.
-   Avoid surprise charges.
-   Make final order total visible before order placement.

### 11.4 Order confirmation and tracking

-   Clear order confirmation heading.
-   Order reference and summary.
-   Delivery address and estimate.
-   Tracking status timeline.
-   Support/help route.
-   Next-step explanation.

------------------------------------------------------------------------

## 12. Dashboards and role-specific design

The public marketplace and operational dashboards should share the same
design tokens, but their layouts should reflect different tasks.

### 12.1 Customer account

Core navigation:

-   Overview
-   Orders
-   Track Order
-   Wishlist
-   Addresses
-   Profile
-   Notifications
-   Help/Support

Visual direction:

-   Clean dark or neutral panels.
-   Clear status badges.
-   Easy-to-scan order rows/cards.
-   Strong distinction between active, delivered, cancelled and returned
    orders.
-   Mobile-friendly account navigation.

### 12.2 Seller dashboard

Core navigation:

-   Overview
-   Products
-   Add Product
-   Inventory
-   Orders
-   Sales/Analytics
-   Profile/Store
-   Support

Design rules:

-   Prioritize tasks and operational data over decorative hero imagery.
-   Use readable tables with sticky headers only where helpful.
-   Provide search, filter and pagination for long lists.
-   Use clear status labels.
-   Charts must include labels, legends and accessible summaries.
-   Product and inventory forms should be grouped into understandable
    sections.
-   Destructive actions require confirmation and clear consequences.

### 12.3 Delivery dashboard

Core navigation:

-   Assigned Deliveries
-   Delivery Details
-   Status Updates
-   Delivery History
-   Profile/Support

Design rules:

-   Mobile-first.
-   Large touch targets.
-   High-visibility delivery status.
-   Clear address and contact information, with privacy-conscious
    presentation.
-   Minimal steps to update a delivery status.
-   Strong confirmation before final status submission.
-   Avoid dense charts or unnecessary decorative elements.

### 12.4 Admin dashboard

Core navigation:

-   Overview
-   Users
-   Sellers/Approvals
-   Products
-   Categories
-   Orders
-   Payments
-   Delivery
-   Reports
-   Settings

Design rules:

-   Information-dense but structured.
-   Consistent table patterns.
-   Clear filters and bulk-action affordances.
-   Strong distinction between ordinary and destructive actions.
-   Audit-sensitive actions require confirmation.
-   Use status colors consistently and pair them with labels.
-   Keep analytics cards and charts visually quiet.

### 12.5 Shared dashboard shell

-   Sidebar on wide desktop.
-   Collapsible sidebar where appropriate.
-   Mobile drawer or bottom navigation for high-frequency tasks.
-   Top bar for page title, notifications and profile.
-   Consistent breadcrumbs for deep pages.
-   Shared form controls, tables, badges, dialogs and empty states.

------------------------------------------------------------------------

## 13. Buttons, badges, forms and controls

### 13.1 Buttons

**Primary** - Background: `color-accent`. - Text: white. - Radius: 8--10
px. - Height estimate: 42--48 px for standard actions. - Weight:
600--700. - Use for the most important action in a section.

**Secondary** - Surface: `color-surface-2` or transparent. - Border:
`color-border-strong`. - Text: primary text. - Use for alternative
actions.

**Tertiary / text** - No heavy container. - Use for low-emphasis
navigation and inline actions. - Must still have a clear hover/focus
state.

**Destructive** - Use danger styling. - Do not use the brand orange for
destructive actions.

### 13.2 Button states

Document and implement consistent:

-   Default.
-   Hover.
-   Focus-visible.
-   Active/pressed.
-   Loading.
-   Disabled.
-   Success confirmation where relevant.

A loading button should not shift its dimensions. Disabled state must
remain distinguishable without relying on color alone.

### 13.3 Badges

Examples:

-   NEW
-   SALE
-   BESTSELLER
-   IN STOCK
-   OUT OF STOCK
-   PENDING
-   SHIPPED
-   DELIVERED

Use compact labels. Do not place too many badges on one product card.
Status text must remain understandable without color.

### 13.4 Inputs

-   Dark surface with clear border.
-   Label above the field, not placeholder-only.
-   Visible focus ring.
-   Error message adjacent to the relevant field.
-   Helper text where it prevents mistakes.
-   Adequate height for touch.
-   Consistent spacing and corner radius.

### 13.5 Selectors and swatches

-   Clearly communicate selected state.
-   Use text labels for color names where possible.
-   Do not rely on color swatches alone to convey variant identity.
-   Make unavailable options visibly unavailable and explain why when
    useful.
-   Keyboard users must be able to select options.

### 13.6 Icons

-   Use one consistent icon family and stroke weight.
-   Prefer simple outline icons.
-   Standard sizes: 16, 18, 20 and 24 px as needed.
-   Pair unfamiliar icons with labels or tooltips.
-   Avoid mixing filled, outlined and 3D icon styles without a clear
    system.
-   Use accessible labels for icon-only buttons.

------------------------------------------------------------------------

## 14. Backgrounds, gradients, shadows and depth

### 14.1 Surface layering

Use a restrained depth model:

1.  Page background: `color-bg`.
2.  Standard card: `color-surface-1`.
3.  Raised card/menu/drawer: `color-surface-2`.
4.  Hover/selected surface: `color-surface-3`.
5.  Border: `color-border`.

Do not use shadows as the only way to distinguish a component. Dark UI
needs borders and surface-value changes as well.

### 14.2 Shadows

Proposed visual direction:

-   Standard card: subtle, broad, low-opacity shadow.
-   Floating dropdown: stronger but soft shadow.
-   Modal/dialog: clear elevation against a dimmed backdrop.
-   Product hero image: optional soft glow behind the product, not a
    heavy shadow around the entire image.

Exact shadow values should be tuned in the browser against the actual
background and must not reduce text contrast.

### 14.3 Gradients and glow

-   Use radial light behind hero imagery sparingly.
-   Use orange-to-deep-orange gradients only for campaign surfaces or
    selected CTA treatments.
-   Keep gradients low-noise and directional.
-   Avoid placing gradients behind dense text.
-   Do not add neon outlines to every card.

### 14.4 Glass effects

The supplied references suggest dark layered surfaces; the Daylog
screenshot may use subtle transparency or lighting, but glassmorphism is
not conclusively visible.

Recommendation:

-   Use glass effects only for floating overlays or compact utility
    panels if they improve hierarchy.
-   Keep the underlying text/background contrast sufficient.
-   Do not use blur as a substitute for a proper surface.
-   Ensure a solid fallback for browsers/devices where backdrop blur is
    unavailable.

------------------------------------------------------------------------

## 15. Animation and interaction specification

The screenshots are static, so actual animation behavior cannot be
verified. The following are **Trenzo recommendations**, not observed
reference behaviors.

### 15.1 Motion principles

-   Motion should be quick, purposeful and consistent.
-   Avoid animation that delays task completion.
-   Respect the user's reduced-motion preference.
-   Avoid continuous motion in product grids.
-   Do not auto-play video with sound.
-   Do not use large scroll-jacking effects.

### 15.2 Recommended motion timings

Proposed values:

  ------------------------------------------------------------------------
  Interaction                      Duration estimate Behavior
  --------------------- ---------------------------- ---------------------
  Button hover                           120--180 ms Color/brightness
                                                     transition

  Card hover                             160--220 ms Slight elevation or
                                                     border change

  Image hover                            180--280 ms Subtle zoom,
                                                     approximately
                                                     1.02--1.04 scale

  Dropdown                               140--200 ms Fade and small
                                                     vertical movement

  Drawer                                 220--300 ms Slide in/out

  Modal                                  160--220 ms Fade and slight scale

  Toast                                  160--220 ms Enter/exit without
                                                     blocking

  Section reveal                         300--500 ms Gentle
                                                     fade/translate, if
                                                     appropriate
  ------------------------------------------------------------------------

These are recommended starting ranges.

### 15.3 Micro-interactions

-   Add to cart: immediate visual confirmation and updated cart count.
-   Wishlist: selected/unselected state with accessible status feedback.
-   Search: suggestions appear after a sensible input threshold and
    loading state.
-   Variant selector: selected border/fill changes clearly.
-   Filter: selected filters become visible chips or a summary.
-   Checkout: progress updates when a step is completed.
-   Form submission: loading state followed by clear success/error
    feedback.
-   Quantity controls: update totals without unexpected page jumps.

### 15.4 Hover and touch parity

Hover-only interactions are not acceptable for essential features. On
touch devices:

-   Show core actions persistently or reveal them through a clear tap
    action.
-   Ensure product cards remain usable without hover.
-   Avoid tiny close buttons and controls.
-   Provide clear pressed and selected states.

### 15.5 Reduced motion

When reduced motion is requested by the operating system/browser:

-   Remove parallax and non-essential reveal movement.
-   Disable autoplaying carousel transitions.
-   Replace large transforms with immediate state changes or short
    fades.
-   Preserve all functionality.

------------------------------------------------------------------------

## 16. Responsive design rules

The screenshots do not show responsive variants. The breakpoints below
are **proposed implementation targets**, not extracted values.

### 16.1 Breakpoints

  ------------------------------------------------------------------------
  Name                                         Width Layout intent
  --------------------- ---------------------------- ---------------------
  Small mobile                          below 480 px Single-column content
                                                     where necessary;
                                                     compact two-column
                                                     product grid only if
                                                     usable

  Mobile                                 480--767 px Mobile navigation,
                                                     stacked hero, compact
                                                     product grids

  Tablet                                768--1023 px Reduced navigation,
                                                     2--3 product columns,
                                                     filter drawer

  Desktop                              1024--1279 px Full navigation, 3--4
                                                     product columns

  Wide desktop                     1280 px and above Full content
                                                     container, richer
                                                     grid and multi-column
                                                     layouts
  ------------------------------------------------------------------------

Treat breakpoints as content-driven. If the navigation or product cards
become cramped at a breakpoint, adjust the layout rather than forcing a
fixed device category.

### 16.2 Tablet

-   Collapse or simplify primary navigation.
-   Keep search accessible.
-   Use a two- or three-column product grid.
-   Filters may use a drawer.
-   Hero image and copy may become 50/50 or stack.
-   Avoid reducing text below comfortable reading sizes.

### 16.3 Mobile

-   Replace full desktop navigation with a compact header and menu.
-   Keep search prominent.
-   Consider a bottom navigation for key shopping actions only if it
    improves usability.
-   Stack hero copy and imagery.
-   Convert category tiles into a two-column grid or horizontal scroll.
-   Use product cards with visible actions.
-   Use filter and sort drawers/sheets.
-   Product detail gallery should support swipe and visible controls.
-   Keep Add to Cart accessible; a sticky purchase bar may be used on
    long product pages if it does not cover content.
-   Checkout should be single-column and distraction-free.
-   Footer columns should stack or become accessible accordions.

### 16.4 Responsive content rules

-   Avoid horizontal page scrolling.
-   Allow long product names and prices to wrap safely.
-   Keep tap targets approximately 44 × 44 CSS px where practical.
-   Do not hide essential delivery, price or availability details on
    mobile.
-   Avoid text baked into images.
-   Use appropriately sized image assets and responsive image delivery.
-   Test at narrow widths, not only standard device presets.

------------------------------------------------------------------------

## 17. Image and asset guidelines

### 17.1 Product images

-   Use authorized product imagery.
-   Prefer high-resolution images with consistent lighting and crop.
-   Preserve accurate product color.
-   Use transparent backgrounds only when the product image benefits
    from isolation.
-   Avoid stretching, skewing or artificially altering product
    proportions.
-   Provide multiple views where available.
-   Maintain consistent image-stage dimensions within a category.

### 17.2 Hero and campaign imagery

-   Use one strong focal image.
-   Keep headline and CTA separate from the image when possible.
-   Ensure the subject remains visible at tablet and mobile sizes.
-   Use a dark overlay only when it improves text legibility.
-   Avoid excessive decorative shapes that compete with the product.
-   Create a separate mobile crop when necessary.

### 17.3 Category imagery

-   Use a consistent photography or illustration style.
-   Keep category subjects recognizable at small sizes.
-   Avoid mixing low-quality icons with premium photographs in the same
    row.
-   Use a consistent crop ratio.

### 17.4 Asset quality and performance

-   Use modern image formats where supported.
-   Provide appropriately sized responsive images.
-   Lazy-load below-the-fold product imagery.
-   Prioritize the hero/above-the-fold image.
-   Reserve image dimensions to reduce layout shift.
-   Use meaningful alternative text for informative images.
-   Use empty alternative text for purely decorative imagery.

### 17.5 Brand assets

Create original Trenzo assets:

-   Wordmark and compact logo.
-   Favicon/app icon.
-   Brand illustration or campaign motif.
-   Category image library.
-   Empty-state illustrations if needed.
-   Consistent icon set.

Do not reuse the TechHaven, Market Masters or Daylog logos, branded
imagery or proprietary artwork.

------------------------------------------------------------------------

## 18. Accessibility and usability requirements

-   Semantic heading hierarchy: one clear page H1 and logical section
    headings.
-   Keyboard navigation for menus, filters, dialogs, galleries and
    forms.
-   Visible focus indicator on all interactive controls.
-   WCAG 2.2 AA contrast target.
-   Accessible names for icon-only controls.
-   Labels for all form inputs.
-   Error text associated with the relevant input.
-   Status updates announced appropriately to screen readers.
-   Do not communicate stock, discounts or order status through color
    alone.
-   Support browser zoom and text resizing.
-   Respect reduced-motion settings.
-   Avoid flashing content.
-   Provide useful empty, loading, error and success states.
-   Make dialogs trap focus appropriately and return focus when closed.
-   Ensure touch targets are comfortably sized.
-   Keep checkout labels and costs explicit.
-   Provide captions or text alternatives for meaningful media.
-   Test with keyboard-only navigation and at least one screen reader.

------------------------------------------------------------------------

## 19. Component inventory

The future interface should be assembled from a consistent set of
reusable design components.

### 19.1 Global components

-   Announcement bar
-   Main header
-   Desktop navigation
-   Mobile navigation
-   Search field and suggestions
-   Category menu
-   Breadcrumbs
-   Footer
-   Newsletter form
-   Toast/notification
-   Modal/dialog
-   Drawer/sheet
-   Loading skeleton
-   Empty state
-   Error state

### 19.2 Shopping components

-   Category tile
-   Product card
-   Product grid
-   Product badge
-   Price block
-   Rating display
-   Wishlist button
-   Quantity selector
-   Variant selector
-   Product gallery
-   Delivery checker
-   Seller information panel
-   Add-to-cart button
-   Cart item
-   Order summary
-   Filter group
-   Sort selector
-   Pagination/load-more control
-   Review card
-   Related-product row

### 19.3 Account and operational components

-   Profile summary
-   Address card
-   Order card/row
-   Order status timeline
-   Data table
-   Table toolbar
-   Metric card
-   Chart panel
-   Status badge
-   Form section
-   File/image upload field
-   Confirmation dialog
-   Sidebar navigation
-   Dashboard top bar

### 19.4 Component consistency

Each reusable component should define:

-   Default appearance.
-   Hover appearance.
-   Focus appearance.
-   Active/selected appearance.
-   Disabled appearance.
-   Loading appearance where applicable.
-   Error/success appearance where applicable.
-   Responsive behavior.
-   Keyboard behavior.
-   Accessible name/description expectations.

------------------------------------------------------------------------

## 20. Frontend design implementation recommendations

This section gives design-system guidance only; it is not source code.

### 20.1 Design token organization

Maintain a single source of truth for:

-   Colors.
-   Typography.
-   Spacing.
-   Radius.
-   Shadows.
-   Borders.
-   Breakpoints.
-   Motion durations.
-   Layer/elevation levels.

Avoid introducing one-off colors and spacing values throughout
individual pages. If a new value is genuinely needed, add it
deliberately to the system.

### 20.2 Component architecture

-   Separate global shell components from page-specific content.
-   Reuse the same product card and price presentation across category,
    search and recommendation sections.
-   Use category-aware product detail fields rather than a single fixed
    apparel/electronics template.
-   Share dashboard controls while allowing role-specific navigation.
-   Keep visual states consistent across all forms and tables.
-   Avoid duplicating visually similar components with slightly
    different styling.

### 20.3 Layout architecture

-   Use fluid containers and CSS grid/flex layouts.
-   Avoid fixed widths that break at intermediate viewports.
-   Use responsive image sizing and stable aspect-ratio containers.
-   Avoid layout shifts when content, images or notifications load.
-   Use sticky elements only when they help a clear task, such as a
    product purchase panel or mobile purchase bar.
-   Ensure sticky UI does not cover content or keyboard focus.

### 20.4 State and feedback design

Every action that changes data or page state should have a clear
user-facing response:

-   Loading.
-   Success.
-   Error.
-   Empty.
-   Disabled.
-   Selected.

Do not leave a user uncertain whether an action succeeded.

### 20.5 Performance-sensitive design

-   Prioritize the largest above-the-fold visual.
-   Avoid loading every below-the-fold image immediately.
-   Use animation sparingly.
-   Avoid expensive blur and large shadow effects on many simultaneous
    elements.
-   Keep product grids stable while images load.
-   Ensure the visual design remains useful if animation or advanced
    effects are unavailable.

------------------------------------------------------------------------

## 21. Page-by-page visual acceptance criteria

### Homepage

-   Brand and navigation are immediately recognizable.
-   Hero message and CTA are clear.
-   Category entry points are easy to scan.
-   Product cards use consistent visual rules.
-   Promotional banner does not overpower the catalog.
-   Footer is structured and usable.
-   No horizontal overflow at mobile sizes.

### Category/search results

-   Category context and result count are visible.
-   Filter and sort controls are easy to locate.
-   Product cards align consistently.
-   Selected filters are apparent.
-   Empty and no-results states are designed.

### Product detail

-   Product image is the main visual focus.
-   Price, availability and purchase actions are easy to locate.
-   Variants are understandable and category-specific.
-   Delivery/returns information is accessible.
-   Gallery works with touch and keyboard.
-   Related products do not interrupt the primary purchase flow.

### Cart and checkout

-   Cart contents and total are clear.
-   Costs are itemized.
-   Quantity and removal actions are understandable.
-   Checkout progress is visible.
-   Form errors are clear and associated with fields.
-   Payment confirmation/failure states are unambiguous.

### Dashboards

-   Navigation reflects the user's role.
-   Most frequent tasks are easy to reach.
-   Tables and forms are readable.
-   Statuses are explicit.
-   Destructive actions are clearly differentiated.
-   Mobile operational tasks remain usable.

------------------------------------------------------------------------

## 22. Design quality checklist

### Brand and consistency

-   [ ] Trenzo has its own visual identity and original logo.
-   [ ] Dark surfaces and orange accents have consistent roles.
-   [ ] Typography uses no more than two primary font families.
-   [ ] Components share radius, spacing and border conventions.
-   [ ] Campaign colors do not overwhelm the main marketplace identity.

### Layout and hierarchy

-   [ ] Header and search are easy to find.
-   [ ] Homepage sections have clear hierarchy.
-   [ ] Product cards are consistent.
-   [ ] Product details prioritize image, title, price and purchase
    action.
-   [ ] Checkout is focused and distraction-free.
-   [ ] Dashboard pages are task-oriented.

### Responsive behavior

-   [ ] Mobile menu is usable.
-   [ ] Search is accessible on mobile.
-   [ ] Product grids adapt without cramped content.
-   [ ] Filters work in a mobile drawer/sheet.
-   [ ] Product gallery supports touch.
-   [ ] Sticky elements do not cover important content.
-   [ ] No horizontal overflow exists.

### Interaction

-   [ ] Hover is not required for essential actions.
-   [ ] Buttons have hover, focus, pressed and disabled states.
-   [ ] Add-to-cart gives clear feedback.
-   [ ] Search suggestions are keyboard accessible.
-   [ ] Dialogs and drawers support keyboard navigation.
-   [ ] Reduced motion is respected.
-   [ ] Animations do not delay important tasks.

### Accessibility and trust

-   [ ] Text contrast meets WCAG AA targets.
-   [ ] Inputs have labels.
-   [ ] Icon buttons have accessible names.
-   [ ] Statuses are not color-only.
-   [ ] Reviews and ratings are genuine.
-   [ ] Payment/security claims are accurate.
-   [ ] Delivery, return and pricing information is clear.

### Assets and performance

-   [ ] Product images are authorized and high quality.
-   [ ] Images preserve product color and proportions.
-   [ ] Hero image has responsive crops.
-   [ ] Image dimensions are reserved to avoid layout shifts.
-   [ ] Below-the-fold images are lazy-loaded.
-   [ ] Effects remain subtle and performant.

------------------------------------------------------------------------

## 23. Implementation priorities

Prioritize the design system in this order when the project moves into
implementation.

### Priority 1 --- Foundation

-   Brand identity.
-   Color and typography tokens.
-   Spacing and radius scale.
-   Global header/navigation.
-   Buttons, inputs, badges and icons.
-   Responsive container and grid rules.

### Priority 2 --- Core shopping journey

-   Homepage.
-   Category/search listing.
-   Product card.
-   Product detail.
-   Cart.
-   Checkout.
-   Order confirmation and tracking.

### Priority 3 --- Role-based experiences

-   Customer account.
-   Seller dashboard.
-   Delivery dashboard.
-   Admin dashboard.

### Priority 4 --- Refinement

-   Motion and micro-interactions.
-   Campaign/seasonal treatments.
-   Advanced product gallery.
-   Empty/loading/error states.
-   Accessibility audit.
-   Responsive polish and performance tuning.

Do not spend time polishing decorative animation before the core
shopping flow is clear and usable.

------------------------------------------------------------------------

## 24. Final design handoff summary

### The selected Trenzo design language

**Dark Modern Marketplace --- Graphite / Orange / Product-first**

-   **Primary reference:** TechHaven screenshot.
-   **Campaign reference:** Market Masters screenshot.
-   **Product-detail reference:** Daylog screenshot.
-   **Primary surfaces:** graphite and charcoal.
-   **Primary action:** vivid orange.
-   **Text:** warm white with muted grey hierarchy.
-   **Typography:** Inter, with optional Manrope display headings.
-   **Layout:** structured marketplace sections, category tiles, product
    grids and clear purchase panels.
-   **Motion:** restrained, fast, purposeful micro-interactions.
-   **Responsive approach:** full desktop marketplace, simplified tablet
    navigation and mobile-first shopping controls.
-   **Brand requirement:** create original Trenzo identity and assets;
    do not copy reference branding.

### What is known versus proposed

The section structure, dark appearance, orange accents, product-card
content, promotional areas, navigation and product-detail controls are
visible in the supplied screenshots.

Exact source font names, HEX values, CSS dimensions, spacing,
breakpoints, shadow values, animation timings and responsive behaviors
are not established by the static images. All such values in this
document are explicit Trenzo proposals or estimates and should be
validated in the actual design and browser.

### Definition of done for the design phase

The design phase is ready for implementation when:

1.  The Trenzo brand identity is approved.
2.  The palette and typography are finalized.
3.  Homepage, listing, product detail, cart and checkout layouts are
    documented.
4.  Customer, seller, delivery and admin dashboard patterns are defined.
5.  Responsive behavior is agreed.
6.  Component states and interaction behavior are documented.
7.  Accessibility and quality checks are included in the implementation
    plan.
8.  Original brand and product assets are prepared or sourced lawfully.

------------------------------------------------------------------------

**End of `DESIGN.md`**

This document is the proposed primary design blueprint for Trenzo. It
translates the three supplied visual references into a distinct,
multi-category marketplace design system while separating screenshot
evidence from estimates and recommendations.
