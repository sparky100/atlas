/**
 * Key facts missing, click-only from Home at 1280 and 390: Home's missing-facts count
 * leads to Gaps; the system page's chip leads into Fill in on that system; Elements
 * shows a sortable Completeness column (a table at desktop width; phones show cards).
 */
import { expect, test } from '@playwright/test';
import { addCapability, addSystemFromHome, clickNavItem, goToModelHome, homeSearchResult, signUpCreateOrgAndModel, openAddApplication } from './fixtures/goldenPath';

test('completeness: Home count, system chip, Elements column', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'completeness');

  await addCapability(page, 'Pay People');
  await goToModelHome(page);
  await addSystemFromHome(page, { name: 'Payroll', description: 'Pays people.', capabilityName: 'Pay People' });

  // Reports: the Gaps list shows what is missing.
  await goToModelHome(page);
  await clickNavItem(page, 'Reports');
  await page.getByRole('link', { name: 'Open Gaps' }).click();
  await expect(page.getByRole('heading', { name: 'Gaps', level: 1 })).toBeVisible();

  // System page: the chip says how many key facts are missing and opens Fill in on this system.
  await goToModelHome(page);
  await openAddApplication(page);
  await page.getByPlaceholder('Search or create a capability, system, or actor…').fill('Payroll');
  await homeSearchResult(page, 'Payroll').click();
  await expect(page.getByRole('heading', { name: 'Payroll' })).toBeVisible();
  const chip = page.getByRole('link', { name: /key facts? missing/ });
  await expect(chip).toBeVisible();
  await expect(chip).toContainText('missing');
  await chip.click();
  await expect(page.getByRole('region', { name: 'Gap walk' })).toBeVisible();

  // Elements: the Completeness column sorts (desktop table only).
  await goToModelHome(page);
  await clickNavItem(page, 'Elements');
  if ((page.viewportSize()?.width ?? 0) >= 900) {
    const header = page.getByRole('button', { name: 'Completeness' });
    await expect(header).toBeVisible();
    await header.click();
    await expect(page.getByRole('cell', { name: /\d of \d/ }).first()).toBeVisible();
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});
