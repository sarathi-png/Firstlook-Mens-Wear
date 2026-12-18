# First Look Menswear: Corrections Checklist

Repo: `sarathi-png/Firstlook-Mens-Wear` (Vite + React SPA, Vercel serverless `api/`, Neon Postgres).
Audit date: 18 Dec 2026. Goal: safe to launch within one day.

## How to use this file (instructions for the coding agent)

1. Work in priority order: P0 (launch blockers), then P1, then P2.
2. After every item run `npx tsc -b && npx eslint . && npx vitest run && npx vite build`. All four must pass.
3. Do not rewrite working code. Keep changes small and focused, one commit per item.
4. Parameterised SQL only (`$1`, `$2`). Never build SQL from user input.
5. Never trust the browser for prices, totals, stock or discounts.
6. Mark each item `[x]` when done and verified. Do not mark done if untested.

## 0. Already fixed in the companion patch (`firstlook-hardening.patch`)

Apply first with `git am firstlook-hardening.patch`. **Run `neon/migration-2026-12-hardening.sql` in the Neon SQL Editor BEFORE deploying.** If the patch is not applied, items 0.1 to 0.7 become your first tasks.

- [x] 0.1 `api/orders.ts`: server-side pricing from the DB (client `price` ignored), stock lock and decrement (variant-aware), single transaction, DB coupon validation, 6-digit random order code with retry, DB-backed idempotency (`orders.idempotency_key`), 503 in production when DB is missing.
- [x] 0.2 `api/auth.ts`: customers stored in `public.profiles` with bcrypt; admin credential compare is constant-time; tokens have `exp` (admin 12h, customer 7d).
- [x] 0.3 `api/coupons.ts`: `percentage` maps to DB `percent`; `max_discount` and `max_uses` are separate columns; list query aliases quoted; empty PATCH returns 400; missing coupon returns 404; duplicate code returns 409.
- [x] 0.4 `api/db.ts`: `rejectUnauthorized: true`.
- [x] 0.5 `api/_utils.ts`: `clientIp()` helper (no spoofable first XFF hop), `isProduction()`, optional `SITE_ORIGIN` CORS lock.
- [x] 0.6 `api/webhooks.ts`: signature length guard (no 500 on malformed signature). `api/products.ts`: `/api/health` no longer reveals which secrets are set.
- [x] 0.7 Frontend: `three.js` showroom and the `/admin` page are lazy-loaded. Unused `sharp` removed.

Known side effect: `Checkout.tsx` always sends coupon `FIRST10`. The migration seeds that coupon, so checkout keeps working. See P0-2.

---

## P0: Launch blockers

### P0-1. Payments are not real (`api/orders.ts`, `api/webhooks.ts`, `src/pages/Checkout.tsx`)
Problem: UPI and ONLINE orders are saved with `payment_status = 'pending'` and nothing ever marks them paid. The Razorpay webhook is a TODO.
Choose ONE:
- [ ] **Option A (fastest, recommended for day 1):** hide UPI/ONLINE in `Checkout.tsx` and launch Cash on Delivery only. Reject `paymentMethod !== 'COD'` in `OrderSchema` server-side too.
- [ ] **Option B (full):**
  1. Add `POST /api/payments` (auth not required, rate-limited): takes an order code, creates a Razorpay order via the Razorpay REST API using `RAZORPAY_KEY_ID/SECRET` (server only), stores `payment_provider='razorpay'` and `payment_reference=<razorpay order id>` on the order, returns the Razorpay order id.
  2. Checkout opens Razorpay Checkout with the public key `VITE_RAZORPAY_KEY_ID`.
  3. In `api/webhooks.ts` on `payment.captured` / `order.paid`: `UPDATE public.orders SET payment_status='paid' WHERE payment_reference=$1`. Make it idempotent (event id table or `WHERE payment_status <> 'paid'`).
  4. Also verify the client callback signature server-side (`razorpay_order_id|razorpay_payment_id` HMAC) before showing "paid".
  5. Auto-cancel unpaid ONLINE orders after N minutes and restore stock (see P1-3).
Acceptance: an ONLINE order cannot reach "paid" without a valid webhook or verified signature.

### P0-2. Checkout applies a 10% coupon to every order (`src/pages/Checkout.tsx` lines ~19 to 21, 79 to 82, 269)
Problem: discount is hardcoded `subtotal * 0.1` and `coupon: 'FIRST10'` is always sent, even when the customer entered nothing.
- [ ] Only send `coupon` when the customer applied one in `Cart.tsx` (carry the applied code via cart context or router state).
- [ ] Remove the hardcoded 10% from `Checkout.tsx` and `Cart.tsx`. Add a `POST /api/coupons/validate` (public, rate-limited, returns discount for a given code and subtotal using the same rules as `placeOrderNeon`) so the UI preview matches the server.
- [ ] Business decision for the owner: should FIRST10 be limited to first orders or one use per phone/email? Currently unlimited (`max_uses` null).
Acceptance: an order with no coupon has `discount = 0`; an invalid code shows a clear error.

### P0-3. Checkout UI must handle the new server errors (`src/lib/api.ts`, `Checkout.tsx`)
The server now returns 400 (invalid coupon / item unavailable / bad size), 409 (insufficient stock, with a readable message), 503 (orders unavailable) and 502.
- [ ] Surface `error` text from the response in the checkout form (do not show a generic failure).
- [ ] Use the server's `order.total` on the confirmation page, not the client-computed total.
- [ ] On success only, clear the cart. On 409 offer "Update cart".
- [ ] Send an `Idempotency-Key` header (generate one UUID per checkout attempt, reuse on retry) and disable the submit button while in flight.
Acceptance: double-click Place Order creates one order.

### P0-4. Silent in-memory fallbacks still exist in other endpoints
- [ ] `api/orders.ts` GET: when Neon is configured and the query fails it logs and falls back to the (empty) memory list, so the admin sees "no orders". In production return 502 instead.
- [ ] `api/products.ts` `contactHandler`: when `DATABASE_URL` is missing it returns success and drops the message. In production return 503.
- [ ] `api/products.ts` GET: on DB failure it returns `products: null` (client seed). Fine for dev; in production return 502 so a broken DB is visible, or show a clear "catalogue unavailable" state.
- [ ] Same review for `api/categories.ts`, `api/coupons.ts` and `api/analytics.ts` (use `isProduction()` from `_utils.ts`).

### P0-5. Vercel environment variables (set in Project Settings, Production)
- [ ] `DATABASE_URL` (Neon, pooled, `sslmode=require`)
- [ ] `AUTH_SECRET` (32+ random chars: `openssl rand -base64 48`)
- [ ] `ADMIN_EMAIL`, `ADMIN_PASSWORD` (strong, unique; not the `.env.example` value)
- [ ] `SITE_ORIGIN=https://<your-domain>` (locks CORS)
- [ ] Razorpay keys only if Option B above
- [ ] Never set `VITE_DEV_ADMIN_*` in Vercel
- [ ] Rotate `AUTH_SECRET` and the admin password if the repo has ever been public with real values.

### P0-6. Manual verification before go-live (run against the preview deployment)
```bash
# 1. Price tampering must be ignored: total must equal DB price * qty + 99
curl -s -X POST $URL/api/orders -H 'content-type: application/json' -d '{"customerName":"T","phone":"9999999999","address":"a","city":"c","pinCode":"600001","paymentMethod":"COD","items":[{"productId":"<real sku or uuid>","name":"x","size":"M","qty":1,"price":0}],"subtotal":0,"total":0}'
# 2. Oversell: qty greater than stock must return 409
# 3. Same Idempotency-Key twice returns the same order code, one DB row
# 4. Invalid / expired / exhausted coupon returns 400
# 5. Admin routes without token return 401, with a customer token return 403
curl -s -i $URL/api/coupons ; curl -s -i $URL/api/orders
# 6. Register, wait for a cold start (or redeploy), log in again: must still work
```

---

## P1: Important, do the same week

### P1-1. Rate limiting and brute-force protection (`api/_utils.ts`)
Problem: `rateLimit` and `idempotent` are in-memory per serverless instance, so limits barely apply.
- [ ] Move rate limiting to Upstash Redis or Vercel KV (`@upstash/ratelimit`). Keep the same `rateLimit(key, opts)` signature.
- [ ] Add a strict login limit: 5 attempts per 15 minutes per IP and per email, for both `admin_login` and `login`.
- [ ] Remove the in-memory `idempotent/setIdempotent` helpers once nothing uses them (only the dev memory path does).

### P1-2. Admin authentication
- [ ] Single shared admin password, no revocation. At minimum: store `ADMIN_PASSWORD_HASH` (bcrypt) instead of plain `ADMIN_PASSWORD`; add a `token_version` or logout blacklist so logout actually invalidates.
- [ ] Consider moving the token from `localStorage` to an `HttpOnly; Secure; SameSite=Strict` cookie, then add CSRF protection.
- [ ] `jose` is installed but unused. Either switch `signToken/verifyToken` to `jose` (HS256 JWT) or remove the dependency.
- [ ] Add audit logging to the existing `audit_logs` table for admin writes (product/price/coupon/order status changes).

### P1-3. Order lifecycle
- [ ] Admin endpoint to change order status (`confirmed, processing, shipped, delivered, cancelled, refunded`) with allowed transitions.
- [ ] On cancel/refund: restore stock (`products.stock`, `product_variants.stock`, decrement `sold`) and decrement `coupons.used_count`, all in one transaction.
- [ ] Link orders to the logged-in user (`orders.user_id`) when a valid customer token is sent; `Account.tsx` should list by `user_id`, not just email (anyone can currently place an order with someone else's email and it shows in their account).
- [ ] Send order confirmation via email (SMTP/Resend) and/or WhatsApp to the store owner and customer.

### P1-4. Admin product update bug (`api/products.ts` ~line 234)
- [ ] The UPDATE has `WHERE id = $n AND is_active = true`, so a deactivated product can never be edited or re-activated. Remove the `is_active` condition for admin PATCH.
- [ ] Check what DELETE does (soft vs hard). Prefer soft delete (`is_active=false`) because `order_items.product_id` references products.
- [ ] Review `api/categories.ts` DELETE: block deleting a category that still has products (FK) and return a clear 409.

### P1-5. Analytics endpoint is an open write (`api/analytics.ts`)
- [ ] Constrain `EventSchema`: `event` as an enum or max 50 chars, `path` max 200, `referrer` max 300, `metadata` max ~2 KB serialised.
- [ ] Per-IP limit 30/min, and drop events when the table exceeds a cap (or add a retention cron).

### P1-6. Contact form abuse (`api/products.ts` contact handler, `src/pages/Contact.tsx`)
- [ ] Add a hidden honeypot field plus a minimum-time-to-submit check, or Cloudflare Turnstile.
- [ ] Reject messages containing more than N links.

### P1-7. Security headers / CSP (`vercel.json`)
- [ ] Remove `https://cdn.tailwindcss.com` and `https://fonts.googleapis.com` from `script-src` (Tailwind is bundled; fonts are not scripts).
- [ ] Narrow `img-src` from any `https:` to your image CDN / Vercel Blob / Unsplash hosts; keep `data:` only if needed.
- [ ] Remove `https://api.razorpay.com` from `connect-src` unless Option B is built, otherwise add `script-src https://checkout.razorpay.com` and `frame-src https://api.razorpay.com`.
- [ ] Add `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`.
- [ ] Verify in a browser console that the 3D viewer, fonts and product images still load (the CSP can silently block a `.glb` host in `connect-src`).

### P1-8. Image handling (`api/images.ts`, `src/lib/imageUpload.ts`)
- [ ] The upload endpoint is a placeholder. Implement with Vercel Blob (simplest on Vercel) or S3 presigned URLs; validate content type (`image/jpeg|png|webp`), size (<=5 MB) and admin auth.
- [ ] Stop storing base64 `data:image` strings in `products.image_url/images` (bloats DB and API responses). Migrate existing ones to Blob URLs.
- [ ] Serve WebP/AVIF, set explicit `width/height` on `<img>` to avoid layout shift.

### P1-9. Public API caching (`api/products.ts`, `vercel.json`)
- [ ] `GET /api/products` and `/api/categories` public reads should send `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`. Currently everything is `no-store`, so each visit hits Neon (cold-start latency). Keep `no-store` for admin/auth/orders.
- [ ] Add pagination (`limit`, `cursor`) to the products endpoint before the catalogue grows past a few hundred items.

### P1-10. Dependencies
- [ ] `zod` high-severity advisory (DoS on oversized collections). Upgrade to zod 4 (breaking: check `z.string().email()`, `.preprocess`, `z.ZodSchema<T>` typing in `_utils.ts validateBody`). Meanwhile `OrderSchema.items` already has `.max(50)`; add `.max()` to every other array schema (`flags`, `sizes`, `images`).
- [ ] Dev-only advisories (`vitest`, `happy-dom`, `esbuild`): upgrade `vitest` to current when convenient; not a production risk.
- [ ] Run `npm audit --omit=dev` in CI and fail on high/critical (`.github/workflows/ci.yml`).

### P1-11. Tests (`src/` has only 18 tests; `api/` has none)
- [ ] Add API tests with Vitest. Mock `./db.js` (`getClient/query`) or run against a throwaway Neon branch. Cover:
  - orders: tampered price ignored; unknown product 400; bad size 400; out-of-stock 409; coupon invalid/expired/exhausted 400; idempotent replay returns same order; rollback leaves stock unchanged on failure.
  - auth: register/login happy path, duplicate email 409, wrong password 401, expired token rejected.
  - coupons: `percentage` stored as `percent`; list returns `minOrder/expiresAt`.
  - `requireAdmin`: no token 401, customer token 403.
- [ ] Run them in CI.

---

## P2: Polish, SEO and missing features (based on current fashion e-commerce trends)

### P2-1. SEO and link previews (biggest growth lever; the app is a client-only SPA)
- [ ] Per-product `<title>`, meta description, canonical, Open Graph and Twitter tags. Because the SPA renders client-side, crawlers and WhatsApp/Instagram previews see an empty page. Add a Vercel Edge Middleware (or `/api/og/[slug]`) that returns a minimal HTML with OG tags for bot user-agents, or move to Next.js / prerender.
- [ ] `public/sitemap.xml` (or generate from DB) and `public/robots.txt` (disallow `/admin`, `/api`, `/account`, `/checkout`).
- [ ] Product JSON-LD (`Product`, `Offer`, `AggregateRating` once reviews exist), plus `Organization` and `LocalBusiness` for the Sendurai store.
- [ ] `/llms.txt` with store policies and catalogue summary (optional, for AI shopping assistants).

### P2-2. Legal and trust pages (Indian store essentials)
- [ ] Add routes and footer links: Privacy Policy, Terms, Shipping, Returns and Exchange, Contact. `TASKS.md` says these exist but `App.tsx` has no such routes.
- [ ] GST number, business address and grievance officer in the footer (Consumer Protection E-Commerce Rules).
- [ ] Cookie/consent banner if GA4 or Meta Pixel is added (DPDP Act alignment).

### P2-3. Performance
- [ ] Verify with Lighthouse on mobile. The showroom (`ThreeShowroom`) should also respect `prefers-reduced-motion` and skip loading on low-end/slow connections (`navigator.connection.saveData`).
- [ ] Split `src/pages/Admin.tsx` (2,300+ lines) into feature components (Products, Orders, Coupons, Categories, Settings). Do this after launch, not before.
- [ ] Add `loading="lazy"` and `decoding="async"` to remaining images; preload the hero image only.

### P2-4. Missing features compared with current open-source and market storefronts
Ordered by value for a local menswear store:
1. [ ] WhatsApp order and status updates (click-to-chat + WhatsApp Business API templates); "Order on WhatsApp" button on product pages.
2. [ ] Order tracking page by order code + phone; courier integration (Shiprocket/Delhivery); pincode serviceability check on the product page.
3. [ ] Size guide / fit helper per category; "Only N left" low-stock badge (data already exists).
4. [ ] Wishlist (server-synced when logged in).
5. [ ] Reviews with photos (verified-purchase only).
6. [ ] Phone-OTP login (common in India) and guest checkout.
7. [ ] Abandoned-cart recovery (needs captured phone/email at checkout step 1).
8. [ ] Returns / exchange request flow and GST invoice PDF.
9. [ ] Search upgrade (Meilisearch/Algolia or Postgres `pg_trgm`) with typo tolerance; Tamil + English queries.
10. [ ] Instagram feed/Reels, GA4 + Meta Pixel, referral/loyalty offers, "complete the look" recommendations.

### P2-5. Repo hygiene
- [ ] Delete stray `uploads/1797164541728_ey8wwf20j.png` from the repo root.
- [ ] Update `TASKS.md` to match reality (stock recompute, customers table, legal pages, payment webhook were marked done but were not).
- [ ] `README.md`: document the migration order (`schema.sql`, then `migration-2026-12-hardening.sql`), env vars (add `SITE_ORIGIN`), and the Razorpay setup.
- [ ] `.env.example`: add `SITE_ORIGIN`; remove variables that are unused (`S3_*`, `AWS_*`, SMTP) until implemented.
- [ ] Consolidate the repeated per-handler boilerplate (rate-limit header block, admin guard) into helpers in `_utils.ts`.

### P2-6. Operations
- [ ] Enable Neon point-in-time restore / daily backup; create a separate Neon branch for testing.
- [ ] Add error monitoring (Sentry) for both the SPA and `api/`; replace bare `catch {}` blocks with `console.error` plus a generic client message.
- [ ] Uptime check on `/api/health`.

---

## Notes and limits of the audit
- Reviewed: all of `api/`, `neon/schema.sql`, `vercel.json`, `.env.example`, `src/lib/api.ts`, `Checkout.tsx`, `Cart.tsx`, routing and the Shop page header. `tsc`, `eslint` and tests passed.
- **Not reviewed:** `src/pages/Admin.tsx` (2,300+ lines), `Account.tsx`, `ProductDetail.tsx`, full `products.ts` PATCH/POST logic and `categories.ts`. Audit these next, especially anything that renders user-supplied text with `dangerouslySetInnerHTML` (none found by grep) and any admin form that sends coupon fields (`type`, `maxDiscount`, now also `maxUses`).
- Nothing was run against a live Neon database or a live site. Verify with P0-6.
- Trend and competitor comparison came from Vercel Next.js Commerce, Medusa's Next.js starter and general knowledge of Saleor; the Saleor details were not verified from its page.
