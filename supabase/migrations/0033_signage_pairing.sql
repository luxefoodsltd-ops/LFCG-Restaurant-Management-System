-- 0033_signage_pairing.sql
-- Digital signage: public screen pairing + per-device playlist assignment.
--
-- Every signage device gets a short, human-typable pairing code. A physical
-- screen opens a public URL (/screen/<code>) with no login required; a small
-- server API (service role) resolves the code, marks the device online and
-- returns the assigned playlist so the screen can play it. Admins assign a
-- playlist to each device from the panel.

-- 1. New columns on signage_devices -----------------------------------------
alter table public.signage_devices
  add column if not exists pairing_code text,
  add column if not exists playlist_id uuid references public.signage_playlists(id) on delete set null;

-- 2. Unique (case-insensitive) pairing code ----------------------------------
create unique index if not exists signage_devices_pairing_code_key
  on public.signage_devices (upper(pairing_code))
  where pairing_code is not null;

-- 3. Backfill a code for every existing device -------------------------------
do $$
declare
  d record;
  candidate text;
begin
  for d in select id from public.signage_devices where pairing_code is null loop
    loop
      candidate := upper(substr(md5(random()::text), 1, 6));
      exit when not exists (
        select 1 from public.signage_devices where upper(pairing_code) = candidate
      );
    end loop;
    update public.signage_devices set pairing_code = candidate where id = d.id;
  end loop;
end $$;

-- 4. Default so any insert without a code still receives one -----------------
alter table public.signage_devices
  alter column pairing_code
  set default upper(substr(md5(random()::text), 1, 6));
