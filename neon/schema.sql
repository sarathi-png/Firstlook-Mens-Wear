-- =============================================================================
-- First Look Menswear — Neon Schema
-- Run this in the Neon SQL Editor (https://console.neon.tech)
-- =============================================================================

-- Enable extensions
create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- Profiles (customer accounts — standalone, no Supabase Auth)
-- ------------------------------------------------------------
create table if not exists public.profiles (
  id uuid default gen_random_uuid() primary key,
  email text unique not null,
  full_name text,
  phone text,
  role text default 'customer' check (role in ('customer','admin')),
  avatar_url text,
  password_hash text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.profiles add column if not exists password_hash text;

-- ------------------------------------------------------------
-- Categories
-- ------------------------------------------------------------
create table if not exists public.categories (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  slug text unique not null,
  description text,
  image_url text,
  is_active boolean default true,
  sort_order int default 0,
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- Products
-- ------------------------------------------------------------
create table if not exists public.products (
  id uuid default gen_random_uuid() primary key,
  sku text unique not null,
  name text not null,
  slug text unique not null,
  description text,
  category_id uuid references public.categories(id),
  color text,
  base_price numeric not null check (base_price >= 0),
  original_price numeric check (original_price >= base_price),
  stock int default 0 check (stock >= 0),
  flags text[] default '{}',
  is_active boolean default true,
  is_featured boolean default false,
  is_new_arrival boolean default false,
  is_trending boolean default false,
  sizes text[] default '{}',
  image_url text,                 -- hero / cover image
  images text[] default '{}',     -- gallery
  -- 3D render (Option B) — rendered by Blender pipeline, uploaded to storage
  model_3d_url text,              -- .glb model URL (optional, for in-browser viewer)
  rendered_at timestamptz,        -- last Blender render timestamp
  sold int default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ------------------------------------------------------------
-- Product variants (size/stock per SKU variant)
-- ------------------------------------------------------------
create table if not exists public.product_variants (
  id uuid default gen_random_uuid() primary key,
  product_id uuid references public.products(id) on delete cascade,
  size text not null,
  stock int default 0 check (stock >= 0),
  unique (product_id, size),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ------------------------------------------------------------
-- Orders
-- ------------------------------------------------------------
create table if not exists public.orders (
  id uuid default gen_random_uuid() primary key,
  order_code text unique not null,
  user_id uuid references public.profiles(id),
  customer_name text not null,
  phone text not null,
  email text,
  address text not null,
  city text not null,
  pin_code text not null,
  payment_method text not null check (payment_method in ('UPI','COD','ONLINE')),
  payment_status text default 'pending' check (payment_status in ('pending','paid','failed','refunded')),
  payment_provider text,          -- razorpay/stripe
  payment_reference text,         -- gateway transaction id
  subtotal numeric not null,
  discount numeric default 0,
  delivery numeric default 0,
  tax numeric default 0,
  total numeric not null,
  coupon_code text,
  status text default 'confirmed' check (status in ('confirmed','processing','packed','shipped','delivered','cancelled','refunded')),
  idempotency_key text,
  packed_at timestamptz,
  shipped_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  tracking_carrier text,
  tracking_number text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.orders add column if not exists idempotency_key text;
alter table public.orders add column if not exists packed_at timestamptz;
alter table public.orders add column if not exists shipped_at timestamptz;
alter table public.orders add column if not exists delivered_at timestamptz;
alter table public.orders add column if not exists cancelled_at timestamptz;
alter table public.orders add column if not exists tracking_carrier text;
alter table public.orders add column if not exists tracking_number text;
create unique index if not exists orders_idempotency_key_uidx
  on public.orders (idempotency_key) where idempotency_key is not null;

-- Upgrade older databases so 'packed' becomes a valid fulfilment status.
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.orders'::regclass
      and conname = 'orders_status_check'
      and pg_get_constraintdef(oid) not like '%packed%'
  ) then
    alter table public.orders drop constraint orders_status_check;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.orders'::regclass
      and conname = 'orders_status_check'
  ) then
    alter table public.orders add constraint orders_status_check
      check (status in ('confirmed','processing','packed','shipped','delivered','cancelled','refunded'));
  end if;
end $$;

-- ------------------------------------------------------------
-- Order items
-- ------------------------------------------------------------
create table if not exists public.order_items (
  id uuid default gen_random_uuid() primary key,
  order_id uuid references public.orders(id) on delete cascade,
  product_id uuid references public.products(id),
  product_name text not null,
  sku text,
  size text,
  qty int not null check (qty > 0),
  unit_price numeric not null,
  total_price numeric not null,
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- Coupons
-- ------------------------------------------------------------
create table if not exists public.coupons (
  id uuid default gen_random_uuid() primary key,
  code text unique not null,
  discount_type text check (discount_type in ('percent','fixed')),
  discount_value numeric not null,
  min_order numeric default 0,
  max_discount numeric,
  max_uses int,
  used_count int default 0,
  expires_at timestamptz,
  is_active boolean default true,
  eligibility text default 'general' check (eligibility in ('general','criteria')),
  min_items int default 0 check (min_items >= 0),
  rule_options text[] default '{}',
  custom_rule text,
  created_at timestamptz default now()
);

-- Upgrade an existing coupons table (safe to run on older databases)
alter table public.coupons add column if not exists max_discount numeric;
alter table public.coupons add column if not exists eligibility text default 'general';
alter table public.coupons add column if not exists min_items int default 0;
alter table public.coupons add column if not exists rule_options text[] default '{}';
alter table public.coupons add column if not exists custom_rule text;

-- ------------------------------------------------------------
-- Inquiries (contact form)
-- ------------------------------------------------------------
create table if not exists public.inquiries (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  phone text not null,
  email text,
  message text not null,
  status text default 'new' check (status in ('new','replied','closed')),
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- Analytics events (self-hosted, no external provider needed)
-- ------------------------------------------------------------
create table if not exists public.analytics_events (
  id uuid default gen_random_uuid() primary key,
  event text not null,
  path text not null,
  referrer text,
  value numeric,
  metadata jsonb default '{}',
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- Site settings (storefront highlight cards, etc.)
-- ------------------------------------------------------------
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '[]'::jsonb,
  updated_at timestamptz default now()
);

-- ------------------------------------------------------------
-- Notifications (queued for admin approval before sending to customers)
-- ------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key,
  type text not null default 'announcement' check (type in ('reward','order_update','offer','announcement')),
  title text not null,
  message text not null,
  recipient_email text,
  recipient_phone text,
  recipient_name text,
  audience text not null default 'customer' check (audience in ('customer','all')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  metadata jsonb not null default '{}'::jsonb,
  order_code text,
  delivery jsonb not null default '{}'::jsonb,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by text
);

-- Upgrade an existing notifications table (safe to re-run).
alter table public.notifications add column if not exists order_code text;
alter table public.notifications add column if not exists delivery jsonb not null default '{}'::jsonb;
alter table public.notifications add column if not exists sent_at timestamptz;

create index if not exists notifications_recipient_email_idx on public.notifications (lower(recipient_email));
create index if not exists notifications_order_code_idx on public.notifications (order_code);

-- ------------------------------------------------------------
-- Admin audit log
-- ------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid default gen_random_uuid() primary key,
  actor_id uuid references public.profiles(id),
  action text not null,
  table_name text,
  record_id text,
  metadata jsonb default '{}',
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- Password reset OTPs (created lazily by the API as well)
-- ------------------------------------------------------------
create table if not exists public.password_reset_otps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  channel text not null check (channel in ('email', 'sms')),
  destination text not null,
  otp_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists password_reset_otps_user_idx
  on public.password_reset_otps (user_id, created_at desc);
create index if not exists order_items_order_id_idx on public.order_items (order_id);
create index if not exists orders_email_lower_idx on public.orders (lower(email));

-- =============================================================================
-- HELPER: update updated_at via trigger
-- =============================================================================
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

do $$
declare tbl text;
begin
  for tbl in (
    select tablename from pg_tables where schemaname='public'
      and tablename in ('profiles','categories','products','product_variants','orders','order_items','coupons','inquiries','audit_logs')
  ) loop
    execute format('drop trigger if exists set_updated_at_%I on public.%I', tbl, tbl);
    if exists (
      select 1 from information_schema.columns
      where table_schema='public' and table_name=tbl and column_name='updated_at'
    ) then
      execute format('create trigger set_updated_at_%I before update on public.%I for each row execute function public.set_updated_at()', tbl, tbl);
    end if;
  end loop;
end $$;

-- =============================================================================
-- SEED: default categories
-- =============================================================================
insert into public.categories (name, slug, description, sort_order) values
  ('Casual Wear', 'casual-wear', 'Textured overshirts, relaxed layers, effortless silhouettes.', 1),
  ('Shirts', 'shirts', 'Crisp poplin, breathable linen, mandarin-collar tailored shirts.', 2),
  ('T-Shirts', 'tshirts', 'Heavyweight 280 GSM combed cotton crewnecks and boxy streetwear drops.', 3),
  ('Jeans & Trousers', 'jeans-trousers', 'Tailored pleated trousers, straight-fit denim, structured chinos.', 4)
on conflict (slug) do nothing;
