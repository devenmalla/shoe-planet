-- ===== Order access token, confirm time, expired status =====
alter table public.orders
  add column access_token text not null unique
    default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  add column confirmed_at timestamptz;

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('new','confirmed','paid','delivered','cancelled','expired'));

-- Admin may change the status column and nothing else
revoke update on public.orders from authenticated;
grant update (status) on public.orders to authenticated;

-- ===== Settings the browser can never read directly =====
create table public.shop_settings (key text primary key, value text not null);
alter table public.shop_settings enable row level security;
revoke all on public.shop_settings from anon, authenticated;
insert into public.shop_settings (key, value) values
  ('upi_id', 'CHANGE-ME@bank'), ('upi_name', 'Shoe Planet');

-- ===== Rate limit bookkeeping =====
create table public.order_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index on public.order_attempts (ip_hash, created_at);
alter table public.order_attempts enable row level security;
revoke all on public.order_attempts from anon, authenticated;

-- ===== Create an order (called only by the Edge Function) =====
create function public.create_order(
  p_name text, p_phone text, p_address text, p_area text, p_payment text,
  p_notes text, p_items jsonb, p_ip_hash text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_fee int; v_subtotal int := 0; v_order_id uuid; v_order_no text; v_token text;
  v_item jsonb; v_pid uuid; v_size int; v_qty int; v_price int; v_pname text;
  v_n int; v_lines jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'invalid_items'; end if;
  if jsonb_array_length(p_items) not between 1 and 10 then raise exception 'invalid_items'; end if;

  delete from public.order_attempts where created_at < now() - interval '1 day';
  select count(*) into v_n from public.order_attempts
    where ip_hash = p_ip_hash and created_at > now() - interval '1 hour';
  if v_n >= 5 then raise exception 'rate_limited'; end if;

  select count(*) into v_n from public.orders where phone = p_phone and status = 'new';
  if v_n >= 2 then raise exception 'too_many_open_orders'; end if;

  select fee_inr into v_fee from public.delivery_areas where area = p_area and active;
  if not found then raise exception 'bad_area'; end if;

  insert into public.orders (customer_name, phone, address, area, payment_method, notes,
                             subtotal_inr, delivery_fee_inr, total_inr)
  values (p_name, p_phone, p_address, p_area, p_payment, p_notes, 0, v_fee, v_fee)
  returning id, order_no, access_token into v_order_id, v_order_no, v_token;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_pid  := (v_item->>'productId')::uuid;
    v_size := (v_item->>'size')::int;
    v_qty  := (v_item->>'qty')::int;
    if v_qty not between 1 and 10 then raise exception 'invalid_items'; end if;

    select price_inr, name into v_price, v_pname
      from public.products where id = v_pid and active;
    if not found then raise exception 'unavailable'; end if;

    update public.product_sizes set stock = stock - v_qty
      where product_id = v_pid and size = v_size and stock >= v_qty;
    if not found then raise exception 'out_of_stock'; end if;

    insert into public.order_items (order_id, product_id, product_name, size, qty, unit_price_inr)
    values (v_order_id, v_pid, v_pname, v_size, v_qty, v_price);

    v_subtotal := v_subtotal + v_price * v_qty;
    v_lines := v_lines || jsonb_build_array(
      jsonb_build_object('name', v_pname, 'size', v_size, 'qty', v_qty));
  end loop;

  update public.orders
    set subtotal_inr = v_subtotal, total_inr = v_subtotal + v_fee where id = v_order_id;
  insert into public.order_attempts (ip_hash) values (p_ip_hash);

  return jsonb_build_object('order_no', v_order_no, 'token', v_token,
                            'total', v_subtotal + v_fee, 'items', v_lines);
end $$;

revoke all on function public.create_order(text,text,text,text,text,text,jsonb,text)
  from public, anon, authenticated;
grant execute on function public.create_order(text,text,text,text,text,text,jsonb,text)
  to service_role;

-- ===== Customer reads their own order =====
create function public.get_order(p_order_no text, p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o public.orders; v_items jsonb; v_upi text; v_payee text;
begin
  select * into o from public.orders
    where order_no = p_order_no and access_token = p_token;
  if not found then return null; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'name', product_name, 'size', size, 'qty', qty, 'unit_price_inr', unit_price_inr)),
         '[]'::jsonb)
    into v_items from public.order_items where order_id = o.id;

  if o.status = 'confirmed' and o.payment_method = 'UPI' then
    select value into v_upi   from public.shop_settings where key = 'upi_id';
    select value into v_payee from public.shop_settings where key = 'upi_name';
  end if;

  return jsonb_build_object(
    'order_no', o.order_no, 'status', o.status, 'payment_method', o.payment_method,
    'customer_name', o.customer_name, 'area', o.area,
    'subtotal_inr', o.subtotal_inr, 'delivery_fee_inr', o.delivery_fee_inr,
    'total_inr', o.total_inr, 'created_at', o.created_at,
    'items', v_items, 'upi_id', v_upi, 'upi_name', v_payee);
end $$;

revoke all on function public.get_order(text, text) from public;
grant execute on function public.get_order(text, text) to anon, authenticated;

-- ===== Status rules and automatic stock return =====
create function public.orders_status_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = new.status then return new; end if;
  if old.status in ('cancelled', 'expired') then
    raise exception 'order is closed';
  end if;
  if new.status in ('cancelled', 'expired') then
    update public.product_sizes ps set stock = ps.stock + t.q
    from (select product_id, size, sum(qty)::int as q
            from public.order_items
           where order_id = new.id and product_id is not null
           group by product_id, size) t
    where ps.product_id = t.product_id and ps.size = t.size;
  end if;
  if new.status = 'confirmed' and new.confirmed_at is null then
    new.confirmed_at := now();
  end if;
  return new;
end $$;

create trigger orders_status_guard before update on public.orders
  for each row execute function public.orders_status_guard();

-- ===== Release stock held by orders nobody confirmed =====
create function public.expire_stale_orders(p_hours int default 24) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.orders set status = 'expired'
   where status = 'new' and created_at < now() - make_interval(hours => p_hours);
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.expire_stale_orders(int) from public, anon, authenticated;
grant execute on function public.expire_stale_orders(int) to service_role;