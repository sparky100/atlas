-- Start page: Portfolio and Projects join the choices (Home is being retired,
-- proposals/home-three-lenses; Simon approved this change 2026-12-13).
--
-- Only the allowed values widen; nothing is rewritten. 'home' stays allowed so
-- an existing saved choice is still valid (the app reads it as the capability
-- map). No new table, function or policy, so no advisor finding.

alter table user_preferences
  drop constraint if exists user_preferences_start_page_check;

alter table user_preferences
  add constraint user_preferences_start_page_check
    check (start_page in ('home', 'capability-map', 'landscape', 'portfolio', 'projects'));

comment on column user_preferences.start_page is 'Where the app opens when this person enters a model: capability-map, landscape, portfolio or projects (home, the old Overview / My work page, is still allowed and is read as capability-map). Null means no choice saved yet — the app opens the capability map.';
