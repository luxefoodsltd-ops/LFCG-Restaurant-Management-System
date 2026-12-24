-- 0028_clean_slate.sql
-- One-time go-live data reset.
--
-- Purpose: the system already contains demo/reference and test-transactional
-- rows (from migrations 0002/0003 and manual testing). Before real trading
-- begins we clear those rows so the first records created are genuine.
--
-- IMPORTANT — this migration only removes ROWS. It never drops or alters a
-- table, column, policy, function or grant. All schema ("table info") is kept
-- exactly as-is.
--
-- KEPT (untouched):
--   * restaurants        — the account
--   * businesses         — the business unit(s)
--   * auth.users / auth.identities — the logins
--   * profiles           — names/avatars for those logins
--   * restaurant_members — links each login to its account + unit + role
--   * roles              — system role definitions (RBAC infrastructure)
--
-- WIPED (rows only), i.e. every operational and configuration table:
--   orders, order_items, receipts, bill_splits, bill_split_shares,
--   cash_drawer_entries, inventory_transactions, purchases, purchase_items,
--   ingredients, suppliers, categories, menu_items, menu_images, modifiers,
--   modifier_groups, recipes, recipe_items, customers, loyalty_tiers, coupons,
--   charges, units, outlets, kitchens, payment_methods, restaurant_tables,
--   signage_*, staff_meals, staff_shifts, savings_accounts, savings_rules,
--   savings_entries, app_settings, staff_directory.

do $$
declare
  t text;
  wipe text[] := array[
    'orders',
    'order_items',
    'receipts',
    'bill_splits',
    'bill_split_shares',
    'cash_drawer_entries',
    'inventory_transactions',
    'purchases',
    'purchase_items',
    'ingredients',
    'suppliers',
    'categories',
    'menu_items',
    'menu_images',
    'modifiers',
    'modifier_groups',
    'recipes',
    'recipe_items',
    'customers',
    'loyalty_tiers',
    'coupons',
    'charges',
    'units',
    'outlets',
    'kitchens',
    'payment_methods',
    'restaurant_tables',
    'signage_content',
    'signage_playlists',
    'signage_playlist_items',
    'signage_devices',
    'signage_schedules',
    'staff_meals',
    'staff_shifts',
    'savings_accounts',
    'savings_rules',
    'savings_entries',
    'app_settings',
    'staff_directory',
    'rooms'
  ];
begin
  foreach t in array wipe loop
    if to_regclass('public.' || t) is not null then
      execute format('truncate table public.%I restart identity cascade;', t);
    end if;
  end loop;
end $$;
