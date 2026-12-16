-- =============================================================================
-- First Look Menswear — Category Seed Data
-- Run this in the Neon SQL Editor AFTER neon/schema.sql
-- https://console.neon.tech
-- =============================================================================

insert into public.categories (name, slug, description, sort_order, is_active) values
  ('Casual Wear', 'casual-wear', 'Textured overshirts, relaxed layers, and effortless weekend silhouettes.', 1, true),
  ('Shirts', 'shirts', 'Crisp poplin, breathable linen, and mandarin-collar tailored shirts.', 2, true),
  ('T-Shirts', 't-shirts', 'Everyday essential tees in classic fits and fresh prints.', 3, true),
  ('Jeans & Trousers', 'jeans-trousers', 'Tailored trousers, raw denim, and relaxed joggers for every occasion.', 4, true)
on conflict (slug) do nothing;

-- Verify
select id, name, slug, sort_order, is_active from public.categories order by sort_order;
