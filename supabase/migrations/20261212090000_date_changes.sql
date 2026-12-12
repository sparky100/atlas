-- Dates step 3 (proposals/WALKTHROUGH-project-and-change-dates-agree.md,
-- "date-move history"): every move of a project's start or target date, or a
-- change's target date, is recorded: from what, to what, by whom, when.
-- Project and change dates were overwritten in place with no trace (ADR-024
-- accepted that risk for open projects; Simon asked for it to be closed).
--
-- * `date_changes`: append-only. Nobody writes it from the client: a trigger on
--   `projects` and `branches` records the move in the same statement, so no
--   code path can move a date without leaving a row.
-- * No update, delete or insert grant for any API role; only `select`, for
--   members of the organisation (RLS, policy below).
-- * Nothing here is a landscape fact: not a delta, never in a head or version.
-- * No foreign keys at all (subject_id points at one of two tables; the rest
--   follow decision_option_marks' stance), so no unindexed-foreign-key advisor
--   finding. Integrity comes from the trigger, which copies org_id and
--   model_id from the row that moved. The one index serves the page lookups.
-- * The trigger function is trigger-only: security definer, search_path set,
--   execute revoked from public, anon and authenticated.

create table date_changes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  model_id uuid not null,
  subject_type text not null check (subject_type in ('project', 'change')),
  subject_id uuid not null,
  field text not null check (field in ('start_date', 'target_date')),
  old_value date,
  new_value date,
  changed_by uuid,
  changed_at timestamptz not null default now(),
  constraint date_changes_change_has_target check (subject_type = 'project' or field = 'target_date'),
  constraint date_changes_moved check (old_value is distinct from new_value)
);

comment on table date_changes is 'Append-only history of moves to a project''s start_date/target_date and a change''s target_date: from what, to what, by whom, when. Written only by the atlas.record_date_change trigger; never updated or deleted. A workflow record, not a landscape fact.';

create index date_changes_subject_idx on date_changes (subject_id, changed_at desc);

alter table date_changes enable row level security;

create policy date_changes_select on date_changes
  for select to authenticated
  using (atlas.is_member(org_id));

revoke all on date_changes from public, anon, authenticated;
grant select on date_changes to authenticated;

create or replace function atlas.record_date_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_type text;
  v_who uuid := auth.uid();
begin
  if tg_table_name = 'projects' then
    v_type := 'project';
    if new.start_date is distinct from old.start_date then
      insert into date_changes (org_id, model_id, subject_type, subject_id, field, old_value, new_value, changed_by)
      values (new.org_id, new.model_id, v_type, new.id, 'start_date', old.start_date, new.start_date, v_who);
    end if;
  elsif tg_table_name = 'branches' and new.kind = 'change' then
    v_type := 'change';
  else
    return new;
  end if;
  if new.target_date is distinct from old.target_date then
    insert into date_changes (org_id, model_id, subject_type, subject_id, field, old_value, new_value, changed_by)
    values (new.org_id, new.model_id, v_type, new.id, 'target_date', old.target_date, new.target_date, v_who);
  end if;
  return new;
end;
$$;

revoke execute on function atlas.record_date_change() from public, anon, authenticated;

create trigger projects_record_date_change
  after update of start_date, target_date on projects
  for each row
  when (old.start_date is distinct from new.start_date or old.target_date is distinct from new.target_date)
  execute function atlas.record_date_change();

create trigger branches_record_date_change
  after update of target_date on branches
  for each row
  when (old.target_date is distinct from new.target_date and new.kind = 'change')
  execute function atlas.record_date_change();
