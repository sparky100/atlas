/**
 * Simon, 2026-12-03: on a capability, see the systems that support it as a picture, like "Where things stand today" on
 * a decision. Click-only from Home, at 1280 and 390: the problems band stays first, the picture sits under it (shown
 * wide, behind "Show picture" on a phone), each system says its problem in words, and a capability nothing supports
 * says so as a visible gap.
 */
import { expect, test } from '@playwright/test';
import { addCapability, addSystemFromHome, goToModelHome, homeSearchResult, signUpCreateOrgAndModel, openAddApplication } from './fixtures/goldenPath';

test('a capability shows its supporting systems as a picture, and says when it has none', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'capsupport');

  await addCapability(page, 'Connection Quotations');
  await addCapability(page, 'Handle a fault');
  await goToModelHome(page);
  await addSystemFromHome(page, { name: 'Quote Tool', description: 'Issues connection quotes.', capabilityName: 'Connection Quotations' });
  await expect(page.getByRole('heading', { name: 'Quote Tool' })).toBeVisible();

  await page.getByRole('link', { name: 'Connection Quotations' }).first().click();
  await expect(page.getByRole('heading', { name: 'Connection Quotations' })).toBeVisible();

  // Problems stay first; the panel comes after them.
  const band = page.getByTestId('capability-problems');
  const panel = page.getByTestId('capability-support');
  await expect(band).toBeVisible();
  await expect(panel.getByRole('button', { name: /Supporting systems/ })).toBeVisible();
  const bandBox = await band.boundingBox();
  const panelBox = await panel.boundingBox();
  expect(bandBox !== null && panelBox !== null && bandBox.y < panelBox.y).toBe(true);

  // Wide: the picture is already there. Phone: the list comes first and the picture is one button away.
  const narrow = (page.viewportSize()?.width ?? 0) < 600;
  if (narrow) {
    await expect(panel.getByTestId('project-diagram')).toHaveCount(0);
    await panel.getByRole('button', { name: 'Show picture' }).click();
  }
  await expect(panel.getByTestId('project-diagram')).toBeVisible();
  await expect(panel.getByRole('link', { name: 'Quote Tool' }).first()).toBeVisible();
  await expect(panel.getByTestId('stand-system')).toContainText('Quote Tool');
  // A system with no fit rating says so in words, not only by colour.
  await expect(panel).toContainText('Fit not rated');
  await expect(panel).not.toContainText(/£|\bcost\b/i);

  // Open the system from the panel.
  await panel.getByTestId('stand-system').getByRole('link', { name: 'Quote Tool' }).click();
  await expect(page.getByRole('heading', { name: 'Quote Tool' })).toBeVisible();

  // A capability nothing supports says so as a visible gap, with the next step.
  await goToModelHome(page);
  await openAddApplication(page);
  await page.getByPlaceholder('Search or create a capability, system, or actor…').fill('Handle a fault');
  await homeSearchResult(page, 'Handle a fault').click();
  await expect(page.getByRole('heading', { name: 'Handle a fault' })).toBeVisible();
  const empty = page.getByTestId('capability-support');
  await expect(empty.getByTestId('support-gap')).toContainText('No supporting system is recorded for Handle a fault.');
  await expect(empty.getByTestId('project-diagram')).toHaveCount(0);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});
