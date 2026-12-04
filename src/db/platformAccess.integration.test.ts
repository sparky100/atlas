/**
 * Platform-admin access revocation against a real local Supabase
 * (`20261204090000_platform_access_revocation.sql`). The five actions are service-role only: every
 * signed-in caller, including a platform admin and an organisation owner, is refused when calling
 * them directly (the edge function is the only door). Run with `pnpm db:start` then
 * `pnpm test:integration`.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Client } from './client';
import { createServiceRoleClient, createSupabaseClient } from './client';
import { listAccessEvents, listOrgAccessEvents } from './platformAccess';
import { loadEnv } from './env';

const env = loadEnv();
const service = createServiceRoleClient(env);

interface TestUser {
  id: string;
  email: string;
  client: Client;
}

async function createSignedInUser(label: string): Promise<TestUser> {
  const email = `${label}-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  const { data: created, error } = await service.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`createSignedInUser(${label}): ${error.message}`);
  const client = createSupabaseClient(env);
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`createSignedInUser(${label}) sign-in: ${signInError.message}`);
  return { id: created.user.id, email, client };
}

async function makeOrg(owner: TestUser, label: string): Promise<string> {
  const id = randomUUID();
  const { error } = await service.from('organisations').insert({ id, name: `${label} ${id}`, slug: `${label}-${id.slice(0, 8)}`, created_by: owner.id });
  if (error) throw new Error(error.message);
  return id;
}

async function addMember(orgId: string, user: TestUser, role: string, invitedBy: string): Promise<void> {
  const { error } = await service.from('members').insert({ org_id: orgId, user_id: user.id, role, invited_by: invitedBy });
  if (error) throw new Error(error.message);
}

const rpc = (fn: string, args: Record<string, unknown>) => service.schema('atlas').rpc(fn, args);

describe('platform admin access revocation', () => {
  let admin: TestUser;
  let owner: TestUser;
  let second: TestUser;
  let alex: TestUser;
  let stranger: TestUser;
  let orgId: string;
  let otherOrgId: string;

  beforeAll(async () => {
    admin = await createSignedInUser('rev-admin');
    owner = await createSignedInUser('rev-owner');
    second = await createSignedInUser('rev-second');
    alex = await createSignedInUser('rev-alex');
    stranger = await createSignedInUser('rev-stranger');
    const { error } = await service.from('platform_admins').insert({ user_id: admin.id, granted_by: null });
    if (error) throw new Error(error.message);
    orgId = await makeOrg(owner, 'rev-org');
    otherOrgId = await makeOrg(stranger, 'rev-other');
    await addMember(orgId, alex, 'contributor', owner.id);
    await addMember(otherOrgId, alex, 'viewer', stranger.id);
  });

  afterAll(async () => {
    await service.from('platform_admins').delete().eq('user_id', admin.id);
  });

  it('every signed-in caller is refused when calling the actions directly, platform admin and owner included', async () => {
    for (const caller of [admin, owner, alex, stranger]) {
      const { error } = await caller.client.schema('atlas').rpc('revoke_org_access', { p_actor: admin.id, p_user: alex.id, p_org: orgId, p_reason: 'test' });
      expect(error).not.toBeNull();
      const stop = await caller.client.schema('atlas').rpc('record_sign_in_stop', { p_actor: admin.id, p_user: alex.id, p_reason: 'test' });
      expect(stop.error).not.toBeNull();
    }
    const anon = createSupabaseClient(env);
    expect((await anon.schema('atlas').rpc('revoke_org_access', { p_actor: admin.id, p_user: alex.id, p_org: orgId, p_reason: 'test' })).error).not.toBeNull();
  });

  it('refuses an acting person who is not a platform admin, a blank reason, and revoking yourself', async () => {
    expect((await rpc('revoke_org_access', { p_actor: owner.id, p_user: alex.id, p_org: orgId, p_reason: 'test' })).error).not.toBeNull();
    expect((await rpc('revoke_org_access', { p_actor: admin.id, p_user: alex.id, p_org: orgId, p_reason: '   ' })).error).not.toBeNull();
    expect((await rpc('record_sign_in_stop', { p_actor: admin.id, p_user: admin.id, p_reason: 'test' })).error).not.toBeNull();
  });

  it('blocks removing the only owner, in an organisation or from the platform', async () => {
    const one = await rpc('revoke_org_access', { p_actor: admin.id, p_user: owner.id, p_org: orgId, p_reason: 'test' });
    expect((one.data as { status: string }).status).toBe('blocked');
    const all = await rpc('record_sign_in_stop', { p_actor: admin.id, p_user: owner.id, p_reason: 'test' });
    expect((all.data as { status: string }).status).toBe('blocked');
    const { data } = await service.from('members').select('user_id').eq('org_id', orgId).eq('user_id', owner.id);
    expect(data).toHaveLength(1);
  });

  it('removes one organisation, keeps the name readable, refuses re-adding, and restores exactly', async () => {
    const before = await service.from('members').select('role, joined_at').eq('org_id', orgId).eq('user_id', alex.id).single();
    const res = await rpc('revoke_org_access', { p_actor: admin.id, p_user: alex.id, p_org: orgId, p_reason: 'Contract ended' });
    expect((res.data as { status: string }).status).toBe('ok');

    // Gone from that organisation only.
    expect((await service.from('members').select('user_id').eq('org_id', orgId).eq('user_id', alex.id)).data).toHaveLength(0);
    expect((await service.from('members').select('user_id').eq('org_id', otherOrgId).eq('user_id', alex.id)).data).toHaveLength(1);

    // The organisation's owner can still read the removed person's profile (names stay).
    const profile = await owner.client.schema('atlas').from('profiles').select('user_id').eq('user_id', alex.id);
    expect(profile.data).toHaveLength(1);

    // Recorded, and the membership log names the platform admin.
    const events = await service.from('platform_access_events').select('*').eq('user_id', alex.id).eq('org_id', orgId);
    expect(events.data).toHaveLength(1);
    expect((events.data?.[0] as { reason: string; actor_id: string }).reason).toBe('Contract ended');
    const removed = await service.from('member_events').select('actor_id').eq('org_id', orgId).eq('target_user_id', alex.id).eq('event_type', 'removed');
    expect((removed.data?.[0] as { actor_id: string }).actor_id).toBe(admin.id);

    // Cannot be added back while the revoke stands.
    const readd = await service.from('members').insert({ org_id: orgId, user_id: alex.id, role: 'viewer', invited_by: owner.id });
    expect(readd.error).not.toBeNull();

    // Who can read the record: platform admin yes, that organisation's owner yes, an outsider no.
    expect((await listAccessEvents(admin.client)).status).toBe('ok');
    const adminSees = await listAccessEvents(admin.client);
    expect(adminSees.status === 'ok' && adminSees.events.some((e) => e.userId === alex.id)).toBe(true);
    const ownerSees = await listOrgAccessEvents(owner.client, orgId);
    expect(ownerSees.status === 'ok' && ownerSees.events.length).toBe(1);
    const strangerSees = await listAccessEvents(stranger.client);
    expect(strangerSees.status === 'ok' && strangerSees.events.some((e) => e.userId === alex.id)).toBe(false);

    // Restore puts back the same role and join date, as a new event.
    const back = await rpc('restore_org_access', { p_actor: admin.id, p_user: alex.id, p_org: orgId, p_reason: 'Back on the project' });
    expect((back.data as { status: string }).status).toBe('ok');
    const after = await service.from('members').select('role, joined_at').eq('org_id', orgId).eq('user_id', alex.id).single();
    expect(after.data).toEqual(before.data);
    expect((await service.from('platform_access_events').select('id').eq('user_id', alex.id).eq('org_id', orgId)).data).toHaveLength(2);
    const again = await rpc('restore_org_access', { p_actor: admin.id, p_user: alex.id, p_org: orgId, p_reason: 'Again' });
    expect((again.data as { status: string }).status).toBe('not_revoked');
  });

  it('the record is append-only', async () => {
    const { error } = await service.from('platform_access_events').update({ reason: 'edited' }).eq('user_id', alex.id);
    expect(error).not.toBeNull();
    const del = await service.from('platform_access_events').delete().eq('user_id', alex.id);
    expect(del.error).not.toBeNull();
  });

  it('records stopping and restoring sign-in, and never stops a platform admin', async () => {
    const stop = await rpc('record_sign_in_stop', { p_actor: admin.id, p_user: second.id, p_reason: 'Shared sign-in' });
    expect((stop.data as { status: string }).status).toBe('ok');
    const twice = await rpc('record_sign_in_stop', { p_actor: admin.id, p_user: second.id, p_reason: 'Shared sign-in' });
    expect((twice.data as { status: string }).status).toBe('already_stopped');
    const restore = await rpc('record_sign_in_restore', { p_actor: admin.id, p_user: second.id, p_reason: 'Sorted' });
    expect((restore.data as { status: string }).status).toBe('ok');
    const notStopped = await rpc('record_sign_in_restore', { p_actor: admin.id, p_user: second.id, p_reason: 'Sorted' });
    expect((notStopped.data as { status: string }).status).toBe('not_stopped');
    expect((await rpc('record_sign_in_stop', { p_actor: admin.id, p_user: admin.id, p_reason: 'x' })).error).not.toBeNull();
  });

  it('impact reports counts and the sole-owner block, and refuses a non-admin actor', async () => {
    const ok = await rpc('access_impact', { p_actor: admin.id, p_user: owner.id, p_org: null });
    const impact = ok.data as { blockedPlatform: unknown[]; isPlatformAdmin: boolean };
    expect(impact.blockedPlatform.length).toBeGreaterThan(0);
    expect(impact.isPlatformAdmin).toBe(false);
    expect((await rpc('access_impact', { p_actor: owner.id, p_user: alex.id, p_org: null })).error).not.toBeNull();
  });
});
