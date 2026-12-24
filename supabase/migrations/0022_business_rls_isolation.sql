-- 0022_business_rls_isolation.sql
-- Enforce per-business isolation at the database layer.
--
-- Until now every tenant table was guarded only by `is_restaurant_member`, so a
-- member scoped to one business could still read every other unit's rows through
-- the API. The panel already filters by `business_id`, but that is only a UI
-- guard. This migration makes the row policies business-aware:
--   * Owner / Admin roles (and the restaurant owner) keep full cross-business
--     access.
--   * Every other member may only read/write rows belonging to the single
--     business assigned to their membership (`restaurant_members.business_id`).
-- A member with no assigned business therefore sees nothing (no access).

-- ---------------------------------------------------------------------------
-- 1) Helpers
-- ---------------------------------------------------------------------------

-- True when the caller may see across every business in the account.
create or replace function public.is_cross_business_member(p_restaurant_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select
    exists (
      select 1 from public.restaurants r
      where r.id = p_restaurant_id and r.owner_id = auth.uid()
    )
    or exists (
      select 1 from public.restaurant_members m
      where m.restaurant_id = p_restaurant_id
        and m.user_id = auth.uid()
        and lower(coalesce(m.role, '')) in ('owner', 'admin')
    );
$$;

-- The single business assigned to the caller's membership (null = none).
create or replace function public.member_business_id(p_restaurant_id uuid)
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select m.business_id
  from public.restaurant_members m
  where m.restaurant_id = p_restaurant_id
    and m.user_id = auth.uid()
  limit 1;
$$;

grant execute on function public.is_cross_business_member(uuid) to anon, authenticated, service_role;
grant execute on function public.member_business_id(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) Business-aware `members_all` on every table carrying a business_id.
--    `roles` is intentionally excluded: role/permission definitions are shared
--    across a restaurant's businesses and drive permission resolution.
--    `restaurant_members` is excluded too: it is the membership table itself.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  for t in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables tb
      on tb.table_schema = c.table_schema
     and tb.table_name = c.table_name
    where c.table_schema = 'public'
      and c.column_name = 'business_id'
      and tb.table_type = 'BASE TABLE'
      and c.table_name not in ('roles', 'restaurant_members')
  loop
    execute format('alter table public.%I enable row level security;', t);
    execute format('drop policy if exists members_all on public.%I;', t);
    execute format(
      'create policy members_all on public.%I for all to authenticated '
      || 'using ('
      ||   'public.is_restaurant_member(restaurant_id) and ('
      ||     'public.is_cross_business_member(restaurant_id) '
      ||     'or business_id = public.member_business_id(restaurant_id)'
      ||   ')'
      || ') '
      || 'with check ('
      ||   'public.is_restaurant_member(restaurant_id) and ('
      ||     'public.is_cross_business_member(restaurant_id) '
      ||     'or business_id = public.member_business_id(restaurant_id)'
      ||   ')'
      || ')',
      t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 3) `businesses` is scoped on its own id, not a business_id column.
--    Scoped members may only see the business assigned to them; only
--    cross-business roles may create, change or delete units.
-- ---------------------------------------------------------------------------
drop policy if exists members_all on public.businesses;
create policy members_all on public.businesses
  for all to authenticated
  using (
    public.is_restaurant_member(restaurant_id)
    and (
      public.is_cross_business_member(restaurant_id)
      or id = public.member_business_id(restaurant_id)
    )
  )
  with check (
    public.is_restaurant_member(restaurant_id)
    and public.is_cross_business_member(restaurant_id)
  );
