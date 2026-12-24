-- Luxe Foods Limited — payments, receipts, table QR ordering and split bills.
-- Adds: order payment/source fields, physical tables (with QR tokens), saved
-- receipts, persisted split bills, and a secure RPC so guests can order from a
-- table QR code without an account.

-- ---------------------------------------------------------------------------
-- 1) Order payment + origin fields
-- ---------------------------------------------------------------------------
alter table public.orders
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists payment_type text,
  add column if not exists amount_paid numeric(12,2) not null default 0,
  add column if not exists change_due numeric(12,2) not null default 0,
  add column if not exists source text not null default 'pos',
  add column if not exists is_split boolean not null default false;

-- ---------------------------------------------------------------------------
-- 2) Physical tables (each carries a QR token for guest self-ordering)
-- ---------------------------------------------------------------------------
create table if not exists public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  area text,
  seats int not null default 2,
  status text not null default 'Free',
  qr_token text not null unique default encode(gen_random_bytes(8), 'hex'),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3) Saved receipts (one per order, viewable & printable at any time)
-- ---------------------------------------------------------------------------
create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  order_id uuid not null unique references public.orders(id) on delete cascade,
  receipt_no text not null,
  issued_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4) Split bills (kept against the order record)
-- ---------------------------------------------------------------------------
create table if not exists public.bill_splits (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  guest_count int not null default 2,
  created_at timestamptz not null default now()
);

create table if not exists public.bill_split_shares (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  split_id uuid not null references public.bill_splits(id) on delete cascade,
  guest_label text not null,
  amount numeric(12,2) not null default 0,
  payment_type text,
  is_paid boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 5) Row Level Security for the new tenant tables
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  tenant_tables text[] := array[
    'restaurant_tables', 'receipts', 'bill_splits', 'bill_split_shares'
  ];
begin
  foreach t in array tenant_tables loop
    execute format('alter table public.%I enable row level security;', t);
    execute format('drop policy if exists members_all on public.%I;', t);
    execute format(
      'create policy members_all on public.%I for all to authenticated '
      || 'using (public.is_restaurant_member(restaurant_id)) '
      || 'with check (public.is_restaurant_member(restaurant_id));', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 6) Public (anonymous) read access so guests can browse an active menu
-- ---------------------------------------------------------------------------
drop policy if exists restaurants_public on public.restaurants;
create policy restaurants_public on public.restaurants
  for select to anon using (is_active);

drop policy if exists categories_public on public.categories;
create policy categories_public on public.categories
  for select to anon
  using (exists (
    select 1 from public.restaurants r
    where r.id = restaurant_id and r.is_active
  ));

drop policy if exists menu_items_public on public.menu_items;
create policy menu_items_public on public.menu_items
  for select to anon
  using (exists (
    select 1 from public.restaurants r
    where r.id = restaurant_id and r.is_active
  ));

drop policy if exists tables_public on public.restaurant_tables;
create policy tables_public on public.restaurant_tables
  for select to anon
  using (exists (
    select 1 from public.restaurants r
    where r.id = restaurant_id and r.is_active
  ));

-- ---------------------------------------------------------------------------
-- 7) Secure guest ordering RPC. Prices + availability are validated server
--    side (client amounts are never trusted), the order lands as payment
--    'unpaid' / source 'qr' so staff know the transaction is incomplete.
-- ---------------------------------------------------------------------------
create or replace function public.place_qr_order(
  p_slug text,
  p_table_token text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_restaurant public.restaurants;
  v_table_name text;
  v_order_id uuid;
  v_code text;
  v_subtotal numeric(12,2) := 0;
  v_service numeric(12,2) := 0;
  v_total numeric(12,2) := 0;
  v_item jsonb;
  v_price numeric(12,2);
  v_qty int;
begin
  select * into v_restaurant
  from public.restaurants
  where slug = p_slug and is_active = true
  limit 1;

  if v_restaurant.id is null then
    raise exception 'Restaurant not found';
  end if;

  if p_table_token is not null and length(p_table_token) > 0 then
    select name into v_table_name
    from public.restaurant_tables
    where qr_token = p_table_token and restaurant_id = v_restaurant.id
    limit 1;
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'No items in order';
  end if;

  -- Validate availability + compute the totals from trusted prices.
  for v_item in select * from jsonb_array_elements(p_items) loop
    select price into v_price
    from public.menu_items
    where id = (v_item->>'menu_item_id')::uuid
      and restaurant_id = v_restaurant.id
      and is_available = true;
    if v_price is null then
      raise exception 'Item unavailable';
    end if;
    v_qty := greatest(coalesce((v_item->>'quantity')::int, 1), 1);
    v_subtotal := v_subtotal + (v_price * v_qty);
  end loop;

  v_service := round(v_subtotal * 0.10, 2);
  v_total := v_subtotal + v_service;
  v_code := '#Q' || lpad((floor(random() * 1000000))::int::text, 6, '0');

  insert into public.orders (
    restaurant_id, code, channel, status, subtotal, service_charge, total,
    table_label, source, payment_status
  )
  values (
    v_restaurant.id, v_code, 'dine-in', 'new', v_subtotal, v_service, v_total,
    v_table_name, 'qr', 'unpaid'
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select price into v_price
    from public.menu_items
    where id = (v_item->>'menu_item_id')::uuid
      and restaurant_id = v_restaurant.id;
    v_qty := greatest(coalesce((v_item->>'quantity')::int, 1), 1);
    insert into public.order_items (
      restaurant_id, order_id, menu_item_id, name, quantity, unit_price, line_total
    )
    values (
      v_restaurant.id, v_order_id, (v_item->>'menu_item_id')::uuid,
      v_item->>'name', v_qty, v_price, (v_price * v_qty)
    );
  end loop;

  insert into public.receipts (restaurant_id, order_id, receipt_no)
  values (v_restaurant.id, v_order_id, v_code)
  on conflict (order_id) do nothing;

  return jsonb_build_object(
    'id', v_order_id,
    'code', v_code,
    'total', v_total,
    'table', v_table_name
  );
end;
$$;

grant execute on function public.place_qr_order(text, text, jsonb)
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8) Realtime for the new tables
-- ---------------------------------------------------------------------------
alter table public.restaurant_tables replica identity full;
alter table public.receipts replica identity full;

do $$
declare
  t text;
  target_tables text[] := array[
    'restaurant_tables', 'receipts', 'bill_splits', 'bill_split_shares'
  ];
begin
  foreach t in array target_tables loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I;', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 9) Privileges (mirrors 0007 for the newly created objects)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all functions in schema public to anon, authenticated, service_role;
grant execute on function public.place_qr_order(text, text, jsonb)
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 10) Seed the demo restaurant's tables (once)
-- ---------------------------------------------------------------------------
insert into public.restaurant_tables (restaurant_id, name, area, seats, status)
select r.id, t.name, t.area, t.seats, t.status
from public.restaurants r
cross join (values
  ('Table 1',  'Main hall',    2,  'Free'),
  ('Table 2',  'Main hall',    4,  'Free'),
  ('Table 3',  'Main hall',    4,  'Free'),
  ('Table 4',  'Terrace',      6,  'Free'),
  ('Table 5',  'Terrace',      2,  'Free'),
  ('Table 6',  'Private room', 8,  'Free'),
  ('Table 7',  'Garden',       4,  'Free'),
  ('Table 8',  'Garden',       6,  'Free'),
  ('Table 9',  'Private room', 10, 'Free'),
  ('Table 10', 'Bar',          2,  'Free'),
  ('Table 11', 'Bar',          4,  'Free'),
  ('Table 12', 'Terrace',      6,  'Free')
) as t(name, area, seats, status)
where r.slug = 'luxefoodsltd'
  and not exists (
    select 1 from public.restaurant_tables x where x.restaurant_id = r.id
  );
