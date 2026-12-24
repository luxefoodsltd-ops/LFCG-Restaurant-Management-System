-- Luxe Foods Limited RMS — demo reference data (idempotent)

do $$
declare
  rid uuid := '11111111-1111-1111-1111-111111111111';
  cat_food uuid;
  cat_drinks uuid;
begin
  insert into public.restaurants (id, name, slug, currency, phone, email, address, city)
  values (
    rid, 'Luxe Foods Limited', 'luxefoodsltd', 'SLE', '+232 76 000 000',
    'alphonso@luxefoodsltd.com', '10 Sir Samuel Lewis Road, Aberdeen Road', 'Freetown'
  )
  on conflict (slug) do nothing;

  if not exists (select 1 from public.categories where restaurant_id = rid) then
    insert into public.categories (restaurant_id, name, sort_order) values
      (rid, 'Main Dishes', 1),
      (rid, 'Grills', 2),
      (rid, 'Soups', 3),
      (rid, 'Sides', 4),
      (rid, 'Drinks', 5);
  end if;

  select id into cat_food from public.categories where restaurant_id = rid and name = 'Main Dishes';
  select id into cat_drinks from public.categories where restaurant_id = rid and name = 'Drinks';

  if not exists (select 1 from public.menu_items where restaurant_id = rid) then
    insert into public.menu_items (restaurant_id, category_id, name, description, price) values
      (rid, cat_food, 'Jollof Rice & Chicken', 'Smoky jollof rice served with grilled chicken', 125),
      (rid, cat_food, 'Fried Rice & Turkey', 'Fried rice with seasoned turkey', 150),
      (rid, cat_food, 'Cassava Leaves with Beef', 'Slow-cooked cassava leaves and beef', 125),
      (rid, cat_food, 'Grilled Barracuda', 'Fresh barracuda grilled with peppers', 250),
      (rid, cat_food, 'Pepper Soup (Fish)', 'Spicy fish pepper soup', 140),
      (rid, cat_drinks, 'Bissap Juice', 'Chilled hibiscus drink', 25),
      (rid, cat_drinks, 'Ginger Beer', 'House-made ginger beer', 30),
      (rid, cat_drinks, 'Bottled Water', '500ml', 10);
  end if;

  if not exists (select 1 from public.suppliers where restaurant_id = rid) then
    insert into public.suppliers (restaurant_id, name, contact_name, phone) values
      (rid, 'Freetown Fresh Produce', 'Aminata Kamara', '+232 76 111 111'),
      (rid, 'Atlantic Seafood', 'Mohamed Sesay', '+232 77 222 222'),
      (rid, 'Bo Wholesale Foods', 'Fatmata Koroma', '+232 88 333 333');
  end if;

  if not exists (select 1 from public.ingredients where restaurant_id = rid) then
    insert into public.ingredients (restaurant_id, name, unit, quantity, reorder_level, cost_per_unit) values
      (rid, 'Rice', 'kg', 120, 40, 12),
      (rid, 'Chicken', 'kg', 35, 20, 45),
      (rid, 'Cassava Leaves', 'kg', 18, 15, 20),
      (rid, 'Palm Oil', 'litre', 22, 10, 25),
      (rid, 'Pepper', 'kg', 6, 8, 30),
      (rid, 'Onions', 'kg', 14, 10, 18),
      (rid, 'Barracuda', 'kg', 9, 12, 90);
  end if;

  if not exists (select 1 from public.charges where restaurant_id = rid) then
    insert into public.charges (restaurant_id, type, label, is_enabled, value, is_percentage) values
      (rid, 'service', 'Service Charge', true, 10, true),
      (rid, 'delivery', 'Delivery Charge', true, 25, false),
      (rid, 'cod', 'Cash on Delivery Fee', false, 0, false),
      (rid, 'gst', 'GST', true, 15, true),
      (rid, 'tourism', 'Tourism Levy', false, 5, true);
  end if;

  if not exists (select 1 from public.rooms where restaurant_id = rid) then
    insert into public.rooms (restaurant_id, number, type, floor, rate, status) values
      (rid, '101', 'Standard', 1, 650, 'available'),
      (rid, '102', 'Standard', 1, 650, 'occupied'),
      (rid, '201', 'Deluxe', 2, 950, 'available'),
      (rid, '202', 'Deluxe', 2, 950, 'cleaning'),
      (rid, '301', 'Executive Suite', 3, 1500, 'available');
  end if;

  if not exists (select 1 from public.signage_content where restaurant_id = rid) then
    insert into public.signage_content (restaurant_id, name, media_type, duration_seconds) values
      (rid, 'Jollof Promo', 'image', 10),
      (rid, 'Happy Hour', 'image', 8),
      (rid, 'Sunday Special', 'image', 12);
  end if;
end $$;
