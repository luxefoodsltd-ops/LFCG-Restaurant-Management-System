-- Luxe Foods Limited — guest QR ordering respects the table's business unit.
--
-- A QR code belongs to a specific table, and each table is scoped to a business
-- unit (restaurant / tricycle food truck / kiosk). A guest scanning that code
-- must order from *that* unit's menu and have the order recorded against it,
-- not the account's default business. We only fall back to the account's first
-- business when the table has no business assigned.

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

  -- Resolve the table (and the business it belongs to) from the QR token.
  if p_table_token is not null and length(p_table_token) > 0 then
    select name, business_id into v_table_name, v_business_id
    from public.restaurant_tables
    where qr_token = p_table_token and restaurant_id = v_restaurant.id
    limit 1;
  end if;

  -- Fall back to the account's first business when the table has none.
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
      unit_price, line_total, note
    )
    values (
      v_restaurant.id, v_business_id, v_order_id,
      (v_item->>'menu_item_id')::uuid, v_item->>'name', v_qty, v_price,
      (v_price * v_qty), nullif(v_item->>'note', '')
    );
  end loop;

  insert into public.receipts (restaurant_id, business_id, order_id, receipt_no)
  values (v_restaurant.id, v_business_id, v_order_id, v_code)
  on conflict (order_id) do nothing;

  return jsonb_build_object(
    'id', v_order_id,
    'code', v_code,
    'total', v_total,
    'table', v_table_name,
    'business_id', v_business_id
  );
end;
$$;

grant execute on function public.place_qr_order(text, text, jsonb)
  to anon, authenticated;

grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
