/**
 * Portfolio's Health view (proposals/home-three-lenses, step 2): today's My work "Health findings", shown beside the application table. Seeds one system that supports no capability, then drives the real UI at desktop and phone widths.
 */
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import type { CommitEnvelope } from '../src/contracts/delta';
import { getMainBranch } from '../src/db/branches';
import { commitToBranch } from '../src/db/commits';
import { createSupabaseClient } from '../src/db/client';
import { createModel } from '../src/db/models';
import { createOrganisation } from '../src/db/organisations';
import { loadEnv } from '../src/db/env';

test('portfolio: Health view lists findings with a way to act, links to Problems, and Applications brings the table back (1280 and 390)', async ({ page }) => {
  const env = loadEnv();
  const email = `porthealth-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;

  await page.goto('/sign-in');
  await page.getByText("Don't have an account? Create one").click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Your organisations' })).toBeVisible();

  const signedIn = createSupabaseClient(env);
  const { error: signInError } = await signedIn.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`fixture sign-in: ${signInError.message}`);
  const { data: userData } = await signedIn.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) throw new Error('fixture: no signed-in user');

  const orgId = randomUUID();
  const orgSlug = `porthealth-${orgId.slice(0, 8)}`;
  await createOrganisation(signedIn, { id: orgId, name: 'Health Test Org', slug: orgSlug, createdBy: userId });
  const modelId = randomUUID();
  const modelSlug = `porthealth-model-${modelId.slice(0, 8)}`;
  await createModel(signedIn, { id: modelId, orgId, name: 'Health Test Model', slug: modelSlug, createdBy: userId });

  const main = await getMainBranch(signedIn, modelId);
  if (!main) throw new Error('main branch was not auto-created');
  const sourceId = randomUUID();
  const { error: sourceError } = await signedIn.from('sources').insert({ id: sourceId, org_id: orgId, model_id: modelId, kind: 'manual', name: 'Seed', user_id: userId, created_by: userId });
  if (sourceError) throw new Error(`seed source: ${sourceError.message}`);

  const sysId = randomUUID();
  const envelope: CommitEnvelope = {
    id: randomUUID(),
    branchId: main.id,
    parentCommitId: main.head_commit_id,
    mergedBranchHeadCommitId: null,
    kind: 'manual',
    title: 'seed one unlinked system',
    body: null,
    deltas: [{ kind: 'element.create', id: randomUUID(), elementId: sysId, elementType: 'system', name: 'Orphan Billing Tool', parentId: null, attributes: { lifecycleStatus: 'active', isExternal: false }, sourceId, confidence: 1 }],
  };
  const seeded = await commitToBranch(signedIn, { modelId, branchId: main.id, expectedHeadCommitId: main.head_commit_id, envelope });
  if (!seeded.ok) throw new Error(`seeding: ${seeded.message}`);

  for (const size of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await page.goto(`/o/${orgSlug}/m/${modelSlug}/portfolio`);

    // The application table is the default; Health is one click away.
    const toggle = page.getByRole('group', { name: 'Portfolio view' });
    await expect(toggle.getByRole('button', { name: 'Applications' })).toHaveAttribute('aria-pressed', 'true');
    await toggle.getByRole('button', { name: 'Health' }).click();
    await expect(toggle.getByRole('button', { name: 'Health' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/view=health/);

    await expect(page.getByRole('heading', { name: 'Health findings' })).toBeVisible();
    await expect(page.getByText(/1 system not linked to a capability/)).toBeVisible();
    // The model-quality finding says where capability weakness lives.
    await expect(page.getByRole('link', { name: 'Where capabilities are weak is on the capability map →' })).toBeVisible();
    // No sideways scroll on the phone.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await toggle.getByRole('button', { name: 'Applications' }).click();
    await expect(page).not.toHaveURL(/view=health/);
    await expect(page.getByRole('heading', { name: 'Health findings' })).toHaveCount(0);
  }

  // The link from Health lands on the capability map's Problems view, which links back to Health.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/o/${orgSlug}/m/${modelSlug}/portfolio?view=health`);
  await page.getByRole('link', { name: 'Where capabilities are weak is on the capability map →' }).click();
  await expect(page).toHaveURL(/capability-map\?.*layout=problems/);
});
