-- 0032_savings_withdrawals_payroll.sql
-- Money out of the savings accounts: manual withdrawals (with a stated reason)
-- and staff payroll payments.
--
-- A savings account balance becomes:
--   opening_balance
--   + every recorded deduction (savings_entries.amount)
--   - every withdrawal / payroll payment (savings_withdrawals.amount)
--
-- Both withdrawals and payroll share this single table, distinguished by
-- withdraw_type ('withdrawal' | 'payroll'), so a single ledger keeps every
-- account balance accurate and reports stay consistent.

-- ---------------------------------------------------------------------------
-- 1) The withdrawals / payroll ledger
-- ---------------------------------------------------------------------------
create table if not exists public.savings_withdrawals (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  business_id uuid references public.businesses(id) on delete set null,
  account_id uuid not null references public.savings_accounts(id) on delete cascade,
  amount numeric(12, 2) not null default 0,
  -- 'withdrawal' = cash taken out; 'payroll' = wages paid to an employee.
  withdraw_type text not null default 'withdrawal',
  -- Why the money left the account (required for withdrawals, the pay period for payroll).
  reason text not null default '',
  -- Who the money was paid to (free text for withdrawals, the employee for payroll).
  payee_name text,
  -- The employee paid, when this is a payroll entry.
  staff_id uuid references public.staff_directory(id) on delete set null,
  entry_date date not null default current_date,
  notes text,
  created_by_name text,
  created_at timestamptz not null default now()
);

create index if not exists savings_withdrawals_business_date_idx
  on public.savings_withdrawals (business_id, entry_date desc);
create index if not exists savings_withdrawals_account_id_idx
  on public.savings_withdrawals (account_id);
create index if not exists savings_withdrawals_staff_id_idx
  on public.savings_withdrawals (staff_id);

-- ---------------------------------------------------------------------------
-- 2) Row level security — business-aware (same rules as migration 0026)
-- ---------------------------------------------------------------------------
alter table public.savings_withdrawals enable row level security;
drop policy if exists members_all on public.savings_withdrawals;
create policy members_all on public.savings_withdrawals for all to authenticated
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
alter table public.savings_withdrawals replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'savings_withdrawals'
  ) then
    alter publication supabase_realtime add table public.savings_withdrawals;
  end if;
end $$;

grant select, insert, update, delete on public.savings_withdrawals to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4) Grant the new "savings.manage" capability to the seeded leadership roles
--    so Withdrawals & Payroll are visible without a manual Roles edit.
--    (Owner always resolves to every permission in code, but Manager/Admin
--    custom rows live in the database and must be updated here.)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'roles'
  ) then
    update public.roles
    set permissions = (
      select jsonb_agg(distinct value)
      from (
        select value
        from jsonb_array_elements_text(coalesce(permissions, '[]'::jsonb)) as value
        union all
        select 'savings.manage'
      ) merged
    )
    where lower(name) in ('owner', 'admin', 'manager');
  end if;
end $$;
