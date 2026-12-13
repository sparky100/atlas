/**
 * The capability map's Problems view (proposals/home-three-lenses, step 1): today's Home "Where to focus", shown beside List and Whole map. Seeds two capabilities (one with a retiring system and no replacement, one with no system at all) from Node, then drives the real UI at desktop and phone widths.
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

test('capability map: Problems view lists weak capabilities with a Start a project link, and List brings the map back (1280 and 390)', async ({ page }) => {
  const env = loadEnv();
  const email = `capproblems-${randomUUID()}@example.test`;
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
  const orgSlug = `capproblems-${orgId.slice(0, 8)}`;
  await createOrganisation(signedIn, { id: orgId, name: 'Problems Test Org', slug: orgSlug, createdBy: userId });
  const modelId = randomUUID();
  const modelSlug = `capproblems-model-${modelId.slice(0, 8)}`;
  await createModel(signedIn, { id: modelId, orgId, name: 'Problems Test Model', slug: modelSlug, createdBy: userId });

  const main = await getMainBranch(signedIn, modelId);
  if (!main) throw new Error('main branch was not auto-created');
  const sourceId = randomUUID();
  const { error: sourceError } = await signedIn.from('sources').insert({ id: sourceId, org_id: orgId, model_id: modelId, kind: 'manual', name: 'Seed', user_id: userId, created_by: userId });
  if (sourceError) throw new Error(`seed source: ${sourceError.message}`);

  const capEndingId = randomUUID();
  const capEmptyId = randomUUID();
  const sysId = randomUUID();
  const envelope: CommitEnvelope = {
    id: randomUUID(),
    branchId: main.id,
    parentCommitId: main.head_commit_id,
    mergedBranchHeadCommitId: null,
    kind: 'manual',
    title: 'seed two weak capabilities',
    body: null,
    deltas: [
      { kind: 'element.create', id: randomUUID(), elementId: capEndingId, elementType: 'capability', name: 'Revenues and Benefits', parentId: null, attributes: {}, sourceId, confidence: 1 },
      { kind: 'element.create', id: randomUUID(), elementId: capEmptyId, elementType: 'capability', name: 'Electoral Services', parentId: null, attributes: {}, sourceId, confidence: 1 },
      { kind: 'element.create', id: randomUUID(), elementId: sysId, elementType: 'system', name: 'Northgate Revenues', parentId: null, attributes: { lifecycleStatus: 'retiring', isExternal: false }, sourceId, confidence: 1 },
      { kind: 'relationship.create', id: randomUUID(), relationshipId: randomUUID(), relationshipType: 'supports', fromElementId: sysId, toElementId: capEndingId, attributes: { role: 'secondary' }, sourceId, confidence: 1 },
    ],
  };
  const seeded = await commitToBranch(signedIn, { modelId, branchId: main.id, expectedHeadCommitId: main.head_commit_id, envelope });
  if (!seeded.ok) throw new Error(`seeding: ${seeded.message}`);

  for (const size of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await page.goto(`/o/${orgSlug}/m/${modelSlug}/capability-map`);

    // The map is the default; Problems is one click away, next to List and Whole map.
    const layout = page.getByRole('group', { name: 'Map layout' });
    await expect(layout.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');

    // The glance above the map: problems, what needs you, health findings. It wraps and never cuts a part off.
    const glance = page.getByTestId('lens-summary');
    await expect(glance.getByRole('button', { name: '2 problems' })).toBeVisible();
    await expect(glance.getByRole('link', { name: /^0 need you$/ })).toBeVisible();
    await expect(glance.getByRole('link', { name: /health findings?$/ })).toBeVisible();
    for (const part of await glance.locator('a, button').all()) {
      const box = await part.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    const glanceClipped = await glance.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(glanceClipped).toBeLessThanOrEqual(0);
    // Pressing the problems part opens the Problems view.
    await glance.getByRole('button', { name: '2 problems' }).click();
    await expect(page).toHaveURL(/layout=problems/);
    await layout.getByRole('button', { name: 'List' }).click();
    await expect(page).not.toHaveURL(/layout=problems/);

    await layout.getByRole('button', { name: 'Problems' }).click();
    await expect(layout.getByRole('button', { name: 'Problems' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/layout=problems/);

    await expect(page.getByRole('heading', { name: 'Where to focus' })).toBeVisible();
    await expect(page.getByRole('button', { name: '1 capability depends on a system at end of life' })).toBeVisible();
    await expect(page.getByRole('button', { name: '1 capability with no system recorded' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Revenues and Benefits/ }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Electoral Services/ }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Start a project →' }).first()).toBeVisible();
    // It is already on the capability map, so it does not link to itself.
    await expect(page.getByRole('link', { name: 'Open capability map →' })).toHaveCount(0);
    // No sideways scroll on the phone.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    // A link to Problems opens Problems; List brings the map back.
    await layout.getByRole('button', { name: 'List' }).click();
    await expect(page).not.toHaveURL(/layout=problems/);
    await expect(page.getByRole('heading', { name: 'Where to focus' })).toHaveCount(0);
  }

  // Nothing waits on the person here, so the Projects page shows no "Needs you" strip.
  await page.goto(`/o/${orgSlug}/m/${modelSlug}/projects`);
  await expect(page.getByRole('heading', { name: 'Projects', level: 1 })).toBeVisible();
  await expect(page.getByTestId('needs-you')).toHaveCount(0);

  // Problems reads the live model only: a past date hides the choice.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/o/${orgSlug}/m/${modelSlug}/capability-map?asat=2099-01-01&layout=problems`);
  await expect(page.getByRole('group', { name: 'Map layout' }).getByRole('button', { name: 'Problems' })).toHaveCount(0);
});
