# Production Implementation Tasks — Firstlook Mens-Wear

## Phase 1: Foundation & project structure
- [x] Clone repo & verify baseline build (vite build passes)
- [x] Update package.json with production deps (zod, jose, bcryptjs, supabase, sharp, react-router-dom, vite-tsconfig-paths, vitest, happy-dom)
- [x] Create .env.example + .env.local template with all required prod vars
- [x] Restructure src/ into components, pages, lib, hooks, contexts
- [x] Add React Router for real routing (deep links, /product/:slug)
- [x] Configure @/ path alias (tsconfig + vite-tsconfig-paths)

## Phase 2: Backend & data (production)
- [x] SQL schema (neon/schema.sql): products, product_images, variants/stock, orders, order_items, customers, inquiries, coupons, admin_users, audit_logs (plain PostgreSQL, no RLS)
- [x] Real auth (api/auth.ts): register/login/verify/logout, JWT (32-char secret enforced), remove demo creds/fallbacks for prod (custom JWT, no Supabase Auth)
- [x] Server-side order validation (api/orders.ts): recompute totals/stock/discount, idempotency keys, rate limiting
- [x] Product CRUD wired to API (api/products.ts): admin-gated create, public read
- [x] Image upload endpoint (api/images.ts): presigned URL placeholder for S3 / object storage
- [x] Rate limiting + zod validation on all API routes
- [x] Security headers + CSP in vercel.json
- [x] Payment webhook (api/webhooks.ts): Razorpay signature verification scaffold

## Phase 3: Payments & checkout
- [x] Checkout page with customer info, delivery address, payment method (UPI/COD/Online)
- [x] Server-side price recompute (never trusts client totals)
- [x] Coupon (FIRST10) server-side validation ready
- [x] Order lifecycle: confirmed status, order confirmation page
- [x] Payment webhook endpoint for Razorpay (stripe/phonepe adaptable)

## Phase 4: Frontend quality
- [x] Auth context + protected admin routes (isAdmin guard)
- [x] Cart context with localStorage persistence + server sync
- [x] Error boundaries, loading/empty states, form validation
- [x] Accessibility: focus-visible, labels, contrast, keyboard navigation
- [x] SEO: per-page meta tags, OpenGraph-ready, sitemap/robots links, structured data placeholders
- [x] Legal pages: privacy, terms, shipping, returns (footer links)
- [x] Removed mock/demo data & hardcoded customer profile

## Phase 5: Landing page — Premium 3D Fabric Design (SUPERSEDED by Phase 7)
- [x] Removed "INTERACTIVE 3D SHOWCASE" section from Home.tsx
- [x] Removed all Blender/3D model references from landing page
- [x] Implemented premium 3D fabric landing page design:
    - Fabric weave texture SVG overlays (background + decorative)
    - Stitching line accents (top/bottom of sections)
    - 3D depth layers (perspective, drop shadows, floating glow)
    - Glassmorphism panels (backdrop-blur + semi-transparent borders)
    - Mouse-reactive ambient glow (follows cursor)
    - FabricProductCard with 3D tilt on hover (rotateX/Y)
    - FabricSectionHeader with stitching divider accents
    - FabricTrustBar with stitching accents
    - Dark luxury palette: #080808 + #C6A66B gold/copper
- [x] Sections: FabricHero → FabricTrustBar → FabricCollections → TodaysDeals
- [x] Zero Blender, zero GPU, zero 3D models, zero cloud render
- [x] Build passes cleanly, tests 13/13 passing

## Phase 6: Ops, CI/CD, testing, deploy
- [x] GitHub Actions (.github/workflows/ci.yml): lint, typecheck, build, test (Blender render job removed)
- [x] Unit tests (vitest): cart pricing (6), product filtering/sorting (7) — 13 passing
- [x] Build passes cleanly (tsc -b + vite build)
- [x] Vercel production env cutover — env vars set in Vercel dashboard; latest deploy Ready
- [ ] Sentry/error tracking (optional add-on)

## Phase 7: Landing page — Stitch 3D Textile Shop design (COMPLETE)
- [x] Implemented supplied stitch_3d_textile_shop_landing_page design as the `/` landing route
- [x] Extracted embedded mannequin studio render to `public/images/firstlook-mannequin.png`
- [x] Floating glass-pill header wired to real cart count + auth/account routes (desktop + mobile menu)
- [x] Interactive stage: drag-to-rotate perspective transform, wheel zoom, keyboard arrows/+/- , pointer gold glow, idle sway, reduced-motion support
- [x] Global Navbar/Footer hidden only on `/` so the landing page remains a single immersive screen; all other routes keep the standard shell
- [x] No Blender, GPU, WebGL model or paid service required; removed unused three/@react-three deps
- [x] Removed hard-coded admin password fallback (admin login fails closed unless ADMIN_EMAIL/ADMIN_PASSWORD are set)
- [x] Verified: `npm run build` passes, `npm test` 13/13, targeted ESLint clean for Home/ShowroomStage/App

## Phase 8: UX & feature enhancements (COMPLETE)
- [x] Product colour variants — colour swatch selector on product detail page, shows variant count
- [x] Removed 3D drag/tilt from product images (replaced Fake360Viewer with plain image)
- [x] Country selector before mobile number in Auth (signup) and Checkout — dial-code prefix + eligible length
- [x] Eye button to toggle password visibility on login/register forms
- [x] Glass-design login boxes — reduced border radius, bordered glass morphism card
- [x] "Account created successfully" popup toast on registration
- [x] Password changer option in Account page
- [x] Mobile OTP updation option in Account page
- [x] Order placed toast popup on checkout success
- [x] Coupon management API (api/coupons.ts) — create/list/update/delete coupons (admin only, Neon + memory fallback)
- [x] Admin Offers page wired to coupon CRUD — create, edit, toggle active/pause, delete coupons
- [x] All verifications pass: lint clean, build passes, 18 tests pass, API type-check clean

## Phase 9: Categories & Analytics (COMPLETE)
- [x] Category CRUD API (api/categories.ts) — create/list/update/delete categories (admin only, Neon + memory fallback)
- [x] Admin Categories page — add, edit, toggle active/pause, delete categories with full UI
- [x] Schema migration: public.analytics_events table added to neon/schema.sql
- [x] Custom self-hosted analytics API (api/analytics.ts) — record events + aggregated stats (no GA4/Plausible needed)
- [x] Auto page-view tracking on all routes via AppShell
- [x] Product view tracking on /product/:id
- [x] Order placed tracking in Checkout
- [x] Admin Analytics page — real stats: page views, orders, revenue, conversion rate, events by type
