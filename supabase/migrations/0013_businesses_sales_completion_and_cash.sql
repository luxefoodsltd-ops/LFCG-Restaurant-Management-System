-- Luxe Foods Limited — multi-business units, sales-on-completion, per-item side
-- selection and cash-drawer handover.
--
--  * orders.completed_at records WHEN a sale actually happens (on completion).
--  * menu_items.requires_side flags dishes that must include a chosen side.
--  * public.businesses holds the account's business units (restaurant / food
--    truck / kiosk). Core operational tables gain a business_id so each unit's
--    menu, tables, orders and receipts are isolated.
--  * public.cash_drawer_entries records the cash + mobile-money float a cashier
--    leaves behind at sign-out, together with their name and email.

-- ---------------------------------------------------------------------------
-- 1) Orders: completion timestamp + business scope
-- ---------------------------------------------------------------------------
alter table public.orders
  add column if not exists completed_at timestamptz,
  add column if not exists business_id uuid;

create or replace function public.set_order_completed_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    new.completed_at := now();
  end if;
  return new;
end;
$$;

grant execute on function public.set_order_completed_at()
  to anon, authenticated, service_role;

drop trigger if exists orders_set_completed_at on public.orders;
create trigger orders_set_completed_at
  before update on public.orders
  for each row execute function public.set_order_completed_at();

-- Existing completed orders are treated as completed when they were created.
update public.orders
set completed_at = created_at
where status = 'completed' and completed_at is null;

-- ---------------------------------------------------------------------------
-- 2) Menu items: requires a side
-- ---------------------------------------------------------------------------
alter table public.menu_items
  add column if not exists requires_side boolean not null default false;

-- ---------------------------------------------------------------------------
-- 3) Businesses (business units of an account)
-- ---------------------------------------------------------------------------
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  type text not null default 'restaurant',
  address text,
  phone text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4) Add business_id to the core operational tables (menu / tables / orders)
-- ---------------------------------------------------------------------------
alter table public.categories
  add column if not exists business_id uuid references public.businesses(id) on delete set null;
alter table public.menu_items
  add column if not exists business_id uuid references public.businesses(id) on delete set null;
alter table public.restaurant_tables
  add column if not exists business_id uuid references public.businesses(id) on delete set null;
alter table public.menu_images
  add column if not exists business_id uuid references public.businesses(id) on delete set null;
alter table public.orders
  add column if not exists business_id uuid references public.businesses(id) on delete set null;
alter table public.order_items
  add column if not exists business_id uuid references public.businesses(id) on delete set null;
alter table public.receipts
  add column if not exists business_id uuid references public.businesses(id) on delete set null;

-- Seed one default "Restaurant" business per account that has none yet.
insert into public.businesses (restaurant_id, name, type, sort_order)
select r.id, r.name, 'restaurant', 0
from public.restaurants r
where not exists (
  select 1 from public.businesses b where b.restaurant_id = r.id
);

-- Backfill existing rows into the account's first business.
update public.categories c
set business_id = (select b.id from public.businesses b where b.restaurant_id = c.restaurant_id order by b.sort_order, b.created_at limit 1)
where c.business_id is null;

update public.menu_items m
set business_id = (select b.id from public.businesses b where b.restaurant_id = m.restaurant_id order by b.sort_order, b.created_at limit 1)
where m.business_id is null;

update public.restaurant_tables t
set business_id = (select b.id from public.businesses b where b.restaurant_id = t.restaurant_id order by b.sort_order, b.created_at limit 1)
where t.business_id is null;

update public.menu_images i
set business_id = (select b.id from public.businesses b where b.restaurant_id = i.restaurant_id order by b.sort_order, b.created_at limit 1)
where i.business_id is null;

update public.orders o
set business_id = (select b.id from public.businesses b where b.restaurant_id = o.restaurant_id order by b.sort_order, b.created_at limit 1)
where o.business_id is null;

update public.order_items oi
set business_id = (select b.id from public.businesses b where b.restaurant_id = oi.restaurant_id order by b.sort_order, b.created_at limit 1)
where oi.business_id is null;

update public.receipts rc
set business_id = (select b.id from public.businesses b where b.restaurant_id = rc.restaurant_id order by b.sort_order, b.created_at limit 1)
where rc.business_id is null;

-- ---------------------------------------------------------------------------
-- 5) Cash-drawer handover entries (cashier sign-out float)
-- ---------------------------------------------------------------------------
create table if not exists public.cash_drawer_entries (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  business_id uuid references public.businesses(id) on delete set null,
  user_id uuid,
  user_name text,
  user_email text,
  cash_amount numeric(12,2) not null default 0,
  mobile_money_amount numeric(12,2) not null default 0,
  note text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 6) Row Level Security
-- ---------------------------------------------------------------------------
alter table public.businesses enable row level security;

drop policy if exists members_all on public.businesses;
create policy members_all on public.businesses
  for all to authenticated
  using (public.is_restaurant_member(restaurant_id))
  with check (public.is_restaurant_member(restaurant_id));

drop policy if exists businesses_public on public.businesses;
create policy businesses_public on public.businesses
  for select to anon
  using (exists (
    select 1 from public.restaurants r
    where r.id = restaurant_id and r.is_active
  ));

alter table public.cash_drawer_entries enable row level security;

drop policy if exists members_all on public.cash_drawer_entries;
create policy members_all on public.cash_drawer_entries
  for all to authenticated
  using (public.is_restaurant_member(restaurant_id))
  with check (public.is_restaurant_member(restaurant_id));

-- ---------------------------------------------------------------------------
-- 7) Guest QR ordering assigns the account's default business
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
  v_business_id uuid;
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

  select id into v_business_id
  from public.businesses
  where restaurant_id = v_restaurant.id
  order by sort_order, created_at
  limit 1;

  if p_table_token is not null and length(p_table_token) > 0 then
    select name into v_table_name
    from public.restaurant_tables
    where qr_token = p_table_token and restaurant_id = v_restaurant.id
    limit 1;
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'No items in order';
  end if;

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
    restaurant_id, business_id, code, channel, status, subtotal, service_charge,
    total, table_label, source, payment_status
  )
  values (
    v_restaurant.id, v_business_id, v_code, 'dine-in', 'new', v_subtotal,
    v_service, v_total, v_table_name, 'qr', 'unpaid'
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select price into v_price
    from public.menu_items
    where id = (v_item->>'menu_item_id')::uuid
      and restaurant_id = v_restaurant.id;
    v_qty := greatest(coalesce((v_item->>'quantity')::int, 1), 1);
    insert into public.order_items (
      restaurant_id, business_id, order_id, menu_item_id, name, quantity,
      unit_price, line_total
    )
    values (
      v_restaurant.id, v_business_id, v_order_id,
      (v_item->>'menu_item_id')::uuid, v_item->>'name', v_qty, v_price,
      (v_price * v_qty)
    );
  end loop;

  insert into public.receipts (restaurant_id, business_id, order_id, receipt_no)
  values (v_restaurant.id, v_business_id, v_order_id, v_code)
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
alter table public.businesses replica identity full;
alter table public.cash_drawer_entries replica identity full;

do $$
declare
  t text;
  target_tables text[] := array['businesses', 'cash_drawer_entries'];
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
-- 9) Privileges
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all functions in schema public to anon, authenticated, service_role;
