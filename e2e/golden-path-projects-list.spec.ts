/**
 * Projects list step 1 (proposals/projects-list/PROPOSAL-projects-list-cards-and-filters.md),
 * click-only from Home at 1280 and 390: a card says which capability the
 * project serves, who the architect is and how far along it is, and the
 * filters narrow the list and can be cleared.
 */
import { expect, test } from '@playwright/test';
import { addCapability, clickNavItem, signUpCreateOrgAndModel, openStartForm } from './fixtures/goldenPath';

test('the Projects list shows what each project is about and can be filtered', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'projectslist');
  await addCapability(page, 'Connection Quotations');

  await clickNavItem(page, 'Projects');
  await openStartForm(page);
  await page.getByLabel('Project title').fill('Improve quote times');
  await openStartForm(page);
  await page.getByLabel('What is the problem or need?').fill('Customers wait two days for a quote.');
  await page.getByLabel('Architect').selectOption({ index: 1 });
  await page.getByPlaceholder(/Search a capability this project serves/).fill('Connection');
  await page.getByRole('button', { name: 'Connection Quotations' }).click();
  await page.getByRole('button', { name: 'Start project' }).click();
  await expect(page.getByRole('heading', { name: 'Improve quote times', level: 1 })).toBeVisible();

  await clickNavItem(page, 'Projects');
  const card = page.getByRole('listitem').filter({ hasText: 'Improve quote times' });
  await expect(card.getByText('Connection Quotations')).toBeVisible();
  await expect(card.getByText(/Architect/)).toBeVisible();
  await expect(card.getByText('no decisions yet · no changes yet')).toBeVisible();

  // Mine includes a project I am the architect of; a search that matches nothing says so and can be cleared.
  await page.getByRole('button', { name: 'Mine' }).click();
  await expect(card).toBeVisible();
  await page.getByLabel('Search projects').fill('zzz nothing like this');
  await expect(page.getByText('No projects match.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).first().click();
  await expect(card).toBeVisible();

  // Searching by the capability's name finds it too.
  await page.getByLabel('Search projects').fill('quotations');
  await expect(card).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});
