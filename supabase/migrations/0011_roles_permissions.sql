-- Luxe Foods Limited RMS — role responsibilities (RBAC) groundwork.
--
-- 1) Link staff directory rows to the auth account they belong to, so a role
--    change in Settings › Users can update the member's real role.
-- 2) Seed the built-in roles with sensible default responsibilities for every
--    restaurant, so the Roles page and navigation gating have data to work with.

alter table public.staff_directory
  add column if not exists user_id uuid references auth.users(id) on delete set null;

do $$
declare
  r record;
begin
  for r in select id from public.restaurants loop
    insert into public.roles (restaurant_id, name, permissions, is_system)
    select r.id, v.name, v.permissions, true
    from (values
      (
        'Owner',
        '["dashboard.view","pos.use","kds.view","orders.manage","receipts.view","tables.manage","qr.manage","menu.manage","inventory.manage","charges.manage","customers.manage","reports.view","signage.manage","settings.manage","users.manage","roles.manage"]'::jsonb
      ),
      (
        'Manager',
        '["dashboard.view","pos.use","kds.view","orders.manage","receipts.view","tables.manage","qr.manage","menu.manage","inventory.manage","charges.manage","customers.manage","reports.view","signage.manage","settings.manage","users.manage"]'::jsonb
      ),
      (
        'Cashier',
        '["dashboard.view","pos.use","orders.manage","receipts.view","tables.manage","qr.manage","customers.manage"]'::jsonb
      ),
      (
        'Server',
        '["dashboard.view","pos.use","orders.manage","tables.manage","kds.view"]'::jsonb
      ),
      (
        'Kitchen',
        '["dashboard.view","kds.view"]'::jsonb
      )
    ) as v(name, permissions)
    where not exists (
      select 1
      from public.roles x
      where x.restaurant_id = r.id and lower(x.name) = lower(v.name)
    );
  end loop;
end $$;
