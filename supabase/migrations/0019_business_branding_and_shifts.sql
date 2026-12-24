-- Luxe Foods Limited — per-business branding, ordering slug and staff shifts.
--
--  * businesses.logo_url       the unit's own logo (header + printed receipts).
--  * businesses.opening_hours  a short human-readable hours line for the unit.
--  * businesses.slug           a unit-specific guest ordering link (/order/<slug>).
--  * public.staff_shifts       per-business staff scheduling / attendance.

-- ---------------------------------------------------------------------------
-- 1) Branding + slug columns on businesses
-- ---------------------------------------------------------------------------
alter table public.businesses
  add column if not exists logo_url text,
  add column if not exists opening_hours text,
  add column if not exists slug text;

-- Backfill a unique, URL-safe slug for every existing business.
with candidates as (
  select
    id,
    coalesce(
      nullif(trim(both '-' from lower(regexp_replace(name, '[^a-zA-Z0-9]+', '-', 'g'))), ''),
      'business'
    ) as base_slug,
    created_at
  from public.businesses
),
numbered as (
  select
    id,
    base_slug,
    row_number() over (partition by base_slug order by created_at, id) as rn
  from candidates
)
update public.businesses b
set slug = case when n.rn = 1 then n.base_slug else n.base_slug || '-' || n.rn end
from numbered n
where b.id = n.id
  and b.slug is null;

create unique index if not exists businesses_slug_key
  on public.businesses (slug)
  where slug is not null;

-- ---------------------------------------------------------------------------
-- 2) Staff shifts (per-business scheduling / attendance)
-- ---------------------------------------------------------------------------
create table if not exists public.staff_shifts (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  business_id uuid references public.businesses(id) on delete set null,
  staff_name text not null,
  role text,
  shift_date date not null default current_date,
  start_time time,
  end_time time,
  status text not null default 'scheduled',
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists staff_shifts_business_id_idx on public.staff_shifts (business_id);
create index if not exists staff_shifts_date_idx on public.staff_shifts (shift_date);

alter table public.staff_shifts enable row level security;

drop policy if exists members_all on public.staff_shifts;
create policy members_all on public.staff_shifts
  for all to authenticated
  using (public.is_restaurant_member(restaurant_id))
  with check (public.is_restaurant_member(restaurant_id));

-- ---------------------------------------------------------------------------
-- 3) Realtime + privileges
-- ---------------------------------------------------------------------------
alter table public.staff_shifts replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'staff_shifts'
  ) then
    execute 'alter publication supabase_realtime add table public.staff_shifts;';
  end if;
end $$;

grant select, insert, update, delete on public.staff_shifts to anon, authenticated, service_role;
