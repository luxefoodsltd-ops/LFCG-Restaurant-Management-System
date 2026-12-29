-- 0035_menu_item_delivery_bowl.sql
-- The takeaway "delivery bowl" charge is now set per food item instead of by
-- category. A boolean flag is stored on each menu item; the POS charges a bowl
-- for every unit of an item that has this flag on a configured channel.

alter table public.menu_items
  add column if not exists delivery_bowl boolean not null default false;

comment on column public.menu_items.delivery_bowl is
  'When true, this item adds the delivery bowl charge to takeaway orders.';
