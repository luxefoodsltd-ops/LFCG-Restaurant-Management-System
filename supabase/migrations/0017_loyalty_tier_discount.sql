-- Luxe Foods Limited RMS — loyalty tier member discount.
--
-- Each loyalty tier grants a member discount (percentage off) on top of its
-- points earn rate. Store the discount alongside the tier definition so the
-- Loyalty admin page round-trips every field.

alter table public.loyalty_tiers
  add column if not exists discount numeric(5, 2) not null default 0;

grant all on table public.loyalty_tiers to anon, authenticated, service_role;
