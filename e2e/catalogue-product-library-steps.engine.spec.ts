/**
 * The Product library work queue (proposals/PROPOSAL-catalogue-one-journey.md,
 * PRs 1 and 2): the step bar counts what is waiting on each next step, every
 * row reads the same, and Tidy up and Review are steps of the same page. Not a
 * golden-path spec: becoming a platform admin needs a service-role insert, so
 * this is an `*.engine.spec.ts`.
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
  const email = `catalogue-steps-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  await page.goto('/sign-in');
  await page.getByText("Don't have an account? Create one").click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Your organisations' })).toBeVisible();
  const signedIn = createSupabaseClient(env);
  const { error: signInError } = await signedIn.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`catalogue-steps fixture sign-in: ${signInError.message}`);
  const { data, error: userError } = await signedIn.auth.getUser();
  if (userError) throw new Error(`catalogue-steps fixture: ${userError.message}`);
  const { error } = await service.from('platform_admins').insert({ user_id: data.user.id, granted_by: null });
  if (error) throw new Error(`catalogue-steps fixture: ${error.message}`);
  await page.reload();
}


for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin sees what is waiting on each step and the same row everywhere at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await signUpAdmin(page);
    const suffix = randomUUID().replace(/[^a-f]/g, '').padEnd(6, 'q').slice(0, 6);
    const name = `Stepper ${suffix}`;

    await page.goto('/platform-admin/catalogue/products/new');
    await page.getByLabel('Product', { exact: true }).fill(name);
    await page.getByLabel('Vendor').fill(`Stepvend ${suffix}`);
    await page.getByLabel('Stable code').fill(`stepper-${suffix}`);
    await page.getByLabel('Summary').fill('Schedules crews for a step test.');
    await page.getByRole('button', { name: 'Add claim' }).click();
    await page.getByLabel('Source URL').fill('https://example.test/stepper');
    await page.getByLabel('Statement').fill('The vendor says Stepper schedules crews.');
    await page.getByRole('button', { name: 'Save product' }).click();
    await expect(page.getByText(/Product saved/)).toBeVisible();

    // The library settles, then shows the step bar: Tidy up, Link, Review, Publish and All products.
    await page.goto('/platform-admin/catalogue');
    await expect(page.getByTestId('catalogue-products-admin')).toHaveAttribute('data-ready', 'true');
    for (const id of ['tidy', 'link', 'review', 'publish', 'all']) await expect(page.getByTestId(`step-${id}`)).toBeVisible();
    // No capability link yet, so it is on Link (the first step that applies), not on Review.
    await page.getByTestId('step-link').click();
    await page.getByLabel('Search').fill(suffix);
    const row = page.getByTestId('section-products-link').getByTestId('product-row').filter({ hasText: name });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Application');
    await expect(row).toContainText(`Stepvend ${suffix}`);
    await expect(row).toContainText('Schedules crews for a step test.');
    await expect(row).toContainText('No capability link yet');
    await expect(row).toContainText('Next: link');
    // The vendor filter narrows this step, the cards follow it, and the line says what is hidden.
    await page.getByLabel('Search').fill('');
    await page.getByTestId('vendor-filter').selectOption(`Stepvend ${suffix}`);
    await expect(page.getByTestId('step-link-count')).toHaveText('1');
    await expect(page.getByTestId('step-all-count')).toHaveText('1');
    await expect(page.getByTestId('filter-result')).toContainText('Showing 1 of');
    await expect(page.getByTestId('section-products-link').getByTestId('product-row')).toHaveCount(1);
    // Nothing on Review matches: it says so, points to where the match is, and keeps the step chosen.
    await page.getByTestId('step-review').click();
    await expect(page.getByTestId('step-empty')).toContainText('Nothing in Review matches these filters.');
    await expect(page.getByTestId('step-empty')).toContainText('Link (1)');
    await page.getByTestId('step-empty').getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByTestId('filter-result')).toHaveCount(0);
    await page.getByTestId('step-link').click();
    await page.getByLabel('Search').fill(suffix);
    // Tidy up belongs to its own card: it is not shown under Link, Review, Publish or All products.
    await expect(page.getByTestId('section-products-tidy')).toBeHidden();
    await page.getByTestId('step-review').click();
    await expect(page.getByTestId('section-products-review')).not.toContainText(name);

    // Tidy up is a step of the same page: duplicates and platform suggestions, with an empty line when there are none.
    await page.getByTestId('step-tidy').click();
    await expect(page.getByTestId('section-products-tidy')).toBeVisible();
    await expect(page.getByTestId('section-products-tidy-count')).toHaveText(await page.getByTestId('step-tidy-count').innerText());
    // The filters change the product lists, so they are not offered on Tidy up.
    await expect(page.getByTestId('list-filters')).toHaveCount(0);

    // All products has a status filter and shows the same row.
    await page.getByTestId('step-all').click();
    await page.getByTestId('status-filter').getByRole('button', { name: 'Not published yet', exact: true }).click();
    await expect(page.getByTestId('section-products-all')).toContainText(name);
    await expect(page.getByTestId('section-products-tidy')).toBeHidden();
    await page.screenshot({ path: `test-results/catalogue-library-steps-${String(viewport.width)}.png`, fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
  });
}
