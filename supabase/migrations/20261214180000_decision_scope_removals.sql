-- Let a decision leave out an item of its scope (Simon, 2026-12-14).
--
-- A decision started in a project copies the project's scope into
-- decision_links ('element' rows). Until now the copy could only grow. This
-- adds the removal, with a record of it, so nothing leaves the decision
-- without a trace (who, when, what).
--
-- Deliberately NO function: a SECURITY DEFINER function callable by signed-in
-- users is a Supabase advisor finding (0029), and CLAUDE.md rule 9 allows no
-- new finding. The boundary is plain row level security instead:
--
-- * decision_scope_removals: one row each time an element is taken out of a
--   decision's scope. Insert only, never updated or deleted. A member who is
--   an owner, architect or contributor may record a removal for an element
--   that is currently an 'element' link of a proposed decision, as themself.
-- * decision_links gets a delete policy for exactly that case, and only when
--   the caller has already recorded the removal. So a link cannot leave a
--   decision without its record, and only 'element' links of a proposed
--   decision can ever be deleted. Option ('branch') links, ratings and the
--   rest are untouched; there is still no update policy.
-- * The client records first, then deletes. If the delete fails the record
--   stays but the element is still in scope, and the page does not list it
--   as left out. The project's own scope is never touched.
-- * No foreign keys, on purpose (same stance as decision_option_marks): an
--   unindexed foreign key is a performance advisor finding, and
--   atlas.delete_model need not know about this table. Reads are limited to
--   members of the decision's organisation by the policy.

create table decision_scope_removals (
  decision_id uuid not null,
  element_id uuid not null,
  removed_by uuid not null,
  removed_at timestamptz not null default now(),
  primary key (decision_id, element_id, removed_at)
);

comment on table decision_scope_removals is 'Record of an element being taken out of a decision''s scope (decision_links ''element'' row deleted) while the decision was proposed: who and when. Insert-only; never updated or deleted. The decision_links delete policy requires the caller''s row here first.';

alter table decision_scope_removals enable row level security;
alter table decision_scope_removals force row level security;

create policy decision_scope_removals_select on decision_scope_removals
  for select to authenticated
  using (exists (select 1 from decisions d where d.id = decision_scope_removals.decision_id and atlas.is_member(d.org_id)));

create policy decision_scope_removals_insert on decision_scope_removals
  for insert to authenticated
  with check (
    removed_by = (select auth.uid())
    and exists (
      select 1 from decisions d
      where d.id = decision_scope_removals.decision_id
        and d.status = 'proposed'
        and atlas.has_role(d.org_id, 'owner', 'architect', 'contributor')
    )
    and exists (
      select 1 from decision_links dl
      where dl.decision_id = decision_scope_removals.decision_id
        and dl.linked_type = 'element'
        and dl.linked_id = decision_scope_removals.element_id
    )
  );

grant select, insert on decision_scope_removals to authenticated;
-- No update or delete grant or policy: nothing here is ever changed or deleted.

create policy decision_links_delete on decision_links
  for delete to authenticated
  using (
    linked_type = 'element'
    and exists (
      select 1 from decisions d
      where d.id = decision_links.decision_id
        and d.status = 'proposed'
        and atlas.has_role(d.org_id, 'owner', 'architect', 'contributor')
    )
    and exists (
      select 1 from decision_scope_removals r
      where r.decision_id = decision_links.decision_id
        and r.element_id = decision_links.linked_id
        and r.removed_by = (select auth.uid())
    )
  );

grant delete on decision_links to authenticated;
