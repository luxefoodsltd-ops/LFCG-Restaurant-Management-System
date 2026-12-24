-- Make the admin "Service charge" setting authoritative everywhere.
-- When the charge is disabled (or not applied to a channel) it resolves to
-- zero, so it no longer appears on carts, receipts or split bills.

-- Guests need to read the charge setting to render their cart correctly,
-- otherwise the guest cart would still show a charge the admin turned off.
drop policy if exists app_settings_public_charge on public.app_settings;
create policy app_settings_public_charge on public.app_settings
  for select to anon
  using (key = 'charge-service');

-- Single source of truth for the effective charge on an order.
create or replace function public.resolve_service_charge(
  p_restaurant_id uuid,
  p_business_id uuid,
  p_channel text,
  p_subtotal numeric
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_value jsonb;
  v_key text;
begin
  -- Prefer the business-specific row, falling back to the account-level row.
  select s.value into v_value
  from public.app_settings s
  where s.restaurant_id = p_restaurant_id
    and s.key = 'charge-service'
    and (s.business_id = p_business_id or s.business_id is null)
  order by (s.business_id is not null) desc
  limit 1;

  if v_value is null then
    return 0;
  end if;
  if coalesce(v_value->>'enabled', 'disabled') <> 'enabled' then
    return 0;
  end if;

  v_key := case p_channel
    when 'takeaway' then 'takeaway'
    when 'delivery' then 'delivery'
    else 'dineIn'
  end;

  if not coalesce((v_value->'channels'->>v_key)::boolean, false) then
    return 0;
  end if;

  if coalesce(v_value->>'chargeType', 'percentage') = 'fixed' then
    return round(greatest(coalesce((v_value->>'value')::numeric, 0), 0), 2);
  end if;

  return round(
    greatest(p_subtotal * coalesce((v_value->>'value')::numeric, 0) / 100.0, 0),
    2
  );
end;
$$;

grant execute on function public.resolve_service_charge(uuid, uuid, text, numeric)
  to anon, authenticated;

-- Guest ordering must respect the same setting instead of always adding 10%.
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

  v_service := public.resolve_service_charge(
    v_restaurant.id, v_business_id, 'dine-in', v_subtotal
  );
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
