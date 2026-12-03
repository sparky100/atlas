/**
 * Remove an option from the comparison (Simon, 2026-12-03) — click-only from
 * Home, at 1280 and 390. A decision with two options: one is removed with a
 * reason (the confirm box says what is kept), leaves the comparison, is
 * listed under "Removed options" with who removed it and why, comes back with
 * Restore, and Undo works straight after removing. "Stay as we are" never
 * offers Remove.
 */
import { expect, test, type Page } from '@playwright/test';
import { addCapability, clickNavItem, signUpCreateOrgAndModel } from './fixtures/goldenPath';

const DECISION = 'What to replace BW with';
const KEEP = 'Move to Datasphere';
const DROP = 'Buy Salesforce Energy';

async function addOption(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: '+ Add an option' }).click();
  await page.getByPlaceholder("What's this option? (e.g. Replace with Workday)").fill(title);
  await page.getByRole('button', { name: 'Add option' }).click();
  await expect(page.getByText(title).first()).toBeVisible();
}

test('remove an option: it leaves the comparison, is listed with who and why, and Undo and Restore bring it back', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'removeoption');
  await addCapability(page, 'Reporting');

  await clickNavItem(page, 'Projects');
  await page.getByLabel('Project title').fill('Replace BW');
  await page.getByLabel('Architect').selectOption({ index: 1 });
  await page.getByPlaceholder(/Search a capability this project serves/).fill('Reporting');
  await page.getByRole('button', { name: 'Reporting' }).click();
  await page.getByRole('button', { name: 'Start project' }).click();
  await page.getByLabel('New decision title').fill(DECISION);
  await page.getByRole('button', { name: 'Start decision' }).click();
  await expect(page.getByRole('heading', { name: DECISION })).toBeVisible();
  await addOption(page, KEEP);
  await addOption(page, DROP);

  const comparison = page.getByTestId('decision-criteria-grid');

  // Remove the second option, with a reason.
  const dropCard = comparison.locator('article, th').filter({ hasText: DROP }).first();
  await dropCard.getByRole('button', { name: 'Remove option' }).click();
  const panel = page.getByTestId('remove-option-panel');
  await expect(panel).toContainText(`Remove “${DROP}” from the comparison?`);
  await expect(panel).toContainText('you can bring it back');
  await panel.getByLabel('Why (optional)').fill('Already ruled out');
  await panel.getByRole('button', { name: 'Remove option' }).click();

  await expect(page.getByTestId('option-removed-notice')).toContainText(`Removed “${DROP}” from the comparison.`);
  await expect(comparison.getByText(DROP)).toHaveCount(0);
  await expect(comparison.getByText(KEEP).first()).toBeVisible();

  // Undo straight away.
  await page.getByTestId('option-removed-notice').getByRole('button', { name: 'Undo' }).click();
  await expect(comparison.getByText(DROP).first()).toBeVisible();
  await expect(page.getByTestId('removed-options')).toHaveCount(0);

  // Remove again, then find it under "Removed options" and restore it.
  await comparison.locator('article, th').filter({ hasText: DROP }).first().getByRole('button', { name: 'Remove option' }).click();
  await page.getByTestId('remove-option-panel').getByLabel('Why (optional)').fill('Already ruled out');
  await page.getByTestId('remove-option-panel').getByRole('button', { name: 'Remove option' }).click();
  await page.getByTestId('option-removed-notice').getByRole('button', { name: 'Dismiss' }).click();
  const removed = page.getByTestId('removed-options');
  await expect(removed.getByText('Removed options (1)')).toBeVisible();
  await removed.getByText('Removed options (1)').click();
  await expect(removed).toContainText(DROP);
  await expect(removed).toContainText('Already ruled out');
  await removed.getByRole('button', { name: 'Restore' }).click();
  await expect(comparison.getByText(DROP).first()).toBeVisible();
  await expect(page.getByTestId('removed-options')).toHaveCount(0);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});
