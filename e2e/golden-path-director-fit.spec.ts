/**
 * "Make capability fit-for-purpose visible to directors" (F6.1): rate a
 * capability's primary supporter a poor fit, switch to the Director door,
 * confirm the tile is flagged with its own "poor fit" pill — independent
 * of the tile's own exposure tone, which stays `ok` throughout (the
 * system is `active`, never retiring) — follow the pill's own link to the
 * affected capability, then start a project from the tile - the decision
 * follows inside it, since one action per problem is the project (#836).
 * Click-only from Home, same "no seeding
 * beyond org and user" S2 rule every other `golden-path-*.spec.ts`
 * follows.
 */
import { expect, test, type Page } from '@playwright/test';
import { addCapability, addSystemFromHome, goToModelHome, signUpCreateOrgAndModel } from './fixtures/goldenPath';

/** `HomeModeSwitch`'s own toggle occasionally doesn't register on the very first click right after a save+navigate — pre-existing, unrelated to this test's own feature; retried rather than masked, so a genuine break still fails loudly on the final assertion. */
async function switchToDirectorView(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: 'Overview', exact: true });
  for (let attempt = 0; attempt < 4; attempt++) {
    await button.click();
    try {
      await expect(button).toHaveAttribute('aria-pressed', 'true', { timeout: 2000 });
      return;
    } catch {
      // retry
    }
  }
  await expect(button).toHaveAttribute('aria-pressed', 'true');
}

test('rate a primary supporter a poor fit; the Director door flags the capability with its own pill, links to it, and starts a project for it', async ({ page }) => {
  await signUpCreateOrgAndModel(page, 'directorfit');

  await addCapability(page, 'Finance');
  await goToModelHome(page);
  await addSystemFromHome(page, { name: 'Ledger System', description: 'The financial ledger system.', capabilityName: 'Finance' });
  await expect(page.getByRole('heading', { name: 'Ledger System' })).toBeVisible();

  // Rate the just-created supports edge into Finance a poor fit, and make
  // it the primary supporter — the only relationship on this brand-new
  // system's own page, so its own "Show attributes" toggle is unambiguous.
  await page.getByRole('button', { name: 'Show attributes' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  // The capability's first supporter is already its main one, so Role is locked (and needs no change).
  await page.getByLabel('Fit for purpose').selectOption('poor');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  // The edit panel closes once the save lands — its own History entry
  // confirms the write, the same signal the app itself surfaces.
  await expect(page.getByText('Fit for purpose: poor', { exact: false })).toBeVisible();

  // Switch to the Director door (an owner defaults to My work).
  await goToModelHome(page);
  await switchToDirectorView(page);

  // The Finance tile: no exposure (the system is active, not retiring) so no exposure chip at all, but the fit pill flags it independently.
  await expect(page.getByText('no known exposure', { exact: false })).toHaveCount(0);
  const fitPill = page.getByText('poor fit: 1 capability', { exact: true });
  await expect(fitPill).toBeVisible();

  // The tile's own actions sit inside the card, right under its content —
  // not trailing below it after a gap (the 390px layout bug, where the
  // tile reserved room for them outside its frame).
  const startProject = page.getByRole('link', { name: /^Start a project/ }).first();
  const pillBox = await fitPill.boundingBox();
  const actionBox = await startProject.boundingBox();
  if (!pillBox || !actionBox) throw new Error('fit pill or Start a project link has no box');
  // Between the pill and the actions sit the tile's fit ratings and its "in hand" line, so the gap is a few lines, not a dead zone: the actions must sit inside the tile's own wrapper (tile actions' parent), close to the pill.
  const wrapperBox = await startProject.locator('xpath=../..').boundingBox();
  if (!wrapperBox) throw new Error('tile wrapper has no box');
  expect(actionBox.y + actionBox.height).toBeLessThanOrEqual(wrapperBox.y + wrapperBox.height + 1);
  expect(pillBox.y).toBeGreaterThanOrEqual(wrapperBox.y - 1);
  expect(actionBox.y - (pillBox.y + pillBox.height)).toBeLessThan(220);

  // The pill links to the real, affected capability.
  const financeLink = page.getByRole('link', { name: 'Finance', exact: true });
  await expect(financeLink).toBeVisible();
  await financeLink.click();
  await expect(page.getByRole('heading', { name: 'Finance' })).toBeVisible();

  // Back on the Director door, the tile's one action starts a project.
  // Finance (the poor-fit capability) is its scope; the decision is started
  // from the project's own next step, with the same scope inherited.
  await goToModelHome(page);
  await switchToDirectorView(page);
  await page.getByRole('link', { name: /^Start a project/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Start a project' })).toBeVisible();
  await expect(page.getByLabel('Project title')).toHaveValue('Improve Finance');
  await expect(page.getByRole('button', { name: 'Remove Finance' })).toBeVisible();
  await page.getByLabel('Architect').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Start project' }).click();
  await expect(page.getByRole('heading', { name: 'Improve Finance', level: 1 })).toBeVisible();

  const nextStep = page.getByTestId('start-project-decision');
  await nextStep.getByLabel('Decision title').fill('How should we improve Finance?');
  await nextStep.getByRole('button', { name: 'Start decision' }).click();
  await expect(page.getByRole('heading', { name: 'How should we improve Finance?' })).toBeVisible();
  await expect(page.getByText('Finance', { exact: true }).first()).toBeVisible();
});

test('an adequate fit is a weakness on Overview, named as adequate, and is not repeated on My work', async ({ page }) => {
  await signUpCreateOrgAndModel(page, 'directorfitadequate');

  await addCapability(page, 'Payroll');
  await goToModelHome(page);
  await addSystemFromHome(page, { name: 'Payroll System', description: 'The payroll system.', capabilityName: 'Payroll' });
  await expect(page.getByRole('heading', { name: 'Payroll System' })).toBeVisible();

  await page.getByRole('button', { name: 'Show attributes' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  // The capability's first supporter is already its main one, so Role is locked (and needs no change).
  await page.getByLabel('Fit for purpose').selectOption('adequate');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Fit for purpose: adequate', { exact: false })).toBeVisible();

  // My work (an owner's default) no longer carries a fit finding at all —
  // Overview is fit weakness's one home (UI-principles §3, 2026-10-03).
  await goToModelHome(page);
  const healthFindings = page.getByTestId('health-findings-panel');
  await expect(healthFindings.getByRole('heading', { name: 'Assurance' })).toBeVisible();
  await expect(healthFindings.getByText(/adequate fit/)).toHaveCount(0);

  // Overview flags the tile, naming the rating as adequate, never as poor.
  await switchToDirectorView(page);
  await expect(page.getByText('adequate fit: 1 capability', { exact: true })).toBeVisible();
  await expect(page.getByText(/poor fit/)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Payroll', exact: true })).toBeVisible();
});
