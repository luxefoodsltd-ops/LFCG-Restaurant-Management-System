-- 0025_perf_indexes.sql
-- Read/scan performance for the hottest order-path tables.
--
-- Postgres does NOT index foreign-key columns automatically. The following
-- indexes back the queries that run on every order: the embedded
-- order_items(order_id) select, split-bill cleanup (delete ... where
-- split_id/order_id), and the account-wide ("all businesses") roll-up that
-- filters orders by restaurant_id only. They are additive and idempotent.

-- Order lines are fetched by parent order and filtered/scoped by business.
create index if not exists order_items_order_id_idx
  on public.order_items (order_id);
create index if not exists order_items_business_id_idx
  on public.order_items (business_id);
create index if not exists order_items_menu_item_id_idx
  on public.order_items (menu_item_id);

-- Receipts are looked up per business unit.
create index if not exists receipts_business_id_idx
  on public.receipts (business_id);

-- Split-bill cleanup deletes shares by split and splits by order.
create index if not exists bill_splits_order_id_idx
  on public.bill_splits (order_id);
create index if not exists bill_split_shares_split_id_idx
  on public.bill_split_shares (split_id);

-- Account-wide roll-up (dashboard + sales report "All businesses") filters by
-- restaurant_id only, so the business_id-leading index does not apply.
create index if not exists orders_restaurant_created_idx
  on public.orders (restaurant_id, created_at desc);
