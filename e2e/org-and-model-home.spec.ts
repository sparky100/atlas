/**
 * OrgHome and ModelHome's core user path (Sprint H1 item 9, closing the
 * audit's own "zero Playwright coverage" finding for both —
 * docs/AUDIT-2026-09-U2.md §5.3): sign up, create an organisation through
 * the UI, land on OrgHome and see the owner role chip, create a model
 * through the UI, land on ModelHome. Sprint U3b replaced ModelHome's own
 * placeholder link list with the two front doors (UI-principles §3) —
 * this test's own tail now checks that redesign's presence for a brand
 * new, still-empty model (an owner's default door, the search box, the
 * browse-elements link); e2e/front-doors-and-browse.spec.ts is the real
 * coverage for the doors' seeded-model content, switching, search, and
 * table behaviour.
 *
 * Entirely UI-driven, no Node-side seeding: org/model creation already has
 * a real form (Home.tsx, ModelList.tsx) — unlike element-edit.spec.ts and
 * its siblings, which seed a System because there's no "create a system"
 * flow yet, this path needs nothing this UI can't already do itself.
 */
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('sign-up through org and model creation to ModelHome\'s front doors', async ({ page }) => {
  const email = `orghome-${randomUUID()}@example.test`;
  const password = `${randomUUID()}Aa1!`;
  const orgName = `Org ${randomUUID().slice(0, 8)}`;
  const modelName = `Model ${randomUUID().slice(0, 8)}`;

  await page.goto('/sign-in');
  await page.getByText("Don't have an account? Create one").click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Your organisations' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Create your organisation' })).toBeVisible();

  // A brand-new user with zero orgs sees one "Create your organisation" step with a blank
  // name field (the button stays off until a name is typed).
  await expect(page.getByLabel('Organisation name')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Create organisation' })).toBeDisabled();
  await page.getByLabel('Organisation name').fill(orgName);
  await page.getByRole('button', { name: 'Create' }).click();

  // Prompt 7h bug fix: creating this, this account's first organisation,
  // is also the first time `atlas.ensure_profile` gives it a profile —
  // Home's own display-name gate replaces the page until one is given.
  await expect(page.getByRole('heading', { name: 'What should we call you?' })).toBeVisible();
  const displayName = `Org Home Owner ${randomUUID().slice(0, 8)}`;
  await page.getByLabel('Display name').fill(displayName);
  await page.getByRole('button', { name: 'Continue' }).click();

  // A just-created organisation opens by itself (Home.tsx, #488).
  await expect(page).toHaveURL(/\/o\/[^/]+$/);

  // OrgHome: the org's own name, the owner role chip (a fresh org's
  // creator is always its owner, ADR-009), and no models yet.
  await expect(page.getByRole('heading', { name: orgName })).toBeVisible();
  await expect(page.getByText('owner', { exact: true })).toBeVisible();
  await expect(page.getByText('Or start with an empty model. A model is one landscape')).toBeVisible();

  await page.getByRole('button', { name: 'New model' }).click();
  await page.getByPlaceholder('Model name').fill(modelName);
  await page.getByRole('button', { name: 'Create' }).click();

  const modelLink = page.getByRole('link', { name: modelName });
  await expect(modelLink).toBeVisible();
  await modelLink.click();
  // Opening a model now lands on the capability map (the default start page); these specs begin on Home, so go there by the nav link, as a person would.
  await page.getByRole('link', { name: 'Home', exact: true }).click();

  // ModelHome: the model's own name, the door switch (a fresh org's
  // creator is its owner, so the architect door is the default —
  // UI-principles §3), the search box, and the browse-elements link.
  await expect(page.getByRole('heading', { name: modelName })).toBeVisible();
  await expect(page.getByRole('button', { name: 'My work', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Overview', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByPlaceholder('Search or create a capability, system, or actor…')).toBeVisible();

  const browseLink = page.getByRole('link', { name: 'Browse all elements →' });
  await expect(browseLink).toBeVisible();
  await browseLink.click();
  await expect(page).toHaveURL(/\/elements$/);
});
