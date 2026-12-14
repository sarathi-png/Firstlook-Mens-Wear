-- =============================================================================
# First Look Menswear — Supabase Schema
# Run this in Supabase SQL Editor, or via `supabase db reset` locally.
# =============================================================================

-- Enable extensions
create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- Profiles (extends Supabase Auth users)
-- ------------------------------------------------------------
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text unique not null,
  full_name text,
  phone text,
  role text default 'customer' check (role in ('customer','admin')),
  avatar_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.profiles enable row level security;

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

alter table public.categories enable row level security;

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

alter table public.products enable row level security;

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

alter table public.product_variants enable row level security;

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

alter table public.orders enable row level security;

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

alter table public.order_items enable row level security;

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
  created_at timestamptz default now()
);

alter table public.coupons enable row level security;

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

alter table public.inquiries enable row level security;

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

alter table public.audit_logs enable row level security;

-- =============================================================================
-- ROW LEVEL SECURITY POLICIES
-- =============================================================================

-- Profiles: users read own, admins read all
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles_select_admin" on public.profiles
  for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- Categories: public read, admin write
create policy "categories_select_public" on public.categories
  for select using (is_active = true);
create policy "categories_write_admin" on public.categories
  for all using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- Products: public read active, admin write
create policy "products_select_public" on public.products
  for select using (is_active = true);
create policy "products_write_admin" on public.products
  for all using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- Product variants: public read, admin write
create policy "variants_select_public" on public.product_variants for select using (true);
create policy "variants_write_admin" on public.product_variants
  for all using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- Orders: customers read own, admins read all, anyone insert
create policy "orders_insert_public" on public.orders for insert with check (true);
create policy "orders_select_own" on public.orders
  for select using (auth.uid() = user_id);
create policy "orders_select_admin" on public.orders
  for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );
create policy "orders_update_admin" on public.orders
  for update using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- Order items: customers read own via order, admins all
create policy "order_items_select_own" on public.order_items
  for select using (
    exists (
      select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()
    )
  );
create policy "order_items_select_admin" on public.order_items
  for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- Coupons: public read active, admin write
create policy "coupons_select_public" on public.coupons
  for select using (is_active = true);
create policy "coupons_write_admin" on public.coupons
  for all using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- Inquiries: public insert, admin read/write
create policy "inquiries_insert_public" on public.inquiries for insert with check (true);
create policy "inquiries_select_admin" on public.inquiries
  for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- Audit logs: admin read only
create policy "audit_logs_select_admin" on public.audit_logs
  for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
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
