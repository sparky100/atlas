/**
 * Built-in Application portfolio dashboard — click-only from Home, at 1280
 * and 390 like every `golden-path-*` spec. A brand-new organisation, with
 * nobody having set anything up, reaches the dashboard from Home and from
 * Reports, sees live numbers, and nothing on it is editable. No cost tile.
 */
import { expect, test } from '@playwright/test';
import { addCapability, addSystemFromHome, clickNavItem, goToModelHome, signUpCreateOrgAndModel, openPortfolioMenu } from './fixtures/goldenPath';

test('the portfolio dashboard is there from Home with no setup', async ({ page }) => {
  await signUpCreateOrgAndModel(page, 'builtin-dashboard');
  await addCapability(page, 'Finance');
  await goToModelHome(page);
  await addSystemFromHome(page, { name: 'Ledger System', description: 'The financial ledger system.', capabilityName: 'Finance' });

  // From Home.
  await goToModelHome(page);
  await openPortfolioMenu(page);
  await page.getByTestId('portfolio-dashboard-link').click();
  await expect(page.getByRole('heading', { name: 'Application portfolio overview', level: 1 })).toBeVisible();
  await expect(page.getByText('Built in for everyone in the organisation')).toBeVisible();
  await expect(page.getByText('Applications', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit dashboard' })).toHaveCount(0);
  await expect(page.getByText(/run cost/i)).toHaveCount(0);

  // From Reports: listed first, marked built in.
  await goToModelHome(page);
  await clickNavItem(page, 'Reports');
  await expect(page.getByRole('link', { name: /Application portfolio overview/ })).toBeVisible();
  await expect(page.getByText('Built in', { exact: true })).toBeVisible();

  // The owner of this new organisation can make an editable copy.
  await page.getByRole('link', { name: /Application portfolio overview/ }).click();
  await page.getByRole('button', { name: 'Make my own copy to edit' }).click();
  await expect(page.getByRole('heading', { name: 'My copy of Application portfolio overview', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit dashboard' })).toBeVisible();
});
