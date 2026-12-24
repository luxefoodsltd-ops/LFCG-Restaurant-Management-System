-- 0027_bill_splits_business.sql
-- Close the last per-business isolation gap.
--
-- `bill_splits` and `bill_split_shares` (migration 0008) were the only tenant
-- tables that never received a `business_id` column, so their `members_all`
-- policy stayed restaurant-wide and a member scoped to one business could see
-- another unit's split bills through the API. This migration makes them
-- business-aware like every other operational table (migration 0022), so the
-- panel guard and the database guard now agree.

-- ---------------------------------------------------------------------------
-- 1) Add + backfill business_id
-- ---------------------------------------------------------------------------
alter table public.bill_splits
  add column if not exists business_id uuid references public.businesses(id) on delete set null;

alter table public.bill_split_shares
  add column if not exists business_id uuid references public.businesses(id) on delete set null;

-- Backfill each split from the order it belongs to.
update public.bill_splits bs
set business_id = o.business_id
from public.orders o
where bs.order_id = o.id
  and bs.business_id is distinct from o.business_id;

-- Backfill each share from its parent split.
update public.bill_split_shares sh
set business_id = bs.business_id
from public.bill_splits bs
where sh.split_id = bs.id
  and sh.business_id is distinct from bs.business_id;

create index if not exists bill_splits_business_id_idx
  on public.bill_splits (business_id);
create index if not exists bill_splits_order_id_idx
  on public.bill_splits (order_id);
create index if not exists bill_split_shares_business_id_idx
  on public.bill_split_shares (business_id);
create index if not exists bill_split_shares_split_id_idx
  on public.bill_split_shares (split_id);

-- ---------------------------------------------------------------------------
-- 2) Business-aware RLS (same rules as migration 0022)
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['bill_splits', 'bill_split_shares'] loop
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
-- 3) Realtime + privileges
-- ---------------------------------------------------------------------------
alter table public.bill_splits replica identity full;
alter table public.bill_split_shares replica identity full;

do $$
declare
  t text;
begin
  foreach t in array array['bill_splits', 'bill_split_shares'] loop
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

grant select, insert, update, delete on public.bill_splits to anon, authenticated, service_role;
grant select, insert, update, delete on public.bill_split_shares to anon, authenticated, service_role;
