-- Recipes enrichment: description + yield (servings).
-- The recipes UI now captures a description and a number of servings so it can
-- show total batch cost and cost-per-serving. Add the columns (idempotent) and
-- make sure client roles have INSERT/UPDATE/SELECT privileges on the table.

alter table public.recipes
  add column if not exists description text,
  add column if not exists servings integer;

-- Guard against nonsense yields from the client.
alter table public.recipes
  drop constraint if exists recipes_servings_positive;
alter table public.recipes
  add constraint recipes_servings_positive
  check (servings is null or servings > 0);

grant select, insert, update, delete on public.recipes to anon, authenticated, service_role;
