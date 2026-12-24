-- Luxe Foods Limited RMS — grant API roles access to the public schema.
-- The RLS policies enforce per-restaurant tenancy, but PostgREST/Realtime still
-- need table-level privileges for the anon/authenticated roles. Without these
-- GRANTs every request fails with "permission denied for table ...", which is
-- why orders never displayed and live alerts never arrived.

grant usage on schema public to anon, authenticated, service_role;

grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all functions in schema public to anon, authenticated, service_role;

-- Apply the same rights to any objects created later by migrations.
alter default privileges in schema public
  grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public
  grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public
  grant all on functions to anon, authenticated, service_role;
