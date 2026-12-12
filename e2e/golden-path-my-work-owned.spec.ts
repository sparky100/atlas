/**
 * UI-principles §3 (2026-10-04, step 3): My work lists what's waiting on
 * the viewer as an owner — their open decisions and the projects they're
 * accountable for — beside the review queue and their own changes.
 * Click-only from Home at 1280 and 390 (S2's rule).
 */
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { addCapability, goToModelHome, signUpCreateOrgAndModel } from './fixtures/goldenPath';

async function showView(page: Page, name: 'Overview' | 'My work'): Promise<void> {
  await goToModelHome(page);
  const button = page.getByRole('button', { name, exact: true });
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
}

test('My work lists the decisions and projects you own, each opening its own page', async ({ page }) => {
  await signUpCreateOrgAndModel(page, 'myworkowned');
  await addCapability(page, 'Housing Repairs');

  // Nothing owned yet.
  await showView(page, 'My work');
  // Empty boxes are hidden: one prompt to start a project instead.
  await expect(page.getByText('Nothing of yours is in hand yet.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start a project →' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Decisions outside a project' })).toHaveCount(0);
  await expect(page.getByText('No projects of yours in hand.')).toHaveCount(0);

  // A project you own, started from Overview.
  const projectTitle = `Repairs replacement ${randomUUID().slice(0, 8)}`;
  await showView(page, 'Overview');
  await page.getByRole('link', { name: 'Start a project', exact: true }).click();
  await page.getByLabel('Project title').fill(projectTitle);
  await page.getByLabel('Architect').selectOption({ index: 1 });
  await page.getByLabel('Target date').fill('2027-03-31');
  // Plan A1: a project must name a capability it serves.
  await page.getByPlaceholder(/Search a capability this project serves/).fill('Housing');
  await page.getByRole('button', { name: 'Housing Repairs' }).click();
  await expect(page.getByRole('button', { name: 'Remove Housing Repairs' })).toBeVisible();
  await page.getByRole('button', { name: 'Start project' }).click();
  await expect(page.getByRole('heading', { name: projectTitle, level: 1 })).toBeVisible();

  // A decision you own, started from Overview.
  const decisionTitle = `Which repairs system? ${randomUUID().slice(0, 8)}`;
  await showView(page, 'Overview');
  await page.getByRole('link', { name: 'Start a decision', exact: true }).click();
  await page.getByPlaceholder('Title (e.g. What replaces SAP PM?)').fill(decisionTitle);
  await page.getByLabel('What is the problem or need?').fill('Mine to decide.');
  await page.getByRole('button', { name: 'Start decision' }).click();
  await expect(page.getByRole('heading', { name: decisionTitle })).toBeVisible();

  // Both are on My work, under your name.
  await showView(page, 'My work');
  const myDecisions = page.getByRole('list', { name: 'Decisions outside a project' });
  const myProjects = page.getByRole('list', { name: 'My projects' });
  await expect(myDecisions.getByRole('link', { name: decisionTitle })).toBeVisible();
  const projectRow = myProjects.getByRole('listitem').filter({ hasText: projectTitle });
  await expect(projectRow.getByText(/Target .*2027/)).toBeVisible();
  await expect(projectRow.getByText('Active', { exact: true })).toBeVisible();
  await expect(projectRow.getByText(/Project manager/)).toBeVisible();
  await expect(projectRow.getByText(/open changes/)).toHaveCount(0);

  // Each opens its own page.
  await myDecisions.getByRole('link', { name: decisionTitle }).click();
  await expect(page.getByRole('heading', { name: decisionTitle })).toBeVisible();
  await showView(page, 'My work');
  await page.getByRole('list', { name: 'My projects' }).getByRole('link', { name: projectTitle }).click();
  await expect(page.getByRole('heading', { name: projectTitle, level: 1 })).toBeVisible();
});
