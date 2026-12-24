-- Luxe Foods Limited RMS — create the owner login and link it to the demo restaurant (idempotent)

do $$
declare
  uid uuid := '22222222-2222-2222-2222-222222222222';
  rid uuid := '11111111-1111-1111-1111-111111111111';
  user_email text := 'alphonso@luxefoodsltd.com';
begin
  if not exists (select 1 from auth.users where email = user_email) then
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000',
      uid, 'authenticated', 'authenticated',
      user_email,
      crypt('26@luxe@2026', gen_salt('bf')),
      now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object(
        'full_name', 'Alphanso G. Boima',
        'role', 'Owner',
        'restaurant_name', 'Luxe Foods Limited',
        'restaurant_slug', 'luxefoodsltd',
        'restaurant_id', rid::text,
        'currency', 'SLE'
      ),
      '', '', '', ''
    );

    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id,
      last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), uid,
      jsonb_build_object('sub', uid::text, 'email', user_email, 'email_verified', true),
      'email', uid::text, now(), now(), now()
    );
  end if;

  update public.restaurants set owner_id = uid where id = rid;

  insert into public.restaurant_members (restaurant_id, user_id, role)
  values (rid, uid, 'Owner')
  on conflict (restaurant_id, user_id) do nothing;
end $$;
