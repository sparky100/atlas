-- Catalogue: "Suggest links for products with none"
-- (proposals/WALKTHROUGH-catalogue-suggest-links.md).
--
-- The run record accepts one more scope, "suggest_links", so a run that asks the
-- AI to suggest capability links is recorded in its own words and its tokens
-- count toward the shared daily limit. Nothing else changes: no new table, no
-- new function, no new grant. Suggestions themselves are not stored; a person
-- accepts or rejects them through the existing guarded paths.

do $$
declare v_name text;
begin
  select c.conname into v_name from pg_constraint c
    where c.conrelid = 'public.catalogue_check_runs'::regclass and c.contype = 'c'
      and pg_get_constraintdef(c.oid) like '%scope%' limit 1;
  if v_name is not null then
    execute format('alter table public.catalogue_check_runs drop constraint %I', v_name);
  end if;
end;
$$;
alter table public.catalogue_check_runs
  add constraint catalogue_check_runs_scope_check check (scope in ('links', 'claims', 'both', 'find', 'find_set', 'suggest_links'));
