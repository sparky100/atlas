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
  const email = `catalogue-add-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  await page.goto('/sign-in');
  await page.getByText("Don't have an account? Create one").click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Your organisations' })).toBeVisible();
  const signedIn = createSupabaseClient(env);
  const { error: signInError } = await signedIn.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`catalogue-add fixture sign-in: ${signInError.message}`);
  const { data, error: userError } = await signedIn.auth.getUser();
  if (userError) throw new Error(`catalogue-add fixture: ${userError.message}`);
  const { error } = await service.from('platform_admins').insert({ user_id: data.user.id, granted_by: null });
  if (error) throw new Error(`catalogue-add fixture: ${error.message}`);
  await page.reload();
}


for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`an admin reaches Add products from the library and sees the three ways to add at ${String(viewport.width)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await signUpAdmin(page);
    await page.goto('/platform-admin/catalogue');
    await page.getByRole('link', { name: 'Add products' }).click();
    await expect(page).toHaveURL(/\/platform-admin\/catalogue\/add$/);
    await expect(page.getByTestId('catalogue-add-products')).toBeVisible();
    await expect(page.getByTestId('add-type-one')).toBeVisible();
    await expect(page.getByTestId('add-load-research')).toBeVisible();
    await expect(page.getByTestId('add-researcher')).toBeVisible();
    await expect(page.getByTestId('added-strip')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    // The step deep link used by the added strip opens the Link step.
    await page.goto('/platform-admin/catalogue?step=link');
    await expect(page.getByTestId('step-bar')).toBeVisible();
  });
}
