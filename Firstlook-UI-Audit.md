# First Look Menswear: UI / UX Audit and Premium Theme Plan

Companion to `Firstlook-Corrections.md` (backend and security). This file covers **interface bugs, accessibility, and a premium, current-trend redesign direction**. Audit date: 18 Dec 2026.

## How to use this file (for the coding agent)

1. Do **Part A (bugs)** first, then **Part B (design tokens)**, then Part C/D pages and features.
2. After each item run `npx tsc -b && npx eslint . && npx vitest run && npx vite build`, then check the affected page in a browser at **390x844 (phone)** and **1440x900 (desktop)**.
3. Keep the existing identity (dark luxury, gold `#C6A66B`). Refine it; do not replace it.
4. Mark items `[x]` only after checking them visually.

## Method and limits (read this)

- Built the production bundle, served it, and drove it with headless Chromium (Playwright) at phone and desktop sizes. Pages captured: `/`, `/shop`, `/collections`, `/product/pants-1`, `/cart`, `/checkout`, `/auth`, `/contact`, `/account`, `/admin` (logged out, so it showed the login screen), and a 404 URL. Automated checks: horizontal overflow, broken images, missing alt text and image dimensions, unnamed controls, tap-target size, tiny text, page titles and console errors.
- **The audit sandbox blocked Google Fonts and Unsplash.** So product photos were missing and text rendered in a fallback font. Missing-image placeholders in screenshots are **not** counted as bugs. Typography and photo quality still need a check on the real deployed site.
- **Not tested:** the logged-in admin dashboard (`Admin.tsx`, 2,300+ lines), the logged-in account page, real database data, the order success page, real touch devices and slow networks. The 3D scene was rendered by headless software WebGL and may look different on real phones.

Severity: **S1** broken or blocks a sale, **S2** noticeable quality problem, **S3** polish.

---

## Part A: Bugs and corrections

### A1 [S1] Checkout: phone field is crushed and its label overlaps (`src/pages/Checkout.tsx` ~lines 110 to 160)
On desktop the country `<select>` and the mobile-number input share one grid cell; the phone input shrinks to about 50 px wide, and the absolutely positioned `+91` prefix collides with the "Mobile Number" label. This is the main field of an Indian checkout.
Fix:
- Make the phone row `grid grid-cols-[120px_1fr] gap-3` (country code select on the left, number on the right), spanning the full width (`md:col-span-2`).
- Remove the absolute `+91` overlay and show the dial code inside the select option text only (`+91`), or render it as a real prefix inside a flex wrapper with the input.
- Keep `inputMode="tel"`, add `maxLength={10}` for India, and `pattern="[6-9][0-9]{9}"` with an inline error message.
Acceptance: at 390 px and 1440 px the number field is at least 200 px wide and the label never overlaps the input.

### A2 [S1] Every page has the same `<title>` and meta description
All 11 routes show `First Look Menswear — Sendurai | 3D Studio Experience`. `TASKS.md` claims per-page meta tags are done; they are not.
Fix: add a tiny `usePageMeta({ title, description, canonical, image })` hook (or `react-helmet-async`) and call it in every page. Examples: `Polo Fit Pant | Jeans & Trousers | First Look Menswear`, `Shop Menswear | First Look`, `Checkout | First Look` with `noindex` on cart, checkout, account, admin, auth.
Also see the SEO section in `Firstlook-Corrections.md` P2-1 (crawlers need server-side meta for link previews).

### A3 [S1] Home page is a single screen with no products, no footer and no way to reach legal/contact info
`App.tsx` sets `hideChrome` for `/`, so the home page has no global Navbar/Footer, and `Home.tsx` contains only the hero (document height equals the viewport). A visitor sees a headline, two buttons and a 3D model, with no products, categories, offers, reviews, store address or policies.
Fix: keep the immersive hero, but continue the page below it (see Part C, Home): featured products, categories, brand story, trust strip, store location, newsletter, and the standard Footer. Render the Footer on `/` too.

### A4 [S2] Two different headers (inconsistent branding)
The home page uses a floating glass pill header with a gold circular "FL" logo. Every other page uses a flat bar with a white square "FL" logo and different nav labels ("Shop" vs "Shop All").
Fix: one `Navbar` component with two visual states (transparent over hero, solid on scroll/other pages), one logo, one label set (`Home, Collections, Shop, Contact`).

### A5 [S2] Collections shows empty collections
"CASUAL WEAR: CAPSULE 01 · 0 PIECES" is rendered as a normal card. Fix: hide categories with zero active products (or show "Coming soon" without a link) and never show "0 PIECES".

### A6 [S2] Trust badges claim things that are not true yet
Product and checkout pages show "Secure Pay" and "7-Day Return" although online payment is not live and there is no returns page. Checkout also lists "Credit / Debit Card" although it is not implemented.
Fix: show only options that work (COD now); link "7-Day Return" to a real Returns page; remove the card option until Razorpay is wired.

### A7 [S2] Product page: large empty void and weak layout (`ProductDetail.tsx` ~line 92)
At 1440 px the info panel stretches to the height of the tall 4:5 image and leaves about 300 px of empty box below the badges.
Fix: `items-start`, make the info column `lg:sticky lg:top-24`, cap the image to `max-h-[85vh]`, and fill the space with accordions (Details, Fabric and care, Delivery and returns) plus a "Complete the look" row.

### A8 [S2] Icon-only buttons have no accessible name
Cart quantity `-`, `+` and the remove (bin) button have no `aria-label`. Fix: `aria-label="Decrease quantity of {name}"`, `"Increase quantity of {name}"`, `"Remove {name} from bag"`. Also add `aria-live="polite"` to the quantity number.

### A9 [S2] Text is too small and many tap targets are under 40 px
- About 130 usages of `text-[9px]`, `text-[10px]`, `text-[11px]` across `src/`; the shop page has 80+ text nodes under 12 px on phone.
- 43 interactive elements under 40 px on the phone shop page: the card "ADD" button, filter radio inputs (`w-3 h-3`), size pills, cart icons.
Fix: minimum 12 px for labels (13 to 14 px for body or price), minimum 44x44 px touch area (use padding or `min-h-11 min-w-11`), and radios/checkboxes at least 20 px with the whole row clickable.

### A10 [S2] Product images: no dimensions, no fallback, hotlinked from Unsplash
- 21 of 21 images on the shop page and all product-page images lack `width`/`height` (layout shift).
- No `onError` fallback anywhere, so a failed image shows the alt text on a black box (this is what a slow or blocked network looks like).
- `src/data.ts` has 67 hotlinks to `images.unsplash.com`. This is a reliability and licensing risk for a commercial store.
Fix: host your own photos (Vercel Blob or a CDN) in WebP/AVIF at 2 to 3 sizes with `srcset`/`sizes`; add `width`, `height`, `decoding="async"`, a blurred or skeleton placeholder, and an `onError` fallback to a branded placeholder tile. Keep only the first image above the fold as `fetchpriority="high"`.

### A11 [S2] No skip link, toasts not announced, no focus management
No "Skip to content" link; `Toast.tsx` has no `role="status"`/`aria-live`; opening the mobile menu does not trap or return focus. Fix: add a skip link in `AppShell`, `role="status" aria-live="polite"` on the toast container, focus trap plus `Esc` to close for the mobile menu and any drawer, and return focus to the trigger.

### A12 [S3] Filter chips and page header on mobile
- The category chip row is cut off at the right edge with no scroll hint (a 7 px overflow was detected on the Shop page). Add a right-edge fade and `scroll-snap-x`, or wrap.
- `Continue Shopping` wraps into two lines in a tiny box on the cart header at 390 px; make it a text link with an arrow.
- The page title "PRODUCT LISTING" is generic; use "Shop Menswear" or the active category.

### A13 [S3] Fonts load through CSS `@import` (render-blocking)
`src/index.css` imports Google Fonts at the top. Replace with `<link rel="preconnect">` for `fonts.googleapis.com` and `fonts.gstatic.com` plus a single `<link rel="stylesheet">` in `index.html` using `display=swap`, or self-host the fonts (better for speed and privacy). Load only the weights actually used (Inter 400/500/600; drop 300 and 700 if unused).

### A14 [S3] Hard-coded colours everywhere
Hex values (`#0F0F0F`, `#141414`, `#1C1C1C`, `#292929`, `#A1A1A1`, `#C6A66B`) are repeated across all pages. This makes theming and consistency hard. Fix in Part B (design tokens).

### A15 [S3] 404 route silently redirects to `/`
`<Route path="*" element={<Navigate to="/" replace />}>` hides broken links and hurts SEO. Replace with a real "Page not found" page with links to Shop and Collections, and return HTTP-friendly `noindex`.

### Positives (keep these)
- No horizontal page overflow on any page at 390 px.
- One `<h1>` per page, `lang="en"`, `aria-current` on nav, visible gold focus ring, labels tied to inputs via `htmlFor`.
- `ThreeShowroom` and `SeaWavesEffect` already honour `prefers-reduced-motion` (so that item in `Firstlook-Corrections.md` P2-3 is already done).
- Good contrast: grey text is `#A1A1A1` on near-black, with no very dark greys found.

---

## Part B: Premium design system (tokens first, then restyle)

Direction: **quiet luxury / editorial menswear**: restrained dark palette, one warm gold accent used sparingly, large confident serif headlines, generous whitespace, real photography, slow and subtle motion.

### B1. Add tokens in `src/index.css` (Tailwind v4 `@theme`) and replace hard-coded hex values
```css
@theme {
  --color-bg:        #0A0A0B;   /* page */
  --color-surface:   #111113;   /* cards */
  --color-surface-2: #17171A;   /* inputs, hover */
  --color-line:      #25252A;   /* borders */
  --color-text:      #F4F2EE;   /* warm off-white, softer than pure #FFF */
  --color-muted:     #A8A6A0;   /* secondary text (keeps AA contrast) */
  --color-gold:      #C6A66B;   /* accent, CTAs, highlights */
  --color-gold-deep: #A8884F;   /* hover/pressed */
  --color-success:   #3FB67A;
  --color-danger:    #E5584F;
  --font-display: 'Instrument Serif', Georgia, serif;
  --font-sans:    'Inter', system-ui, sans-serif;
  --radius-card: 14px;          /* soften from sharp 0/rounded-lg mix */
}
```
Rules: gold only for primary CTA, price highlights, small eyebrow labels and focus rings. Primary button = gold fill with dark text; secondary = 1px outline; never more than one primary button per view.

### B2. Typography scale
- Display and H1/H2: **Instrument Serif**, regular weight, `clamp(2.5rem, 6vw, 5rem)`, tight leading (1.02), sentence or title case (stop using all-caps Bebas for long headings).
- UI and body: Inter 400/500/600. Body 15 to 16 px, labels 12 to 13 px with `letter-spacing: .08em` uppercase only for short eyebrows.
- Price: Inter 600, tabular numbers (`font-variant-numeric: tabular-nums`), original price struck through in muted.
- Remove the global `* { font-family: Inter }` rule; set the font on `body` so components inherit properly.

### B3. Spacing, shape, elevation
- 8 px spacing grid; section padding `py-20 md:py-28`; container `max-w-[1320px]` with 20 px (phone) / 40 px (desktop) gutters.
- Cards: `--radius-card`, 1px `--color-line` border, no heavy shadows; hover lifts image slightly (scale 1.03) and shows a second image.
- Glass (`hud-glass`) only for the sticky header and drawers, not for content cards.
- Subtle film-grain overlay (2 to 3% opacity PNG/SVG noise) on hero and large banners for a tactile premium feel.

### B4. Motion (Framer Motion is already installed)
- One easing curve (`[0.22, 1, 0.36, 1]`), durations 200 to 450 ms.
- Scroll reveal: fade and 12 px rise, once, staggered by 60 ms; disable under `prefers-reduced-motion`.
- Micro-interactions: add-to-bag button morphs to a check mark, bag icon bumps, image zoom on hover (desktop), swipe gallery on phone.
- Keep the 3D showroom as an **opt-in highlight** (hero or a dedicated "360 view" in a product page), not the only way into the store.

### B5. Shared component set to build (replaces copy-pasted markup)
`Button` (primary/secondary/ghost, sizes), `IconButton` (requires `aria-label`), `Input/Select/Field` (label, hint, error, 44 px height), `Badge`, `Price`, `ProductCard`, `Skeleton`, `Drawer/Sheet`, `Accordion`, `Rating`, `Breadcrumbs`, `EmptyState`, `SectionHeading`. Put in `src/components/ui/`.

---

## Part C: Page-by-page enhancements

### Home (`Home.tsx`)
1. Announcement bar above header: "Free delivery over ₹1,999 · COD available · Visit us in Sendurai".
2. Hero (keep): add a real-photo/video fallback for devices where WebGL is heavy or `saveData` is on; make "Shop Now" the single gold CTA.
3. New sections below the hero, in this order:
   - Category tiles (Shirts, T-Shirts, Jeans and Trousers, Casual Wear) with real photos.
   - **New arrivals** and **Bestsellers** carousels (data already has `isNewArrival`, `isTrending`).
   - Brand story strip (Sendurai, craft, fabric) with one large editorial image.
   - Trust row: Free delivery threshold, 7-day exchange, COD, WhatsApp support (only the true ones).
   - Instagram/lookbook grid (4 to 6 images linking to the account or "shop the look").
   - Store block: address, opening hours, map link, WhatsApp button.
   - Email/WhatsApp newsletter capture.
4. Render the Footer.

### Navbar
- Transparent on hero, solid with blur on scroll; thin gold underline for the active link.
- Add search (icon opens a command-style overlay with live results), wishlist heart, and a **mini-cart drawer** instead of navigating away.
- Mobile: full-height sheet menu with large tap targets, focus trap, close on route change.

### Shop (`Shop.tsx`)
- Mobile filters in a bottom sheet with "Apply (24)" button; desktop keeps the sidebar.
- Sort and filter state in the URL (already partly done); show active filter chips with an "x" and a "Clear all".
- Product card: 4:5 image with skeleton, hover second image, colour swatches, "NEW" and "-21%" badges, wishlist heart, **quick add** (size popover) instead of a tiny "ADD".
- Show result count, and an empty state with suggestions. Paginate or infinite-scroll with "Load more".
- Rename the heading to "Shop Menswear".

### Product detail (`ProductDetail.tsx`)
- Gallery: thumbnails on desktop, swipe and dots on mobile, pinch-zoom or click-to-zoom; optional "360" tab that loads the 3D viewer lazily.
- Sticky info column (A7), size selector with disabled out-of-stock sizes and a **Size guide** drawer, delivery pincode checker, estimated delivery date.
- Sticky bottom **Add to bag** bar on mobile (price + button) that appears after the main button scrolls out of view.
- Accordions: Details, Fabric and care, Shipping and returns. "Complete the look" and "You may also like" rows. Reviews section once available.
- "Order on WhatsApp" secondary button with the product link prefilled.

### Cart (`Cart.tsx`) and mini-cart
- Drawer version from the header; full page keeps summary. Free-delivery progress bar ("Add ₹500 more for free delivery").
- Coupon input collapsed under a "Have a code?" link (see backend P0-2: no automatic discount).
- Labelled icon buttons (A8), line total per item, "Save for later" later.

### Checkout (`Checkout.tsx`)
- Fix A1 first. Single column on phone, summary collapsible at top ("Show order summary ₹2,798").
- Inline validation on blur with specific messages; autofill from account; pincode auto-fills city/state (India Post API or a static map).
- Payment list shows only live methods; selected method has a clear gold border and check icon.
- Sticky "Place order · ₹2,798" bar on phone; disable and show a spinner while submitting; show server errors (stock, coupon) inline.
- Order confirmation page: order number, summary, delivery estimate, WhatsApp share, "Track order".

### Account / Auth
- Auth: one card, tabs (Sign in / Create account), show/hide password (exists), "Forgot password" flow, clear errors, phone-OTP option later. Admin login should not be linked from the public footer or the customer sign-in screen; use an unlisted URL.
- Account: order list with status chips (Confirmed, Shipped, Delivered), reorder button, saved addresses, wishlist.

### Collections, Contact, Footer, 404
- Collections: editorial full-bleed cards with real photos; hide empty collections (A5).
- Contact: map embed or static image, store hours, click-to-call and WhatsApp buttons, success state after submit.
- Footer: columns (Shop, Help, Company), policies (Privacy, Terms, Shipping, Returns), payment and delivery icons (only real ones), socials, address, GST/business details.
- 404 page (A15).

---

## Part D: Current-trend features (UI side), ranked for a local menswear store

1. Mini-cart drawer, sticky mobile add-to-bag bar, quick-add on cards.
2. Skeleton loaders and optimistic UI (cart updates instantly).
3. Size guide and fit finder drawer; low-stock badge ("Only 3 left").
4. WhatsApp everywhere: product, cart, contact, order updates.
5. Wishlist with heart on cards and an account tab.
6. Search overlay with typo tolerance and recent searches.
7. Reviews with photos; "Shop the look" and "Complete the look".
8. Lookbook / editorial page and short looping product videos.
9. Dark/light toggle is **not** needed; keep the signature dark theme.
10. PWA install prompt and offline-friendly shell (optional).

## Part E: Accessibility and performance checklist
- [ ] Skip link, landmark roles (`header`, `nav`, `main`, `footer`), one `h1` per page (already true).
- [ ] All icon buttons labelled; all form fields labelled with visible error text and `aria-describedby`.
- [ ] Contrast at least 4.5:1 for text (muted `#A8A6A0` on `#0A0A0B` passes); focus ring never removed.
- [ ] Minimum text 12 px; touch targets at least 44x44 px.
- [ ] Respect `prefers-reduced-motion` for all Framer Motion animations (the 3D already does).
- [ ] Images: WebP/AVIF, `srcset`, explicit dimensions, lazy-load below the fold; target LCP under 2.5 s, CLS under 0.1 on a mid-range Android phone (Lighthouse mobile).
- [ ] Per-route code splitting (Admin and 3D are already lazy-loaded in the backend patch; do the same for Checkout/Account if large).
- [ ] Re-run the visual check at 360, 390, 768, 1024, 1440 px.

## Suggested order for one day
1. A1 checkout phone field, A2 page titles, A6 false trust claims, A8 and A11 accessibility labels (about 2 hours).
2. A5 empty collections, A7 product layout, A12 mobile chips, A15 404 page (about 1.5 hours).
3. B1 and B2 tokens and fonts (A13, A14) (about 2 hours).
4. A3 and Part C Home sections plus A4 unified header (about 3 hours).
5. A10 own images or at least dimensions and fallbacks (ongoing).
6. After launch: Part C remaining pages, Part D features, tests.
