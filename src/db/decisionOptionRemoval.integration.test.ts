import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Client } from './client';
import { createServiceRoleClient, createSupabaseClient } from './client';
import { chooseDecisionOption, createDecision } from './decisions';
import { createDecisionOption, listDecisionOptions, listDecisionOptionsForModel, removeDecisionOption, restoreDecisionOption } from './decisionOptions';
import { upsertDecisionRating } from './decisionRatings';
import { loadEnv } from './env';
import { createModel } from './models';
import { createOrganisation } from './organisations';

const env = loadEnv();
const service = createServiceRoleClient(env);

interface User { id: string; client: Client }

async function signedIn(label: string): Promise<User> {
  const email = `option-removal-${label}-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw new Error(created.error.message);
  const client = createSupabaseClient(env);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw new Error(signIn.error.message);
  return { id: created.data.user.id, client };
}

describe('remove and restore an option, real database and RLS', () => {
  let owner: User;
  let contributor: User;
  let otherContributor: User;
  let viewer: User;
  let outsider: User;
  let orgId: string;
  let otherOrgId: string;
  let modelId: string;
  let decisionId: string;
  const users: User[] = [];

  async function invite(user: User, role: 'contributor' | 'viewer'): Promise<void> {
    const { error } = await owner.client.from('members').insert({ org_id: orgId, user_id: user.id, role, invited_by: owner.id });
    if (error) throw new Error(`inviting ${role}: ${error.message}`);
  }

  async function newOption(by: User, title: string) {
    return createDecisionOption(by.client, { decisionId, title, createdBy: by.id });
  }

  beforeAll(async () => {
    owner = await signedIn('owner');
    contributor = await signedIn('contributor');
    otherContributor = await signedIn('other-contributor');
    viewer = await signedIn('viewer');
    outsider = await signedIn('outsider');
    users.push(owner, contributor, otherContributor, viewer, outsider);
    orgId = randomUUID();
    await createOrganisation(owner.client, { id: orgId, name: 'Removal Org', slug: `removal-${orgId.slice(0, 8)}`, createdBy: owner.id });
    await invite(contributor, 'contributor');
    await invite(otherContributor, 'contributor');
    await invite(viewer, 'viewer');
    otherOrgId = randomUUID();
    await createOrganisation(outsider.client, { id: otherOrgId, name: 'Other Org', slug: `other-${otherOrgId.slice(0, 8)}`, createdBy: outsider.id });
    modelId = randomUUID();
    await createModel(owner.client, { id: modelId, orgId, name: 'Removal Model', slug: `removal-model-${modelId.slice(0, 8)}`, createdBy: owner.id });
    decisionId = (await createDecision(owner.client, { id: randomUUID(), orgId, modelId, title: 'What to replace?', statement: 'Test.', ownerId: owner.id, createdBy: owner.id })).id;
  });

  afterAll(async () => {
    await service.from('organisations').delete().in('id', [orgId, otherOrgId]);
    for (const u of users) await service.auth.admin.deleteUser(u.id);
  });

  it('removes an option without deleting it, stamps who and when, and restores it with its ratings', async () => {
    const option = await newOption(contributor, 'Use Salesforce');
    await upsertDecisionRating(contributor.client, { decisionId, branchId: null, optionId: option.id, criterion: 'timing', level: 'favourable', note: 'quick', ratedBy: contributor.id });

    const removed = await removeDecisionOption(contributor.client, option.id, contributor.id, '  Already ruled out  ');
    expect(removed.removed_at).not.toBeNull();
    expect(removed.removed_by).toBe(contributor.id);
    expect(removed.removed_reason).toBe('Already ruled out');

    // Left out of the ordinary lists, still there when the decision page asks for it.
    expect((await listDecisionOptions(owner.client, decisionId)).map((o) => o.id)).not.toContain(option.id);
    expect((await listDecisionOptionsForModel(owner.client, modelId)).map((o) => o.id)).not.toContain(option.id);
    expect((await listDecisionOptions(owner.client, decisionId, { includeRemoved: true })).map((o) => o.id)).toContain(option.id);

    const restored = await restoreDecisionOption(contributor.client, option.id, contributor.id);
    expect(restored.removed_at).toBeNull();
    expect(restored.removed_by).toBeNull();
    expect(restored.removed_reason).toBeNull();
    const { data: ratings, error: ratingsError } = await owner.client.from('decision_option_ratings').select('criterion').eq('option_id', option.id);
    expect(ratingsError).toBeNull();
    expect(ratings).toEqual([{ criterion: 'timing' }]);
  });

  it('cannot fake who removed it or when, and cannot edit the removal details on a standing option', async () => {
    const option = await newOption(owner, 'Fake stamp');
    const { data, error } = await owner.client.from('decision_options')
      .update({ removed_at: '2001-01-01T00:00:00Z', removed_by: randomUUID(), updated_by: owner.id }).eq('id', option.id).select('*').single();
    expect(error).toBeNull();
    expect(data?.removed_by).toBe(owner.id);
    expect(new Date(data?.removed_at as string).getFullYear()).toBeGreaterThan(2020);
    await restoreDecisionOption(owner.client, option.id, owner.id);
    const { error: editError } = await owner.client.from('decision_options').update({ removed_reason: 'sneaky', updated_by: owner.id }).eq('id', option.id);
    expect(editError).not.toBeNull();
  });

  it('lets a contributor remove only an option they added; an owner can remove any', async () => {
    const theirs = await newOption(otherContributor, 'Someone else added this');
    await expect(removeDecisionOption(contributor.client, theirs.id, contributor.id)).rejects.toThrow();
    expect((await listDecisionOptions(owner.client, decisionId)).map((o) => o.id)).toContain(theirs.id);
    await expect(removeDecisionOption(owner.client, theirs.id, owner.id, 'duplicate')).resolves.toMatchObject({ removed_by: owner.id });
    // A contributor cannot restore an option they did not add either.
    await expect(restoreDecisionOption(contributor.client, theirs.id, contributor.id)).rejects.toThrow();
    await expect(restoreDecisionOption(owner.client, theirs.id, owner.id)).resolves.toMatchObject({ removed_at: null });
  });

  it('refuses a viewer, and a signed-in user from a different organisation', async () => {
    const option = await newOption(owner, 'Boundary check');
    await expect(removeDecisionOption(viewer.client, option.id, viewer.id)).rejects.toThrow();
    await expect(removeDecisionOption(outsider.client, option.id, outsider.id)).rejects.toThrow();
    const removed = await removeDecisionOption(owner.client, option.id, owner.id);
    await expect(restoreDecisionOption(viewer.client, removed.id, viewer.id)).rejects.toThrow();
    await expect(restoreDecisionOption(outsider.client, removed.id, outsider.id)).rejects.toThrow();
    expect((await listDecisionOptions(owner.client, decisionId, { includeRemoved: true })).find((o) => o.id === option.id)?.removed_at).not.toBeNull();
    // Also not directly through the table.
    const { data } = await outsider.client.from('decision_options').update({ removed_at: null, updated_by: outsider.id }).eq('id', option.id).select('id');
    expect(data ?? []).toHaveLength(0);
  });

  it('refuses to remove "Stay as we are", and refuses to choose a removed option', async () => {
    const baseline = await createDecisionOption(owner.client, { decisionId, title: 'Stay as we are', approach: 'no_change', createdBy: owner.id });
    const { error: baselineError } = await service.from('decisions').update({ baseline_option_id: baseline.id }).eq('id', decisionId);
    if (baselineError) throw new Error(baselineError.message);
    await expect(removeDecisionOption(owner.client, baseline.id, owner.id)).rejects.toThrow(/Stay as we are/);

    const removable = await newOption(owner, 'Removed then chosen');
    await removeDecisionOption(owner.client, removable.id, owner.id);
    await expect(chooseDecisionOption(owner.client, decisionId, removable.id, 'trying to choose a removed option')).rejects.toThrow(/removed/);
    await restoreDecisionOption(owner.client, removable.id, owner.id);
    await expect(chooseDecisionOption(owner.client, decisionId, removable.id, 'restored, so now it can be chosen')).resolves.toMatchObject({ status: 'accepted', chosen_option_id: removable.id });
  });

  it('refuses to remove the chosen option, or any option once the decision is decided', async () => {
    const [chosen] = (await listDecisionOptions(owner.client, decisionId)).filter((o) => o.title === 'Removed then chosen');
    if (!chosen) throw new Error('chosen option missing');
    await expect(removeDecisionOption(owner.client, chosen.id, owner.id)).rejects.toThrow();
    const other = (await listDecisionOptions(owner.client, decisionId)).find((o) => o.id !== chosen.id && o.removed_at === null);
    if (!other) throw new Error('other option missing');
    await expect(removeDecisionOption(owner.client, other.id, owner.id)).rejects.toThrow();
  });
});
