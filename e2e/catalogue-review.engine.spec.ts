/**
 * Catalogue claim review (proposals/PROPOSAL-catalogue-maintenance.md, step 1).
 * A claim is drafted first and reviewed second; the server records who and
 * when. Not a golden-path spec: becoming a platform admin needs a service-role
 * insert, and one waiting claim is seeded the same way, so this is an
 * `*.engine.spec.ts` like `platform-admin.engine.spec.ts`.
 *
 * Needs a real Supabase like every Playwright spec here.
 */
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { createServiceRoleClient, createSupabaseClient } from '../src/db/client';
import { loadEnv } from '../src/db/env';

async function signUpAdmin(page: Page): Promise<void> {
  const env = loadEnv();
  const service = createServiceRoleClient(env);
  const email = `catalogue-review-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  await page.goto('/sign-in');
  await page.getByText("Don't have an account? Create one").click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Your organisations' })).toBeVisible();
  const signedIn = createSupabaseClient(env);
  const { error: signInError } = await signedIn.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`catalogue-review fixture sign-in: ${signInError.message}`);
  const { data, error: userError } = await signedIn.auth.getUser();
  if (userError) throw new Error(`catalogue-review fixture: ${userError.message}`);
  const { error } = await service.from('platform_admins').insert({ user_id: data.user.id, granted_by: null });
  if (error) throw new Error(`catalogue-review fixture: ${error.message}`);
  await page.reload();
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
  test(`an admin reviews a drafted claim in the editor and in the queue at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await signUpAdmin(page);
    const suffix = randomUUID().slice(0, 8);

    await page.goto('/platform-admin/catalogue/products/new');
    await page.getByLabel('Product', { exact: true }).fill(`Review test ${suffix}`);
    await page.getByLabel('Vendor').fill('Review test vendor');
    await page.getByLabel('Stable code').fill(`review-test-${suffix}`);
    await page.getByLabel('Summary').fill('A product used to check claim review.');
    await page.getByRole('button', { name: 'Add claim' }).click();
    await page.getByLabel('Source URL').fill('https://example.test/review');
    await page.getByLabel('Statement').fill('The vendor describes this product as a test product.');
    await page.getByRole('button', { name: 'Save product' }).click();
    await expect(page.getByText(/Product saved/)).toBeVisible();

    // The summary is always shown under the title; a saved product is renamed from the header, without opening Details.
    await expect(page.getByTestId('product-summary')).toContainText('A product used to check claim review.');
    await page.getByRole('button', { name: 'Rename' }).click();
    await page.getByLabel('Product name').fill(`Review test ${suffix} renamed`);
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Save product' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Review test ${suffix} renamed`);

    // Saved but not reviewed: the claim says so, with who drafted it.
    await expect(page.getByTestId('claim-status')).toContainText('Waiting for review');
    await expect(page.getByTestId('claim-status')).toContainText('Entered by');

    // Reviewing is its own step, recorded by the server.
    await openClaim(page);
    await page.getByLabel(/I have checked this claim against its source/).check();
    await page.getByRole('button', { name: 'Save product' }).click();
    await expect(page.getByText(/1 claim marked as reviewed by you/)).toBeVisible();
    await expect(page.getByTestId('claim-status')).toContainText('Reviewed by');

    // Editing a reviewed claim sends it back to review.
    await openClaim(page);
    await page.getByLabel('Statement').fill('The vendor describes this product as a changed test product.');
    await expect(page.getByTestId('claim-status')).toContainText('it will need review again');
    await page.getByRole('button', { name: 'Save product' }).click();
    await expect(page.getByTestId('claim-status')).toContainText('Waiting for review');

    // The same claim shows in the queue, reached from the admin navigation, and is reviewed from there.
    await page.getByRole('navigation', { name: 'Platform admin' }).getByRole('link', { name: 'Waiting for review' }).click();
    await expect(page.getByRole('heading', { name: 'Waiting for review' })).toBeVisible();
    // The page settles first; the first block with something waiting opens (claims come first), and is opened here if not.
    await expect(page.getByTestId('catalogue-review-queue')).toHaveAttribute('data-ready', 'true');
    const claimsBlock = page.getByTestId('section-claims');
    if ((await claimsBlock.getAttribute('open')) === null) await claimsBlock.locator(':scope > summary').click();
    await expect(page.getByTestId('review-totals')).toContainText('to review');
    // A count at the top opens its block and brings it into view.
    await claimsBlock.locator(':scope > summary').click();
    await expect(claimsBlock).not.toHaveAttribute('open', '');
    await page.getByTestId('chip-claims').click();
    await expect(claimsBlock).toHaveAttribute('open', '');
    await expect(page.getByTestId('review-counts')).toContainText('on');
    // The claims are one flat list: everything needed to check one is on its row, with nothing to open first.
    await claimsBlock.getByLabel('Search products, vendors or statements').fill(`Review test ${suffix}`);
    const row = page.getByTestId('review-claim').filter({ hasText: `Review test ${suffix}` });
    await expect(row).toHaveCount(1);
    await expect(row.getByText('changed test product')).toBeVisible();
    await expect(row.getByRole('link', { name: /example\.test\/review/ })).toHaveAttribute('href', 'https://example.test/review');
    await expect(row.getByTestId('review-claim-ai')).toContainText('AI check: not run');
    // Nothing is ticked at first, and the bulk button says so.
    await expect(page.getByTestId('mark-selected')).toBeDisabled();
    await expect(row.getByRole('button', { name: 'Mark reviewed by me' })).toBeEnabled();
    // Ticking it and marking the selection asks once, saying what the person is confirming; cancelling changes nothing.
    await row.getByRole('checkbox').check();
    await expect(page.getByTestId('mark-selected')).toContainText('Mark 1 selected as reviewed by me');
    await page.getByTestId('mark-selected').click();
    await expect(page.getByTestId('confirm-review')).toContainText('You are confirming that you have checked these 1 claim');
    await page.getByTestId('confirm-review').getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByTestId('confirm-review')).toHaveCount(0);
    await expect(row).toHaveCount(1);
    await page.getByTestId('mark-selected').click();
    await page.getByTestId('confirm-review').getByRole('button', { name: 'Mark 1 as reviewed' }).click();
    await expect(page.getByText(/Marked 1 claim as reviewed by you/)).toBeVisible();
    await expect(page.getByTestId('review-claim').filter({ hasText: `Review test ${suffix}` })).toHaveCount(0);
    await page.screenshot({ path: `test-results/catalogue-review-${String(viewport.width)}.png`, fullPage: true });
  });
}
