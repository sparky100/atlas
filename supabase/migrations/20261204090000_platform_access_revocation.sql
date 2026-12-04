-- Platform admin: revoke and restore a person's access
-- (proposals/revoke-access/PROPOSAL-platform-admin-revoke-access.md, accepted by Simon 2026-12-04).
--
-- Two actions, both reversible, both recorded with a required reason:
--   * organisation scope: the person leaves one organisation (their members row is
--     deleted by the existing, audited path) and cannot be re-added by the Entra join,
--     a pending invite or an owner until access is restored;
--   * platform scope: sign-in is stopped (the edge function bans the auth account and
--     this record is written). Memberships are left alone so Restore is exact.
--
-- What is new:
--   platform_access_events  append-only audit record (revoked / restored). Read by platform
--                           admins, and for organisation scope by that organisation's owners.
--   former_members          who WAS a member (role, joined, left). Readable by current members
--                           of the organisation, so a removed person's name still shows on the
--                           changes, comments and approvals they made. Filled by a trigger on
--                           every members delete (an owner's removal, leaving, a revoke) and
--                           backfilled from member_events for people already removed.
--   profiles_select         also lets a member read the profile of a former member of an
--                           organisation they are in. Without this a removed person's name
--                           disappeared from history (an existing gap this fixes).
--   Five service-role-only functions (called only by the platform-admin-access edge function,
--   which verifies the caller is a platform admin first and passes that id as p_actor). They are
--   not executable by anon, authenticated or public, so no advisor finding is raised.
--
-- Nothing in deltas, commits, comments or decisions is touched (rule 5): no delete of work.

-- ---------------------------------------------------------------------------
-- Audit record. No FK to the person or the organisation: the record must survive both.
-- ---------------------------------------------------------------------------
create table platform_access_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (event_type in ('revoked', 'restored')),
  scope text not null check (scope in ('organisation', 'platform')),
  user_id uuid not null,
  org_id uuid,
  org_name text,
  user_email text,
  user_name text,
  previous_role member_role,
  previous_joined_at timestamptz,
  reason text not null check (length(btrim(reason)) > 0 and length(reason) <= 1000),
  actor_id uuid not null,
  actor_name text,
  created_at timestamptz not null default clock_timestamp(),
  constraint platform_access_events_org_scope check ((scope = 'organisation') = (org_id is not null)),
  constraint platform_access_events_role_kept check (not (scope = 'organisation' and previous_role is null))
);

comment on table platform_access_events is 'Append-only record of every access revoke and restore by a platform admin, with reason, actor and date. Written only by the service-role functions below. Platform admins read all of it; an organisation owner reads that organisation''s own events. Restore is a new row, never an edit.';

create index platform_access_events_user_idx on platform_access_events (user_id, created_at desc);
create index platform_access_events_org_idx on platform_access_events (org_id, created_at desc) where org_id is not null;

alter table platform_access_events enable row level security;
alter table platform_access_events force row level security;

-- A platform admin is found through their own platform_admins row (its self-select policy), because
-- atlas.is_platform_admin() is deliberately not executable by signed-in users.
create policy platform_access_events_select on platform_access_events
  for select to authenticated
  using (
    exists (select 1 from platform_admins pa where pa.user_id = (select auth.uid()))
    or (scope = 'organisation' and atlas.has_role(org_id, 'owner'))
  );

grant select on platform_access_events to authenticated;
grant all on platform_access_events to service_role;

create or replace function atlas.refuse_access_event_change()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'platform_access_events is append-only' using errcode = '42501';
end;
$$;

create trigger platform_access_events_append_only
  before update or delete on platform_access_events
  for each row execute function atlas.refuse_access_event_change();

revoke all on function atlas.refuse_access_event_change() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Former members: the fact that someone was a member, kept so names survive removal.
-- ---------------------------------------------------------------------------
create table former_members (
  org_id uuid not null references organisations (id) on delete cascade,
  user_id uuid not null,
  role member_role not null,
  joined_at timestamptz not null,
  left_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

comment on table former_members is 'People who were once members of an organisation (role, joined, left). Lets current members still read the name of someone who has left or been removed, so history keeps its names. Written only by atlas.record_former_member on a members delete; never a client write.';

create index former_members_user_id_idx on former_members (user_id);

alter table former_members enable row level security;
alter table former_members force row level security;

create policy former_members_select on former_members
  for select to authenticated
  using (atlas.is_member(org_id));

grant select on former_members to authenticated;
grant all on former_members to service_role;

create or replace function atlas.record_former_member()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Skip when the organisation itself is going (cascade): the row would only be deleted with it.
  if exists (select 1 from organisations where id = old.org_id) then
    insert into former_members (org_id, user_id, role, joined_at, left_at)
    values (old.org_id, old.user_id, old.role, old.joined_at, now())
    on conflict (org_id, user_id) do update
      set role = excluded.role, joined_at = excluded.joined_at, left_at = excluded.left_at;
  end if;
  return old;
end;
$$;

create trigger members_record_former
  after delete on members
  for each row execute function atlas.record_former_member();

revoke all on function atlas.record_former_member() from public, anon, authenticated;

-- People already removed or who left before this migration (from the membership log).
insert into former_members (org_id, user_id, role, joined_at, left_at)
select e.org_id,
       e.target_user_id,
       e.role,
       coalesce((select min(j.created_at) from member_events j
                  where j.org_id = e.org_id and j.target_user_id = e.target_user_id and j.event_type = 'joined'), e.created_at),
       e.created_at
from member_events e
join organisations o on o.id = e.org_id
where e.event_type in ('removed', 'left')
  and e.target_user_id is not null
  and e.role is not null
  and not exists (select 1 from members m where m.org_id = e.org_id and m.user_id = e.target_user_id)
on conflict (org_id, user_id) do nothing;

-- A member can read the profile of a former member of an organisation they are in.
alter policy profiles_select on atlas.profiles
  using (
    user_id = auth.uid()
    or exists (
      select 1 from members m1
      join members m2 on m2.org_id = m1.org_id
      where m1.user_id = auth.uid() and m2.user_id = atlas.profiles.user_id
    )
    or exists (
      select 1 from members m1
      join former_members f on f.org_id = m1.org_id
      where m1.user_id = auth.uid() and f.user_id = atlas.profiles.user_id
    )
  );

-- ---------------------------------------------------------------------------
-- Internal helpers. Not callable through the API.
-- ---------------------------------------------------------------------------

-- True while the person's latest organisation-scope event for that organisation is a revoke.
create or replace function atlas.has_active_org_revocation(p_user uuid, p_org uuid)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce((
    select e.event_type = 'revoked'
    from platform_access_events e
    where e.user_id = p_user and e.scope = 'organisation' and e.org_id = p_org
    order by e.created_at desc
    limit 1
  ), false);
$$;

-- True while the person's latest platform-scope event is a revoke (sign-in stopped).
create or replace function atlas.has_active_platform_revocation(p_user uuid)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce((
    select e.event_type = 'revoked'
    from platform_access_events e
    where e.user_id = p_user and e.scope = 'platform'
    order by e.created_at desc
    limit 1
  ), false);
$$;

-- The organisations (all of the person's, or just p_org) where they are the only owner: revoking
-- would leave those with no owner. Returns [{orgId, orgName}].
create or replace function atlas.access_blocked_orgs(p_user uuid, p_org uuid)
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object('orgId', o.id, 'orgName', o.name) order by o.name), '[]'::jsonb)
  from members m
  join organisations o on o.id = m.org_id
  where m.user_id = p_user
    and m.role = 'owner'
    and (p_org is null or m.org_id = p_org)
    and not exists (select 1 from members x where x.org_id = m.org_id and x.role = 'owner' and x.user_id <> p_user);
$$;

revoke all on function atlas.has_active_org_revocation(uuid, uuid) from public, anon, authenticated;
revoke all on function atlas.has_active_platform_revocation(uuid) from public, anon, authenticated;
revoke all on function atlas.access_blocked_orgs(uuid, uuid) from public, anon, authenticated;

-- Backstop: no path adds a member back while an organisation revocation stands (an owner adding
-- them directly, a script). The Entra join and invite consumption check first and skip, so this
-- only fires for a direct insert.
create or replace function atlas.refuse_revoked_member()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if atlas.has_active_org_revocation(new.user_id, new.org_id) then
    raise exception 'access to this organisation has been revoked by the platform administrator' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger members_refuse_revoked
  before insert on members
  for each row execute function atlas.refuse_revoked_member();

revoke all on function atlas.refuse_revoked_member() from public, anon, authenticated;

-- The Entra join and invite consumption skip a revoked organisation instead of re-adding the person.
create or replace function atlas.join_entra_org(p_user_id uuid, p_tenant_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org uuid;
  v_inserted int;
begin
  select t.org_id into v_org from org_entra_tenants t where t.tenant_id = p_tenant_id;
  if v_org is null then
    return 'unknown_tenant';
  end if;
  if atlas.has_active_org_revocation(p_user_id, v_org) then
    return 'revoked';
  end if;
  insert into members (org_id, user_id, role, invited_by, joined_at)
  values (v_org, p_user_id, 'viewer', null, now())
  on conflict (org_id, user_id) do nothing;
  get diagnostics v_inserted = row_count;
  return case when v_inserted = 1 then 'joined' else 'already_member' end;
end;
$$;

create or replace function atlas.consume_invites_for_user(p_user_id uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invite record;
begin
  if p_email is null then
    return;
  end if;

  for v_invite in
    select id, org_id, role, invited_by
    from invites
    where email = lower(p_email) and consumed_at is null
    order by created_at
  loop
    -- A revoked organisation's invite stays pending (not consumed) until access is restored.
    if atlas.has_active_org_revocation(p_user_id, v_invite.org_id) then
      continue;
    end if;

    insert into members (org_id, user_id, role, invited_by, joined_at)
    values (v_invite.org_id, p_user_id, v_invite.role, v_invite.invited_by, now())
    on conflict (org_id, user_id) do nothing;

    update invites set consumed_at = now(), consumed_by = p_user_id where id = v_invite.id;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- The five actions. Service role only: the platform-admin-access edge function verifies the
-- caller is a platform admin and passes that person as p_actor; each function checks again.
-- ---------------------------------------------------------------------------

-- What a revoke would touch, shown on the confirmation step. Read-only.
create or replace function atlas.access_impact(p_actor uuid, p_user uuid, p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'access_impact: service role only' using errcode = '42501';
  end if;
  if (select exists (select 1 from platform_admins where user_id = p_actor)) is not true then
    raise exception 'access_impact: platform admin only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'blocked', atlas.access_blocked_orgs(p_user, p_org),
    'blockedPlatform', atlas.access_blocked_orgs(p_user, null),
    'isPlatformAdmin', exists (select 1 from platform_admins where user_id = p_user),
    'isSelf', p_user = p_actor,
    'changes', (select count(*) from commits c where c.author_id = p_user),
    'comments', (select count(*) from comments c where c.author_id = p_user),
    'approvals', (select count(*) from review_verdicts v where v.user_id = p_user and v.verdict = 'approve')
                 + (select count(*) from decisions d where d.decided_by = p_user and d.status = 'accepted')
  );
end;
$$;

create or replace function atlas.revoke_org_access(p_actor uuid, p_user uuid, p_org uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_member members%rowtype;
  v_blocked jsonb;
  v_id uuid := gen_random_uuid();
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'revoke_org_access: service role only' using errcode = '42501';
  end if;
  if (select exists (select 1 from platform_admins where user_id = p_actor)) is not true then
    raise exception 'revoke_org_access: platform admin only' using errcode = '42501';
  end if;
  if p_reason is null or length(btrim(p_reason)) = 0 then
    raise exception 'revoke_org_access: a reason is required' using errcode = '22023';
  end if;
  if p_user = p_actor then
    raise exception 'revoke_org_access: you cannot revoke your own access' using errcode = '42501';
  end if;

  select * into v_member from members where org_id = p_org and user_id = p_user;
  if not found then
    raise exception 'revoke_org_access: that person is not a member of this organisation' using errcode = 'P0002';
  end if;

  v_blocked := atlas.access_blocked_orgs(p_user, p_org);
  if jsonb_array_length(v_blocked) > 0 then
    return jsonb_build_object('status', 'blocked', 'blocked', v_blocked);
  end if;

  insert into platform_access_events
    (id, event_type, scope, user_id, org_id, org_name, user_email, user_name, previous_role, previous_joined_at, reason, actor_id, actor_name)
  values (
    v_id, 'revoked', 'organisation', p_user, p_org,
    (select o.name from organisations o where o.id = p_org),
    (select u.email::text from auth.users u where u.id = p_user),
    (select coalesce(p.display_name, p.handle) from atlas.profiles p where p.user_id = p_user),
    v_member.role, v_member.joined_at, btrim(p_reason), p_actor,
    (select coalesce(p.display_name, p.handle) from atlas.profiles p where p.user_id = p_actor)
  );

  -- Let the membership log (member_events) name the platform admin as the one who removed them.
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  delete from members where org_id = p_org and user_id = p_user;

  return jsonb_build_object('status', 'ok', 'eventId', v_id);
end;
$$;

create or replace function atlas.restore_org_access(p_actor uuid, p_user uuid, p_org uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_last platform_access_events%rowtype;
  v_id uuid := gen_random_uuid();
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'restore_org_access: service role only' using errcode = '42501';
  end if;
  if (select exists (select 1 from platform_admins where user_id = p_actor)) is not true then
    raise exception 'restore_org_access: platform admin only' using errcode = '42501';
  end if;
  if p_reason is null or length(btrim(p_reason)) = 0 then
    raise exception 'restore_org_access: a reason is required' using errcode = '22023';
  end if;

  select * into v_last from platform_access_events
  where user_id = p_user and scope = 'organisation' and org_id = p_org
  order by created_at desc limit 1;
  if not found or v_last.event_type <> 'revoked' then
    return jsonb_build_object('status', 'not_revoked');
  end if;
  if not exists (select 1 from organisations where id = p_org) then
    return jsonb_build_object('status', 'organisation_gone');
  end if;

  insert into platform_access_events
    (id, event_type, scope, user_id, org_id, org_name, user_email, user_name, previous_role, previous_joined_at, reason, actor_id, actor_name)
  values (
    v_id, 'restored', 'organisation', p_user, p_org,
    (select o.name from organisations o where o.id = p_org),
    (select u.email::text from auth.users u where u.id = p_user),
    (select coalesce(p.display_name, p.handle) from atlas.profiles p where p.user_id = p_user),
    v_last.previous_role, v_last.previous_joined_at, btrim(p_reason), p_actor,
    (select coalesce(p.display_name, p.handle) from atlas.profiles p where p.user_id = p_actor)
  );

  insert into members (org_id, user_id, role, invited_by, joined_at)
  values (p_org, p_user, v_last.previous_role, null, v_last.previous_joined_at)
  on conflict (org_id, user_id) do nothing;

  return jsonb_build_object('status', 'ok', 'eventId', v_id);
end;
$$;

-- Records that sign-in was stopped. The edge function bans the account first and undoes the ban
-- if this does not return 'ok'. Also ends every open session.
create or replace function atlas.record_sign_in_stop(p_actor uuid, p_user uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_blocked jsonb;
  v_id uuid := gen_random_uuid();
  v_sessions boolean := true;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'record_sign_in_stop: service role only' using errcode = '42501';
  end if;
  if (select exists (select 1 from platform_admins where user_id = p_actor)) is not true then
    raise exception 'record_sign_in_stop: platform admin only' using errcode = '42501';
  end if;
  if p_reason is null or length(btrim(p_reason)) = 0 then
    raise exception 'record_sign_in_stop: a reason is required' using errcode = '22023';
  end if;
  if p_user = p_actor then
    raise exception 'record_sign_in_stop: you cannot stop your own sign-in' using errcode = '42501';
  end if;
  if exists (select 1 from platform_admins where user_id = p_user) then
    raise exception 'record_sign_in_stop: a platform admin cannot be stopped here' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'record_sign_in_stop: no such person' using errcode = 'P0002';
  end if;
  if atlas.has_active_platform_revocation(p_user) then
    return jsonb_build_object('status', 'already_stopped');
  end if;

  v_blocked := atlas.access_blocked_orgs(p_user, null);
  if jsonb_array_length(v_blocked) > 0 then
    return jsonb_build_object('status', 'blocked', 'blocked', v_blocked);
  end if;

  insert into platform_access_events
    (id, event_type, scope, user_id, user_email, user_name, reason, actor_id, actor_name)
  values (
    v_id, 'revoked', 'platform', p_user,
    (select u.email::text from auth.users u where u.id = p_user),
    (select coalesce(p.display_name, p.handle) from atlas.profiles p where p.user_id = p_user),
    btrim(p_reason), p_actor,
    (select coalesce(p.display_name, p.handle) from atlas.profiles p where p.user_id = p_actor)
  );

  begin
    delete from auth.sessions where user_id = p_user;
  exception when others then
    v_sessions := false;
  end;

  return jsonb_build_object('status', 'ok', 'eventId', v_id, 'sessionsCleared', v_sessions);
end;
$$;

create or replace function atlas.record_sign_in_restore(p_actor uuid, p_user uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'record_sign_in_restore: service role only' using errcode = '42501';
  end if;
  if (select exists (select 1 from platform_admins where user_id = p_actor)) is not true then
    raise exception 'record_sign_in_restore: platform admin only' using errcode = '42501';
  end if;
  if p_reason is null or length(btrim(p_reason)) = 0 then
    raise exception 'record_sign_in_restore: a reason is required' using errcode = '22023';
  end if;
  if not atlas.has_active_platform_revocation(p_user) then
    return jsonb_build_object('status', 'not_stopped');
  end if;

  insert into platform_access_events
    (id, event_type, scope, user_id, user_email, user_name, reason, actor_id, actor_name)
  values (
    v_id, 'restored', 'platform', p_user,
    (select u.email::text from auth.users u where u.id = p_user),
    (select coalesce(p.display_name, p.handle) from atlas.profiles p where p.user_id = p_user),
    btrim(p_reason), p_actor,
    (select coalesce(p.display_name, p.handle) from atlas.profiles p where p.user_id = p_actor)
  );

  return jsonb_build_object('status', 'ok', 'eventId', v_id);
end;
$$;

revoke all on function atlas.access_impact(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function atlas.revoke_org_access(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function atlas.restore_org_access(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function atlas.record_sign_in_stop(uuid, uuid, text) from public, anon, authenticated;
revoke all on function atlas.record_sign_in_restore(uuid, uuid, text) from public, anon, authenticated;
grant execute on function atlas.access_impact(uuid, uuid, uuid) to service_role;
grant execute on function atlas.revoke_org_access(uuid, uuid, uuid, text) to service_role;
grant execute on function atlas.restore_org_access(uuid, uuid, uuid, text) to service_role;
grant execute on function atlas.record_sign_in_stop(uuid, uuid, text) to service_role;
grant execute on function atlas.record_sign_in_restore(uuid, uuid, text) to service_role;
