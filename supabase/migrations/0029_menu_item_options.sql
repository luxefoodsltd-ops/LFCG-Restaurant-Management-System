-- Luxe Foods Limited — per-item options (variants) with their own price.
--
-- A dish like "Fried Rice" can be sold in several options (Fish / Chicken),
-- each at a different price. When a dish has no options it is sold at its
-- baseline menu_items.price. Options are scoped exactly like menu_items
-- (restaurant_id + business_id) and cascade away with their parent dish.

create table if not exists public.menu_item_options (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  business_id uuid references public.businesses(id) on delete set null,
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  name text not null,
  price numeric(12,2) not null default 0,
  sort_order int not null default 0,
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists menu_item_options_item_idx
  on public.menu_item_options (menu_item_id);
create index if not exists menu_item_options_business_id_idx
  on public.menu_item_options (business_id);

-- ---------------------------------------------------------------------------
-- Row level security (mirrors menu_items: members full access, guests read)
-- ---------------------------------------------------------------------------
alter table public.menu_item_options enable row level security;

drop policy if exists members_all on public.menu_item_options;
create policy members_all on public.menu_item_options
  for all to authenticated
  using (public.is_restaurant_member(restaurant_id))
  with check (public.is_restaurant_member(restaurant_id));

drop policy if exists menu_item_options_public on public.menu_item_options;
create policy menu_item_options_public on public.menu_item_options
  for select to anon
  using (exists (
    select 1 from public.restaurants r
    where r.id = restaurant_id and r.is_active
  ));

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------
alter table public.menu_item_options replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'menu_item_options'
  ) then
    alter publication supabase_realtime add table public.menu_item_options;
  end if;
end $$;

grant select, insert, update, delete on public.menu_item_options
  to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Guest ordering now prices the chosen option server-side (the client price is
-- never trusted). An item may carry an optional `option_id`; when present the
-- option's own price replaces the baseline price and the option name is folded
-- into the line name so the kitchen ticket and receipt show the choice.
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
  v_resolved jsonb := '[]'::jsonb;
  v_name text;
  v_price numeric(12,2);
  v_option_id uuid;
  v_option_name text;
  v_option_price numeric(12,2);
  v_qty int;
begin
  -- Resolve the account either directly (restaurant slug) or through a
  -- business-specific slug.
  select * into v_restaurant
  from public.restaurants
  where slug = p_slug and is_active = true
  limit 1;

  if v_restaurant.id is null then
    select r.* into v_restaurant
    from public.restaurants r
    join public.businesses b on b.restaurant_id = r.id
    where b.slug = p_slug and r.is_active = true
    limit 1;

    if v_restaurant.id is not null then
      select b.id into v_business_id
      from public.businesses b
      where b.slug = p_slug
      limit 1;
    end if;
  end if;

  if v_restaurant.id is null then
    raise exception 'Restaurant not found';
  end if;

  -- A QR code belongs to a single table and therefore a single business.
  if p_table_token is not null and length(p_table_token) > 0 then
    select name, business_id into v_table_name, v_business_id
    from public.restaurant_tables
    where qr_token = p_table_token and restaurant_id = v_restaurant.id
    limit 1;
  end if;

  -- Fall back to the account's first business when the slug was account-level.
  if v_business_id is null then
    select id into v_business_id
    from public.businesses
    where restaurant_id = v_restaurant.id
    order by sort_order, created_at
    limit 1;
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'No items in order';
  end if;

  -- Validate availability + resolve trusted prices (an option price wins).
  for v_item in select * from jsonb_array_elements(p_items) loop
    select name, price into v_name, v_price
    from public.menu_items
    where id = (v_item->>'menu_item_id')::uuid
      and restaurant_id = v_restaurant.id
      and is_available = true
      and (v_business_id is null or business_id = v_business_id);
    if v_price is null then
      raise exception 'Item unavailable';
    end if;

    v_option_id := nullif(v_item->>'option_id', '')::uuid;
    if v_option_id is not null then
      select name, price into v_option_name, v_option_price
      from public.menu_item_options
      where id = v_option_id
        and menu_item_id = (v_item->>'menu_item_id')::uuid
        and restaurant_id = v_restaurant.id
        and is_available = true;
      if v_option_price is null then
        raise exception 'Option unavailable';
      end if;
      v_price := v_option_price;
      v_name := v_name || ' (' || v_option_name || ')';
    end if;

    v_qty := greatest(coalesce((v_item->>'quantity')::int, 1), 1);
    v_subtotal := v_subtotal + (v_price * v_qty);

    v_resolved := v_resolved || jsonb_build_object(
      'menu_item_id', v_item->>'menu_item_id',
      'name', v_name,
      'quantity', v_qty,
      'price', v_price,
      'note', v_item->>'note'
    );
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

  for v_item in select * from jsonb_array_elements(v_resolved) loop
    insert into public.order_items (
      restaurant_id, business_id, order_id, menu_item_id, name, quantity,
      unit_price, line_total, note
    )
    values (
      v_restaurant.id, v_business_id, v_order_id,
      (v_item->>'menu_item_id')::uuid, v_item->>'name',
      (v_item->>'quantity')::int, (v_item->>'price')::numeric,
      ((v_item->>'price')::numeric * (v_item->>'quantity')::int),
      nullif(v_item->>'note', '')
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
