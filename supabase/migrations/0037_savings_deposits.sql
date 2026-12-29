-- 0037_savings_deposits.sql
-- Money paid INTO a savings account — the mirror of savings_withdrawals.
--
-- A deposit is a manual top-up (cash banked, an owner injection, a transfer in,
-- refunds, etc.) that increases the account balance. With this ledger in place
-- a savings account balance becomes:
--   opening_balance
--   + every recorded deduction (savings_entries.amount)
--   + every deposit (savings_deposits.amount)
--   - every withdrawal / payroll payment (savings_withdrawals.amount)

-- ---------------------------------------------------------------------------
-- 1) The deposits ledger
-- ---------------------------------------------------------------------------
create table if not exists public.savings_deposits (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  business_id uuid references public.businesses(id) on delete set null,
  account_id uuid not null references public.savings_accounts(id) on delete cascade,
  amount numeric(12, 2) not null default 0,
  -- Why the money is being deposited (required), e.g. "Daily cash banking".
  reason text not null default '',
  -- Where the money came from (free text), e.g. "Daily takings", "Owner".
  source_name text,
  entry_date date not null default current_date,
  notes text,
  created_by_name text,
  created_at timestamptz not null default now()
);

create index if not exists savings_deposits_business_date_idx
  on public.savings_deposits (business_id, entry_date desc);
create index if not exists savings_deposits_account_id_idx
  on public.savings_deposits (account_id);

-- ---------------------------------------------------------------------------
-- 2) Row level security — business-aware (same rules as migration 0026)
-- ---------------------------------------------------------------------------
alter table public.savings_deposits enable row level security;
drop policy if exists members_all on public.savings_deposits;
create policy members_all on public.savings_deposits for all to authenticated
  using (
    public.is_restaurant_member(restaurant_id) and (
      public.is_cross_business_member(restaurant_id)
      or business_id = public.member_business_id(restaurant_id)
    )
  )
  with check (
    public.is_restaurant_member(restaurant_id) and (
      public.is_cross_business_member(restaurant_id)
      or business_id = public.member_business_id(restaurant_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 3) Realtime + privileges
-- ---------------------------------------------------------------------------
alter table public.savings_deposits replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'savings_deposits'
  ) then
    alter publication supabase_realtime add table public.savings_deposits;
  end if;
end $$;

grant select, insert, update, delete on public.savings_deposits to anon, authenticated, service_role;
