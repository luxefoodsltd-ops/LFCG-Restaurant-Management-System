-- Luxe Foods Limited RMS — enable realtime streaming (idempotent)
-- Adds the tenant tables to the supabase_realtime publication so the panel
-- receives live INSERT/UPDATE/DELETE events (live order alerts, KDS tickets,
-- menu/category/inventory sync) without a page refresh.

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;

do $$
declare
  t text;
  tables text[] := array[
    'orders', 'order_items',
    'categories', 'menu_items', 'modifier_groups', 'modifiers',
    'customers', 'loyalty_tiers', 'coupons',
    'suppliers', 'ingredients', 'inventory_transactions',
    'purchases', 'purchase_items', 'recipes', 'recipe_items',
    'charges', 'staff_meals',
    'rooms', 'guests', 'bookings',
    'signage_content', 'signage_playlists', 'signage_playlist_items',
    'signage_devices', 'signage_schedules'
  ];
begin
  foreach t in array tables loop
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

-- Replica identity FULL so UPDATE/DELETE events carry the complete row
-- (needed for the kitchen board and order list to reconcile in place).
alter table public.orders replica identity full;
alter table public.order_items replica identity full;
