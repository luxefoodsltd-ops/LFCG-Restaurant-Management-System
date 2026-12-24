-- 0018_business_scoping.sql
-- Full per-business data isolation.
--
-- The tenant hierarchy is: restaurants (account) -> businesses (units). Operational
-- and configuration tables are scoped by business_id so switching the active
-- business in the panel swaps the entire system (menu, inventory, staff,
-- settings, signage, ...). Existing rows are backfilled to the restaurant's
-- first business so nothing disappears after the switch.

-- 1. Add business_id to every operational/config table that is still
--    restaurant-scoped only, backfill it, and index it.
do $$
declare
  t text;
  tables text[] := array[
    'modifier_groups',
    'modifiers',
    'customers',
    'loyalty_tiers',
    'coupons',
    'suppliers',
    'ingredients',
    'inventory_transactions',
    'purchases',
    'purchase_items',
    'recipes',
    'recipe_items',
    'charges',
    'staff_meals',
    'signage_content',
    'signage_playlists',
    'signage_playlist_items',
    'signage_devices',
    'signage_schedules',
    'outlets',
    'kitchens',
    'units',
    'payment_methods',
    'roles',
    'staff_directory'
  ];
begin
  foreach t in array tables loop
    if not exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = t
        and column_name = 'business_id'
    ) then
      execute format(
        'alter table public.%I add column business_id uuid references public.businesses(id) on delete set null',
        t
      );
    end if;

    -- Backfill legacy rows to the restaurant's first business unit.
    execute format(
      'update public.%I x
       set business_id = (
         select b.id from public.businesses b
         where b.restaurant_id = x.restaurant_id
         order by b.sort_order asc, b.created_at asc
         limit 1
       )
       where x.business_id is null',
      t
    );

    execute format(
      'create index if not exists %I on public.%I (business_id)',
      t || '_business_id_idx',
      t
    );
  end loop;
end $$;

-- 2. Make app_settings per-business. The unique key becomes
--    (restaurant_id, business_id, key) so each business keeps its own
--    configuration, branding, charges, loyalty, serving and signage settings.
alter table public.app_settings
  add column if not exists business_id uuid references public.businesses(id) on delete set null;

update public.app_settings s
set business_id = (
  select b.id from public.businesses b
  where b.restaurant_id = s.restaurant_id
  order by b.sort_order asc, b.created_at asc
  limit 1
)
where s.business_id is null;

create index if not exists app_settings_business_id_idx
  on public.app_settings (business_id);

-- Drop the old restaurant-level unique constraint (whatever it is named) and
-- replace it with the business-scoped one.
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace n on n.oid = rel.relnamespace
    where n.nspname = 'public'
      and rel.relname = 'app_settings'
      and con.contype = 'u'
  loop
    execute format('alter table public.app_settings drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.app_settings
  add constraint app_settings_restaurant_business_key_key
  unique (restaurant_id, business_id, key);

-- 3. Grant permissions for the new columns / constraint surface.
grant select, insert, update, delete on public.app_settings to anon, authenticated, service_role;
