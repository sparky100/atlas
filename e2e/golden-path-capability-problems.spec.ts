/**
 * Simon, 2026-11-20: a capability page shows what needs attention first, and
 * "Start a project" is a visible button there, not buried in the ⋯ menu.
 * A poor fit is a prompt, never a verdict. Click-only from Home, at 1280 and 390.
 */
import { expect, test } from '@playwright/test';
import { addCapability, addSystemFromHome, goToModelHome, homeSearchResult, signUpCreateOrgAndModel, openAddApplication, openStartForm } from './fixtures/goldenPath';

test('a capability page leads with its problem and starts a project from it', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'capproblems');

  await addCapability(page, 'Connection Quotations');
  await addCapability(page, 'Handle a fault');
  await goToModelHome(page);
  await addSystemFromHome(page, { name: 'Quote Tool', description: 'Issues connection quotes.', capabilityName: 'Connection Quotations' });
  await expect(page.getByRole('heading', { name: 'Quote Tool' })).toBeVisible();

  // Rate the supports link a poor fit.
  await page.getByRole('button', { name: 'Show attributes' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  // Fit notes stay out of the way until a poor or adequate fit asks "What is the problem?".
  await expect(page.getByLabel('What is the problem?')).toHaveCount(0);
  await page.getByLabel('Fit for purpose').selectOption('poor');
  await page.getByLabel('What is the problem?').fill('Quotes are keyed by hand and take two days.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Fit for purpose: poor', { exact: false })).toBeVisible();

  // Open the capability: the problem comes first, in plain words, and never says replace or retire.
  await page.getByRole('link', { name: 'Connection Quotations' }).first().click();
  const band = page.getByTestId('capability-problems');
  await expect(band.getByRole('heading', { name: 'What needs attention' })).toBeVisible();
  await expect(band.getByRole('link', { name: 'Quote Tool' })).toBeVisible();
  await expect(band).toContainText('Quote Tool is a weak fit for Connection Quotations. Fix this?');
  await expect(band).toContainText('Quotes are keyed by hand and take two days.');
  await expect(band).not.toContainText(/replace|retire/i);

  // The ⋯ menu always offers Start a project…, even while a Fix this button is showing: it is the general route, with the scope and the generic starting sentence, not the specific problem.
  await page.getByRole('button', { name: 'Element actions' }).click();
  await page.getByTestId('element-actions-menu').getByRole('link', { name: 'Start a project…' }).click();
  await openStartForm(page);
  await expect(page.getByRole('heading', { name: 'Start a project' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove Connection Quotations' })).toBeVisible();
  await expect(page.getByLabel('What is the problem or need?')).toHaveValue(/^Work out what Connection Quotations needs/);
  await expect(page.getByLabel('What is the problem or need?')).not.toHaveValue(/weak fit|poor fit/);
  await page.goBack();

  // One visible button, not only in the ⋯ menu; the capability is already the scope.
  await band.getByRole('link', { name: 'Fix this', exact: true }).click();
  await openStartForm(page);
  await expect(page.getByRole('heading', { name: 'Start a project' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove Connection Quotations' })).toBeVisible();
  // The reason already written is the starting purpose, with where it came from; nothing is retyped.
  await expect(page.getByLabel('What is the problem or need?')).toHaveValue(/Quote Tool is rated a poor fit for Connection Quotations\. Reason: Quotes are keyed by hand and take two days\./);
  await openStartForm(page);
  await expect(page.getByLabel('Project title')).toHaveValue('Fix the fit of Quote Tool for Connection Quotations');

  // A capability nothing supports says so, with the same button.
  await goToModelHome(page);
  await openAddApplication(page);
  await page.getByPlaceholder('Search or create a capability, system, or actor…').fill('Handle a fault');
  await homeSearchResult(page, 'Handle a fault').click();
  await expect(page.getByRole('heading', { name: 'Handle a fault' })).toBeVisible();
  await expect(page.getByTestId('capability-problems')).toContainText('No system supports Handle a fault. Fix this?');
  await expect(page.getByTestId('capability-problems').getByRole('link', { name: 'Fix this', exact: true })).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});

test('a system whose support has ended asks for a replacement decision, with no extra button', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'capsupport');

  await addCapability(page, 'Metering');
  await goToModelHome(page);
  await addSystemFromHome(page, { name: 'Legacy Meter', description: 'Meter readings.', capabilityName: 'Metering' });
  await expect(page.getByRole('heading', { name: 'Legacy Meter' })).toBeVisible();

  // Vendor support ended, and nothing says it is being retired, moved off or switched off.
  // Edit the system's own attributes - not the supports relationship's.
  // Both offer an "Edit"; the element header's carries the pencil glyph.
  await page.getByRole('button', { name: '✎ Edit' }).click();
  await page.getByLabel('Vendor support ends').fill('2020-01-31');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await page.getByRole('link', { name: 'Metering' }).first().click();
  const band = page.getByTestId('capability-problems');
  await expect(band).toContainText('Support for Legacy Meter ended in January 2020, and no replacement is planned.');
  // One primary action: the project. Its own next step starts the decision.
  await expect(band.getByRole('link', { name: 'Fix this', exact: true })).toBeVisible();
  await expect(band.getByRole('link', { name: 'Decide the replacement' })).toHaveCount(0);
  await expect(band.getByRole('link', { name: 'Start as a decision instead' })).toHaveCount(0);
  // The project opens already about the unsupported system.
  await band.getByRole('link', { name: 'Fix this', exact: true }).click();
  await openStartForm(page);
  await expect(page.getByLabel('Project title')).toHaveValue('Replace Legacy Meter');
});
