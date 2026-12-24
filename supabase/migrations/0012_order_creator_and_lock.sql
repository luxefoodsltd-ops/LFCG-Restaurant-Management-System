-- Luxe Foods Limited RMS — order attribution and finished-order locking.
--
-- 1) Record the name of the user who placed each order, so receipts can show it.
-- 2) Prevent served/completed/cancelled orders from being recalled or cancelled
--    at the database level (defence in depth behind the UI guards).

alter table public.orders
  add column if not exists created_by_name text;

-- ---------------------------------------------------------------------------
-- Guard: once an order is served, completed or cancelled it is final.
-- Allowed transitions after a terminal state:
--   served   -> completed   (forward only)
--   <same>   -> <same>      (no-op)
-- Everything else (recall to an earlier status, or cancelling) is rejected.
-- ---------------------------------------------------------------------------
create or replace function public.guard_order_status()
returns trigger
language plpgsql
as $$
begin
  if new.status is distinct from old.status then
    if old.status in ('served', 'completed', 'cancelled') then
      if not (
        new.status = old.status
        or (old.status = 'served' and new.status = 'completed')
      ) then
        raise exception
          'This order is % and can no longer be recalled or cancelled.', old.status;
      end if;
    end if;
  end if;
  return new;
end;
$$;

grant execute on function public.guard_order_status() to anon, authenticated, service_role;

drop trigger if exists orders_guard_status on public.orders;
create trigger orders_guard_status
  before update on public.orders
  for each row execute function public.guard_order_status();
