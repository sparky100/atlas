/**
 * Start a project form (proposals/start-project-form), click-only from Home at 1280 and 390: the form asks for the need,
 * the outcome and the title with visible names (the same as the decision form), shows what the scope covers and who the
 * key stakeholders are as scope is chosen, can be cancelled, and Start project lands on the project page saying what was
 * saved. Edit project uses the same named fields.
 */
import { expect, test } from '@playwright/test';
import { addCapability, clickNavItem, signUpCreateOrgAndModel, openStartForm } from './fixtures/goldenPath';

test('the start form names its fields, shows what it covers, and lands on the project with what was saved', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'startprojectform');
  await addCapability(page, 'Connection Quotations');

  await clickNavItem(page, 'Projects');
  await openStartForm(page);
  await expect(page.getByRole('heading', { name: 'Start a project' })).toBeVisible();
  await expect(page.getByText('Nothing is saved until you press Start project. Cancel discards it.')).toBeVisible();
  // Every field has a visible name, in the decision form's order.
  for (const name of ['What is the problem or need?', /^Outcome: what will be better, for whom, by when/, 'Title', 'Architect', 'Project manager', 'Start date (optional)', 'Target date (optional)']) {
    await expect(page.getByText(name, { exact: typeof name === 'string' }).first()).toBeVisible();
  }

  // Nothing in scope yet: said plainly, and Start waits for a capability.
  const covers = page.getByTestId('project-scope-panel');
  await expect(covers.getByText('Name at least one capability this project serves', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start project' })).toBeDisabled();

  await openStartForm(page);
  await page.getByLabel('What is the problem or need?').fill('Customers wait two days for a connection quote.');
  await page.getByLabel(/^Outcome: what will be better/).fill('Quotes the same day, by March 2027.');
  await openStartForm(page);
  await page.getByLabel('Project title').fill('Same-day connection quotes');
  await page.getByLabel('Architect').selectOption({ index: 1 });
  await page.getByPlaceholder(/Search a capability this project serves/).fill('Connection');
  await page.getByRole('button', { name: 'Connection Quotations' }).click();

  // What the live model says about the scope, in words, including what it does not record.
  const row = covers.getByRole('listitem').filter({ hasText: 'Connection Quotations' });
  await expect(row).toBeVisible();
  await expect(row).toContainText('Owner: not recorded');
  await expect(page.getByTestId('key-stakeholders')).toContainText('No owner recorded for: Connection Quotations.');

  // Cancel discards everything.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await openStartForm(page);
  await expect(page.getByLabel('Project title')).toHaveValue('');
  await expect(page.getByLabel('What is the problem or need?')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Remove Connection Quotations from what it covers' })).toHaveCount(0);

  await openStartForm(page);
  await page.getByLabel('What is the problem or need?').fill('Customers wait two days for a connection quote.');
  await page.getByLabel(/^Outcome: what will be better/).fill('Quotes the same day, by March 2027.');
  await openStartForm(page);
  await page.getByLabel('Project title').fill('Same-day connection quotes');
  await page.getByLabel('Architect').selectOption({ index: 1 });
  await page.getByPlaceholder(/Search a capability this project serves/).fill('Connection');
  await page.getByRole('button', { name: 'Connection Quotations' }).click();
  await page.getByRole('button', { name: 'Start project' }).click();

  // Lands on the project: what was saved and what was not, then the scope to check.
  await expect(page.getByRole('heading', { name: 'Same-day connection quotes', level: 1 })).toBeVisible();
  const banner = page.getByTestId('project-started-banner');
  await expect(banner).toContainText('Project started.');
  await expect(banner).toContainText('Saved: need, outcome, title, architect, 1 capability, 0 systems.');
  await expect(banner).toContainText('Not written yet: dates, project manager.');
  await expect(banner).toContainText('Next: check the scope.');
  await expect(page.getByTestId('project-need')).toContainText('Customers wait two days');
  await expect(page.getByTestId('project-outcome')).toContainText('Quotes the same day, by March 2027.');

  // Edit uses the same named fields, outcome included.
  await page.getByRole('button', { name: '✎ Edit project' }).click();
  // The page's Start a decision box has an outcome field too, so look inside the edit panel.
  const edit = page.getByTestId('project-edit-panel');
  await expect(edit.getByLabel(/^Outcome: what will be better/)).toHaveValue('Quotes the same day, by March 2027.');
  await expect(edit.getByText('What is the problem or need?')).toBeVisible();
  await edit.getByLabel(/^Outcome: what will be better/).fill('Quotes the same day, by June 2027.');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('project-outcome')).toContainText('by June 2027');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});
