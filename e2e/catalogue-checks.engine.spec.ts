/**
 * Find what it supports (proposals/PROPOSAL-catalogue-one-journey.md, PR 3): on
 * the Link step the AI compares each unlinked product's own text with every
 * published capability set. The product list, the proposals, the accept and
 * reject (real edits through the guarded save and the rejected-links table) and
 * the run record are real; only the function's answer is faked, and the fake
 * checks it was sent only the product's own text. Not a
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
  const email = `catalogue-checks-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  await page.goto('/sign-in');
  await page.getByText("Don't have an account? Create one").click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Your organisations' })).toBeVisible();
  const signedIn = createSupabaseClient(env);
  const { error: signInError } = await signedIn.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`catalogue-checks fixture sign-in: ${signInError.message}`);
  const { data, error: userError } = await signedIn.auth.getUser();
  if (userError) throw new Error(`catalogue-checks fixture: ${userError.message}`);
  const { error } = await service.from('platform_admins').insert({ user_id: data.user.id, granted_by: null });
  if (error) throw new Error(`catalogue-checks fixture: ${error.message}`);
  await page.reload();
}


for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin reaches Checks from the library and sees upkeep in one place at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue');
    await page.getByRole('link', { name: 'Checks', exact: true }).first().click();
    await expect(page).toHaveURL(/\/platform-admin\/catalogue\/checks$/);
    await expect(page.getByRole('heading', { name: 'Checks' })).toBeVisible();
    await expect(page.getByTestId('catalogue-checks')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByTestId('checks-summary')).toContainText('to look at');
    for (const id of ['look-at', 'links', 'run', 'monthly', 'coverage']) {
      await expect(page.getByTestId(`section-${id}`)).toBeVisible();
    }
    const nav = page.getByRole('navigation', { name: 'Platform admin' });
    await expect(nav.getByRole('link', { name: /Checks/ })).toHaveAttribute('aria-current', 'page');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
  });
}
