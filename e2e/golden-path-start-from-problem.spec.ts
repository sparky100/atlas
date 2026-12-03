/**
 * Golden path (click-only from Home), Simon 2026-12-03: a person starts a
 * project by saying the problem in their own words; Atlas suggests the
 * capability the words point to, so nobody needs to know which capability to
 * open first. Runs at 1280 and 390.
 */
import { expect, test } from '@playwright/test';
import { addCapability, clickNavItem, goToModelHome, signUpCreateOrgAndModel } from './fixtures/goldenPath';

test('start a project from the problem: the matching capability is suggested, then added with one click', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'startproblem');
  await addCapability(page, 'Connection Quotations');
  await addCapability(page, 'Metering');
  await goToModelHome(page);

  await clickNavItem(page, 'Projects');
  await expect(page.getByRole('heading', { name: 'Start a project' })).toBeVisible();
  // The problem comes first, in the person's own words.
  await page.getByLabel('What is the problem or need?').fill('Customers wait two days for a connection quote. The business wants quotes the same day.');
  const suggestions = page.getByTestId('problem-capabilities');
  await expect(suggestions.getByRole('button', { name: 'Add Connection Quotations' })).toBeVisible();
  await expect(suggestions.getByRole('button', { name: 'Add Metering' })).toHaveCount(0);
  await suggestions.getByRole('button', { name: 'Add Connection Quotations' }).click();
  await expect(page.getByRole('button', { name: 'Remove Connection Quotations' })).toBeVisible();

  // The title is the person's own words; nothing is filled in for them.
  await expect(page.getByLabel('Project title')).toHaveValue('');
  await page.getByLabel('Project title').fill('Same-day connection quotes');
  await page.getByLabel('Architect').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Start project' }).click();
  await expect(page.getByRole('heading', { name: 'Same-day connection quotes', level: 1 })).toBeVisible();
  // The problem they wrote is the project's purpose, with no retyping.
  await expect(page.getByRole('paragraph').filter({ hasText: 'Customers wait two days for a connection quote.' }).first()).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});

test('a problem no capability matches says so and still lets the person search', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'startnomatch');
  await addCapability(page, 'Metering');
  await goToModelHome(page);
  await clickNavItem(page, 'Projects');
  await page.getByLabel('What is the problem or need?').fill('The canteen is far too noisy at lunch time.');
  await expect(page.getByTestId('problem-no-match')).toBeVisible();
  await expect(page.getByPlaceholder(/Search a capability this project serves/)).toBeVisible();
});

test('start a decision from the problem; a one-question problem on the project form suggests a decision and carries it over', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'startdecision');
  await addCapability(page, 'Connection Quotations');
  await goToModelHome(page);

  // The Work page says what each start is for.
  await clickNavItem(page, 'Work');
  await expect(page.getByText(/Say the problem in either form/)).toBeVisible();

  // On the project form, one question to settle: Atlas suggests a decision and carries the problem and capability over.
  await clickNavItem(page, 'Projects');
  const problem = 'Customers wait two days for a connection quote. The business wants quotes the same day.';
  await page.getByLabel('What is the problem or need?').fill(problem);
  await page.getByTestId('problem-capabilities').getByRole('button', { name: 'Add Connection Quotations' }).click();
  const hint = page.getByTestId('work-kind-hint');
  await expect(hint).toContainText('Suggested: a decision');
  await hint.getByRole('link', { name: 'Start a decision with this problem' }).click();
  await expect(page.getByRole('heading', { name: 'Start a decision' })).toBeVisible();
  await expect(page.getByPlaceholder('Context — why this decision needs making')).toHaveValue(problem);
  await expect(page.getByRole('button', { name: 'Remove Connection Quotations' })).toBeVisible();
  // Nothing is suggested twice and the decision form does not argue with itself.
  await expect(page.getByTestId('work-kind-hint')).toHaveCount(0);

  await page.getByPlaceholder('Title (e.g. What replaces SAP PM?)').fill('How do we quote connections the same day?');
  await page.getByRole('combobox').first().selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Start decision' }).click();
  await expect(page.getByRole('heading', { name: 'How do we quote connections the same day?', level: 1 })).toBeVisible();
});
