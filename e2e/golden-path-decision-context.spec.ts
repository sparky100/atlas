/**
 * Simon, 2026-12-03: "when I get to a decision page I should be able to see the current context for the
 * capabilities and systems in scope." The decision page shows "Where things stand today": a picture and plain
 * facts read from the live model, with what is not recorded said in words. Click-only from Home, at 1280 and 390.
 */
import { expect, test } from '@playwright/test';
import { addCapability, addSystemFromHome, clickNavItem, goToModelHome, signUpCreateOrgAndModel, openStartForm } from './fixtures/goldenPath';

test('a decision page shows what the model already holds about what it concerns', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'decisioncontext');
  await addCapability(page, 'Connection Quotations');
  await goToModelHome(page);
  await addSystemFromHome(page, { name: 'Quote Tool', description: 'Issues connection quotes.', capabilityName: 'Connection Quotations' });
  await expect(page.getByRole('heading', { name: 'Quote Tool' })).toBeVisible();

  // Rate the supports link a poor fit, with the reason.
  await page.getByRole('button', { name: 'Show attributes' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Fit for purpose').selectOption('poor');
  await page.getByLabel('What is the problem?').fill('Quotes are keyed by hand and take two days.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Fit for purpose: poor', { exact: false })).toBeVisible();

  // A project that names the capability, then a decision inside it.
  await goToModelHome(page);
  await clickNavItem(page, 'Projects');
  await openStartForm(page);
  await page.getByLabel('Project title').fill('Faster quotes');
  await page.getByLabel('Architect').selectOption({ index: 1 });
  await page.getByPlaceholder(/Search a capability this project serves/).fill('Connection Quotations');
  await page.getByRole('button', { name: 'Connection Quotations' }).click();
  await page.getByRole('button', { name: 'Start project' }).click();
  await expect(page.getByRole('heading', { name: 'Faster quotes', level: 1 })).toBeVisible();
  await openStartForm(page);
  await page.getByLabel('Decision title').fill('How to issue quotes faster');
  await page.getByRole('button', { name: 'Start decision' }).click();
  await expect(page.getByRole('heading', { name: 'How to issue quotes faster' })).toBeVisible();

  // The panel is open on a decision with no options yet and says what the model holds, and what it does not.
  const panel = page.getByTestId('decision-context');
  await expect(panel.getByText('Where things stand today')).toBeVisible();
  await expect(panel.getByRole('link', { name: 'Connection Quotations' }).first()).toBeVisible();
  await expect(panel).toContainText('Quote Tool is a poor fit.');
  await expect(panel).toContainText('Poor: Quotes are keyed by hand and take two days.');
  await expect(panel).toContainText('No owner recorded');
  await expect(panel).toContainText('No end of support recorded');
  await expect(panel).toContainText('Atlas cannot see capacity or data fit.');
  // Work already under way: the project this decision sits in is not listed against itself, so nothing is found.
  await expect(panel.getByText('Already open')).toBeVisible();
  await expect(panel).toContainText('None found');
  await expect(panel).toContainText('No goal is linked to this capability');
  await expect(panel).not.toContainText(/cost/i);

  // The picture: shown on a wide screen, one press away on a phone; the box links on to the system.
  const toggle = panel.getByRole('button', { name: /^(Show|Hide) picture$/ });
  if ((await toggle.textContent()) === 'Show picture') await toggle.click();
  const diagram = panel.getByTestId('project-diagram');
  await expect(diagram).toBeVisible();
  await expect(diagram.getByRole('link', { name: /Quote Tool/ })).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});
