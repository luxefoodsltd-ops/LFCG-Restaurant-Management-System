-- 0023_branding_storage_and_indexes.sql
-- Adds per-business cover branding, a public storage bucket for uploaded
-- brand assets (logos + cover images), and a few indexes that keep the
-- business-scoped queries fast as data grows.

-- ---------------------------------------------------------------------------
-- 1) Per-business cover image
-- ---------------------------------------------------------------------------
alter table public.businesses
  add column if not exists cover_url text;

-- ---------------------------------------------------------------------------
-- 2) Storage bucket for brand assets (public read, authenticated write).
--    Logo/cover uploads are stored under <restaurant_id>/<file>.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('branding', 'branding', true)
on conflict (id) do nothing;

drop policy if exists "branding_storage_read" on storage.objects;
create policy "branding_storage_read" on storage.objects
  for select using (bucket_id = 'branding');

drop policy if exists "branding_storage_insert" on storage.objects;
create policy "branding_storage_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'branding');

drop policy if exists "branding_storage_update" on storage.objects;
create policy "branding_storage_update" on storage.objects
  for update to authenticated using (bucket_id = 'branding');

drop policy if exists "branding_storage_delete" on storage.objects;
create policy "branding_storage_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'branding');

-- ---------------------------------------------------------------------------
-- 3) Read performance indexes for hot, business-scoped queries.
-- ---------------------------------------------------------------------------
create index if not exists orders_business_created_idx
  on public.orders (business_id, created_at desc);
create index if not exists ingredients_business_id_idx
  on public.ingredients (business_id);
create index if not exists inventory_transactions_business_created_idx
  on public.inventory_transactions (business_id, created_at desc);
create index if not exists app_settings_business_key_idx
  on public.app_settings (business_id, key);
create index if not exists recipes_business_id_idx
  on public.recipes (business_id);
create index if not exists recipe_items_business_id_idx
  on public.recipe_items (business_id);
create index if not exists recipe_items_recipe_id_idx
  on public.recipe_items (recipe_id);
create index if not exists staff_directory_business_id_idx
  on public.staff_directory (business_id);
