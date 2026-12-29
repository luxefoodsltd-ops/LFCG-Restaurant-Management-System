-- 1. Restaurant contact number: +232 76 000 000 -> +232 76 825 325.
update public.restaurants
  set phone = '+232 76 825 325'
  where phone = '+232 76 000 000';

update public.businesses
  set phone = '+232 76 825 325'
  where phone = '+232 76 000 000';

-- 2. "Method of preparation" chosen when placing an order (comma-separated).
alter table public.orders
  add column if not exists preparation_note text;

comment on column public.orders.preparation_note is
  'Method of preparation chosen when the order was placed, e.g. "No salt, No onions".';

-- 3. Let anonymous guest ordering read the preparation setting.
drop policy if exists app_settings_public_preparation on public.app_settings;
create policy app_settings_public_preparation on public.app_settings
  for select to anon
  using (key = 'preparation');

-- 4. Guest ordering stores the chosen preparation on the order.
drop function if exists public.place_qr_order(text, text, jsonb);

create or replace function public.place_qr_order(
  p_slug text,
  p_table_token text,
  p_items jsonb,
  p_preparation text default null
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
  v_preparation text;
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

  -- Normalise the preparation note: trim and collapse blank entries.
  v_preparation := nullif(btrim(coalesce(p_preparation, '')), '');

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

  v_service := public.resolve_service_charge(
    v_restaurant.id, v_business_id, 'dine-in', v_subtotal
  );
  v_total := v_subtotal + v_service;
  v_code := '#Q' || lpad((floor(random() * 1000000))::int::text, 6, '0');

  insert into public.orders (
    restaurant_id, business_id, code, channel, status, subtotal, service_charge,
    total, table_label, source, payment_status, preparation_note
  )
  values (
    v_restaurant.id, v_business_id, v_code, 'dine-in', 'new', v_subtotal,
    v_service, v_total, v_table_name, 'qr', 'unpaid', v_preparation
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

grant execute on function public.place_qr_order(text, text, jsonb, text)
  to anon, authenticated;
