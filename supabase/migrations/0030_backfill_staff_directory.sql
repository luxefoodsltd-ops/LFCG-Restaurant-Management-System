-- 0030_backfill_staff_directory.sql
-- Repopulate staff_directory from the existing accounts.
--
-- The admin "Users" and "Invite" screens read public.staff_directory, but the
-- go-live reset (0028_clean_slate) truncated that table while keeping
-- auth.users, profiles and restaurant_members. Every pre-existing account
-- therefore disappeared from the Users list.
--
-- This backfills one directory row per membership that is missing one, using the
-- real account data (name/email from profiles, confirmation state from
-- auth.users), so the Users list reflects the accounts that actually exist.

insert into public.staff_directory (
  restaurant_id,
  business_id,
  user_id,
  full_name,
  email,
  role,
  status
)
select
  m.restaurant_id,
  m.business_id,
  m.user_id,
  coalesce(nullif(p.full_name, ''), u.email, 'Team member'),
  coalesce(p.email, u.email),
  m.role,
  case when u.email_confirmed_at is null then 'invited' else 'active' end
from public.restaurant_members m
left join public.profiles p on p.id = m.user_id
left join auth.users u on u.id = m.user_id
where not exists (
  select 1
  from public.staff_directory d
  where d.restaurant_id = m.restaurant_id
    and (
      d.user_id = m.user_id
      or d.email = coalesce(p.email, u.email)
    )
);
