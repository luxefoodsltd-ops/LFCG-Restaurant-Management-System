-- 0038_monime_payouts.sql
-- Live payouts to employees via Monime (Sierra Leone).
--
-- Payroll can either be recorded as cash (the historical behaviour) or sent as
-- a real disbursement from the business's Monime financial account to the
-- employee's bank account / mobile-money wallet. To support that we need:
--   1) each employee's payout destination (where the money is sent), and
--   2) payout tracking on the existing withdrawals / payroll ledger so the
--      status of every external transfer is auditable and reconciliation is
--      possible without a second table.
--
-- The savings balance rule is unchanged: a payout is still a
-- savings_withdrawals row. Payouts that never move money (failed / cancelled)
-- are ignored by lib/savings.ts so a rejected transfer does not wrongly
-- reduce the account balance.

-- ---------------------------------------------------------------------------
-- 1) Employee payout destinations (admin-editable, per staff member)
-- ---------------------------------------------------------------------------
alter table public.staff_directory
  add column if not exists payout_method text,
  -- Bank account number, or the mobile-money phone number.
  add column if not exists payout_account_number text,
  add column if not exists payout_account_name text,
  -- Monime provider id for mobile money (e.g. an Orange/Africell provider id).
  add column if not exists payout_provider text,
  add column if not exists payout_currency text not null default 'SLE';

-- ---------------------------------------------------------------------------
-- 2) Payout tracking on the withdrawals / payroll ledger
-- ---------------------------------------------------------------------------
alter table public.savings_withdrawals
  -- 'cash' = recorded only (no external transfer); 'monime' = live payout.
  add column if not exists provider text not null default 'cash',
  -- 'none' | 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled'
  add column if not exists payout_status text not null default 'none',
  -- The Monime payout id (used to reconcile via webhooks / GET /payouts/{id}).
  add column if not exists payout_reference text,
  add column if not exists payout_error text,
  -- Unique per logical payout so retries never double-pay.
  add column if not exists idempotency_key text;

create index if not exists savings_withdrawals_payout_reference_idx
  on public.savings_withdrawals (payout_reference);

create unique index if not exists savings_withdrawals_idempotency_key_uidx
  on public.savings_withdrawals (idempotency_key)
  where idempotency_key is not null;
