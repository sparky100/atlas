/**
 * Integration tests for `atlas.remove_decision_concern` and
 * `decision_scope_removals`
 * (`supabase/migrations/20261214180000_decision_scope_removals.sql`) against a
 * real local Supabase: the round trip (the link goes, the record stays), who
 * may do it (contributor yes, viewer no), that a signed-in user from a
 * DIFFERENT organisation can neither call it nor read the record, that it
 * refuses once the decision is no longer proposed, that it only removes an
 * element that is in the scope, and that the record can never be edited or
 * deleted by a client.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Client } from './client';
import { createServiceRoleClient, createSupabaseClient } from './client';
import { cancelDecision, createDecision, createDecisionLink, listDecisionLinksForDecision } from './decisions';
import { listScopeRemovalsForDecision, removeDecisionConcern } from './decisionScopeRemovals';
import { loadEnv } from './env';
import { createModel } from './models';
import { createOrganisation } from './organisations';

const env = loadEnv();
const service = createServiceRoleClient(env);

interface TestUser {
  id: string;
  client: Client;
}

async function createSignedInUser(label: string): Promise<TestUser> {
  const email = `${label}-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  const { data: created, error: createError } = await service.auth.admin.createUser({ email, password, email_confirm: true });
  if (createError) throw new Error(`createSignedInUser(${label}): ${createError.message}`);
  const signIn = createSupabaseClient(env);
  const { error: signInError } = await signIn.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`createSignedInUser(${label}) sign-in: ${signInError.message}`);
  return { id: created.user.id, client: signIn };
}

describe('remove_decision_concern against a real local Supabase', () => {
  let alice: TestUser; // owner
  let outsider: TestUser; // owner of a different organisation
  let orgId: string;
  let modelId: string;

  beforeAll(async () => {
    alice = await createSignedInUser('scope-alice');
    outsider = await createSignedInUser('scope-outsider');
    orgId = randomUUID();
    await createOrganisation(alice.client, { id: orgId, name: 'Scope Org', slug: `scope-${orgId.slice(0, 8)}`, createdBy: alice.id });
    modelId = randomUUID();
    await createModel(alice.client, { id: modelId, orgId, name: 'Scope Model', slug: `scope-model-${modelId.slice(0, 8)}`, createdBy: alice.id });
    const otherOrg = randomUUID();
    await createOrganisation(outsider.client, { id: otherOrg, name: 'Other Org', slug: `other-${otherOrg.slice(0, 8)}`, createdBy: outsider.id });
  });

  afterAll(async () => {
    await service.auth.admin.deleteUser(alice.id);
    await service.auth.admin.deleteUser(outsider.id);
  });

  async function seed(): Promise<{ decisionId: string; keep: string; leave: string }> {
    const decision = await createDecision(alice.client, { id: randomUUID(), orgId, modelId, title: 'Scope decision', statement: 'context', ownerId: alice.id, createdBy: alice.id });
    const keep = randomUUID();
    const leave = randomUUID();
    await createDecisionLink(alice.client, { decisionId: decision.id, linkedType: 'element', linkedId: keep, createdBy: alice.id });
    await createDecisionLink(alice.client, { decisionId: decision.id, linkedType: 'element', linkedId: leave, createdBy: alice.id });
    return { decisionId: decision.id, keep, leave };
  }

  it('takes one element out of the scope and records who and when', async () => {
    const { decisionId, keep, leave } = await seed();
    await removeDecisionConcern(alice.client, decisionId, leave);
    const links = await listDecisionLinksForDecision(alice.client, decisionId);
    expect(links.map((l) => l.linked_id)).toEqual([keep]);
    const removals = await listScopeRemovalsForDecision(alice.client, decisionId);
    expect(removals).toHaveLength(1);
    expect(removals[0]).toMatchObject({ decisionId, elementId: leave, removedBy: alice.id });
  });

  it('a contributor can remove; a viewer cannot', async () => {
    const { decisionId, leave } = await seed();
    const bob = await createSignedInUser('scope-bob');
    await alice.client.from('members').insert({ org_id: orgId, user_id: bob.id, role: 'contributor', invited_by: alice.id });
    const carol = await createSignedInUser('scope-carol');
    await alice.client.from('members').insert({ org_id: orgId, user_id: carol.id, role: 'viewer', invited_by: alice.id });
    await expect(removeDecisionConcern(carol.client, decisionId, leave)).rejects.toThrow();
    expect(await listDecisionLinksForDecision(alice.client, decisionId)).toHaveLength(2);
    await removeDecisionConcern(bob.client, decisionId, leave);
    expect(await listDecisionLinksForDecision(alice.client, decisionId)).toHaveLength(1);
    // A viewer can still read what was recorded.
    expect(await listScopeRemovalsForDecision(carol.client, decisionId)).toHaveLength(1);
    await service.auth.admin.deleteUser(bob.id);
    await service.auth.admin.deleteUser(carol.id);
  });

  it('a signed-in user from a different organisation can neither remove nor read', async () => {
    const { decisionId, leave } = await seed();
    await expect(removeDecisionConcern(outsider.client, decisionId, leave)).rejects.toThrow();
    expect(await listDecisionLinksForDecision(alice.client, decisionId)).toHaveLength(2);
    await removeDecisionConcern(alice.client, decisionId, leave);
    expect(await listScopeRemovalsForDecision(outsider.client, decisionId)).toEqual([]);
  });

  it('refuses once the decision is no longer proposed, and for an element that is not in the scope', async () => {
    const { decisionId, leave } = await seed();
    await expect(removeDecisionConcern(alice.client, decisionId, randomUUID())).rejects.toThrow(/not in the decision/);
    await cancelDecision(alice.client, decisionId, 'No longer needed');
    await expect(removeDecisionConcern(alice.client, decisionId, leave)).rejects.toThrow(/only a proposed decision/);
    expect(await listDecisionLinksForDecision(alice.client, decisionId)).toHaveLength(2);
  });

  it('never lets a client write, edit or delete the record directly', async () => {
    const { decisionId, leave } = await seed();
    await removeDecisionConcern(alice.client, decisionId, leave);
    const insert = await alice.client.from('decision_scope_removals').insert({ decision_id: decisionId, element_id: randomUUID(), removed_by: alice.id });
    expect(insert.error).not.toBeNull();
    const update = await alice.client.from('decision_scope_removals').update({ removed_by: randomUUID() }).eq('decision_id', decisionId).select();
    expect(update.data ?? []).toEqual([]);
    const del = await alice.client.from('decision_scope_removals').delete().eq('decision_id', decisionId).select();
    expect(del.data ?? []).toEqual([]);
    expect(await listScopeRemovalsForDecision(alice.client, decisionId)).toHaveLength(1);
    // And the function cannot be called without signing in.
    const anon = createSupabaseClient(env);
    const { error } = await anon.schema('atlas').rpc('remove_decision_concern', { p_decision_id: decisionId, p_element_id: leave });
    expect(error).not.toBeNull();
  });
});
