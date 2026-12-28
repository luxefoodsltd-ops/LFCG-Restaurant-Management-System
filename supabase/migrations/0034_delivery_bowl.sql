-- 0034_delivery_bowl.sql
-- Store the takeaway "delivery bowl" charge on each order so the POS cart, the
-- saved order, receipts, split bills and reports all agree on the same amount.
--
-- The charge itself is resolved in the app (lib/delivery-bowl.ts) from the
-- admin-configured setting and the item categories, then persisted here. This
-- column simply records the resolved amount that was added to the order total.

alter table public.orders
  add column if not exists delivery_bowl_charge numeric(12,2) not null default 0;

comment on column public.orders.delivery_bowl_charge is
  'Takeaway delivery bowl charge added to the order total (0 when not applicable).';
