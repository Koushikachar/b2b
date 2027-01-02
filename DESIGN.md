# D2B - Design System

An Alibaba.com-inspired wholesale marketplace visual language. Dense, commercial,
trust-first. The look of a trading floor, not a SaaS dashboard.

> Source of truth: `app/globals.css`. Every color below is defined there once as a
> semantic token — always use `bg-primary`, `text-muted-foreground`, `border-border`,
> never raw hex in components.

---

## 1. Color

Palette anchored on **Alibaba orange `#FF6A00`** + **navy `#0A1D3C`** + cool neutrals.

### Light mode

| Token                      | Hex       | Notes                                                      |
| -------------------------- | --------- | ---------------------------------------------------------- |
| `--primary`                | `#FF6A00` | Brand orange — CTAs, active tabs, links, verification rail |
| `--brand-dark`             | `#E85F00` | Hover state for primary buttons/badges                     |
| `--brand-amber`            | `#FF9A00` | Light orange support ("Price Negotiable" chip)             |
| `--brand-navy`             | `#0A1D3C` | Footer background / dark surfaces                          |
| `--background`             | `#F7F8FA` | Cool near-white page canvas                                |
| `--card` / `--popover`     | `#FFFFFF` | Elevated surfaces                                          |
| `--foreground`             | `#1B2026` | Primary text (navy-tinted near-black)                      |
| `--secondary` / `--accent` | `#F4F6F8` | Subtle surface fills                                       |
| `--muted`                  | `#EFF2F5` | Skeleton / disabled fills                                  |
| `--muted-foreground`       | `#6B7076` | Secondary text, micro-labels                               |
| `--border` / `--input`     | `#D9DEE3` | Crisp cool borders                                         |
| `--success`                | `#237804` | Verified, stock, approvals                                 |
| `--warning`                | `#AD6800` | Pending states                                             |
| `--info`                   | `#0958D9` | Informational                                              |
| `--destructive`            | `#CF1322` | Errors, rejections                                         |
| `--ring`                   | `#FF6A00` | Focus rings                                                |

Dark mode: navy-tinted neutral darks (cool hue, no warm cast), same orange primary,
`--border`/`--input` are translucent white (`12%` / `15%`).

### Rules

- Use **semantic** tokens only. No raw hex in components.
- `success` for _verified / live / in-stock_, `warning` for _pending_, `destructive`
  for _rejected / errors_, `info` for neutral calls-to-action.
- Orange `--brand-dark` belongs to hovered/active brand elements; do not add more
  oranges.

---

## 2. Typography

- **Family:** Inter (`app/layout.tsx`), `--font-sans`. System fallbacks only.
  (The apple-design skill prefers the OS system font; Inter is this product's
  deliberate, brand-level override — keep it, don't add faces.)
- **Scale rules of thumb:**
  - Titles/hero: bold + `tracking-tight` (`text-xl`–`text-3xl`).
  - Body/dense content: `text-sm`.
  - Micro-labels (specs, stats): `text-[11px]` uppercase `tracking-wide`
    `text-muted-foreground`.
  - Prices: `font-bold tabular-nums`, ₹ via `toLocaleString("en-IN")`.
- **Tracking and leading are size-specific — never one value for everything.**
  Type tightens as it grows (titles `tracking-tight`, hero near `-0.02em`), body
  sits near `0`, small labels keep positive tracking; leading is tight on large
  headings and more open on body copy.
- **Hierarchy comes from weight + size + leading as a set** — emphasise with
  weight before reaching for a bigger size.
- **Layout scales with the user's text size**: spacing uses `rem`/`--spacing`
  tokens, never px coupled to font-size, so Dynamic Type reflows instead of
  breaking.

---

## 3. Radius scale

| Name          | Value                                     |
| ------------- | ----------------------------------------- |
| `rounded-sm`  | 2px (tiny chips/notches)                  |
| `rounded-md`  | 4px (buttons, inputs, selects)            |
| `rounded-lg`  | 6px (cards, dialogs — default `--radius`) |
| `rounded-xl`+ | 8px+ (large containers, sheets)           |

- **Pills are forbidden** except semantic circles (avatars, radio inputs, switch
  thumbs, scrollbar thumbs, carousel dots).
- Do not override with `rounded-full` on buttons/cards/tags.
- **Narrow exception:** segmented _filter chip rows_ on list screens (e.g. the
  order status/payment filter pills) may be pill-shaped — approved in the 2026
  order-screen redesign. Nothing else gets a free pass.

---

## 4. Components

### Card (`components/ui/card.tsx`)

- `flex flex-col gap-(--card-spacing)` with 24px default vertical padding (`py`).
- **Gotcha:** media cards (product/category tiles) must override with
  `!gap-0 !py-0` and manage their own internal padding — otherwise unwanted 24px
  gaps appear above/below and between the image and content.
  Example: `components/storefront/product-card.tsx`.
- Cards use crisp `border-border`; soft shadows only on hover (`hover:shadow-md`).

### Button (`components/ui/button.tsx`)

- `rounded-md`, `h-9`, size `xs`/`sm`/`default`/`lg`.
- Primary `default`: `bg-primary hover:bg-brand-dark` — orange, no gradients.
- `outline` for secondary/ghost-style actions.
- Record `render` + `nativeButton={false}` for link buttons.
- **Press feedback is on pointer-down:** `active:scale-[0.97]` at 100ms
  (`--motion-press`), never waiting for release. Non-button controls (links,
  card links, filter chips, tiles) opt in with the `press` utility — same
  instant response. Never combine `press` with Motion-driven transforms (use
  `whileTap` there instead).

### Badge (`components/ui/badge.tsx`)

- `rounded-sm`. Variants: `default` (orange), `success` (green), `warning`
  (amber), `destructive`, `secondary`, `outline`.
- `success` = verified/live; `default` = marketing emphasis.

### Tables (`components/ui/table.tsx`)

- Dense headers: `h-10`, `text-xs uppercase tracking-wide text-muted-foreground`.
- Right-align money, `tabular-nums`.

### Tabs, Inputs, Selects, etc.

- Active tab trigger = `bg-primary text-primary-foreground` (orange pill-rect, not
  underline-only).
- All form controls `rounded-md`, `bg-card` (or `bg-input/30`), focus `ring-primary`.

---

## 5. Layout patterns

### Storefront header (`components/layout/storefront-header.tsx`)

One row on desktop: logo, nav links, and search + cart + account actions. The
search action is a field-style button (`StorefrontSearchOverlay variant="field"`)
that is always visible in the sticky header, on every page including the
homepage, and opens the [top search overlay](#top-search-overlay). On mobile the
header is hidden (`hidden lg:block`): navigation relies on the bottom nav, and
`MobileSearchBar` keeps the same search field pinned to the top while scrolling
(on the homepage it slides in only after the hero search scrolls away, so two
search boxes never show at once). The
desktop row keeps the menu + logo and hides the mobile cart because the bottom
navigation covers those destinations.
The mobile app bar is `h-(--storefront-header-height)` with `pt-(--safe-area-top)`
so the brand row clears notches; menu and cart controls use 40px hit areas.
Nav links come from `navLinksFor(user)` (`lib/nav.ts`): the discovery links
always, plus **Orders** (`/orders`) for every signed-in user — buyers otherwise
reach their orders only through the account menu, and suppliers/admins shop
too. Their own order queues stay in the account menu. Signed-out visitors keep
the discovery-only list.
The bar is an **opaque surface** (`bg-card`): content scrolls underneath it,
and it carries `scroll-edge` with `data-scrolled` toggled by a passive scroll
listener so the fade at the content boundary appears only when something is
actually scrolling beneath.

### Home search hero (`components/storefront/search-mega-menu.tsx`)

On mobile the hero is a search _field_, not a card: the 48px bordered input
carries the search glyph, the inline camera action (separated by a hairline) and
no outer panel padding, so it costs ~110px including the category chip row.
Popular categories render as a horizontally scrolling row of image + label chips
(`scroll-pl-4` keeps the first chip clear of the edge); the "Hot" search row
returns from `sm` up, where the desktop/tablet panel also lives. Live suggestions
and the camera popover must not be clipped by the field, so it relies on rounded
children rather than `overflow-hidden`.

The site opens on D2H Select (`/` redirects to `/select`); Core's home is `/core`.
Core's homepage (`app/(storefront)/core/page.tsx`) passes `showCategoryChips={false}` and
`showCategoryList={false}` so the hero stays a search entry point only — the
canonical category entry point is the Top categories section below, and the
mobile chip row would duplicate it. The desktop category browse list is also
suppressed to keep the banner above the fold. Other routes keep both.

### Homepage products (`components/storefront/home-sections.tsx`)

`AllProductsSection` opens with the shared `SectionHeader` - "All products"
plus a "View all" link to `/products` - then the dense two-column mobile grid.
No popularity metric is implied by the heading; it labels the real `getProducts`
result, not a fabricated ranking.

### Homepage composition (mobile-first, mockup-aligned)

Section order on `/` is fixed:

1. Store tabs (typographic, above the sticky header, scroll away).
2. Header + search hero (with image search).
3. Banner placeholder + "Shop under ₹9/49/99/199" quick actions.
4. Top categories rail (real category images, 8 visible + "View More").
5. Recently viewed (signed-in DB history or guest localStorage snapshots).
6. Frequently bought (preview bundles, clearly labelled "Preview").
7. Recommended products (viewed/saved categories, newest fallback).
8. All products (catalogue grid).

### Store tabs (`shops/shared/store-tabs.tsx`)

Four typographic tabs above the sticky header on `/` only (`StorefrontShell`
renders them conditionally for `pathname === "/"`). `D2H Core` is the active
tab (primary border + `brand-700`); `D2H Select`, `Ecom Package`, and
`Dropshoppicals` are disabled placeholders with a "Soon" badge — no routes
exist yet, so they are not links. No logo assets; icons come from Hugeicons.

### Package home (`app/(storefront)/package/`)

Follows the partner's home, in our colours, on one brand-50 ground: a navy promise bar,
search, an edge-to-edge 3:1 banner carousel, "Shop by category", "Find my size", "Shop
by industry" (square tiles, four in a row, two on phones, centred headings), then twelve
mixed products on white with "View all" (`/package?all=1`). Every banner and tile comes from Dashboard → Banners (`package_hero`,
`package_category`, `package_industry`); a tile links to `/package?q=word`.
"Customise your box" (`customise-your-box/`) collects size, material and style, and sends the
request to the Package team on WhatsApp; no price is shown because the partner's price
formula is private. An option with stock 0 shows "Sold out" (Package only).
"Find my size" (`find-my-size/`) draws the item to scale while it is typed, leaves half an
inch on every side, marks the smallest such box "Closest fit" and lists tighter boxes as
"Snug fit". Items use Hugeicons and
industries reuse the dashboard photos.
Cards lead with the lowest price per box ("From ₹2.90 / box", then "Packs from ₹X,
GST included") and "Choose pack". The product page (`shops/package/product-page.tsx`)
follows the partner's: price per box and pack total with GST in a tinted panel, paper or
shade before the pack, packs not made in that paper disabled, the total on Add to Cart,
then the partner's service terms, specifications (`products.attributes`) and questions worked
out from the options (`shops/package/specs-and-questions.ts`). Photos are finished 1600 px WebP files under
80 KB, shown without a second compression. It has no HSN/GST rows, Vyoma Route or delivery videos.
Photos carry no logo stamp; one whose description ends in "- <option>" shows when that
option is chosen.

### Dropship home (`shops/dropship/home.tsx`)

Built around one idea: *your customer's parcel*. It must not look like Select's home, whose
buyers stock up; a dropship seller sells first and orders one piece.
- **Band** (`seller-panel.tsx`): edge-to-edge `brand-navy`, the only shop that opens on it.
  Left: what Dropship is and the seller's credits. Right: a product photo with a delivery
  label addressed to "Your customer"; once the seller has orders, their last three parcels
  with a Packing / Shipped / Delivered bar. The three steps hang on one line (a real order of
  events) and go away with the first order.
- **New to list** (`new-to-list.tsx`): the newest product as a full sheet with five photos,
  its text and "Copy title and description", then the next four as rows. No product rail.
- **Categories** as an index with live product counts, not photo tiles.
- **Your money, plainly**: only facts that the order and credits code keep.
- Not here: Under ₹ prices, Winning, Hot Selling, delivery videos, category popup, margin or
  profit figures (owner's decision).

### Home banner + quick actions (`shops/core/banner-actions.tsx`)

Banner is a deliberate placeholder (artwork pending) using `brand-50`/`brand-100`
circles and the D2B mark. Four real catalogue shortcuts (`/products?maxPrice=…`)
form a 2×2 grid beside it: 3 columns on mobile (banner left, tiles right),
2 columns from `md` (banner left, tiles right). No fake statistics.

### Top categories (`components/storefront/home-categories.tsx`)

Rail of up to 8 real categories using `publicTransformedImageUrl("category_images")`,
with a letter fallback when `image_path` is null. Horizontal scroll on mobile,
`md:grid-cols-5` / `lg:grid-cols-8` on larger screens, then "View More" to
`/categories`. No emoji.

### Recently viewed (`components/storefront/home-recently-viewed.tsx`)

- Signed-in buyers: real `recently_viewed` rows via `getBuyerRecentlyViewed`,
  shown through `RecentlyViewedBlock` with "View all" → `/account?tab=recent`.
- Guests: `GuestRecentlyViewed` reads `localStorage` snapshots written by
  `GuestRecentlyViewedTracker` on the product page (id + title + image only —
  prices are deliberately omitted to avoid stale pricing).
- `lib/recently-viewed.ts` mirrors `lib/recent-searches.ts` (module snapshot +
  `useSyncExternalStore`). The rail is image + title only. Empty state renders
  nothing.

### Top search overlay (`components/layout/storefront-search-overlay.tsx`)

Desktop-only search entry point. The top-bar search icon opens the same
`SearchMegaMenu` used by the homepage hero, inside a full-width panel fixed
directly below the header (`top-(--storefront-header-offset)`); the page behind
it is dimmed and blurred by the backdrop. No page content shifts, and the
overlay closes on Escape, outside press, route/query change, or any link click.
It is rendered from Base UI `Dialog` primitives with `modal="trap-focus"` so
focus stays in the search UI while the header remains clickable; page scroll is
locked manually while open. Mega-menu categories come from the cached
`getCachedMegaMenuCategories()` call in the storefront layout, and "Hot"
searches come from the shared `TRENDING_SEARCHES` constant in
`lib/search-suggest.ts`. The homepage hero itself is unchanged.

### Mobile bottom navigation (`components/layout/storefront-bottom-nav.tsx`)

Fixed, buyer/storefront-only tab bar. Rendered by
`components/layout/storefront-shell.tsx`, which wraps every public storefront
page (`/`, `/products`, `/category/[slug]`, `/products/[id]`). It is `lg:hidden`
— desktop navigation is untouched. It is **separate from supplier/admin
workspace navigation** and must not be added to `/supplier/*` or `/admin/*`.

Five items, in order (mockup-aligned 2026-11 refresh):

| Item       | Action                                                                                   | Active when                                             |
| ---------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Home       | `/`                                                                                      | `pathname === "/"`                                      |
| Store      | `/stores` (store programmes: D2H Core, D2H Select)                                       | `/stores*`, `/store/*`, `/select*`, `/events/*`         |
| Cart       | `/cart` with item-count badge                                                            | `/cart`                                                 |
| My Account | signed in: `/account` hub; signed out: `/auth/login?next=/account`                       | `/account/*`, `/auth/*`                                 |
| More       | bottom sheet: `StorefrontSearchForm` + All Products, Categories, Select, Orders, Wishlist, Notifications, Contact, workspace dashboard | `/products` (incl. search), `/categories`, `/category/*` |

- Active-state logic lives in `isStorefrontTabActive()` (`lib/nav.ts`, `"store"`
  case added). The More sheet is remounted per route + query so it closes on
  navigation, and keeps the keyboard-inset handling the old Search sheet had.
- Icons: `Home01Icon`, `Store01Icon`, `ShoppingCart01Icon`, `UserIcon`, `Menu01Icon`.
- The bar now shows on `/select*` too; only product detail pages hide it (they
  own a sticky buy bar).
- Each item is `flex-1` with a visible 12px (`text-xs`) label below a 24px
  (`size-6`) icon; the bar stays 56px tall.
- Active state is never colour alone: the icon turns `text-primary` and the
  label becomes `text-brand-700` semibold with a heavier icon stroke.
- Semantic `<nav aria-label="Storefront">`; every item has a visible label and an
  accessible name.
- The bar is `fixed inset-x-0 bottom-0 z-40`; sheets/dropdowns (`z-50`) cover it.
  Search is the one sheet that must dismiss on navigation: the shell persists
  across route changes, so the bottom nav remounts the sheet (keyed by route +
  query) and it cannot stay over a results page.
  It is built as an opaque `bg-card` surface with a light top edge — the
  hairline that separates it from content — drawn as an inset
  pseudo-element so it does not add layout height.
- Safe area: the bar adds `pb-(--safe-area-bottom)`; the interactive row is
  `h-(--bottom-nav-height)`. Both vars live in `app/globals.css`.
- Keyboard: the Search sheet measures `window.visualViewport` while open,
  lifts itself by the keyboard inset (ignoring small browser-chrome deltas) and
  caps its height to the visible viewport, so the focused input stays visible
  above the software keyboard on iOS Safari and Chromium. Its live suggestions
  render in flow (`inlineSuggestions`) instead of as an absolute dropdown, so
  the sheet grows upward to show them rather than clipping them below the
  screen edge; longer lists scroll inside the capped sheet.

**Fixed mobile navigation must never overlap scrollable content.** The storefront
shell reserves `pb-(--bottom-nav-offset)` (= nav height + safe-area inset +
a 1px rounding buffer) at the
bottom of the page and clears it with `lg:pb-0`. Do not add per-page bottom
padding; the shell is the single source of spacing so long lists, empty states,
pagination, forms, the footer and product-detail actions all remain reachable.
The five-item bar keeps the same 56px height and safe-area padding. Its top
hairline is drawn with a pseudo-element rather than a layout border, so the
clearance token adds only a 1px rounding buffer and no footer edge can sit
beneath the bar even at fractional device sizes.

### Mobile drawer (`components/layout/mobile-nav.tsx`)

The header menu opens the retained left `Sheet` drawer. Its structure is:

- **Brand header** - orange logo mark, "D2B", "Wholesale sourcing",
  and the standard close control (the title reserves space for it).
- **Marketplace** — Home, Categories, All Products. Active rows use the same
  `isStorefrontTabActive()` contract as the bottom bar.
- **Business** — signed-in only: Orders and Cart. Signed-out visitors get Sign in
  and Become a Supplier in the footer instead.
- **Popular Categories** — rendered from `getCachedNavigationCategories()`; long
  lists scroll with the drawer body. Active category rows mark
  `aria-current="page"`.
- **Footer** — signed-in buyers get My account + Sign out; supplier/admin/staff
  get their role-appropriate Dashboard + Sign out. Buyer accounts never see a
  workspace dashboard link.

Only implemented routes are rendered: there is no supplier directory, New
Arrivals, or Wholesale Deals destination, so those recommended entries are
omitted rather than linking to `/products` under a different label. The drawer
width, overlay, dismissal, focus trapping, and the 40px header trigger are
unchanged in behaviour. Active drawer rows use a left orange rule plus a tinted
row, so state is not colour-only; every row has a focus-visible ring and
pointer-down press feedback.

### Footer (`components/layout/storefront-footer.tsx`)

Alibaba-style dark navy band: `bg-brand-navy text-white`, white `Separator`, two
link columns under the brand block, bottom legal bar in `text-white/50`.

### Frequently bought (`components/storefront/frequently-bought.tsx`)

Placeholder section until real co-purchase aggregation exists. Two bundles of
real newest listings, each showing 2 covers on mobile / 4 from `sm`, with a
"4+ more" pill overlapping the bundle bottom and a "See all orders" full-width
button. The subtitle states it is a preview, so the placeholder is never
mistaken for real purchase history.

### Recommended products (`components/storefront/home-recommended.tsx`)

Personalized slice from `getBuyerInterestCategoryIds` (viewed + saved categories,
newest activity first, capped at 3 categories); guests fall through to newest
approved listings via `getCachedRecommendedProducts`. Subtitle switches between
"Based on the categories you have viewed and saved" and "Fresh listings from
verified suppliers". Renders the standard product card in a
`grid-cols-2 sm:grid-cols-3 lg:grid-cols-4` grid.

### Product card (`components/storefront/product-card.tsx`)

Minimal layout using real data only (no MRP/discount). Square image → title
(2-line clamp) → **price** (bold, unit muted) → full-width "Add to cart" button
(`h-9`, icon + label, primary-outline, spinner while pending). No MOQ, brand/
supplier name, or Negotiable badge. `!gap-0 !py-0` card with `hover:shadow-md`;
`CardAddButton` is `w-full`. Missing or failed product images render the
deliberate `ImageNotFound` + "No image" fallback inside the stable square.
Cards are 2-up on phones, `sm:grid-cols-3`, `lg:grid-cols-4`,
`min-[1200px]:grid-cols-6` where used by the catalogue.

Guest product views are recorded client-side by
`GuestRecentlyViewedTracker` (`lib/recently-viewed.ts`), rendered only for
signed-out visitors from `ProductActionsIsland`.

### Category tile (`components/storefront/home-sections.tsx` `CategoryTile`)

Compact visual category tile used by the homepage "Popular Categories" navigation grid.
Reduced-height image (`h-16`, `object-cover`) supports quick visual scanning without
dominating the tile; the concise single-line category name (`text-xs semibold`) is the
primary reading focus. No product count is shown — the homepage showcase is for
navigation and discovery, not analytics. Rendered in a dense responsive grid
(4 columns mobile → 5–6 tablet → 8 desktop). `!gap-0 !py-0`.

### Product detail (`app/products/[id]/product-detail.tsx`)

Mobile-first, PDF-aligned hierarchy. The shell owns bottom-nav clearance; the
page owns only the clearance for its own mobile buy bar.

- Layout: one column below `md` (full-bleed square image → title/price →
  Highlights table → Store information → Service & Delivery → purchase form);
  two columns from `md` (`minmax(0,1fr)` gallery + `minmax(340px,420px)` info),
  widening the right column at `lg`. Description/Highlights/Return Policy tabs
  span the full width below both columns.
- Gallery: bounded square (`object-contain`, 640px max on desktop); edge-to-edge
  on mobile with the 64px thumbnail strip below.
- Highlights: two-column spec table (HSN Code, GST Rate, Carton Qty, Weight)
  with thin `foreground` rules. Values come from `getProduct`; missing values
  render `—`, never invented.
- Profit calculator (`profit-calculator.tsx`; Core and Select, never Dropship or Package): one closed
  row under Highlights. Only the pieces are filled in, and the result says it is an estimate.
- Photo download (`photo-download.tsx`, not in Package): outline button on the large photo; this photo
  or all photos as one ZIP, always JPG.
- Store card: real `storefront_suppliers` data only (name, verified badge,
  location) and a "View More Information" link to `/store/[companyId]`. There
  are no rating/review columns, so no rating or review count is shown.
- Service strip: one `rounded-lg` bordered band. A three-up row of hairline-
  divided spec cells (FBD, DDP, Fast Delivery — display only, no invented
  semantics) sits above a single full-width WhatsApp row: `text-brand-700` on
  `bg-primary/10`, not solid orange, so it reads as brand without competing with
  the Add to Cart CTA. That row opens the real `wa.me` share link in a new tab.
  Tapping a spec cell opens a bottom Drawer (80% of viewport) with placeholder
  details.
- Description: `ExpandableRichText` measures the clamped (6-line) content and
  offers View More/View Less only when it actually overflows.
- Tabs: Description (sanitized rich text), Highlights (attributes, packaging,
  variants) and Return Policy (`warranty_return`, or a neutral "not provided"
  message — never invented policy copy).
- Sticky mobile actions: `AddToCartForm` renders a fixed View Cart (outline) +
  Add to Cart (brand orange `default` button) bar above the bottom nav
  (`bottom-0` with `pb-(--safe-area-bottom)` on product detail, `lg:hidden`).
  The Add button submits the same in-flow form via its `form` attribute, so
  variant/quantity state is shared; signed-out clicks go to login. The page
  adds a `calc(4rem + var(--safe-area-bottom))` spacer for this bar.
- Desktop keeps the in-flow buy box instead of the fixed bar.

### Product gallery (`components/storefront/product-gallery.tsx`)

One responsive component, no carousel library. The main image comes first in the DOM
(mobile order: image → thumbnails); `lg:order-first` moves the thumbnail rail to the
left on desktop, so mobile is a horizontal scrolling strip and desktop is a vertical
rail. The rail is `lg:max-h-[500px] lg:overflow-y-auto` so many images never make the
gallery tall, and no image is hidden or reordered.

- Thumbnails are `size-16` with `gap-2.5`; selected = `border-primary` **plus** a
  `CheckmarkCircle01Icon` badge (selection is never signalled by color alone) and
  `aria-current`; unselected = `border-border`. Focus uses the standard
  `outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50`.
- The main image stays `object-contain`; only the thumbnails use `object-cover`.

### Supplier product media (`app/supplier/dashboard/products/product-media-section.tsx`)

The product form shows one selected image in a 4:3 `object-contain` preview with
a thumbnail strip below. The primary image is the first `product_images.sort`
row: it carries a "Primary" badge on the preview and a star badge on its
thumbnail. Actions are Edit, Remove, and Make primary; making a different image
primary submits a hidden `primary_image` token and the server moves that path to
index 0 before `replace_product_images` (no new column or migration).

- Thumbnails are `size-16`; selected = `border-primary` **plus** a check badge,
  never color alone.
- The upload/drop zone stays below the gallery, and the existing image count
  limits still apply.

### Supplier description editor (`app/supplier/dashboard/products/rich-text-editor.tsx`)

The toolbar is limited to Bold, Italic, Strikethrough, Undo, and Redo. Heading,
list, quote, and link controls are intentionally absent because Tailwind
Preflight and the current prose setup do not style them reliably. The Tiptap
schema and server sanitizer still parse stored rich markup, so existing
descriptions keep their headings, lists, quotes, and links when edited.

### Supplier dashboard sidebar (`app/supplier/dashboard/sidebar.tsx`)

Supplier workspace navigation mirrors a modern seller dashboard hierarchy, ordered:
Dashboard, Orders, Delivery, Products (expandable), Analytics, Payouts, Discounts,
Audience, Appearance, Plugins, Settings (expandable).

- **Products** is an expandable parent preserving the existing entries: **Products**
  (`/supplier/dashboard/products`) and **Add product** (`/supplier/dashboard/products/new`),
  plus **Margin** (`/supplier/dashboard/products/margin`) — the supplier's single
  `companies.margin_pct` markup, kept out of the business profile;
  the group opens and highlights when any product route is active, including product edits.
  **Margin** is owner-only and hidden from staff.
- **Settings** is an expandable parent holding the existing **Business profile**
  (`/supplier/dashboard/business`) and **Verification** (`/supplier/dashboard/verification`)
  entries so existing pages stay reachable, plus **Team**
  (`/supplier/dashboard/team`) — the owner's staff list (add by email, revoke).
  Settings is owner-only: staff neither see the group nor its pages (page-level
  `requireOwnerCompany` redirects them to the dashboard).
- Top-level items without a route yet (Orders, Delivery, Analytics, Payouts, Discounts,
  Audience, Appearance, Plugins) render as **inert "Coming soon"** entries — `aria-disabled`,
  no link, no invented route.
- Icons come from the existing Hugeicons set; active state uses `isActive`/`data-active`
  sidebar tokens. Collapse/expand uses the sidebar `Collapsible` + `SidebarMenuSub` pattern
  (chevron rotates on the group's `data-open`). All header/footer/`SidebarRail` and
  `collapsible="icon"` behavior is unchanged.

### Loading states (`components/*/skeletons.tsx`, `app/**/loading.tsx`)

Every route segment owns a `loading.tsx` whose skeleton mirrors the real page —
same container width, section order, grid columns, card heights and row counts —
so navigation never reflows when content arrives. Exception: Select's home,
Winning and Hot Selling have none, and there is no app-wide one. Their data is
cached, and swapping placeholders out kept slow phones on a grey page for
seconds; the top progress bar covers navigation.

- Compose the shared primitives instead of hand-rolling:
  `ProductGridSkeleton`, `OrderListSkeleton`, `OrderDetailSkeleton`,
  `CartSkeleton`, `CheckoutSkeleton`, `AccountSkeleton`,
  `SearchHeroSkeleton` (`components/storefront/skeletons.tsx`);
  `PageHeaderSkeleton`, `KpiRowSkeleton`, `ChipRowSkeleton`,
  `TableCardSkeleton`, `FormSectionSkeleton`, `ProductFormSkeleton`,
  `CategoryFormSkeleton`, `BannerFormSkeleton`, `ItemRowsSkeleton`,
  `DetailCardSkeleton` (`components/dashboard/skeletons.tsx`).
- Use the real layout wrappers (bordered `div`, `Card`, the same grid classes)
  with `Skeleton` blocks for content — never one grey rectangle for a whole page.
- Mirror radii (`rounded-sm` badges, `rounded-md` controls, `rounded-lg` cards,
  `rounded-full` chips) and heights (`h-9` controls, `h-10` table headers,
  `h-14` rows, `h-[72px]` KPI cards).
- Skeletons are decorative: `aria-hidden` on the tree, no fake counts, labels or
  focusable controls. `animate-pulse` stops under `prefers-reduced-motion`.

### D2H Select deals slider (`shops/select/collections.tsx`)

One horizontal snap slider (`PromoSlider`, a tiny client island for desktop
prev/next arrows; touch uses native scrolling) of `PromoCollectionCard`s:
Winning → Hot Selling → live festival event → Under ₹9/₹29/₹49/₹99. Each card is
mockup artwork header (`public/promos/*.webp`, 92px) + up to 4 rows (64px
thumb, 2-line title, MOQ, price, compact `CardAddButton`) + full-width "See All"
CTA. Data is a single cached read (`getCachedPromoCollections`). No MRP/strike
price is shown because the catalogue has no MRP column. "See All Under ₹X" is
`/select/under/[price]` — the shared infinite catalogue clamped to the bucket.
Slides and the track are `relative` so `sr-only` headings cannot escape the
scroller and widen the page.

### Festival events (`/events/[key]`, `promo_events` table)

Events are rows in `promo_events` (date window + max reward); visual themes are
in `PROMO_EVENT_THEMES` (`lib/promotions.ts`). A live event adds a full-art
slide to the Select slider. The event page is "tap the diya": the
`claim_promo_event_reward` RPC picks a weighted reward, credits
`wallet_transactions` and records the claim in one transaction, once per user.

### Account hub (`/account`) and sub-pages

Mockup layout: profile card (avatar circle, name, phone, email, edit) → wallet
card (primary→destructive gradient, white balance chip) → Orders / Wishlist
shortcut pair → one rounded menu list (Address Book, GST Details, Payments &
Refunds, Account Statement, Recently Viewed, Account Privacy, Share the App,
Contact Us, Notifications) → pale-red Logout with an AlertDialog confirmation.
Two columns from `lg`. Every sub-page uses `AccountPageHeader` (back to
`/account`) and owns a `loading.tsx` with `AccountSubpageSkeleton`. Legacy
`/account?tab=` links redirect to `/account/wishlist|recent|addresses`.

### Stores (`/stores`, `/stores/[slug]`)

Store programmes are config (`shops/shared/profiles.ts`). `/stores` lists `StoreCard`s;
`/stores/d2h-core` has the hero (logo, badge, location, stat tiles), sticky
in-page anchor tabs (no JS), content panels, and a sticky Store Details + Buyer
Protection sidebar on desktop. Product counts come from the real catalogue; no
ratings are shown because there is no ratings data.

---

## 6. Do / Don't

| Do                                                           | Don't                                                     |
| ------------------------------------------------------------ | --------------------------------------------------------- |
| Use semantic color tokens, Inter, radius scale               | Raw hex, new fonts, pill buttons/cards                    |
| Emphasize price, MOQ, supplier + verification                | Hide commercial info behind fluff                         |
| Render real data (from `lib/storefront.ts`)                  | Invent counts for empty states (e.g. hero stats)          |
| Use `!gap-0 !py-0` + own padding on media cards              | Rely on Card's default padding for media layouts          |
| ₹ formatted with `en-IN`, `tabular-nums`                     | Inconsistent currency/number formatting                   |
| Springs from `lib/motion.ts`, press feedback on pointer-down | Overshoot on menus/dialogs, feedback on release only      |
| `bg-card` + `scroll-edge` for top/bottom bars                | Hard 1px dividers under sticky UI                        |
| `MotionConfig reducedMotion="user"` + the CSS media queries  | Animating transform/opacity without a reduced-motion path |
| A route `loading.tsx` that mirrors the real page layout      | One generic skeleton reused for unrelated routes          |

---

## 7. Motion & materials (apple-design)

Source of the interaction language: `.agents/skills/apple-design/SKILL.md`.
The through-line: motion starts from the current on-screen value, stays
interruptible mid-flight, and responds on **pointer-down** — never only on
release.

### Tokens (`app/globals.css`)

| Token                                  | Value                            | Use                                                                 |
| -------------------------------------- | -------------------------------- | ------------------------------------------------------------------- |
| `--motion-press`                       | `100ms`                          | press feedback — instant                                            |
| `--motion-fast` / `--motion-base`      | `150ms` / `200ms`                | hover, fades, edges                                                 |
| `--motion-settle`                      | `cubic-bezier(0.22, 1, 0.36, 1)` | critically damped settle: dialogs, menus, panels — never overshoots |
| `--motion-sheet`                       | `cubic-bezier(0.32, 0.72, 0, 1)` | drag-attached sheets/drawers (follows the finger, then settles)     |
| `--material-blur`                      | `blur(20px) saturate(180%)`      | translucent chrome blur                                             |
| `--material-thin` / `--material-heavy` | `--card` @ 78% / 92%             | floating chrome / structural surfaces                               |

### Rules

- **Springs for anything a user can touch.** `lib/motion.ts` exports
  `spring` (critically damped, response 0.4s), `springSnappy` (0.25s),
  `springMomentum` (bounce 0.2 — _only_ after a flick/drag release) and
  `fade`/`fadeRise` variants. The root layout wraps everything in
  `<MotionConfig reducedMotion="user">`. Shared `layoutId` springs handle
  hand-offs: the order ladder's **Now** badge slides to the next step, and
  `StatusFilterChip`'s active fill travels its row (one `layoutId` per row —
  rows never hand off to each other).
- **Never lock input during a transition.** Animate from the live on-screen
  value and let Motion carry velocity through re-targets.
- **Overlays stay on Base UI's CSS transitions** (they are not gesture-driven):
  dialogs/alert-dialogs `duration-200`, menus/popovers/selects/tooltips
  `duration-150`, all on `ease-(--motion-settle)`. The swipeable Drawer keeps
  its own Apple curves (`(0.32,0.72,0,1)`, `(0.22,1,0.36,1)`).
- **Pointer-down response:** buttons press in `button.tsx`; links, tiles,
  filter chips and card links opt in with `press`. Form controls settle rather
  than snap: switch thumb + checkbox/radio fill use `duration-200
ease-(--motion-settle)`; the check/dot indicator pops in with
  `animate-in fade-in zoom-in-95`.
- **One-shot entrances use tw-animate, not Motion** — e.g. KPI cards:
  `animate-in fade-in slide-in-from-bottom-2` + `animation-duration-500` +
  settle ease. CSS plays before hydration (nothing waits for JS, nothing
  renders invisibly), and `animation-duration-*` keeps entrance timing off the
  element's transition clock. Springs stay for touch/layout.
- **Materials:** top and bottom navigation bars are opaque `bg-card` surfaces;
  use `scroll-edge` instead of hard dividers under sticky UI (toggled by
  `data-scrolled`; static always-overlapping chrome sets `data-scrolled="true"`).
  Bottom-anchored chrome adds `data-edge="above"` so the fade sits over content
  sliding underneath (e.g. the product form's sticky action bar). `material` /
  `material-strong` remain available for structural surfaces, but the navigation
  bars do not use them.
- **Accessibility is three signals, all wired globally:** `prefers-reduced-motion`
  (CSS turns transitions into 200ms opacity/colour cross-fades and strips
  slide/zoom from tw-animate keyframes; Motion collapses transforms),
  `prefers-reduced-transparency` and `prefers-contrast: more` (both solidify
  materials to `var(--card)`).
