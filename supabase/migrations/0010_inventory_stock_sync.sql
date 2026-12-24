-- 0010_inventory_stock_sync.sql
-- Keep public.ingredients.quantity in sync with inventory movements so that
-- logging outgoing / waste / restock / adjustment stock actually changes the
-- on-hand quantity shown on the Ingredients, Stock Overview and Forecast pages.

-- Signed effect a single transaction has on stock.
--   restock    -> adds to stock
--   outgoing   -> removes from stock
--   waste      -> removes from stock
--   adjustment -> carries its own sign (negative reduces, positive increases)
create or replace function public.inventory_tx_delta(tx_type text, qty numeric)
returns numeric
language sql
immutable
as $$
  select case tx_type
    when 'restock'    then coalesce(qty, 0)
    when 'outgoing'   then -coalesce(qty, 0)
    when 'waste'      then -coalesce(qty, 0)
    when 'adjustment' then coalesce(qty, 0)
    else 0
  end;
$$;

-- Apply (insert) or reverse (delete) a movement, and reconcile on update.
create or replace function public.sync_ingredient_stock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  old_delta numeric := 0;
  new_delta numeric := 0;
begin
  if (tg_op = 'UPDATE' or tg_op = 'DELETE') then
    old_delta := public.inventory_tx_delta(old.type, old.quantity);
  end if;
  if (tg_op = 'INSERT' or tg_op = 'UPDATE') then
    new_delta := public.inventory_tx_delta(new.type, new.quantity);
  end if;

  if tg_op = 'INSERT' then
    update public.ingredients
       set quantity = quantity + new_delta
     where id = new.ingredient_id;
  elsif tg_op = 'DELETE' then
    update public.ingredients
       set quantity = quantity - old_delta
     where id = old.ingredient_id;
  elsif tg_op = 'UPDATE' then
    if old.ingredient_id = new.ingredient_id then
      update public.ingredients
         set quantity = quantity - old_delta + new_delta
       where id = new.ingredient_id;
    else
      update public.ingredients
         set quantity = quantity - old_delta
       where id = old.ingredient_id;
      update public.ingredients
         set quantity = quantity + new_delta
       where id = new.ingredient_id;
    end if;
  end if;

  return null;
end;
$$;

drop trigger if exists trg_sync_ingredient_stock on public.inventory_transactions;
create trigger trg_sync_ingredient_stock
after insert or update or delete on public.inventory_transactions
for each row execute function public.sync_ingredient_stock();

grant all on function public.inventory_tx_delta(text, numeric) to anon, authenticated, service_role;
grant all on function public.sync_ingredient_stock() to anon, authenticated, service_role;
