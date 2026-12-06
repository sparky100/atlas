-- Simon, 2026-12-06: Ask Atlas and agents start ON for new organisations.
-- Column defaults only. Existing rows are NOT touched: a boolean cannot tell an
-- owner who chose "off" from one who never chose, so each existing organisation
-- keeps the value it has. Owners can still switch either off (owner-only RLS
-- update policy and column grants are unchanged).
-- Web search (ai_web_search_enabled) stays off by default. Cost sharing
-- (ai_share_run_cost) stays off: cost is withheld unless an owner shares it (A2).
-- No table, function, policy or grant changes, so no new advisor finding.
alter table public.organisations alter column ai_assistant_enabled set default true;
alter table public.organisations alter column ai_agents_enabled set default true;
