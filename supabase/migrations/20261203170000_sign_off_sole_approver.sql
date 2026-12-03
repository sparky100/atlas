-- Sign-off follows rule P2 (CLAUDE.md): the person who froze a decision pack
-- may not sign it, UNLESS they are the only owner or architect in the
-- organisation. Before this, the only exemption was the `is_personal` flag
-- ("Just me" organisations), so a sole owner of any other organisation could
-- not sign their own pack, and removing the "Just me" sign-up choice would
-- have left every solo user stuck. The flag column stays; it is no longer read here.
--
-- The sign-off row already records who (decided_by) and when (decided_at),
-- and the pack records frozen_by, so a self-sign by a sole approver is
-- visible with names and dates.
--
-- Advisor discipline (rule 9): same invoker trigger function replaced in
-- place. No SECURITY DEFINER, no new table, column, policy or grant;
-- search_path stays set and execute stays revoked from everyone.

create or replace function atlas.set_decision_approval_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_pack decision_packs;
  v_latest integer;
  v_approvers integer;
  v_sole boolean;
begin
  -- Read through the caller's own RLS: a user from another organisation sees no pack.
  select * into v_pack from decision_packs where id = new.pack_id;
  if v_pack.id is null then
    raise exception 'sign_off_decision_pack: pack % not found', new.pack_id using errcode = '22023';
  end if;
  select max(version) into v_latest from decision_packs where decision_id = v_pack.decision_id;
  if v_pack.version <> v_latest then
    raise exception 'sign_off_decision_pack: version % is not the latest (version %); sign the latest pack', v_pack.version, v_latest using errcode = '22023';
  end if;
  if v_pack.frozen_by = auth.uid() then
    select count(*) into v_approvers from members m where m.org_id = v_pack.org_id and m.role in ('owner', 'architect');
    select exists (select 1 from members m where m.org_id = v_pack.org_id and m.user_id = auth.uid() and m.role in ('owner', 'architect')) into v_sole;
    if v_approvers <> 1 or v_sole is not true then
      raise exception 'sign_off_decision_pack: the person who froze a pack cannot sign it' using errcode = '42501';
    end if;
  end if;
  new.org_id := v_pack.org_id;
  new.decision_id := v_pack.decision_id;
  new.decided_by := auth.uid();
  new.decided_at := now();
  return new;
end;
$$;

revoke all on function atlas.set_decision_approval_fields() from public, anon, authenticated;
