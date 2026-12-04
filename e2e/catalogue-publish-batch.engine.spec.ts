/**
 * Publish several ready products at once (proposals/WALKTHROUGH-catalogue-publish-selected.md).
 * An `*.engine.spec.ts`: becoming a platform admin and seeding an aligned set need service-role inserts.
 * Needs a real Supabase like every Playwright spec here. Serial, because each test seeds the newest
 * any_organisation set that the product editor offers.
 */
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { createServiceRoleClient, createSupabaseClient } from '../src/db/client';
import { loadEnv } from '../src/db/env';

test.describe.configure({ mode: 'serial' });

async function signUpAdmin(page: Page): Promise<void> {
  const env = loadEnv();
  const service = createServiceRoleClient(env);
  const email = `catalogue-batch-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  await page.goto('/sign-in');
  await page.getByText("Don't have an account? Create one").click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Your organisations' })).toBeVisible();
  const signedIn = createSupabaseClient(env);
  const { error: signInError } = await signedIn.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`catalogue-batch fixture sign-in: ${signInError.message}`);
  const { data, error: userError } = await signedIn.auth.getUser();
  if (userError) throw new Error(`catalogue-batch fixture: ${userError.message}`);
  const { error } = await service.from('platform_admins').insert({ user_id: data.user.id, granted_by: null });
  if (error) throw new Error(`catalogue-batch fixture: ${error.message}`);
  await page.reload();
}

async function seedAlignedSet(suffix: string): Promise<string> {
  const service = createServiceRoleClient(loadEnv());
  const mapId = randomUUID();
  const itemId = randomUUID();
  const capabilityId = randomUUID();
  // The editor offers the NEWEST any_organisation set, so each seeded set must be newer than the last: seconds since 1970 only ever grows (and fits an int).
  const version = Math.floor(Date.now() / 1000);
  const name = `Shared ledger ${suffix}`;
  const checked = (result: { error: { message: string } | null }) => { if (result.error) throw new Error(`catalogue-batch seed: ${result.error.message}`); };
  checked(await service.from('capability_maps').insert({ id: mapId, sector: 'any_organisation', version, status: 'draft', title: 'Shared test set', summary: 'Shared test set', source_description: 'Playwright seed.' }));
  checked(await service.from('capability_map_items').insert({ id: itemId, map_id: mapId, code: '1', parent_code: null, name, description: `${name} definition.`, level: 1, item_order: 10 }));
  checked(await service.from('capability_maps').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', mapId));
  checked(await service.from('reference_capabilities').insert({ id: capabilityId, stable_key: `shared-ledger-${suffix}` }));
  checked(await service.from('reference_capability_revisions').insert({ capability_id: capabilityId, revision: 1, name, definition: `${name} definition.`, status: 'published', published_at: new Date().toISOString() }));
  checked(await service.from('reference_map_item_links').insert({ map_item_id: itemId, capability_id: capabilityId, capability_revision: 1, review_basis: 'Playwright seed alignment.', mapped_by: '00000000-0000-0000-0000-000000000000' }));
  return name;
}


async function makeReadyProduct(page: Page, name: string, label: string, suffix: string): Promise<void> {
  await page.goto('/platform-admin/catalogue/products/new');
  await page.getByLabel('Product', { exact: true }).fill(label);
  await page.getByLabel('Vendor').fill('Batch test vendor');
  await page.getByLabel('Stable code').fill(`batch-${suffix}`);
  await page.getByLabel('Summary').fill('A product used to check publishing several at once.');
  await page.getByRole('button', { name: 'Add claim' }).click();
  await page.getByLabel('Source URL').fill('https://example.test/batch');
  await page.getByLabel('Statement').fill('The vendor describes this product as a test ledger.');
  await page.getByTestId('shared-capability-select').selectOption({ label: `${name} (1)` });
  await page.getByLabel('How it supports it').first().fill('Runs the ledger');
  await page.getByRole('button', { name: 'Add shared link' }).click();
  await page.getByRole('button', { name: 'Save product' }).click();
  await expect(page.getByText(/Product saved/)).toBeVisible();
  const block = page.getByTestId('section-product-claims');
  if ((await block.getAttribute('open')) === null) await block.locator(':scope > summary').click();
  const card = page.getByTestId('claim-card').first();
  if (!(await card.evaluate((element) => (element as HTMLDetailsElement).open))) await card.locator('summary').click();
  await page.getByLabel(/I have checked this claim against its source/).check();
  await page.getByRole('button', { name: 'Save product' }).click();
  await expect(page.getByTestId('status-next')).toContainText('ready to publish');
}

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin publishes several ready products at once at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await signUpAdmin(page);
    const suffix = randomUUID().slice(0, 8);
    const name = await seedAlignedSet(suffix);
    const first = `Batch one ${suffix}`;
    const second = `Batch two ${suffix}`;
    await makeReadyProduct(page, name, first, `${suffix}-1`);
    await makeReadyProduct(page, name, second, `${suffix}-2`);

    await page.goto('/platform-admin/catalogue');
    await page.getByLabel('Find a product').fill(suffix);
    await page.getByTestId('step-publish').click();
    const ready = page.getByTestId('section-products-publish');
    await page.getByRole('button', { name: /Publish 2 ready products/ }).click();
    // Everything is ticked at first; hold one back, and the button says so.
    await page.getByTestId('publish-batch-form').getByRole('checkbox', { name: new RegExp(second) }).uncheck();
    await expect(page.getByRole('button', { name: 'Publish 1', exact: true })).toBeVisible();
    await expect(page.getByTestId('publish-batch-form')).toContainText('Your name and today');
    await page.getByRole('button', { name: 'Publish 1', exact: true }).click();
    await expect(page.getByTestId('publish-batch-result')).toContainText('Published 1. Approved by you today.');
    // The published one moved on; the one held back is still ready.
    await expect(ready).toContainText(second);
    await expect(ready).not.toContainText(first);
    await page.getByTestId('step-all').click();
    await page.getByTestId('status-filter').getByRole('button', { name: 'Published', exact: true }).click();
    await expect(page.getByTestId('section-products-all')).toContainText(first);
    await expect(page.getByTestId('section-products-all')).not.toContainText(second);
    await page.screenshot({ path: `test-results/catalogue-publish-batch-${String(viewport.width)}.png`, fullPage: true });
  });
}
