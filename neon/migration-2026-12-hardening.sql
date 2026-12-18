-- =============================================================================
-- Hardening migration (Dec 2026). Run ONCE in the Neon SQL Editor BEFORE deploying
-- the matching API changes. Safe to re-run.
-- =============================================================================

-- Persistent customer accounts (bcrypt hash)
alter table public.profiles add column if not exists password_hash text;

-- Coupons: proper max-discount cap (max_uses is now the usage limit only)
alter table public.coupons add column if not exists max_discount numeric;

-- Orders: DB-backed idempotency (in-memory store does not work on serverless)
alter table public.orders add column if not exists idempotency_key text;
create unique index if not exists orders_idempotency_key_uidx
  on public.orders (idempotency_key) where idempotency_key is not null;

-- Seed the coupon the storefront currently applies to every checkout.
-- (No usage limit, to match current behaviour. Set max_uses / is_active to change it.)
insert into public.coupons (code, discount_type, discount_value, min_order)
values ('FIRST10', 'percent', 10, 0)
on conflict (code) do nothing;

-- Helpful indexes
create index if not exists order_items_order_id_idx on public.order_items (order_id);
create index if not exists orders_email_lower_idx on public.orders (lower(email));
