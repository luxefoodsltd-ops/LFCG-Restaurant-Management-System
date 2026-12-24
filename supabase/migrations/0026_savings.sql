-- 0026_savings.sql
-- Daily category-based savings / deductions.
--
-- The admin defines:
--   * named destination accounts (`savings_accounts`) — e.g. "Cash Savings",
--     "Bank", "Mobile Money" — with an opening balance,
--   * deduction rules (`savings_rules`) that take either a percentage of a
--     menu category's sales or a fixed amount each day and send it to one of
--     those accounts.
-- Recording a day's savings writes one row per rule into `savings_entries`
-- (idempotent for a given rule + day via a unique key), which becomes the
-- ledger that keeps every account's running balance and the day's remaining
-- amount accurate.

-- ---------------------------------------------------------------------------
-- 1) Savings accounts (named destinations for deducted money)
-- ---------------------------------------------------------------------------
create table if not exists public.savings_accounts (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  business_id uuid references public.businesses(id) on delete set null,
  name text not null,
  account_type text not null default 'cash',
  account_number text,
  opening_balance numeric(12, 2) not null default 0,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists savings_accounts_business_id_idx
  on public.savings_accounts (business_id);

-- ---------------------------------------------------------------------------
-- 2) Deduction rules (how much to deduct, from which category, to which account)
-- ---------------------------------------------------------------------------
create table if not exists public.savings_rules (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  business_id uuid references public.businesses(id) on delete set null,
  name text not null,
  -- NULL = apply to the whole business (all completed sales).
  category_id uuid references public.categories(id) on delete set null,
  account_id uuid not null references public.savings_accounts(id) on delete cascade,
  -- 'percentage' = rate is a % of the category's completed sales;
  -- 'fixed'      = rate is the amount deducted every day.
  deduction_type text not null default 'percentage',
  rate numeric(12, 2) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists savings_rules_business_id_idx
  on public.savings_rules (business_id);
create index if not exists savings_rules_account_id_idx
  on public.savings_rules (account_id);

-- ---------------------------------------------------------------------------
-- 3) Savings ledger — one entry per rule per day (the recorded deductions)
-- ---------------------------------------------------------------------------
create table if not exists public.savings_entries (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  business_id uuid references public.businesses(id) on delete set null,
  rule_id uuid references public.savings_rules(id) on delete set null,
  account_id uuid not null references public.savings_accounts(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  entry_date date not null default current_date,
  deduction_type text not null default 'percentage',
  rate numeric(12, 2) not null default 0,
  sales_amount numeric(12, 2) not null default 0,
  amount numeric(12, 2) not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  -- Re-recording the same rule for the same day updates the existing row
  -- instead of creating a duplicate.
  unique (rule_id, entry_date)
);

create index if not exists savings_entries_business_date_idx
  on public.savings_entries (business_id, entry_date desc);
create index if not exists savings_entries_account_id_idx
  on public.savings_entries (account_id);

-- ---------------------------------------------------------------------------
-- 4) Row level security — business-aware (same rules as migration 0022).
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['savings_accounts', 'savings_rules', 'savings_entries'] loop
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
-- 5) Realtime + privileges
-- ---------------------------------------------------------------------------
alter table public.savings_accounts replica identity full;
alter table public.savings_rules replica identity full;
alter table public.savings_entries replica identity full;

do $$
declare
  t text;
begin
  foreach t in array array['savings_accounts', 'savings_rules', 'savings_entries'] loop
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

grant select, insert, update, delete on public.savings_accounts to anon, authenticated, service_role;
grant select, insert, update, delete on public.savings_rules to anon, authenticated, service_role;
grant select, insert, update, delete on public.savings_entries to anon, authenticated, service_role;
