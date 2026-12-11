-- Start a project form (proposals/start-project-form): a project holds the
-- overall outcome the business wants, as a decision holds the specific one
-- (decisions.outcome, 20261126090000_decision_outcome.sql).
--
-- * projects.outcome: one plain sentence, empty until written, 1000 characters
--   at most - the same shape and limit as decisions.outcome.
-- * Editable by whoever may already edit the project's own fields (the existing
--   projects_update policy decides who and when; this only adds the column to
--   the update grant).
-- No new table, function, policy or view: nothing for the advisors to find.

alter table projects
  add column outcome text not null default '' check (length(outcome) <= 1000);

comment on column projects.outcome is 'The overall outcome the business wants from the project, in one plain sentence: what will be better, for whom, by when. Empty until written. Each decision inside the project holds its own specific outcome.';

grant update (outcome) on projects to authenticated;
