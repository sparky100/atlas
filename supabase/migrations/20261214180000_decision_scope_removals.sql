-- Let a decision leave out an item of its scope (Simon, 2026-12-14).
--
-- A decision started in a project copies the project's scope into
-- decision_links ('element' rows). Until now the copy could only grow. This
-- adds the removal, with a record of it, so nothing leaves the decision
-- without a trace (who, when, what).
--
-- * decision_scope_removals: one row each time an element is taken out of a
--   decision's scope. Written only by atlas.remove_decision_concern; there is
--   no insert, update or delete grant, so nothing here is ever changed or
--   deleted by application code.
-- * No foreign keys, on purpose (same stance as decision_option_marks and
--   date_changes): an unindexed foreign key is a Supabase performance advisor
--   finding, CLAUDE.md rule 9 allows none, and atlas.delete_model need not
--   know about this table. Integrity comes from the function; reads are
--   limited to members of the decision's organisation by the policy.
-- * atlas.remove_decision_concern(decision, element): SECURITY DEFINER,
--   fail-closed role check inside, search_path set, execute revoked from
--   public and anon. Only an owner, architect or contributor of the decision's
--   organisation, only while the decision is proposed, only an element link.
--   It deletes the one decision_links row and writes the removal row in the
--   same transaction. The project's own scope is never touched.

create table decision_scope_removals (
  decision_id uuid not null,
  element_id uuid not null,
  removed_by uuid not null,
  removed_at timestamptz not null default now(),
  primary key (decision_id, element_id, removed_at)
);

comment on table decision_scope_removals is 'Record of an element being taken out of a decision''s scope (decision_links ''element'' row removed) while the decision was proposed: who and when. Written only by atlas.remove_decision_concern. Never updated or deleted.';

alter table decision_scope_removals enable row level security;
alter table decision_scope_removals force row level security;

create policy decision_scope_removals_select on decision_scope_removals
  for select to authenticated
  using (exists (select 1 from decisions d where d.id = decision_scope_removals.decision_id and atlas.is_member(d.org_id)));

grant select on decision_scope_removals to authenticated;
-- No insert/update/delete grant or policy: written only by atlas.remove_decision_concern.

create or replace function atlas.remove_decision_concern(p_decision_id uuid, p_element_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_decision decisions;
  v_deleted integer;
begin
  select * into v_decision from decisions where id = p_decision_id for update;
  if v_decision.id is null then
    raise exception 'remove_decision_concern: decision % not found', p_decision_id using errcode = '22023';
  end if;
  -- Fail closed: a NULL answer from has_role (not a member) must also refuse.
  if atlas.has_role(v_decision.org_id, 'owner', 'architect', 'contributor') is not true then
    raise exception 'remove_decision_concern: only an owner, architect or contributor may change a decision''s scope' using errcode = '42501';
  end if;
  if v_decision.status <> 'proposed' then
    raise exception 'remove_decision_concern: decision % is % (only a proposed decision''s scope can change)', p_decision_id, v_decision.status using errcode = '42501';
  end if;

  delete from decision_links
    where decision_id = p_decision_id and linked_type = 'element' and linked_id = p_element_id;
  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    raise exception 'remove_decision_concern: that element is not in the decision''s scope' using errcode = '22023';
  end if;

  insert into decision_scope_removals (decision_id, element_id, removed_by)
    values (p_decision_id, p_element_id, auth.uid());
end;
$$;

revoke all on function atlas.remove_decision_concern(uuid, uuid) from public, anon;
grant execute on function atlas.remove_decision_concern(uuid, uuid) to authenticated;
