-- Shoe Planet database schema. Run in the Supabase SQL Editor.
-- Project settings assumed: auto-grant to Data API OFF, auto-RLS ON.
-- The admin row (insert into public.admins ...) is NOT in this file: it holds a personal email.

-- ===== Admin check =====
create table public.admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.admins enable row level security;  -- no policies: nobody can read it directly

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
$$;
revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ===== Catalog =====
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  brand text not null check (char_length(brand) between 1 and 60),
  description text check (char_length(description) <= 2000),
  price_inr integer not null check (price_inr >= 0),
  images text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.product_sizes (
  product_id uuid not null references public.products(id) on delete cascade,
  size smallint not null check (size between 1 and 15),   -- UK size
  stock integer not null default 0 check (stock >= 0),
  primary key (product_id, size)
);

create table public.delivery_areas (
  area text primary key,
  fee_inr integer not null default 0 check (fee_inr >= 0),
  active boolean not null default true
);

-- ===== Orders =====
create sequence public.order_seq start 1001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique default ('SP' || nextval('public.order_seq')),
  customer_name text not null check (char_length(customer_name) between 2 and 80),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),   -- 10 digits, +91 stripped by the function
  address text not null check (char_length(address) between 8 and 300),
  area text not null references public.delivery_areas(area),
  payment_method text not null check (payment_method in ('UPI','COD')),
  notes text check (char_length(notes) <= 300),
  subtotal_inr integer not null check (subtotal_inr >= 0),
  delivery_fee_inr integer not null check (delivery_fee_inr >= 0),
  total_inr integer not null check (total_inr >= 0),
  status text not null default 'new'
    check (status in ('new','confirmed','paid','delivered','cancelled')),
  created_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,            -- snapshot, survives product edits
  size smallint not null,
  qty integer not null check (qty between 1 and 10),
  unit_price_inr integer not null check (unit_price_inr >= 0)
);

-- ===== Row-level security =====
alter table public.products       enable row level security;
alter table public.product_sizes  enable row level security;
alter table public.delivery_areas enable row level security;
alter table public.orders         enable row level security;
alter table public.order_items    enable row level security;

create policy "read active products" on public.products
  for select to anon, authenticated using (active or (select public.is_admin()));
create policy "read sizes of visible products" on public.product_sizes
  for select to anon, authenticated using (
    exists (select 1 from public.products p where p.id = product_id and p.active)
    or (select public.is_admin()));
create policy "read active areas" on public.delivery_areas
  for select to anon, authenticated using (active or (select public.is_admin()));

create policy "admin writes products" on public.products
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin writes sizes" on public.product_sizes
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin writes areas" on public.delivery_areas
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Orders: admin can read and update status. Nobody can insert from the browser.
-- The order function uses the service role, which bypasses RLS.
create policy "admin reads orders" on public.orders
  for select to authenticated using ((select public.is_admin()));
create policy "admin updates orders" on public.orders
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin reads order items" on public.order_items
  for select to authenticated using ((select public.is_admin()));

-- Second layer: remove privileges anonymous users should never have
revoke all on public.orders, public.order_items, public.admins from anon;
revoke insert, update, delete, truncate on public.products, public.product_sizes, public.delivery_areas from anon;
revoke all on sequence public.order_seq from anon, authenticated;

-- ===== Image storage =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "admin uploads images" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-images' and (select public.is_admin()));
create policy "admin updates images" on storage.objects
  for update to authenticated using (bucket_id = 'product-images' and (select public.is_admin()));
create policy "admin deletes images" on storage.objects
  for delete to authenticated using (bucket_id = 'product-images' and (select public.is_admin()));

-- ===== Starter data (fees are placeholders, confirm with the client) =====
insert into public.delivery_areas (area, fee_inr) values
  ('Dimapur', 0), ('Chumoukedima', 0), ('Kohima', 0);

with p as (
  insert into public.products (name, brand, price_inr)
  values ('TEST PAIR (delete me)', 'Test', 1999) returning id)
insert into public.product_sizes (product_id, size, stock)
select id, s, 3 from p, generate_series(7, 9) s;

-- ===== Explicit grants (auto-grant is off) =====
grant usage on schema public to anon, authenticated, service_role;

-- Public catalog: read only
grant select on public.products, public.product_sizes, public.delivery_areas to anon, authenticated;

-- Admin (a signed-in user who also passes is_admin() under RLS)
grant insert, update, delete on public.products, public.product_sizes, public.delivery_areas to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;

-- Order function runs with the service role
grant select, insert, update, delete on public.products, public.product_sizes,
  public.delivery_areas, public.orders, public.order_items to service_role;
grant usage, select on sequence public.order_seq to service_role;