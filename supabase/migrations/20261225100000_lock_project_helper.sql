-- Code review 2026-12-25: atlas.assert_project_accepts_members is a helper for
-- two triggers, but any signed-in user could call it through the API with any
-- project id and learn whether that project exists and its status (across
-- organisations). CLAUDE.md rule 9: helper and trigger-only functions are not
-- callable through the API at all.
--
-- guard_decision_project was SECURITY INVOKER, so it ran as the caller and so
-- needed the caller to be able to execute the helper. Make it SECURITY DEFINER
-- (same body, pinned search_path) so the helper can be closed to callers.
-- guard_branch_project is already SECURITY DEFINER. A trigger fires without
-- EXECUTE on its function, and atlas.set_decision_project (SECURITY DEFINER,
-- run as its owner) still reaches the helper. No new advisor finding is
-- expected: one fewer "signed-in users can execute a SECURITY DEFINER
-- function" warning than before.

create or replace function atlas.guard_decision_project()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.project_id is not null and (tg_op = 'INSERT' or new.project_id is distinct from old.project_id) then
    perform atlas.assert_project_accepts_members(new.project_id, new.model_id, 'guard_decision_project');
  end if;
  return new;
end;
$$;

revoke all on function atlas.assert_project_accepts_members(uuid, uuid, text) from public, anon, authenticated;
revoke all on function atlas.guard_decision_project() from public, anon, authenticated;
revoke all on function atlas.guard_branch_project() from public, anon, authenticated;
