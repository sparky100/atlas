/**
 * What Home used to do, now elsewhere (proposals/home-three-lenses, step 4a): search and Add application on Portfolio, Get started and Model settings on the capability map, Mine on Decisions and Changes, What changed on History, and a start page that defaults to the capability map and can be Portfolio or Projects.
 */
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { openPortfolioMenu, openAddApplication } from './fixtures/goldenPath';
import type { CommitEnvelope } from '../src/contracts/delta';
import { getMainBranch } from '../src/db/branches';
import { commitToBranch } from '../src/db/commits';
import { createSupabaseClient } from '../src/db/client';
import { createModel } from '../src/db/models';
import { createOrganisation } from '../src/db/organisations';
import { loadEnv } from '../src/db/env';

test('what Home did now lives on Portfolio, the capability map, Decisions, Changes and History; the start page opens the capability map and can be changed (1280 and 390)', async ({ page }) => {
  const env = loadEnv();
  const email = `homemoves-${randomUUID()}@example.test`;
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
  const orgSlug = `homemoves-${orgId.slice(0, 8)}`;
  await createOrganisation(signedIn, { id: orgId, name: 'Home Moves Test Org', slug: orgSlug, createdBy: userId });
  const modelId = randomUUID();
  const modelSlug = `homemoves-model-${modelId.slice(0, 8)}`;
  await createModel(signedIn, { id: modelId, orgId, name: 'Home Moves Test Model', slug: modelSlug, createdBy: userId });

  const main = await getMainBranch(signedIn, modelId);
  if (!main) throw new Error('main branch was not auto-created');
  const sourceId = randomUUID();
  const { error: sourceError } = await signedIn.from('sources').insert({ id: sourceId, org_id: orgId, model_id: modelId, kind: 'manual', name: 'Seed', user_id: userId, created_by: userId });
  if (sourceError) throw new Error(`seed source: ${sourceError.message}`);

  const capId = randomUUID();
  const envelope: CommitEnvelope = {
    id: randomUUID(),
    branchId: main.id,
    parentCommitId: main.head_commit_id,
    mergedBranchHeadCommitId: null,
    kind: 'manual',
    title: 'seed one capability',
    body: null,
    deltas: [{ kind: 'element.create', id: randomUUID(), elementId: capId, elementType: 'capability', name: 'Connections', parentId: null, attributes: {}, sourceId, confidence: 1 }],
  };
  const seeded = await commitToBranch(signedIn, { modelId, branchId: main.id, expectedHeadCommitId: main.head_commit_id, envelope });
  if (!seeded.ok) throw new Error(`seeding: ${seeded.message}`);
  const base = `/o/${orgSlug}/m/${modelSlug}`;

  for (const size of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);

    // Opening the model goes to the capability map unless another page was chosen.
    await page.goto(`${base}/start`);
    await expect(page).toHaveURL(/\/capability-map$/);
    // Get started and Model settings are on the capability map now (this person owns the organisation).
    await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Model settings' })).toBeVisible();
    await page.getByRole('link', { name: 'Add application' }).click();
    await expect(page).toHaveURL(/\/portfolio\?.*add=system/);

    // Search and Add application are on Portfolio, ready to add, with the dashboard link beside them.
    await openAddApplication(page);
    await expect(page.getByPlaceholder('Search or create a capability, system, or actor…')).toBeVisible();
    await openPortfolioMenu(page);
    await expect(page.getByTestId('portfolio-dashboard-link')).toBeVisible();

    // On a phone the views, filters and exports are behind one button, so the list is near the top.
    if (size.width < 768) {
      const controls = page.getByRole('button', { name: 'Views and filters' });
      await expect(controls).toBeVisible();
      await expect(page.getByRole('button', { name: 'Save as report…' })).toHaveCount(0);
      await controls.click();
      await expect(page.getByRole('button', { name: 'Save as report…' })).toBeVisible();
    }

    // Mine on Decisions and Changes.
    await page.goto(`${base}/decisions`);
    await page.getByRole('group', { name: 'Whose decisions' }).getByRole('button', { name: 'Mine' }).click();
    await expect(page).toHaveURL(/who=mine/);
    await page.goto(`${base}/changes`);
    await page.getByRole('group', { name: 'Whose changes' }).getByRole('button', { name: 'Mine' }).click();
    await expect(page).toHaveURL(/who=mine/);

    // What changed is on History, and shows the seed.
    await page.goto(`${base}/versions`);
    await expect(page.getByRole('heading', { name: 'What changed' })).toBeVisible();
    await expect(page.getByTestId('recent-activity').getByText('seed one capability')).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  }

  // Choosing Portfolio as the start page makes opening the model go there.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/portfolio`);
  await openPortfolioMenu(page);
  await page.getByRole('button', { name: 'Make this my start page' }).click();
  await expect(page.getByText('This is your start page')).toBeVisible();
  await page.goto(`${base}/start`);
  await expect(page).toHaveURL(/\/portfolio$/);
  // Projects can be chosen too.
  await page.goto(`${base}/projects`);
  await openPortfolioMenu(page);
  await page.getByRole('button', { name: 'Make this my start page' }).click();
  await page.goto(`${base}/start`);
  await expect(page).toHaveURL(/\/projects$/);
});
