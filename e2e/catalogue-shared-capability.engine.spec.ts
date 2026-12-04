/**
 * Catalogue step 2 (proposals/PROPOSAL-catalogue-maintenance.md): a product
 * links once to a shared capability, and a general capability is not added a
 * second time as a sector link. Not a golden-path spec: becoming a platform
 * admin and seeding an aligned set need service-role inserts, so this is an
 * `*.engine.spec.ts` like `platform-admin.engine.spec.ts`.
 *
 * Also covers step 4a (publishing one product). These tests share one file and
 * run one after another because each seeds an any_organisation set and the
 * product editor offers the shared capabilities of the NEWEST one, so two of
 * them running at once would hide each other's capability.
 *
 * Needs a real Supabase like every Playwright spec here.
 */
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { createServiceRoleClient, createSupabaseClient } from '../src/db/client';
import { loadEnv } from '../src/db/env';

test.describe.configure({ mode: 'serial' });

async function signUpAdmin(page: Page): Promise<void> {
  const env = loadEnv();
  const service = createServiceRoleClient(env);
  const email = `catalogue-shared-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  await page.goto('/sign-in');
  await page.getByText("Don't have an account? Create one").click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Your organisations' })).toBeVisible();
  const signedIn = createSupabaseClient(env);
  const { error: signInError } = await signedIn.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`catalogue-shared fixture sign-in: ${signInError.message}`);
  const { data, error: userError } = await signedIn.auth.getUser();
  if (userError) throw new Error(`catalogue-shared fixture: ${userError.message}`);
  const { error } = await service.from('platform_admins').insert({ user_id: data.user.id, granted_by: null });
  if (error) throw new Error(`catalogue-shared fixture: ${error.message}`);
  await page.reload();
}

/** Waits for the page to settle, then opens a block on Waiting for review or Find and check if it is not already open. */
async function openSection(page: Page, id: string): Promise<void> {
  await expect(page.locator('[data-ready="true"], [data-testid="catalogue-tools"]').first()).toBeVisible();
  const section = page.getByTestId(`section-${id}`);
  await expect(section).toBeVisible();
  if ((await section.getAttribute('open')) === null) await section.locator(':scope > summary').click();
  await expect(section).toHaveAttribute('open', '');
}

async function seedAlignedSet(suffix: string): Promise<string> {
  const service = createServiceRoleClient(loadEnv());
  const mapId = randomUUID();
  const itemId = randomUUID();
  const capabilityId = randomUUID();
  // The editor offers the NEWEST any_organisation set, so each seeded set must be newer than the last: seconds since 1970 only ever grows (and fits an int).
  const version = Math.floor(Date.now() / 1000);
  const name = `Shared ledger ${suffix}`;
  const checked = (result: { error: { message: string } | null }) => { if (result.error) throw new Error(`catalogue-shared seed: ${result.error.message}`); };
  checked(await service.from('capability_maps').insert({ id: mapId, sector: 'any_organisation', version, status: 'draft', title: 'Shared test set', summary: 'Shared test set', source_description: 'Playwright seed.' }));
  checked(await service.from('capability_map_items').insert({ id: itemId, map_id: mapId, code: '1', parent_code: null, name, description: `${name} definition.`, level: 1, item_order: 10 }));
  checked(await service.from('capability_maps').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', mapId));
  checked(await service.from('reference_capabilities').insert({ id: capabilityId, stable_key: `shared-ledger-${suffix}` }));
  checked(await service.from('reference_capability_revisions').insert({ capability_id: capabilityId, revision: 1, name, definition: `${name} definition.`, status: 'published', published_at: new Date().toISOString() }));
  checked(await service.from('reference_map_item_links').insert({ map_item_id: itemId, capability_id: capabilityId, capability_revision: 1, review_basis: 'Playwright seed alignment.', mapped_by: '00000000-0000-0000-0000-000000000000' }));
  return name;
}

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin links a product once to a shared capability at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await signUpAdmin(page);
    const suffix = randomUUID().slice(0, 8);
    const name = await seedAlignedSet(suffix);

    await page.goto('/platform-admin/catalogue/products/new');
    await page.getByLabel('Product', { exact: true }).fill(`Shared test ${suffix}`);
    await page.getByLabel('Vendor').fill('Shared test vendor');
    await page.getByLabel('Stable code').fill(`shared-test-${suffix}`);
    await page.getByLabel('Summary').fill('A product used to check shared capability links.');
    await page.getByRole('button', { name: 'Add claim' }).click();
    await page.getByLabel('Source URL').fill('https://example.test/shared');
    await page.getByLabel('Statement').fill('The vendor describes this product as a test ledger.');

    // One shared link, in plain words, covering every sector.
    await expect(page.getByRole('heading', { name: 'Shared capability (every sector)' })).toBeVisible();
    await page.getByTestId('shared-capability-select').selectOption({ label: `${name} (1)` });
    await page.getByLabel('How it supports it').first().fill('Runs the ledger');
    await page.getByRole('button', { name: 'Add shared link' }).click();
    await expect(page.getByTestId('shared-link')).toContainText(name);
    await expect(page.getByTestId('shared-link')).toContainText('every sector');

    // The chosen capability is no longer offered a second time.
    await expect(page.getByTestId('shared-capability-select').locator('option', { hasText: name })).toHaveCount(0);

    await page.getByRole('button', { name: 'Save product' }).click();
    await expect(page.getByText(/Product saved/)).toBeVisible();
    // The link is still there after the save reloads the product.
    await expect(page.getByTestId('shared-link')).toContainText(name);
    await page.screenshot({ path: `test-results/catalogue-shared-${String(viewport.width)}.png`, fullPage: true });
  });
}

/** A saved claim is collapsed; open it if it is not already. */
async function openBlock(page: Page, id: string): Promise<void> {
  const block = page.getByTestId(`section-product-${id}`);
  if ((await block.getAttribute('open')) === null) await block.locator(':scope > summary').click();
}

async function openClaim(page: Page): Promise<void> {
  await openBlock(page, 'claims');
  const card = page.getByTestId('claim-card').first();
  if (!(await card.evaluate((element) => (element as HTMLDetailsElement).open))) await card.locator('summary').click();
}

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin publishes, edits and withdraws a product at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await signUpAdmin(page);
    const suffix = randomUUID().slice(0, 8);
    const name = await seedAlignedSet(suffix);

    await page.goto('/platform-admin/catalogue/products/new');
    await page.getByLabel('Product', { exact: true }).fill(`Publish test ${suffix}`);
    await page.getByLabel('Vendor').fill('Publish test vendor');
    await page.getByLabel('Stable code').fill(`publish-test-${suffix}`);
    await page.getByLabel('Summary').fill('A product used to check publication.');
    await page.getByRole('button', { name: 'Add claim' }).click();
    await page.getByLabel('Source URL').fill('https://example.test/publish');
    await page.getByLabel('Statement').fill('The vendor describes this product as a test ledger.');
    await page.getByTestId('shared-capability-select').selectOption({ label: `${name} (1)` });
    await page.getByLabel('How it supports it').first().fill('Runs the ledger');
    await page.getByRole('button', { name: 'Add shared link' }).click();
    await page.getByRole('button', { name: 'Save product' }).click();
    await expect(page.getByText(/Product saved/)).toBeVisible();

    // Not reviewed yet: publishing is blocked and says why.
    await openBlock(page, 'more');
    await expect(page.getByTestId('publication-status')).toContainText('Not published');
    // The same state is at the top of the page, so no scrolling is needed to see where the product stands.
    await expect(page.getByTestId('status-publication')).toContainText('Not published');
    await expect(page.getByTestId('status-claims')).toContainText('waiting for review');
    await expect(page.getByTestId('status-next')).toContainText('waiting for review');
    // The next step is a button beside the sentence, at the top: here it is to review the claim, not Publish.
    await expect(page.getByRole('button', { name: 'Publish product' })).toHaveCount(0);
    await expect(page.getByTestId('primary-action')).toHaveText('Review 1 claim');

    // Review the claim, then publish.
    await openClaim(page);
    await page.getByLabel(/I have checked this claim against its source/).check();
    await page.getByRole('button', { name: 'Save product' }).click();
    await expect(page.getByTestId('claim-status')).toContainText('Reviewed by');
    // Ready: the Publish button is in the strip under the header, in the first screen without scrolling.
    await expect(page.getByTestId('status-next')).toContainText('ready to publish');
    await expect(page.getByRole('button', { name: 'Publish product' })).toBeInViewport();
    await page.getByRole('button', { name: 'Publish product' }).click();
    await openBlock(page, 'more');
    await expect(page.getByTestId('publication-status')).toContainText('Published, revision 1, approved by');
    await expect(page.getByTestId('status-publication')).toContainText('Published, revision 1');

    // Editing leaves the published revision as it was.
    await openBlock(page, 'details');
    await page.getByLabel('Summary').fill('A product used to check publication, edited.');
    await page.getByRole('button', { name: 'Save product' }).click();
    await expect(page.getByTestId('publication-status')).toContainText('unpublished changes');

    // Withdraw with a reason.
    await page.getByLabel('Reason for withdrawing').fill('Vendor sold the product');
    await page.getByRole('button', { name: 'Withdraw from users' }).click();
    await expect(page.getByTestId('publication-status')).toContainText('Withdrawn');
    await expect(page.getByTestId('publication-status')).toContainText('Vendor sold the product');
    await page.screenshot({ path: `test-results/catalogue-publish-${String(viewport.width)}.png`, fullPage: true });
  });
}

/** Step 4b-3: the sector catalogue is read-only history, and withdrawing it is blocked while its products exist nowhere else. */
test('the sector catalogue is read-only history and withdrawing it is blocked until its products are published', async ({ page }) => {
  await signUpAdmin(page);
  await page.goto('/platform-admin/catalogue/sectors');
  await expect(page.getByText('Read-only history').first()).toBeVisible();
  await page.getByRole('link', { name: /electricity network/i }).first().click();
  await expect(page.getByTestId('catalogue-sector-admin')).toBeVisible();
  // No way to start a new sector catalogue.
  await expect(page.getByRole('button', { name: /Create v\d+ draft/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Drafts' })).toHaveCount(0);
  // Electricity v1's products are not published as products here, so withdrawing says why and stays off.
  await expect(page.getByTestId('sector-withdraw-blocked')).toContainText('not yet published');
  await page.getByLabel(/Withdrawal reason/).fill('Replaced by published products');
  await expect(page.getByRole('button', { name: 'Withdraw current version' })).toBeDisabled();
  await page.getByRole('link', { name: 'View current products' }).click();
  await expect(page.getByTestId('catalogue-version-admin')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
});

/** Step 5a: a link the last check found gone is listed with the product and claim that cite it, and the product editor says so. */
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`source links that are not working are listed with their product at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const suffix = randomUUID().slice(0, 8);
    const productName = `Link check product ${suffix}`;
    const goneUrl = `https://example.test/gone-${suffix}`;
    const worksUrl = `https://example.test/works-${suffix}`;
    const zero = '00000000-0000-0000-0000-000000000000';
    const productResult: { data: { id: string } | null; error: { message: string } | null } = await service.from('catalogue_products').insert({
      code: `link-check-${suffix}`, product: productName, vendor: `Vendor ${suffix}`, summary: 'Used to check source links.', created_by: zero, updated_by: zero,
    }).select('id').single();
    if (productResult.error || !productResult.data) throw new Error(`link-check seed: ${productResult.error?.message ?? 'no row'}`);
    const productId = productResult.data.id;
    const checked = (result: { error: { message: string } | null }) => { if (result.error) throw new Error(`link-check seed: ${result.error.message}`); };
    checked(await service.from('catalogue_product_claims').insert([
      { product_id: productId, position: 1, kind: 'functional', statement: 'The vendor describes a page that has gone.', source_url: goneUrl, source_date: '2026-11-01' },
      { product_id: productId, position: 2, kind: 'deployment', statement: 'The vendor describes a page that works.', source_url: worksUrl, source_date: '2026-11-01' },
    ]));
    checked(await service.from('catalogue_source_checks').insert([
      { url: goneUrl, result: 'gone', http_status: 404, checked_by: zero },
      { url: worksUrl, result: 'works', http_status: 200, checked_by: zero },
    ]));

    await signUpAdmin(page);
    // The tool says how far the check got; the list of what is wrong is on Waiting for review.
    await page.goto('/platform-admin/catalogue/tools');
    await openSection(page, 'checks');
    await expect(page.getByTestId('source-links-summary')).toContainText('links checked');
    await expect(page.getByRole('button', { name: 'Check source links' })).toBeEnabled();
    await page.goto('/platform-admin/catalogue/review');
    await openSection(page, 'links');
    const flagged = page.getByTestId('source-links-flagged');
    // Closed by default, with the counts showing; the group opens on demand.
    await expect(page.getByTestId('source-links-counts')).toContainText('Gone');
    await page.getByTestId('source-links-group-gone').locator(':scope > summary').click();
    await expect(flagged).toContainText(goneUrl);
    await expect(flagged).toContainText('The site answered 404.');
    await expect(flagged).toContainText('The vendor describes a page that has gone.');
    await expect(flagged).not.toContainText(worksUrl);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);

    // The product editor says what was found for each claim's link.
    await flagged.getByRole('link', { name: productName }).first().click();
    await expect(page.getByLabel('Product', { exact: true })).toHaveValue(productName);
    await openClaim(page);
    await expect(page.getByTestId('claim-link-check').first()).toContainText('Link: Gone (404)');
    await page.screenshot({ path: `test-results/catalogue-source-links-${String(viewport.width)}.png`, fullPage: true });
  });
}

/** Step 5b-1: a claim the AI found changed is listed with the page's own words; a platform admin can mark it as looked at, and the product editor says what was found. */
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`claims the AI flagged are listed and can be marked as looked at at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const suffix = randomUUID().slice(0, 8);
    const productName = `Claim check product ${suffix}`;
    const sourceUrl = `https://example.test/claim-${suffix}`;
    const statement = `The vendor says this product supports feature ${suffix}.`;
    const quote = 'This feature was retired in the latest release.';
    const zero = '00000000-0000-0000-0000-000000000000';
    const productResult: { data: { id: string } | null; error: { message: string } | null } = await service.from('catalogue_products').insert({
      code: `claim-check-${suffix}`, product: productName, vendor: `Vendor ${suffix}`, summary: 'Used to check claim checks.', created_by: zero, updated_by: zero,
    }).select('id').single();
    if (productResult.error || !productResult.data) throw new Error(`claim-check seed: ${productResult.error?.message ?? 'no row'}`);
    const productId = productResult.data.id;
    const checked = (result: { error: { message: string } | null }) => { if (result.error) throw new Error(`claim-check seed: ${result.error.message}`); };
    checked(await service.from('catalogue_product_claims').insert({ product_id: productId, position: 1, kind: 'functional', statement, source_url: sourceUrl, source_date: '2026-11-01' }));
    checked(await service.from('catalogue_claim_checks').insert({ product_id: productId, source_url: sourceUrl, statement, verdict: 'changed', quote, note: 'The page now says the feature is gone.', model: 'test-model', input_tokens: 10, output_tokens: 5, checked_by: zero }));

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue/tools');
    await openSection(page, 'checks');
    await expect(page.getByTestId('claim-checks-summary')).toBeVisible();
    await expect(page.getByRole('button', { name: /Check claims against their sources/ })).toBeVisible();
    await page.goto('/platform-admin/catalogue/review');
    await openSection(page, 'look-at');
    const flagged = page.getByTestId('claim-checks-flagged');
    await expect(flagged).toContainText(statement);
    await expect(flagged.getByTestId('claim-check-quote')).toContainText(quote);
    await expect(flagged).toContainText('Not checked by a person');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);

    // The product editor says what the AI found.
    await flagged.getByRole('link', { name: productName }).first().click();
    await expect(page.getByLabel('Product', { exact: true })).toHaveValue(productName);
    await openClaim(page);
    await expect(page.getByTestId('claim-ai-check').first()).toContainText('Source check: Changed, checked by the AI');
    await page.screenshot({ path: `test-results/catalogue-claim-checks-${String(viewport.width)}.png`, fullPage: true });

    // A person looks and keeps it: it leaves the list and the editor records who.
    await page.goto('/platform-admin/catalogue/review');
    await openSection(page, 'look-at');
    await page.getByTestId('claim-checks-flagged').getByRole('button', { name: 'I looked: it still stands' }).click();
    await expect(page.getByTestId('claim-checks-flagged')).toHaveCount(0);
    await page.goto(`/platform-admin/catalogue/products/${productId}`);
    await openClaim(page);
    await expect(page.getByTestId('claim-ai-check').first()).toContainText('Looked at and kept by');
  });
}

/** Step 5b-2: the Monthly check section shows the switch (stamped with who changed it) and the latest runs, monthly and manual. */
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`a failed call to the AI is said plainly and is not saved as a check at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const suffix = randomUUID().slice(0, 8);
    const sourceUrl = `https://example.test/ai-down-${suffix}`;
    const statement = `The vendor says this product works offline ${suffix}.`;
    const zero = '00000000-0000-0000-0000-000000000000';
    const productResult: { data: { id: string } | null; error: { message: string } | null } = await service.from('catalogue_products').insert({
      code: `ai-down-${suffix}`, product: `AI down product ${suffix}`, vendor: `Vendor ${suffix}`, summary: 'Used to check a failed AI call.', created_by: zero, updated_by: zero,
    }).select('id').single();
    if (productResult.error || !productResult.data) throw new Error(`ai-down seed: ${productResult.error?.message ?? 'no row'}`);
    const productId = productResult.data.id;
    const seeded = await service.from('catalogue_product_claims').insert({ product_id: productId, position: 1, kind: 'functional', statement, source_url: sourceUrl, source_date: '2026-11-01' });
    if (seeded.error) throw new Error(`ai-down seed: ${seeded.error.message}`);

    await page.route('**/functions/v1/catalogue-claim-check', async (route) => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 200, headers: cors, body: 'ok' }); return; }
      const body = JSON.parse(route.request().postData() ?? '{}') as { claims: { productId: string; sourceUrl: string; statement: string }[] };
      const reason = 'The AI provider refused the key (status 401).';
      await route.fulfill({
        status: 200, headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'ok', results: body.claims.map((claim) => ({ productId: claim.productId, sourceUrl: claim.sourceUrl, statement: claim.statement, verdict: 'cant_tell', quote: null, note: `Not checked. ${reason}`, model: null, inputTokens: 0, outputTokens: 0, aiError: reason })) }),
      });
    });

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue/tools');
    await openSection(page, 'checks');
    await page.getByRole('button', { name: /Check claims against their sources/ }).click();
    await expect(page.getByTestId('claim-checks').getByRole('alert')).toContainText('The AI provider refused the key (status 401).');
    await expect(page.getByTestId('claim-checks').getByRole('alert')).toContainText('No claims were marked as checked');
    await expect(page.getByRole('button', { name: /Check claims against their sources/ })).toBeEnabled();
    const rows: { data: { statement: string }[] | null; error: { message: string } | null } = await service.from('catalogue_claim_checks').select('statement').eq('product_id', productId);
    expect(rows.error).toBeNull();
    expect(rows.data ?? []).toEqual([]);
  });

  test(`the monthly check switch and the run history work at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const zero = '00000000-0000-0000-0000-000000000000';
    const inserted: { data: { id: string } | null; error: { message: string } | null } = await service.from('catalogue_check_runs').insert({
      kind: 'monthly', scope: 'both', status: 'finished', started_by: zero, started_by_name: 'Monthly check (switched on by Test Admin)', links_checked: 12, claims_checked: 9, flagged: 3, input_tokens: 8000, output_tokens: 400,
    }).select('id').single();
    if (inserted.error) throw new Error(`monthly-check seed: ${inserted.error.message}`);

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue/tools');
    await openSection(page, 'monthly');
    const section = page.getByTestId('monthly-check');
    await expect(page.getByTestId('section-monthly')).toContainText('Monthly check');
    await expect(section.getByTestId('check-runs')).toContainText('Monthly check');
    await expect(section.getByTestId('check-runs')).toContainText('3 need a look');
    await expect(section.getByTestId('check-runs')).toContainText('8,400 AI tokens');

    // Switch it on: it says who and when. Switch it off again: that is recorded too.
    const box = section.getByRole('checkbox', { name: /every month/ });
    // The box follows the saved switch, so it changes after the save, not on the click: click it and wait for the words.
    if (await box.isChecked()) await box.click();
    await expect(section.getByTestId('monthly-check-state')).toContainText(/^Off/);
    await box.click();
    await expect(section.getByTestId('monthly-check-state')).toContainText(/^On: switched on by .+ on /);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    await page.screenshot({ path: `test-results/catalogue-monthly-check-${String(viewport.width)}.png`, fullPage: true });
    await box.click();
    await expect(section.getByTestId('monthly-check-state')).toContainText(/^Off: switched off by .+ on /);
  });
}

/**
 * Step 6a: Find new products. The function answer is faked (a mocked AI shows nothing about AI quality), but everything after it is real:
 * the library check, saving drafts linked to the capability marked as found by the Researcher, and the run record.
 */
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin finds products for a capability and they arrive as drafts at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const suffix = randomUUID().slice(0, 8);
    const capabilityName = `Find test capability ${suffix}`;
    const zero = '00000000-0000-0000-0000-000000000000';
    const mapId = randomUUID();
    const checked = (result: { error: { message: string } | null }) => { if (result.error) throw new Error(`find-products seed: ${result.error.message}`); };
    checked(await service.from('capability_maps').insert({ id: mapId, sector: 'utility', version: 700000 + (Number.parseInt(suffix.slice(0, 5), 16) % 90000), status: 'draft', title: `Find test set ${suffix}`, summary: 'Find test set', source_description: 'Playwright seed.' }));
    checked(await service.from('capability_map_items').insert({ id: randomUUID(), map_id: mapId, code: '1', parent_code: null, name: capabilityName, description: `${capabilityName} definition.`, level: 1, item_order: 10 }));
    checked(await service.from('capability_maps').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', mapId));
    checked(await service.from('catalogue_products').insert({ code: `known-${suffix}`, product: `Known product ${suffix}`, vendor: 'Known vendor', summary: 'Already here.', created_by: zero, updated_by: zero }));

    let requestBody = '';
    await page.route('**/functions/v1/catalogue-find-products', async (route) => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 200, headers: cors, body: 'ok' }); return; }
      requestBody = route.request().postData() ?? '';
      const claim = (sentence: string) => [{ kind: 'functional', sourceUrl: 'https://example.test/found', statement: sentence }];
      await route.fulfill({
        status: 200, headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({
          status: 'ok', searches: 3, inputTokens: 4000, outputTokens: 600, model: 'test-model', note: null,
          found: [
            { product: `New product ${suffix}`, vendor: 'New vendor', summary: 'A product found for the test.', howItSupports: 'It supports the capability.', claims: claim(`New vendor says its product supports ${suffix}.`) },
            { product: `known PRODUCT ${suffix}`, vendor: 'known vendor', summary: 'Already here.', howItSupports: 'Supports it.', claims: claim('Known vendor says its product is here.') },
          ],
          dropped: [{ product: 'Made up', vendor: 'Nobody', reason: 'No sentence from the vendor’s page backed this.' }],
        }),
      });
    });

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue/tools');
    await openSection(page, 'find-products');
    const section = page.getByTestId('find-products');
    await expect(page.getByTestId('section-find-products')).toContainText('Find new products');
    await expect(section.getByRole('button', { name: 'Find products for this capability' })).toBeDisabled();
    await section.getByLabel('Capability set').selectOption(mapId);
    await section.getByLabel('Search the capabilities').fill(`test capability ${suffix}`);
    await section.getByRole('option', { name: new RegExp(capabilityName) }).click();
    await expect(section.getByTestId('find-products-sends')).toContainText('the capability’s name and definition, the sector, and the word “product”');
    await section.getByRole('button', { name: 'Find products for this capability' }).click();

    const result = section.getByTestId('find-products-result');
    await expect(result).toContainText('2 products found, 1 already in the library, 1 added for review. 1 dropped.');
    await expect(result).toContainText(`New product ${suffix}`);
    await expect(result).toContainText('found by the Researcher');
    await expect(result).toContainText('No sentence from the vendor’s page backed this.');
    await expect(result.getByRole('link', { name: `Known product ${suffix}` })).toBeVisible();
    // Only the capability, the sector and the word "product" were sent; no organisation data exists here.
    expect(JSON.parse(requestBody)).toEqual({ capabilityName, capabilityDefinition: `${capabilityName} definition.`, sector: 'utility' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    await page.screenshot({ path: `test-results/catalogue-find-products-${String(viewport.width)}.png`, fullPage: true });

    // The new product is a draft in the queue, marked as found by the Researcher, and the run is in the history.
    await expect(page.getByTestId('check-runs')).toContainText('Find products: 3 searches, 1 product found');
    await result.getByRole('link', { name: `New product ${suffix}` }).click();
    await expect(page.getByLabel('Product', { exact: true })).toHaveValue(`New product ${suffix}`);
    // The queue lives on Waiting for review, not on Find and check.
    await page.getByRole('navigation', { name: 'Platform admin' }).getByRole('link', { name: 'Waiting for review' }).click();
    await openSection(page, 'claims');
    await expect(page.getByTestId('catalogue-review-queue')).toContainText(`New product ${suffix}`);
    await expect(page.getByTestId('catalogue-review-queue')).toContainText('Found by the Researcher');
  });
}

/**
 * Find the main platforms for a sector. The function answer is faked (a mocked AI shows nothing about AI quality); the sector-only request,
 * the library check, the tick list, saving each ticked platform as a draft and searching its modules are real.
 */
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin finds a sector's platforms, ticks some and their modules arrive as drafts at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const suffix = randomUUID().replace(/[^a-f]/g, '').padEnd(6, 'q').slice(0, 6) + (viewport.width === 1280 ? 'big' : 'small');
    const zero = '00000000-0000-0000-0000-000000000000';
    const mapId = randomUUID();
    const checked = (result: { error: { message: string } | null }) => { if (result.error) throw new Error(`find-platforms seed: ${result.error.message}`); };
    checked(await service.from('capability_maps').insert({ id: mapId, sector: 'utility', version: 600000 + (Number.parseInt(randomUUID().slice(0, 5), 16) % 90000), status: 'draft', title: `Platforms test set ${suffix}`, summary: 'Platforms test set', source_description: 'Playwright seed.' }));
    checked(await service.from('capability_map_items').insert({ id: randomUUID(), map_id: mapId, code: '1', parent_code: null, name: `Platforms test capability ${suffix}`, description: 'Definition.', level: 1, item_order: 10 }));
    checked(await service.from('capability_maps').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', mapId));
    checked(await service.from('catalogue_products').insert({ code: `have-${suffix}`, product: `Have platform ${suffix}`, vendor: `Havevend ${suffix}`, summary: 'Already here.', created_by: zero, updated_by: zero }));

    const bodies: unknown[] = [];
    await page.route('**/functions/v1/catalogue-find-products', async (route) => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 200, headers: cors, body: 'ok' }); return; }
      const body = JSON.parse(route.request().postData() ?? '{}') as { sector?: string; platformName?: string; vendor?: string };
      bodies.push(body);
      const claim = (sentence: string) => [{ kind: 'functional', sourceUrl: 'https://example.test/found', statement: sentence }];
      const found = body.platformName === undefined
        ? [
          { product: `Pick platform ${suffix}`, vendor: `Pickvend ${suffix}`, summary: 'A platform to pick.', howItSupports: 'Runs things.', claims: claim(`Pickvend ${suffix} sells Pick platform for utilities.`) },
          { product: `Skip platform ${suffix}`, vendor: `Skipvend ${suffix}`, summary: 'A platform to skip.', howItSupports: 'Runs other things.', claims: claim(`Skipvend ${suffix} sells Skip platform for utilities.`) },
          { product: `have PLATFORM ${suffix}`, vendor: `havevend ${suffix}`, summary: 'Already here.', howItSupports: 'Runs.', claims: claim(`Havevend ${suffix} sells Have platform.`) },
        ]
        : [{ product: `${body.platformName ?? ''} Module`, vendor: body.vendor ?? '', summary: 'A module.', howItSupports: 'Does a thing.', platform: body.platformName, claims: claim(`${body.vendor ?? ''} lists Module as part of ${body.platformName ?? ''}.`) }];
      await route.fulfill({
        status: 200, headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'ok', searches: 2, inputTokens: 2000, outputTokens: 400, model: 'test-model', note: null, found, dropped: [] }),
      });
    });

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue/tools');
    await openSection(page, 'find-platforms');
    const section = page.getByTestId('find-platforms');
    await section.getByLabel('Sector').selectOption('utility');
    await expect(section.getByTestId('find-platforms-sends')).toContainText('the sector name and the word “platform”');
    await section.getByRole('button', { name: /Find the main platforms for utility/ }).click();

    const offered = section.getByTestId('find-platforms-offered');
    await expect(offered).toContainText(`Pick platform ${suffix}`);
    await expect(offered).toContainText(`Skip platform ${suffix}`);
    // A platform already in the library is not offered again (rule I1).
    await expect(offered).not.toContainText(`have PLATFORM ${suffix}`);
    await expect(section).toContainText('Already in the library and not offered again');
    // Only the sector name was sent.
    expect(bodies[0]).toEqual({ sector: 'utility' });
    await expect(section.getByRole('button', { name: /^Add 0 and find/ })).toBeDisabled();

    await offered.getByRole('checkbox').first().check();
    await section.getByRole('button', { name: /^Add 1 and find their components/ }).click();
    const done = section.getByTestId('find-platforms-done');
    await expect(done).toContainText('1 module added as drafts');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    await page.screenshot({ path: `test-results/catalogue-find-platforms-${String(viewport.width)}.png`, fullPage: true });

    // The platform and its module are saved as drafts; the unticked platform was not saved.
    await done.getByRole('link').first().click();
    await expect(page.getByTestId('product-components')).toContainText('Module');
    const skipped = await service.from('catalogue_products').select('id').eq('vendor', `Skipvend ${suffix}`);
    expect(skipped.data ?? []).toHaveLength(0);
  });
}

/**
 * Coverage by sector. Reads only, so nothing is faked: a seeded set with one capability linked to a draft product and one with none
 * must say "Draft only" and "No product" and total them. (The published state is covered by the unit tests.)
 */
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin sees which capabilities of a set have a product at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const suffix = randomUUID().replace(/[^a-f]/g, '').padEnd(6, 'q').slice(0, 6) + (viewport.width === 1280 ? 'big' : 'small');
    const zero = '00000000-0000-0000-0000-000000000000';
    // A code no other run uses, because links count across every version of the sector's set.
    const area = String(10000 + (Number.parseInt(randomUUID().slice(0, 5), 16) % 80000));
    const mapId = randomUUID();
    const productId = randomUUID();
    const checked = (result: { error: { message: string } | null }) => { if (result.error) throw new Error(`coverage seed: ${result.error.message}`); };
    checked(await service.from('capability_maps').insert({ id: mapId, sector: 'utility', version: 500000 + (Number.parseInt(randomUUID().slice(0, 5), 16) % 90000), status: 'draft', title: `Coverage test set ${suffix}`, summary: 'Coverage test set', source_description: 'Playwright seed.' }));
    checked(await service.from('capability_map_items').insert([
      { id: randomUUID(), map_id: mapId, code: area, parent_code: null, name: `Coverage area ${suffix}`, description: 'Area.', level: 1, item_order: 10 },
      { id: randomUUID(), map_id: mapId, code: `${area}.1`, parent_code: area, name: `Covered capability ${suffix}`, description: 'Has a draft product.', level: 2, item_order: 10 },
      { id: randomUUID(), map_id: mapId, code: `${area}.2`, parent_code: area, name: `Gap capability ${suffix}`, description: 'Has none.', level: 2, item_order: 20 },
    ]));
    checked(await service.from('capability_maps').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', mapId));
    checked(await service.from('catalogue_products').insert({ id: productId, code: `cov-${suffix}`, product: `Coverage product ${suffix}`, vendor: `Covvend ${suffix}`, summary: 'A draft product.', created_by: zero, updated_by: zero }));
    checked(await service.from('catalogue_product_capabilities').insert({ product_id: productId, capability_map_id: mapId, capability_code: `${area}.1`, capability_name: `Covered capability ${suffix}`, how_it_supports: 'It does.' }));

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue/tools');
    await openSection(page, 'coverage');
    const section = page.getByTestId('coverage');
    await section.getByLabel('Capability set').selectOption(mapId);
    await expect(section.getByTestId('coverage-summary')).toContainText('0 of 3 capabilities have a published product, 1 have only drafts, 2 have none.');
    const group = section.getByTestId(`coverage-group-${area}`);
    await expect(group).toContainText(`${area} Coverage area ${suffix}: 0 of 3 with a published product, 1 draft only, 2 with none`);
    await group.locator(':scope > summary').click();
    await expect(group).toContainText(`Covered capability ${suffix}: Draft only (1)`);
    await expect(group.getByRole('link', { name: `Coverage product ${suffix}` })).toBeVisible();
    await expect(group).toContainText(`Gap capability ${suffix}: No product`);
    await section.getByRole('checkbox', { name: 'Show gaps only' }).check();
    await expect(section.getByTestId('coverage-row').filter({ hasText: `Gap capability ${suffix}` })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    await page.screenshot({ path: `test-results/catalogue-coverage-${String(viewport.width)}.png`, fullPage: true });
  });
}

/**
 * Find components of a platform. The function answer is faked (a mocked AI shows nothing about AI quality); the library check,
 * saving components as drafts under the platform with no capability links, and the run record are real.
 */
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin finds the components of a platform and they arrive as drafts under it at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const tag = randomUUID().replace(/[^a-f]/g, '').padEnd(6, 'q').slice(0, 6) + (viewport.width === 1280 ? 'big' : 'small');
    const vendor = `Compvend ${tag}`;
    const platformName = `Compplat ${tag}`;
    const zero = '00000000-0000-0000-0000-000000000000';
    const inserted: { data: { id: string } | null; error: { message: string } | null } = await service.from('catalogue_products').insert({ code: `compplat-${tag.toLowerCase()}`, product: platformName, vendor, summary: 'A platform.', created_by: zero, updated_by: zero }).select('id').single();
    if (inserted.error || !inserted.data) throw new Error(`components seed: ${inserted.error?.message ?? 'no row'}`);
    const platformId = inserted.data.id;

    let requestBody = '';
    await page.route('**/functions/v1/catalogue-find-products', async (route) => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 200, headers: cors, body: 'ok' }); return; }
      requestBody = route.request().postData() ?? '';
      const claim = (sentence: string) => [{ kind: 'functional', sourceUrl: 'https://example.test/modules', statement: sentence }];
      await route.fulfill({
        status: 200, headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({
          status: 'ok', searches: 2, inputTokens: 3000, outputTokens: 500, model: 'test-model', note: null,
          found: [
            { product: `${platformName} Alpha`, vendor, summary: 'A module.', howItSupports: 'Does the first thing.', platform: platformName, claims: claim(`${vendor} lists Alpha as a module of ${platformName}.`) },
            { product: `${platformName} Beta`, vendor, summary: 'Another module.', howItSupports: 'Does the second thing.', platform: platformName, claims: claim(`${vendor} lists Beta as a module of ${platformName}.`) },
          ],
          dropped: [{ product: 'Made up', vendor: 'Nobody', reason: 'The cited page does not name the platform.' }],
        }),
      });
    });

    await signUpAdmin(page);
    await page.goto(`/platform-admin/catalogue/products/${platformId}`);
    await openBlock(page, 'platform');
    const section = page.getByTestId('find-components');
    await expect(section.getByRole('button', { name: `Find components of ${platformName}` })).toBeEnabled();
    await section.getByRole('button', { name: `Find components of ${platformName}` }).click();
    const outcome = section.getByTestId('find-components-outcome');
    await expect(outcome).toContainText('2 modules found, 0 already in the library, 2 added as drafts. 1 dropped');
    await expect(outcome).toContainText('no capability links yet');
    expect(JSON.parse(requestBody)).toEqual({ platformName, vendor });
    // The platform page now lists its components, and the new drafts wait for review.
    await expect(page.getByTestId('product-components')).toContainText(`${platformName} Alpha`);
    await expect(page.getByTestId('product-components')).toContainText(`${platformName} Beta`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    await page.screenshot({ path: `test-results/catalogue-find-components-${String(viewport.width)}.png`, fullPage: true });
    await outcome.getByRole('link', { name: `${platformName} Alpha` }).click();
    await expect(page.getByTestId('part-of-note')).toContainText(platformName);
  });
}

/** Add a platform: one action from the Product catalogue adds the draft platform and starts the component search; adding it again opens what exists. */
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin adds a platform by name and its component search starts by itself at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const tag = randomUUID().replace(/[^a-f]/g, '').padEnd(6, 'q').slice(0, 6) + (viewport.width === 1280 ? 'big' : 'small');
    const vendor = `Addvend ${tag}`;
    const platformName = `Addplat ${tag}`;
    let searches = 0;
    await page.route('**/functions/v1/catalogue-find-products', async (route) => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 200, headers: cors, body: 'ok' }); return; }
      searches += 1;
      await route.fulfill({
        status: 200, headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({
          status: 'ok', searches: 1, inputTokens: 1000, outputTokens: 200, model: 'test-model', note: null,
          found: [{ product: `${platformName} Alpha`, vendor, summary: 'A module.', howItSupports: 'Does the first thing.', platform: platformName, claims: [{ kind: 'functional', sourceUrl: 'https://example.test/modules', statement: `${vendor} lists Alpha as a module of ${platformName}.` }] }],
          dropped: [],
        }),
      });
    });

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue/add');
    await page.getByTestId('add-platform').locator(':scope > summary').click();
    await page.getByLabel('Platform name').fill(platformName);
    await page.getByLabel('Vendor').fill(vendor);
    await page.getByRole('button', { name: 'Add platform and find its components' }).click();
    // The platform page opens and the search has started without another press.
    await expect(page.getByTestId('find-components-outcome')).toContainText('1 module found, 0 already in the library, 1 added as drafts');
    await expect(page.getByTestId('product-components')).toContainText(`${platformName} Alpha`);
    expect(searches).toBe(1);

    // Adding the same platform again finds it first (rule I1) and opens it; no second copy is made.
    await page.goto('/platform-admin/catalogue/add');
    await page.getByTestId('add-platform').locator(':scope > summary').click();
    await page.getByLabel('Platform name').fill(platformName.toUpperCase());
    await page.getByLabel('Vendor').fill(vendor);
    await page.getByRole('button', { name: 'Add platform and find its components' }).click();
    await expect(page.getByRole('heading', { name: platformName })).toBeVisible();
    await page.goto('/platform-admin/catalogue');
    await page.getByLabel('Find a product').fill(platformName);
    await expect(page.getByTestId('platform-tag')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
  });
}

/** Load your own research: a pasted table becomes draft products under a new draft platform; bad rows are named; loading it again adds nothing. Nothing is sent to an AI. */
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin loads their own research as drafts at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const tag = randomUUID().replace(/[^a-f]/g, '').padEnd(6, 'q').slice(0, 6) + (viewport.width === 1280 ? 'big' : 'small');
    const vendor = `Resvend ${tag}`;
    const platformName = `Resplat ${tag}`;
    let aiCalls = 0;
    await page.route('**/functions/v1/catalogue-find-products', async (route) => { aiCalls += 1; await route.abort(); });
    const table = [
      'Platform\tVendor\tProduct or module\tSummary\tSource link\tQuoted sentence\tKind',
      `${platformName}\t${vendor}\t${platformName} Billing\tBills customers.\thttps://example.test/billing\t${platformName} Billing produces accurate bills.\tfunctional`,
      `${platformName}\t${vendor}\t${platformName} Billing\tBills customers.\thttps://example.test/billing-2\t${platformName} Billing handles smart meter data.\tfunctional`,
      `${platformName}\t${vendor}\t${platformName} Field\tSends field crews.\thttps://example.test/field\t${platformName} Field schedules field crews.\t`,
      `${platformName}\t${vendor}\t${platformName} Broken\tHas a bad link.\thttp://example.test/broken\tA sentence.\t`,
    ].join('\n');

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue/tools');
    await openSection(page, 'load-research');
    const section = page.getByTestId('load-research');
    await expect(section.getByTestId('load-research-prompt')).toContainText('Never include prices', { useInnerText: false });
    await section.getByTestId('load-research-text').fill(table);
    await section.getByRole('button', { name: 'Check the rows' }).click();
    await expect(section.getByTestId('load-research-problems')).toContainText(`Line 5 (${platformName} Broken): the source link is not a public https web address.`);
    const fresh = section.getByTestId('load-research-new');
    await expect(fresh).toContainText(`${platformName} Billing`);
    await expect(fresh).toContainText('2 claims');
    await expect(section).toContainText(`first adds ${platformName} as draft platform`);
    await section.getByRole('button', { name: 'Load 2 as drafts' }).click();
    const done = section.getByTestId('load-research-done');
    await expect(done).toContainText(`${platformName} Field: draft, claims drafted by you, waiting for review.`);
    await expect(done).toContainText(`Draft platforms added first: ${platformName}.`);
    await page.screenshot({ path: `test-results/catalogue-load-research-${String(viewport.width)}.png`, fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);

    // Loading the same table again finds them first (rule I1) and adds nothing.
    await section.getByTestId('load-research-text').fill(table);
    await section.getByRole('button', { name: 'Check the rows' }).click();
    await expect(section.getByTestId('load-research-existing')).toContainText(`${platformName} Billing`);
    await expect(section.getByTestId('load-research-new')).toHaveCount(0);

    // The products list puts each one on the step it waits on (link first), and can show only what this person entered.
    await page.goto('/platform-admin/catalogue');
    await page.getByLabel('Find a product').fill(platformName);
    await page.getByTestId('step-link').click();
    await expect(page.getByTestId('section-products-link')).toContainText(`${platformName} Billing`);
    await expect(page.getByTestId('section-products-link')).toContainText('2 claims to review of 2');
    await expect(page.getByTestId('section-products-link')).toContainText('No capability link yet');
    await expect(page.getByTestId('section-products-link')).toContainText('Component of '.concat(platformName));
    await expect(page.getByTestId('section-products-link')).toContainText('Bills customers.');
    // The platform has no claims and no published component yet: no step, but it is in All products and says why.
    await page.getByTestId('step-all').click();
    await expect(page.getByTestId('section-products-all')).toContainText('publish one of its components first');
    await page.getByTestId('step-publish').click();
    await expect(page.getByTestId('section-products-publish-count')).toHaveText('0');
    // The platform has no claims, so it counts as added that day; the modules count as entered by this person.
    const { data: claimRow }: { data: { drafted_by_name: string | null } | null } = await createServiceRoleClient(loadEnv())
      .from('catalogue_product_claims').select('drafted_by_name').eq('statement', `${platformName} Field schedules field crews.`).single();
    const enteredBy = `Entered by ${claimRow?.drafted_by_name ?? 'a platform admin'} `;
    await page.getByTestId('came-from').getByRole('button', { name: enteredBy }).click();
    await page.getByTestId('step-link').click();
    await expect(page.getByTestId('section-products-link-count')).toHaveText('2');
    await page.screenshot({ path: `test-results/catalogue-products-grouped-${String(viewport.width)}.png`, fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);

    // Set aside: one draft from its page, then the rest of this person's loaded set from the list.
    await page.goto('/platform-admin/catalogue');
    await page.getByLabel('Find a product').fill(platformName);
    await page.getByTestId('step-link').click();
    await page.getByTestId('section-products-link').getByRole('link', { name: new RegExp(`${platformName} Field`) }).click();
    await openBlock(page, 'more');
    await page.getByLabel('Reason for setting aside').fill('Not needed for this test.');
    await page.getByRole('button', { name: 'Set aside (don’t publish)' }).click();
    await expect(page.getByTestId('status-publication')).toContainText('Set aside');
    await expect(page.getByTestId('status-publication')).toContainText('Not needed for this test.');
    await expect(page.getByTestId('status-next')).toContainText('set aside');
    await page.getByRole('link', { name: '← Product catalogue' }).click();
    await page.getByLabel('Find a product').fill(platformName);
    await page.getByTestId('step-all').click();
    await page.getByTestId('status-filter').getByRole('button', { name: 'Set aside', exact: true }).click();
    await expect(page.getByTestId('section-products-all')).toContainText(`${platformName} Field`);
    await expect(page.getByTestId('section-products-all-count')).toHaveText('1');
    // Waiting for review no longer lists it.
    await page.goto('/platform-admin/catalogue/review');
    await expect(page.getByText(`${platformName} Field`)).toHaveCount(0);
    // The rest of the set: the Billing module is set aside from the list, with one reason.
    await page.goto('/platform-admin/catalogue');
    await page.getByLabel('Find a product').fill(platformName);
    await page.getByTestId('came-from').getByRole('button', { name: enteredBy }).click();
    const batch = page.getByTestId('set-aside-batch');
    await batch.getByRole('button', { name: /^Set aside drafts from / }).click();
    const form = batch.getByTestId('set-aside-form');
    await form.getByLabel('Reason (recorded on each one)').fill('Set aside with its set.');
    await page.screenshot({ path: `test-results/catalogue-set-aside-batch-${String(viewport.width)}.png`, fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    await form.getByRole('button', { name: /^Set aside \d+ draft/ }).click();
    await expect(batch.getByTestId('set-aside-result')).toContainText('Set aside');
    // Bring one back from its page.
    await page.getByTestId('step-all').click();
    await page.getByTestId('status-filter').getByRole('button', { name: 'Set aside', exact: true }).click();
    const asideBlock = page.getByTestId('section-products-all');
    await expect(asideBlock).toBeVisible();
    await asideBlock.getByRole('link', { name: new RegExp(`${platformName} Field`) }).click();
    await page.getByTestId('bring-back').click();
    await expect(page.getByTestId('status-publication')).not.toContainText('Set aside');

    // The modules sit under the new platform.
    const { data: platformRow, error }: { data: { id: string } | null; error: { message: string } | null } =
      await createServiceRoleClient(loadEnv()).from('catalogue_products').select('id').eq('product', platformName).single();
    if (error || platformRow === null) throw new Error(`load-research: ${error?.message ?? 'platform not found'}`);
    await page.goto(`/platform-admin/catalogue/products/${platformRow.id}`);
    await expect(page.getByTestId('product-components')).toContainText(`${platformName} Billing`);
    await expect(page.getByTestId('product-components')).toContainText(`${platformName} Field`);
    expect(aiCalls).toBe(0);
  });
}

test('finding products says so in words when web search is not switched on', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const service = createServiceRoleClient(loadEnv());
  const suffix = randomUUID().slice(0, 8);
  const capabilityName = `Off test capability ${suffix}`;
  const mapId = randomUUID();
  const checked = (result: { error: { message: string } | null }) => { if (result.error) throw new Error(`find-products seed: ${result.error.message}`); };
  checked(await service.from('capability_maps').insert({ id: mapId, sector: 'utility', version: 800000 + (Number.parseInt(suffix.slice(0, 5), 16) % 90000), status: 'draft', title: `Off test set ${suffix}`, summary: 'Off test set', source_description: 'Playwright seed.' }));
  checked(await service.from('capability_map_items').insert({ id: randomUUID(), map_id: mapId, code: '1', parent_code: null, name: capabilityName, description: 'Definition.', level: 1, item_order: 10 }));
  checked(await service.from('capability_maps').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', mapId));
  await page.route('**/functions/v1/catalogue-find-products', async (route) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 200, headers: cors, body: 'ok' }); return; }
    await route.fulfill({ status: 503, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ status: 'error', code: 'web_search_off', message: 'Web search is not switched on for the platform AI account. Nothing was searched.' }) });
  });
  await signUpAdmin(page);
  await page.goto('/platform-admin/catalogue/tools');
  await openSection(page, 'find-products');
  const section = page.getByTestId('find-products');
  await section.getByLabel('Capability set').selectOption(mapId);
  await section.getByRole('option', { name: new RegExp(capabilityName) }).click();
  await section.getByRole('button', { name: 'Find products for this capability' }).click();
  await expect(section.getByRole('alert')).toContainText('Web search is not switched on for the platform AI account. Nothing was searched. Nothing was added.');
  await expect(section.getByTestId('find-products-result')).toHaveCount(0);
});

/**
 * Step 6b: Find products for a set. Proposals are computed from real library data (no AI); only the search function's answer is faked.
 * Accepting is a real edit through the guarded save, rejecting is a real record, and the run over capabilities with no product is recorded.
 */
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin accepts and rejects proposed links and searches a set's gaps at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const seed = randomUUID().slice(0, 8);
    // Letters only (a hex tail like 3cad reads as a currency code), and codes of its own so other runs' links never match.
    const suffix = seed.replace(/[0-9]/g, (digit) => String.fromCharCode(103 + Number(digit)));
    const group = String(Number.parseInt(seed.slice(0, 6), 16) % 9000 + 1000);
    const [gapCode, billingCode, meteringCode] = [`9${group}.1`, `9${group}.2`, `9${group}.3`];
    const zero = '00000000-0000-0000-0000-000000000000';
    const checked = (result: { error: { message: string } | null }) => { if (result.error) throw new Error(`set-products seed: ${result.error.message}`); };
    const base = 500000 + (Number.parseInt(seed.slice(0, 5), 16) % 40000);
    const oldMap = randomUUID();
    const newMap = randomUUID();
    for (const [id, version, title] of [[oldMap, base, `Old set ${suffix}`], [newMap, base + 50000, `New set ${suffix}`]] as const) {
      checked(await service.from('capability_maps').insert({ id, sector: 'utility', version, status: 'draft', title, summary: title, source_description: 'Playwright seed.' }));
    }
    checked(await service.from('capability_map_items').insert([
      { id: randomUUID(), map_id: oldMap, code: billingCode, parent_code: null, name: `Old billing ${suffix}`, description: 'Old.', level: 1, item_order: 10 },
      { id: randomUUID(), map_id: oldMap, code: meteringCode, parent_code: null, name: `Old metering ${suffix}`, description: 'Old.', level: 1, item_order: 20 },
      { id: randomUUID(), map_id: newMap, code: gapCode, parent_code: null, name: `Gap capability ${suffix}`, description: `Gap ${suffix} definition.`, level: 1, item_order: 10 },
      { id: randomUUID(), map_id: newMap, code: billingCode, parent_code: null, name: `New billing ${suffix}`, description: 'New.', level: 1, item_order: 20 },
      { id: randomUUID(), map_id: newMap, code: meteringCode, parent_code: null, name: `New metering ${suffix}`, description: 'New.', level: 1, item_order: 30 },
    ]));
    for (const id of [oldMap, newMap]) checked(await service.from('capability_maps').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', id));
    const seedProduct = async (name: string, code: string, capabilityName: string): Promise<string> => {
      const inserted: { data: { id: string } | null; error: { message: string } | null } = await service.from('catalogue_products').insert({
        code: `${name.toLowerCase()}-${suffix}`, product: `${name} ${suffix}`, vendor: `Vendor ${name} ${suffix}`, summary: 'Seeded for set products.', created_by: zero, updated_by: zero,
      }).select('id').single();
      if (inserted.error || !inserted.data) throw new Error(`set-products seed: ${inserted.error?.message ?? 'no row'}`);
      checked(await service.from('catalogue_product_capabilities').insert({ product_id: inserted.data.id, capability_map_id: oldMap, capability_code: code, capability_name: capabilityName, how_it_supports: 'Supports it.' }));
      return inserted.data.id;
    };
    await seedProduct('Billing', billingCode, `Old billing ${suffix}`);
    await seedProduct('Metering', meteringCode, `Old metering ${suffix}`);

    await page.route('**/functions/v1/catalogue-find-products', async (route) => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 200, headers: cors, body: 'ok' }); return; }
      await route.fulfill({
        status: 200, headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({
          status: 'ok', searches: 2, inputTokens: 3000, outputTokens: 400, model: 'test-model', note: null, dropped: [],
          found: [{ product: `Gap product ${suffix}`, vendor: 'Gap vendor', summary: 'Found for the gap.', howItSupports: 'It supports the gap.', claims: [{ kind: 'functional', sourceUrl: 'https://example.test/gap', statement: `Gap vendor says its product covers ${suffix}.` }] }],
        }),
      });
    });

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue/tools');
    await openSection(page, 'set-products');
    const section = page.getByTestId('set-products');
    await section.getByLabel('Capability set').selectOption(newMap);
    await expect(section.getByTestId('set-products-counts')).toContainText('3 capabilities, 0 with a product, 3 with none, 2 links proposed');
    const proposals = section.getByTestId('set-products-proposals');
    await expect(proposals).toContainText(`The same code (${billingCode})`);
    await expect(proposals).toContainText(`Old billing ${suffix}`);
    await expect(proposals).toContainText('Proposed by a rule');

    // Accept one: it becomes an edit of the product and leaves the list.
    await proposals.getByRole('checkbox', { name: new RegExp(`New billing ${suffix}`) }).check();
    await proposals.getByRole('button', { name: 'Accept 1 selected' }).click();
    await expect(section.getByRole('status').filter({ hasText: '1 link accepted' })).toBeVisible();
    await expect(section.getByTestId('set-products-counts')).toContainText('1 with a product');
    await expect(proposals).not.toContainText(`New billing ${suffix}`);

    // Reject the other with a reason: it needs the reason, then it never returns.
    await proposals.getByRole('checkbox', { name: new RegExp(`New metering ${suffix}`) }).check();
    await expect(proposals.getByRole('button', { name: 'Reject 1 selected' })).toBeDisabled();
    await proposals.getByLabel('Reason for rejecting').fill('Not the same capability');
    await proposals.getByRole('button', { name: 'Reject 1 selected' }).click();
    await expect(section.getByRole('status').filter({ hasText: '1 link rejected' })).toBeVisible();
    await expect(section.getByTestId('set-products-proposals')).toHaveCount(0);
    await expect(section.getByText('No links to propose.')).toBeVisible();

    // Search the capability with no product: the answer is faked, everything after it is real.
    const gaps = section.getByTestId('set-products-gaps');
    await gaps.getByRole('checkbox', { name: new RegExp(`Gap capability ${suffix}`) }).check();
    await section.getByRole('button', { name: 'Find products for these' }).click();
    const result = section.getByTestId('set-products-result');
    await expect(result).toContainText(`Gap capability ${suffix}: 1 found, 0 already in the library, 1 added for review`);
    await expect(result.getByRole('link', { name: `Gap product ${suffix}` })).toBeVisible();
    await expect(page.getByTestId('check-runs')).toContainText('Find products for a set: 2 searches, 1 product found');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    await page.screenshot({ path: `test-results/catalogue-set-products-${String(viewport.width)}.png`, fullPage: true });
  });
}

/**
 * Suggest links for products with none. The product list, the proposals, the accept (a real edit through the guarded save) and the run record are real;
 * only the function's answer is faked, and the fake checks that it was sent the product's own text and never anything else.
 */
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin suggests links for a product with none and accepts one at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const seed = randomUUID().slice(0, 8);
    const suffix = seed.replace(/[0-9]/g, (digit) => String.fromCharCode(103 + Number(digit)));
    const group = String(Number.parseInt(seed.slice(0, 6), 16) % 9000 + 1000);
    const [fieldCode, otherCode] = [`8${group}.1`, `8${group}.2`];
    const zero = '00000000-0000-0000-0000-000000000000';
    const checked = (result: { error: { message: string } | null }) => { if (result.error) throw new Error(`suggest-links seed: ${result.error.message}`); };
    const base = 700000 + (Number.parseInt(seed.slice(0, 5), 16) % 40000);
    const mapId = randomUUID();
    checked(await service.from('capability_maps').insert({ id: mapId, sector: 'utility', version: base, status: 'draft', title: `Suggest set ${suffix}`, summary: 'Suggest.', source_description: 'Playwright seed.' }));
    checked(await service.from('capability_map_items').insert([
      { id: randomUUID(), map_id: mapId, code: fieldCode, parent_code: null, name: `Field scheduling ${suffix}`, description: 'Plan and dispatch field crews.', level: 1, item_order: 10 },
      { id: randomUUID(), map_id: mapId, code: otherCode, parent_code: null, name: `Outage reporting ${suffix}`, description: 'Report outages.', level: 1, item_order: 20 },
    ]));
    checked(await service.from('capability_maps').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', mapId));
    const quote = `schedules field crews across the network ${suffix}`;
    const inserted: { data: { id: string } | null; error: { message: string } | null } = await service.from('catalogue_products').insert({
      code: `000-suggest-${suffix}`, product: `000 Suggest ${suffix}`, vendor: `Vendor ${suffix}`, summary: `This product ${quote}.`, created_by: zero, updated_by: zero,
    }).select('id').single();
    if (inserted.error || !inserted.data) throw new Error(`suggest-links seed: ${inserted.error?.message ?? 'no row'}`);
    const productId = inserted.data.id;

    let sentOutside = 0;
    await page.route('**/functions/v1/catalogue-find-products', async (route) => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 200, headers: cors, body: 'ok' }); return; }
      const body = route.request().postDataJSON() as { purpose?: string; product?: { name: string }; capabilities?: { code: string }[] };
      if (body.purpose !== 'suggest_links') sentOutside += 1;
      const mine = body.product?.name === `000 Suggest ${suffix}`;
      await route.fulfill({
        status: 200, headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({
          status: 'ok', inputTokens: 1200, outputTokens: 150, model: 'test-model', note: null, dropped: 0,
          suggestions: mine ? [{ code: fieldCode, howItSupports: 'It schedules the field crews.', quote }] : [],
        }),
      });
    });

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue/tools');
    await openSection(page, 'set-products');
    const section = page.getByTestId('set-products');
    await section.getByLabel('Capability set').selectOption(mapId);
    const suggestBlock = section.getByTestId('set-products-suggest');
    await expect(suggestBlock).toContainText('no capability link');
    await suggestBlock.getByRole('button', { name: 'Suggest links for products with none' }).click();
    await expect(suggestBlock.getByTestId('set-products-suggest-result')).toContainText('suggested for 1 product');
    expect(sentOutside).toBe(0);

    // The suggestion is labelled as the Researcher's, with the words it relied on, and nothing is linked yet.
    const proposals = section.getByTestId('set-products-proposals');
    await expect(proposals).toContainText(`Field scheduling ${suffix}`);
    await expect(section.getByTestId('set-products-ai-note')).toContainText('Suggested by the Researcher (AI). Nothing is saved until you accept it.');
    await expect(proposals).not.toContainText('Suggested by the Researcher');
    await expect(proposals).toContainText('From the product text:');
    await expect(proposals).toContainText(quote);
    await expect(page.getByTestId('check-runs')).toContainText('Suggest links: 1 link suggested');
    expect((await service.from('catalogue_product_capabilities').select('product_id').eq('product_id', productId)).data).toEqual([]);

    // Accepting is a real edit: the link now exists and the product leaves the no-link list.
    await proposals.getByRole('checkbox', { name: new RegExp(`Field scheduling ${suffix}`) }).check();
    await proposals.getByRole('button', { name: 'Accept 1 selected' }).click();
    await expect(section.getByRole('status').filter({ hasText: '1 link accepted' })).toBeVisible();
    const links = await service.from('catalogue_product_capabilities').select('capability_code,how_it_supports').eq('product_id', productId);
    expect(links.data).toEqual([{ capability_code: fieldCode, how_it_supports: 'It schedules the field crews.' }]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    await page.screenshot({ path: `test-results/catalogue-suggest-links-${String(viewport.width)}.png`, fullPage: true });
  });
}

/** Results presentation: a moved link can be pointed at its new address, a gone link kept for now, each recorded with a name; groups are closed until opened. */
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin acts on moved and gone source links at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const seed = randomUUID().slice(0, 8);
    const suffix = seed.replace(/[0-9]/g, (digit) => String.fromCharCode(103 + Number(digit)));
    const zero = '00000000-0000-0000-0000-000000000000';
    const checked = (result: { error: { message: string } | null }) => { if (result.error) throw new Error(`link actions seed: ${result.error.message}`); };
    const inserted: { data: { id: string } | null; error: { message: string } | null } = await service.from('catalogue_products').insert({
      code: `link-actions-${suffix}`, product: `Link actions product ${suffix}`, vendor: `Link vendor ${suffix}`, summary: 'Used to act on source links.', created_by: zero, updated_by: zero,
    }).select('id').single();
    if (inserted.error || !inserted.data) throw new Error(`link actions seed: ${inserted.error?.message ?? 'no row'}`);
    const productId = inserted.data.id;
    const movedUrl = `https://example.test/${suffix}/old/page`;
    const newUrl = `https://example.test/${suffix}/new/page`;
    const goneUrl = `https://example.test/gone-${suffix}`;
    checked(await service.from('catalogue_product_claims').insert([
      { product_id: productId, position: 1, kind: 'functional', statement: 'The vendor describes a page that moved.', source_url: movedUrl, source_date: '2026-11-01' },
      { product_id: productId, position: 2, kind: 'deployment', statement: 'The vendor describes a page that has gone.', source_url: goneUrl, source_date: '2026-11-01' },
    ]));
    checked(await service.from('catalogue_source_checks').insert([
      { url: movedUrl, result: 'moved', http_status: 200, final_url: newUrl, checked_by: zero },
      { url: goneUrl, result: 'gone', http_status: 404, checked_by: zero },
    ]));
    // The link checker is faked so the new address is checked as working; every save after it is real.
    await page.route('**/functions/v1/catalogue-link-check', async (route) => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 200, headers: cors, body: 'ok' }); return; }
      const urls = (JSON.parse(route.request().postData() ?? '{}') as { urls?: string[] }).urls ?? [];
      await route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ status: 'ok', results: urls.map((url) => ({ url, result: 'works', httpStatus: 200, finalUrl: null, note: null })) }) });
    });

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue/review');
    await openSection(page, 'links');
    const counts = page.getByTestId('source-links-counts');
    await expect(counts).toContainText('Moved');
    await expect(counts).toContainText('Gone');
    const moved = page.getByTestId('source-links-group-moved');
    await expect(moved.getByText(movedUrl)).toBeHidden();
    await moved.locator(':scope > summary').click();
    const row = moved.getByTestId('source-link-row').filter({ hasText: movedUrl });
    await expect(row).toContainText('(same site)');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    await row.getByRole('button', { name: 'Use the new address', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Pointed 1 product at the new address' })).toBeVisible();
    const claim = await service.from('catalogue_product_claims').select('source_url').eq('product_id', productId).eq('position', 1).single();
    expect((claim.data as { source_url: string }).source_url).toBe(newUrl);
    await expect(page.getByTestId('source-link-row').filter({ hasText: movedUrl })).toHaveCount(0);

    // Keep the gone link for now: it leaves the list, with who and why recorded, and can be brought back.
    const gone = page.getByTestId('source-links-group-gone');
    await gone.locator(':scope > summary').click();
    await gone.getByTestId('source-link-row').filter({ hasText: goneUrl }).getByRole('button', { name: 'Keep for now' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Kept for 30 days' })).toBeVisible();
    await expect(counts).toContainText('1 kept for now');
    const kept = await service.from('catalogue_source_checks').select('hidden_until,hidden_by_name,hidden_reason').eq('url', goneUrl).single();
    const keptRow = kept.data as { hidden_until: string | null; hidden_by_name: string | null; hidden_reason: string | null };
    expect(keptRow.hidden_until).not.toBeNull();
    expect(keptRow.hidden_by_name).toBeTruthy();
    await page.getByLabel('Show kept links').check();
    const goneGroup = page.getByTestId('source-links-group-gone');
    await expect(goneGroup).toBeAttached();
    if (!(await goneGroup.evaluate((element) => (element as HTMLDetailsElement).open))) await goneGroup.locator(':scope > summary').click();
    await expect(page.getByTestId('source-link-row').filter({ hasText: goneUrl })).toContainText('Kept until');
    await page.getByTestId('source-link-row').filter({ hasText: goneUrl }).getByRole('button', { name: 'Bring back' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Brought back into the list' })).toBeVisible();
    await page.screenshot({ path: `test-results/catalogue-link-actions-${String(viewport.width)}.png`, fullPage: true });
  });
}

/** Results presentation: the same product under two names is listed as a possible duplicate, merged into the one a person keeps, recorded, and the merge can be undone. */
for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin merges a duplicate product and undoes it at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const suffix = randomUUID().slice(0, 8).replace(/[0-9]/g, (digit) => String.fromCharCode(103 + Number(digit)));
    const zero = '00000000-0000-0000-0000-000000000000';
    const checked = (result: { error: { message: string } | null }) => { if (result.error) throw new Error(`duplicates seed: ${result.error.message}`); };
    const make = async (code: string, product: string): Promise<string> => {
      const made: { data: { id: string } | null; error: { message: string } | null } = await service.from('catalogue_products').insert({
        code: `${code}-${suffix}`, product, vendor: `Dupvendor ${suffix}`, summary: 'Used to merge duplicates.', created_by: zero, updated_by: zero,
      }).select('id').single();
      if (made.error || !made.data) throw new Error(`duplicates seed: ${made.error?.message ?? 'no row'}`);
      return made.data.id;
    };
    const keptId = await make('dup-kept', `Network manager ${suffix}`);
    const mergedId = await make('dup-merged', `Dupvendor ${suffix} Network manager ${suffix}`);
    checked(await service.from('catalogue_product_claims').insert({ product_id: mergedId, position: 1, kind: 'functional', statement: 'The vendor describes the second copy of this product.', source_url: 'https://example.test/second-copy', source_date: '2026-11-01' }));

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue/review');
    await openSection(page, 'duplicates');
    const duplicates = page.getByTestId('duplicates');
    const pair = duplicates.getByTestId('duplicate-pair').filter({ hasText: `Dupvendor ${suffix}` });
    await expect(pair).toContainText('The same name once the vendor’s name is left out');
    await pair.getByRole('button', { name: new RegExp(`^Keep Network manager ${suffix}, merge`) }).click();
    await expect(pair).toContainText('can be restored');
    await pair.getByRole('button', { name: 'Merge', exact: true }).click();
    await expect(duplicates.getByRole('status').filter({ hasText: 'Merged.' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);

    const record = await service.from('catalogue_product_merges').select('kept_product_id,merged_by_name').eq('merged_product_id', mergedId).single();
    expect((record.data as { kept_product_id: string; merged_by_name: string | null }).kept_product_id).toBe(keptId);
    expect((record.data as { merged_by_name: string | null }).merged_by_name).toBeTruthy();
    const carried = await service.from('catalogue_product_claims').select('statement').eq('product_id', keptId);
    expect((carried.data as { statement: string }[]).map((claim) => claim.statement)).toEqual(['The vendor describes the second copy of this product.']);

    await duplicates.getByTestId('merged-products').locator('summary').click();
    await duplicates.getByTestId('merged-row').filter({ hasText: `Dupvendor ${suffix}` }).getByRole('button', { name: 'Undo merge' }).click();
    await expect(duplicates.getByRole('status').filter({ hasText: 'is back in the lists' })).toBeVisible();
    const after = await service.from('catalogue_product_merges').select('merged_product_id').eq('merged_product_id', mergedId);
    expect(after.data ?? []).toEqual([]);
    await page.screenshot({ path: `test-results/catalogue-duplicates-${String(viewport.width)}.png`, fullPage: true });
  });
}

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test(`an admin names a platform for a product and sees its components at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const suffix = randomUUID().slice(0, 8).replace(/[0-9]/g, (digit) => String.fromCharCode(103 + Number(digit)));
    const zero = '00000000-0000-0000-0000-000000000000';
    const vendor = `Platvendor ${suffix}`;
    const make = async (code: string, product: string, partOf: string | null): Promise<string> => {
      const made: { data: { id: string } | null; error: { message: string } | null } = await service.from('catalogue_products').insert({
        code: `${code}-${suffix}`, product, vendor, summary: 'Used by the platform test.', part_of_product_id: partOf, created_by: zero, updated_by: zero,
      }).select('id').single();
      if (made.error || !made.data) throw new Error(`platform seed: ${made.error?.message ?? 'no row'}`);
      return made.data.id;
    };
    const platformId = await make('plat', `Gridsuite ${suffix}`, null);
    const knownPart = await make('known', `Gridsuite ${suffix} Network`, platformId);
    const looseId = await make('loose', `Gridsuite ${suffix} Billing`, null);

    await signUpAdmin(page);
    // The platform and its own component are not offered as a possible duplicate; the loose product is.
    await page.goto('/platform-admin/catalogue/review');
    await openSection(page, 'duplicates');
    const pairs = page.getByTestId('duplicate-pair').filter({ hasText: vendor });
    await expect(pairs.filter({ hasText: `Gridsuite ${suffix} Billing` })).toHaveCount(1);
    await expect(pairs.filter({ hasText: `Gridsuite ${suffix} Network` })).toHaveCount(0);

    // The product list says which is the platform and which is a component.
    await page.goto('/platform-admin/catalogue');
    await page.getByLabel('Find a product').fill(suffix);
    await expect(page.getByTestId('platform-tag')).toContainText('Platform with 1 component');
    await expect(page.getByTestId('component-tag')).toContainText(`Component of Gridsuite ${suffix}`);

    // The platform page lists its components and offers no "Part of" choice.
    await page.goto(`/platform-admin/catalogue/products/${platformId}`);
    await expect(page.getByTestId('product-components')).toContainText(`Gridsuite ${suffix} Network`);
    await expect(page.getByTestId('part-of-select')).toHaveCount(0);

    // A loose product is named as a component in the editor, and the choice is saved.
    await page.goto(`/platform-admin/catalogue/products/${looseId}`);
    await openBlock(page, 'platform');
    const select = page.getByTestId('part-of-select');
    await expect(select.locator('option', { hasText: `Gridsuite ${suffix} (${vendor})` })).toHaveCount(1);
    await expect(select.locator('option', { hasText: `Gridsuite ${suffix} Network` })).toHaveCount(0);
    await select.selectOption(platformId);
    await page.getByRole('button', { name: 'Save product' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Product saved' })).toBeVisible();
    await expect(page.getByTestId('part-of-note')).toContainText(`Gridsuite ${suffix}`);
    const saved = await service.from('catalogue_products').select('part_of_product_id').eq('id', looseId).single();
    expect((saved.data as { part_of_product_id: string | null }).part_of_product_id).toBe(platformId);
    expect(knownPart).not.toBe(looseId);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    await page.screenshot({ path: `test-results/catalogue-platform-${String(viewport.width)}.png`, fullPage: true });
  });
}

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test(`an admin confirms and turns down suggested platforms at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const service = createServiceRoleClient(loadEnv());
    const suffix = randomUUID().slice(0, 8).replace(/[0-9]/g, (digit) => String.fromCharCode(103 + Number(digit)));
    const zero = '00000000-0000-0000-0000-000000000000';
    const vendor = `Suggestco ${suffix}`;
    const make = async (code: string, product: string, productVendor: string): Promise<string> => {
      const made: { data: { id: string } | null; error: { message: string } | null } = await service.from('catalogue_products').insert({
        code: `${code}-${suffix}`, product, vendor: productVendor, summary: 'Used by the suggested platforms test.', created_by: zero, updated_by: zero,
      }).select('id').single();
      if (made.error || !made.data) throw new Error(`suggestion seed: ${made.error?.message ?? 'no row'}`);
      return made.data.id;
    };
    const one = await make('s1', `Gridworks ${suffix} Network`, vendor);
    const two = await make('s2', `Gridworks ${suffix} Billing`, vendor);
    const three = await make('s3', `Fieldkit ${suffix} Mobile`, `${vendor} Two`);
    const four = await make('s4', `Fieldkit ${suffix} Tablet`, `${vendor} Two`);

    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue/review');
    await openSection(page, 'platforms');
    const panel = page.getByTestId('platform-suggestions');
    const gridworks = panel.getByTestId('platform-suggestion').filter({ hasText: `Gridworks ${suffix}` });
    await expect(gridworks).toContainText('Not in the library yet');
    await gridworks.getByRole('checkbox', { name: `Gridworks ${suffix} Billing` }).uncheck();
    await gridworks.getByRole('button', { name: new RegExp(`^Make 1 selected part of Gridworks ${suffix}`) }).click();
    await expect(panel.getByRole('status').filter({ hasText: 'was added as a draft' })).toBeVisible();
    const platform = await service.from('catalogue_products').select('id,product').eq('vendor', vendor).eq('product', `Gridworks ${suffix}`).single();
    const platformId = (platform.data as { id: string }).id;
    const linked = await service.from('catalogue_products').select('id,part_of_product_id').in('id', [one, two]);
    const byId = new Map((linked.data as { id: string; part_of_product_id: string | null }[]).map((row) => [row.id, row.part_of_product_id]));
    expect(byId.get(one)).toBe(platformId);
    expect(byId.get(two)).toBeNull();

    // The other vendor's pair is turned down, and does not come back.
    const fieldkit = panel.getByTestId('platform-suggestion').filter({ hasText: `Fieldkit ${suffix}` });
    await expect(fieldkit).toHaveCount(1);
    await fieldkit.getByRole('button', { name: 'Not a platform: stop suggesting this' }).click();
    await expect(panel.getByRole('status').filter({ hasText: 'Not suggesting' })).toBeVisible();
    await page.reload();
    await openSection(page, 'platforms');
    const again = page.getByTestId('platform-suggestions');
    await expect(again.getByTestId('platform-suggestion').filter({ hasText: `Gridworks ${suffix}` })).toHaveCount(1);
    await expect(again.getByTestId('platform-suggestion').filter({ hasText: `Fieldkit ${suffix}` })).toHaveCount(0);
    const rejected = await service.from('catalogue_rejected_platform_pairs').select('product_id,rejected_by_name').in('product_id', [three, four]);
    expect((rejected.data as unknown[]).length).toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    await page.screenshot({ path: `test-results/catalogue-platform-suggestions-${String(viewport.width)}.png`, fullPage: true });
  });
}
