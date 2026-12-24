-- Rebrand the demo restaurant profile to "Luxe Foods Limited" (idempotent)
-- Updates the company profile name and address on the existing demo restaurant
-- and the owner's cached auth metadata.

update public.restaurants
set name = 'Luxe Foods Limited',
    address = '10 Sir Samuel Lewis Road, Aberdeen Road',
    city = 'Freetown'
where slug = 'bringam';

update auth.users
set raw_user_meta_data =
      coalesce(raw_user_meta_data, '{}'::jsonb)
      || jsonb_build_object('restaurant_name', 'Luxe Foods Limited')
where email = 'luxe@bringam.com';
