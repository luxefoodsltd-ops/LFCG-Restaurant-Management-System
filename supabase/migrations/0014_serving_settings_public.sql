-- Expose only the public "serving" settings (side-selection) to anonymous guest
-- ordering pages, plus helpful indexes for the new business scoping.

-- Guests may read only the public serving settings row.
drop policy if exists app_settings_public_serving on public.app_settings;
create policy app_settings_public_serving on public.app_settings
  for select to anon
  using (key = 'serving');

-- Indexes to keep business-scoped queries fast.
create index if not exists orders_business_id_idx on public.orders (business_id);
create index if not exists menu_items_business_id_idx on public.menu_items (business_id);
create index if not exists categories_business_id_idx on public.categories (business_id);
create index if not exists restaurant_tables_business_id_idx on public.restaurant_tables (business_id);
create index if not exists cash_drawer_entries_restaurant_created_idx
  on public.cash_drawer_entries (restaurant_id, created_at desc);

grant all on all tables in schema public to anon, authenticated, service_role;
