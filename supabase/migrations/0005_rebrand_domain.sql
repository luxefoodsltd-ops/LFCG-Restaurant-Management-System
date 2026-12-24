-- Rebrand the domain/slug and migrate the admin login to alphonso@luxefoodsltd.com (idempotent)

update public.restaurants
set slug = 'luxefoodsltd',
    email = 'alphonso@luxefoodsltd.com'
where slug = 'bringam';

do $$
declare
  uid uuid := '22222222-2222-2222-2222-222222222222';
begin
  update auth.users
  set email = 'alphonso@luxefoodsltd.com',
      raw_user_meta_data =
        coalesce(raw_user_meta_data, '{}'::jsonb)
        || jsonb_build_object('restaurant_slug', 'luxefoodsltd')
  where id = uid;

  update auth.identities
  set identity_data =
        jsonb_set(identity_data, '{email}', '"alphonso@luxefoodsltd.com"')
  where user_id = uid and provider = 'email';
end $$;
