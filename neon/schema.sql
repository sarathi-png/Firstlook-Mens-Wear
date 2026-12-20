-- =============================================================================
-- First Look Menswear — Neon Schema
-- Run this in the Neon SQL Editor (https://console.neon.tech)
-- =============================================================================

-- Enable extensions
create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- Profiles (customer accounts — standalone, no Supabase Auth)
-- ------------------------------------------------------------
create table public.profiles (
  id uuid default gen_random_uuid() primary key,
  email text unique not null,
  full_name text,
  phone text,
  role text default 'customer' check (role in ('customer','admin')),
  avatar_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ------------------------------------------------------------
-- Categories
-- ------------------------------------------------------------
create table public.categories (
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
create table public.products (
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
create table public.product_variants (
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
create table public.orders (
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
  status text default 'confirmed' check (status in ('confirmed','processing','shipped','delivered','cancelled','refunded')),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ------------------------------------------------------------
-- Order items
-- ------------------------------------------------------------
create table public.order_items (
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
create table public.coupons (
  id uuid default gen_random_uuid() primary key,
  code text unique not null,
  discount_type text check (discount_type in ('percent','fixed')),
  discount_value numeric not null,
  min_order numeric default 0,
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
alter table public.coupons add column if not exists eligibility text default 'general';
alter table public.coupons add column if not exists min_items int default 0;
alter table public.coupons add column if not exists rule_options text[] default '{}';
alter table public.coupons add column if not exists custom_rule text;

-- ------------------------------------------------------------
-- Inquiries (contact form)
-- ------------------------------------------------------------
create table public.inquiries (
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
create table public.analytics_events (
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
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by text
);

-- ------------------------------------------------------------
-- Admin audit log
-- ------------------------------------------------------------
create table public.audit_logs (
  id uuid default gen_random_uuid() primary key,
  actor_id uuid references public.profiles(id),
  action text not null,
  table_name text,
  record_id text,
  metadata jsonb default '{}',
  created_at timestamptz default now()
);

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
    execute format('create trigger set_updated_at_%I before update on public.%I for each row execute function public.set_updated_at()', tbl, tbl);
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
