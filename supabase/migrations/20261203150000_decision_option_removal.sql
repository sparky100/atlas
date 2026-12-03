-- Remove an option from the comparison, and bring it back (Simon, 2026-12-03,
-- proposals/PROPOSAL-remove-option-from-comparison.md, approved as proposed).
--
-- Nothing is deleted. A removed option keeps its ratings, sources, research, Designer mark and
-- change; it is only left out of the comparison and the pack, and can be restored. Recorded on the
-- option itself: who, when and an optional reason.
--
-- No new table, no new callable function. One trigger function guards every change to the removal
-- fields, so a direct update from a client is held to the same rules as the button:
--   * only while the decision is still proposed (nothing is removed from a decided option);
--   * never the decision's "Stay as we are" baseline, never the chosen option;
--   * an owner or architect for any option; a contributor only for an option they added;
--   * who and when are stamped by the database, not trusted from the client.
-- A second trigger refuses to choose a removed option (instead of re-creating the Choose function).
-- RLS on decision_options is unchanged: the existing update policy still applies first.

alter table public.decision_options
  add column removed_at timestamptz,
  add column removed_by uuid,
  add column removed_reason text,
  add constraint decision_options_removed_complete check (
    (removed_at is null and removed_by is null and removed_reason is null)
    or (removed_at is not null and removed_by is not null and (removed_reason is null or char_length(removed_reason) between 1 and 300)));

comment on column public.decision_options.removed_at is
  'Set when someone takes the option out of the comparison; cleared on restore. The row, ratings, sources and change are kept.';

create function atlas.guard_decision_option_removal()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_decision decisions;
begin
  if new.removed_at is not distinct from old.removed_at then
    if new.removed_by is distinct from old.removed_by or new.removed_reason is distinct from old.removed_reason then
      raise exception 'decision_options: the removal details change only when an option is removed or restored' using errcode = '42501';
    end if;
    return new;
  end if;

  -- Read through the caller's own RLS: a decision in another organisation is not found.
  select * into v_decision from decisions where id = old.decision_id;
  if v_decision.id is null then
    raise exception 'decision_options: decision not found' using errcode = '42501';
  end if;
  if v_decision.status <> 'proposed' then
    raise exception 'decision_options: options can only be removed or restored while the decision is open' using errcode = '42501';
  end if;
  if old.id is not distinct from v_decision.baseline_option_id then
    raise exception 'decision_options: "Stay as we are" cannot be removed' using errcode = '42501';
  end if;
  if old.id is not distinct from v_decision.chosen_option_id then
    raise exception 'decision_options: the chosen option cannot be removed' using errcode = '42501';
  end if;
  if not (
    atlas.has_role(v_decision.org_id, 'owner', 'architect') is true
    or (atlas.has_role(v_decision.org_id, 'contributor') is true and old.created_by = auth.uid())
  ) then
    raise exception 'decision_options: only an owner or architect, or the contributor who added the option, can do this' using errcode = '42501';
  end if;

  if new.removed_at is not null then
    if old.removed_at is not null then
      raise exception 'decision_options: this option is already removed' using errcode = '42501';
    end if;
    new.removed_at := now();
    new.removed_by := auth.uid();
    new.removed_reason := nullif(btrim(new.removed_reason), '');
  else
    new.removed_by := null;
    new.removed_reason := null;
  end if;
  return new;
end;
$$;

revoke all on function atlas.guard_decision_option_removal() from public, anon, authenticated;

create trigger decision_options_guard_removal
  before update of removed_at, removed_by, removed_reason on public.decision_options
  for each row execute function atlas.guard_decision_option_removal();

create function atlas.refuse_choosing_removed_option()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.chosen_option_id is not null
     and new.chosen_option_id is distinct from old.chosen_option_id
     and exists (select 1 from decision_options o where o.id = new.chosen_option_id and o.removed_at is not null) then
    raise exception 'choose_decision_option: this option was removed from the comparison; restore it first' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function atlas.refuse_choosing_removed_option() from public, anon, authenticated;

create trigger decisions_refuse_removed_choice
  before update of chosen_option_id on public.decisions
  for each row execute function atlas.refuse_choosing_removed_option();
