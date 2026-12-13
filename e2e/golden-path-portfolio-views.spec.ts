/**
 * Portfolio ready-made views, click-only from Home at 1280 and 390: choosing
 * a view applies it at once (no separate Open) under a title that says what
 * it shows and how many it found; a view that finds nothing says why; "Show
 * all" goes back. The AI views are not offered while no system records AI use.
 */
import { expect, test } from '@playwright/test';
import { addCapability, addSystemFromHome, clickNavItem, goToModelHome, signUpCreateOrgAndModel, openPortfolioControls } from './fixtures/goldenPath';

test('choose a Portfolio view: it applies at once, says what it shows, and explains an empty answer', async ({ page }) => {
  await signUpCreateOrgAndModel(page, 'portfolioviews');
  await addCapability(page, 'Finance');
  await goToModelHome(page);
  await addSystemFromHome(page, { name: 'Ledger System', description: 'The financial ledger system.', capabilityName: 'Finance' });

  await goToModelHome(page);
  await clickNavItem(page, 'Portfolio');
  await expect(page.getByRole('heading', { name: 'Portfolio' })).toBeVisible();
  await expect(page.getByText('Ledger System').first()).toBeVisible();

  // No separate Open, and no AI views while nothing records AI use.
  await expect(page.getByRole('button', { name: 'Open', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Systems using AI' })).toHaveCount(0);

  // A new system has no planned action yet: the view applies on one click.
  await openPortfolioControls(page);
  await page.getByRole('button', { name: 'No planned action' }).click();
  await expect(page.getByRole('heading', { name: 'No planned action' })).toBeVisible();
  await expect(page.getByText('Ledger System').first()).toBeVisible();

  // Nothing is planned to move or switch off: the page says so in words.
  await openPortfolioControls(page);
  await page.getByRole('button', { name: 'Planned to move or switch off' }).click();
  await expect(page.getByRole('heading', { name: 'Planned to move or switch off' })).toBeVisible();
  await expect(page.getByText('Nothing is planned to move or switch off yet.')).toBeVisible();

  // Show all goes back to the plain portfolio.
  await openPortfolioControls(page);
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect(page.getByRole('heading', { name: 'Planned to move or switch off' })).toHaveCount(0);
  await expect(page.getByText('Ledger System').first()).toBeVisible();

  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(hasHorizontalOverflow).toBe(false);
});
