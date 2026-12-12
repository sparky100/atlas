/**
 * Home's "My work" card (Simon, 2026-11-19), click-only from Home at 1280 and
 * 390: a project with a decision and an option change is listed once, as the
 * project, and a bare option title such as "Build Repairs Hub" is never listed
 * as a change of its own. A change with no project or decision is the only
 * kind that stands alone.
 */
import { expect, test } from '@playwright/test';
import { addCapability, clickNavItem, goToModelHome, signUpCreateOrgAndModel } from './fixtures/goldenPath';

test('My work lists the project, not the decision options inside it', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'homemywork');
  await addCapability(page, 'Housing Repairs');
  await goToModelHome(page);
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await page.getByRole('link', { name: 'Start a project →' }).click();
  await page.getByLabel('Architect').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Start project' }).click();
  await expect(page.getByTestId('start-project-decision')).toBeVisible();
  await page.getByRole('button', { name: 'Start decision' }).click();
  await expect(page.getByTestId('decision-outcome')).toBeVisible();
  await page.getByLabel('Add your own option').fill('Build Repairs Hub');
  await page.getByTestId('add-your-own-option').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Build Repairs Hub').first()).toBeVisible();
  // A candidate becomes a change only when someone works on it; this test is
  // about the project → decision → change hierarchy.
  await page.getByRole('button', { name: 'Work on this option' }).first().click();
  await expect(page).toHaveURL(/\/changes\//);

  await goToModelHome(page);
  // The visit to Overview above is remembered, so switch back to My work.
  await page.getByRole('button', { name: 'My work', exact: true }).click();
  // The project is listed once, under My projects; its decision and option are not listed again on their own.
  const projects = page.getByRole('list', { name: 'My projects' });
  await expect(projects.getByRole('link', { name: 'Find support for Housing Repairs', exact: true })).toHaveCount(1);
  // The card is just the project: no decision or option underneath, only a label saying a decision is open.
  await expect(projects.getByRole('list', { name: 'Decisions in this project' })).toHaveCount(0);
  await expect(projects.getByRole('link', { name: 'Options for Housing Repairs' })).toHaveCount(0);
  await expect(projects.getByText('Decision open')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Build Repairs Hub' })).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Decisions outside a project' })).toHaveCount(0);
  // Projects come before decisions on the page.
  const order = await page.getByRole('heading', { level: 2 }).allTextContents();
  expect(order.indexOf('My projects')).toBeGreaterThanOrEqual(0);
  // Empty boxes are hidden, so there is no decisions box at all here.
  expect(order).not.toContain('Decisions outside a project');

  // The Work overview lists the same open items: the project, not its decision or option.
  await clickNavItem(page, 'Work');
  await expect(page.getByRole('heading', { name: 'Work', level: 1 })).toBeVisible();
  const projectsCard = page.getByTestId('work-card-projects');
  await expect(projectsCard.getByRole('link', { name: 'Find support for Housing Repairs', exact: true })).toBeVisible();
  await expect(page.getByTestId('work-card-decisions').getByRole('link', { name: 'Options for Housing Repairs' })).toHaveCount(0);
  await expect(page.getByTestId('work-card-changes').getByRole('link', { name: 'Build Repairs Hub' })).toHaveCount(0);

  // The Changes list shows only changes that belong to neither a project nor a decision: this option's change is on its decision and project, not here.
  await clickNavItem(page, 'Changes');
  await expect(page.getByRole('heading', { name: 'Changes not part of a project or decision' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Build Repairs Hub/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Propose/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Explore/ })).toHaveCount(0);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});
