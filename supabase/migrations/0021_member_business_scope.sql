-- 0021_member_business_scope.sql
-- Scope each non-admin member to a single business and introduce a dedicated
-- cross-business "Admin" role. Owner and Admin roles keep access to every
-- business; every other member may only access their assigned business.

-- 1) Per-member business assignment (null = cross-business / unassigned).
alter table public.restaurant_members
  add column if not exists business_id uuid references public.businesses(id) on delete set null;

create index if not exists restaurant_members_business_id_idx
  on public.restaurant_members (business_id);

-- 2) Seed the built-in Admin role (full access, cross-business) per restaurant.
insert into public.roles (restaurant_id, name, permissions, is_system)
select
  r.id,
  'Admin',
  '["dashboard.view","pos.use","kds.view","orders.manage","receipts.view","tables.manage","qr.manage","menu.manage","inventory.manage","charges.manage","customers.manage","reports.view","signage.manage","settings.manage","users.manage","roles.manage"]'::jsonb,
  true
from public.restaurants r
where not exists (
  select 1 from public.roles ro
  where ro.restaurant_id = r.id and lower(ro.name) = 'admin'
);

-- 3) Grants (table-level grants also cover the newly added column).
grant select, insert, update, delete on public.restaurant_members to anon, authenticated, service_role;
grant select, insert, update, delete on public.roles to anon, authenticated, service_role;
