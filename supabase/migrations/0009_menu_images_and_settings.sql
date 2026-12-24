-- Luxe Foods Limited — customer menu sheets, settings persistence, inventory
-- support tables, and the removal of the Mini PMS module.
--
-- Adds:
--   * menu_images      -> downloadable menu sheets shown to guests
--   * app_settings     -> generic key/value store backing the Settings module
--   * outlets, kitchens, units, payment_methods, roles, staff_directory
-- Removes:
--   * rooms, guests, bookings (Mini PMS)

-- ---------------------------------------------------------------------------
-- 1) Customer menu sheets (uploaded by staff, downloadable by guests)
-- ---------------------------------------------------------------------------
create table if not exists public.menu_images (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  title text not null,
  image_url text not null,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2) Generic settings key/value store (one row per restaurant + key)
-- ---------------------------------------------------------------------------
create table if not exists public.app_settings (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  key text not null,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (restaurant_id, key)
);

-- ---------------------------------------------------------------------------
-- 3) Operational settings tables
-- ---------------------------------------------------------------------------
create table if not exists public.outlets (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  address text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.kitchens (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  location text,
  printers int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  abbreviation text,
  created_at timestamptz not null default now()
);

create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  kind text not null default 'cash',
  is_enabled boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  permissions jsonb not null default '[]'::jsonb,
  is_system boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.staff_directory (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  full_name text not null,
  email text,
  role text not null default 'staff',
  status text not null default 'active',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4) Row Level Security — tenant tables are member-scoped
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  tenant_tables text[] := array[
    'menu_images', 'app_settings', 'outlets', 'kitchens', 'units',
    'payment_methods', 'roles', 'staff_directory'
  ];
begin
  foreach t in array tenant_tables loop
    execute format('alter table public.%I enable row level security;', t);
    execute format('drop policy if exists members_all on public.%I;', t);
    execute format(
      'create policy members_all on public.%I for all to authenticated '
      || 'using (public.is_restaurant_member(restaurant_id)) '
      || 'with check (public.is_restaurant_member(restaurant_id));', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 5) Public (anonymous) read access so guests can download the menu sheets
-- ---------------------------------------------------------------------------
drop policy if exists menu_images_public on public.menu_images;
create policy menu_images_public on public.menu_images
  for select to anon
  using (
    is_active
    and exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.is_active
    )
  );

-- ---------------------------------------------------------------------------
-- 6) Privileges
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all functions in schema public to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7) Realtime for the new tables
-- ---------------------------------------------------------------------------
alter table public.menu_images replica identity full;

do $$
declare
  t text;
  target_tables text[] := array[
    'menu_images', 'app_settings', 'outlets', 'kitchens', 'units',
    'payment_methods', 'roles', 'staff_directory'
  ];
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
-- 8) Storage bucket for uploaded menu sheets (public read)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('menu-images', 'menu-images', true)
on conflict (id) do nothing;

drop policy if exists "menu_images_storage_read" on storage.objects;
create policy "menu_images_storage_read" on storage.objects
  for select using (bucket_id = 'menu-images');

drop policy if exists "menu_images_storage_insert" on storage.objects;
create policy "menu_images_storage_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'menu-images');

drop policy if exists "menu_images_storage_update" on storage.objects;
create policy "menu_images_storage_update" on storage.objects
  for update to authenticated using (bucket_id = 'menu-images');

drop policy if exists "menu_images_storage_delete" on storage.objects;
create policy "menu_images_storage_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'menu-images');

-- ---------------------------------------------------------------------------
-- 9) Remove the Mini PMS module (rooms, guests, bookings)
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  pms_tables text[] := array['bookings', 'guests', 'rooms'];
begin
  foreach t in array pms_tables loop
    if exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime drop table public.%I;', t);
    end if;
  end loop;
end $$;

drop table if exists public.bookings cascade;
drop table if exists public.guests cascade;
drop table if exists public.rooms cascade;
