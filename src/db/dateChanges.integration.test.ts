/**
 * Integration tests for `date_changes`
 * (`supabase/migrations/20261212090000_date_changes.sql`) against a real local
 * Supabase: the round trip (a date move is recorded with from, to, who), that a
 * save which moves nothing records nothing, that a signed-in user from a
 * DIFFERENT organisation cannot read the history, and that nobody can write,
 * change or delete it through the API.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createChangeBranch, getMainBranch, updateBranchMetadata } from './branches';
import type { Client } from './client';
import { createServiceRoleClient, createSupabaseClient } from './client';
import { listDateChanges } from './dateChanges';
import { loadEnv } from './env';
import { createModel } from './models';
import { createOrganisation } from './organisations';
import { createProject, updateProject } from './projects';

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

describe('date_changes against a real local Supabase', () => {
  let alice: TestUser; // owner
  let outsider: TestUser; // owner of a different organisation
  let orgId: string;
  let modelId: string;

  beforeAll(async () => {
    alice = await createSignedInUser('dates-alice');
    outsider = await createSignedInUser('dates-outsider');
    orgId = randomUUID();
    await createOrganisation(alice.client, { id: orgId, name: 'Dates Org', slug: `dates-${orgId.slice(0, 8)}`, createdBy: alice.id });
    modelId = randomUUID();
    await createModel(alice.client, { id: modelId, orgId, name: 'Dates Model', slug: `dates-model-${modelId.slice(0, 8)}`, createdBy: alice.id });
    const otherOrg = randomUUID();
    await createOrganisation(outsider.client, { id: otherOrg, name: 'Other Org', slug: `other-${otherOrg.slice(0, 8)}`, createdBy: outsider.id });
  });

  afterAll(async () => {
    await service.auth.admin.deleteUser(alice.id);
    await service.auth.admin.deleteUser(outsider.id);
  });

  it('records a project date move with from, to and who, and nothing for a save that moves nothing', async () => {
    const project = await createProject(alice.client, { id: randomUUID(), orgId, modelId, title: 'Dated project', purpose: 'Need.', ownerId: alice.id, createdBy: alice.id, startDate: '2027-01-01', targetDate: '2027-06-30' });
    expect(await listDateChanges(alice.client, project.id)).toEqual([]);
    await updateProject(alice.client, project.id, { targetDate: '2027-09-30' });
    await updateProject(alice.client, project.id, { targetDate: '2027-09-30', title: 'Dated project, renamed' });
    const moves = await listDateChanges(alice.client, project.id);
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ subjectType: 'project', field: 'target_date', oldValue: '2027-06-30', newValue: '2027-09-30', changedBy: alice.id });
    await updateProject(alice.client, project.id, { startDate: null });
    const afterClear = await listDateChanges(alice.client, project.id);
    expect(afterClear).toHaveLength(2);
    expect(afterClear.find((m) => m.field === 'start_date')).toMatchObject({ oldValue: '2027-01-01', newValue: null });
  });

  it('records a change date move', async () => {
    const main = await getMainBranch(alice.client, modelId);
    if (!main?.head_commit_id) throw new Error('main branch not found');
    const change = await createChangeBranch(alice.client, { id: randomUUID(), orgId, modelId, name: `dated-change-${randomUUID().slice(0, 8)}`, createdBy: alice.id, intent: 'propose', targetDate: '2027-03-01', mainHeadCommitId: main.head_commit_id });
    await updateBranchMetadata(alice.client, change.id, { targetDate: '2027-04-01' });
    const moves = await listDateChanges(alice.client, change.id);
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ subjectType: 'change', field: 'target_date', oldValue: '2027-03-01', newValue: '2027-04-01', changedBy: alice.id });
  });

  it('is invisible to a signed-in user from a different organisation', async () => {
    const project = await createProject(alice.client, { id: randomUUID(), orgId, modelId, title: 'Hidden dates', purpose: 'Need.', ownerId: alice.id, createdBy: alice.id, targetDate: '2027-06-30' });
    await updateProject(alice.client, project.id, { targetDate: '2027-07-31' });
    expect(await listDateChanges(alice.client, project.id)).toHaveLength(1);
    expect(await listDateChanges(outsider.client, project.id)).toEqual([]);
  });

  it('cannot be written, changed or deleted through the API', async () => {
    const project = await createProject(alice.client, { id: randomUUID(), orgId, modelId, title: 'Locked history', purpose: 'Need.', ownerId: alice.id, createdBy: alice.id, targetDate: '2027-06-30' });
    await updateProject(alice.client, project.id, { targetDate: '2027-07-31' });
    const [move] = await listDateChanges(alice.client, project.id);
    if (!move) throw new Error('expected a recorded move');
    const insert = await alice.client.from('date_changes').insert({ org_id: orgId, model_id: modelId, subject_type: 'project', subject_id: project.id, field: 'target_date', old_value: null, new_value: '2030-01-01' });
    expect(insert.error).not.toBeNull();
    const update = await alice.client.from('date_changes').update({ new_value: '2030-01-01' }).eq('id', move.id);
    expect(update.error).not.toBeNull();
    const del = await alice.client.from('date_changes').delete().eq('id', move.id);
    expect(del.error).not.toBeNull();
    expect(await listDateChanges(alice.client, project.id)).toHaveLength(1);
    const rpc = await alice.client.schema('atlas').rpc('record_date_change');
    expect(rpc.error).not.toBeNull();
  });
});
