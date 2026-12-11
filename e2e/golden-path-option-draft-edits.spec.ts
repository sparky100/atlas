/**
 * "Draft the edits with AI" on a chosen option's change (walkthrough: proposals/WALKTHROUGH-draft-edits-on-option-change.md).
 * Click-only from Home: start a decision, add two options, choose one, Start delivery, then press the new button.
 * The form must open already filled from the option (nothing retyped), and Generate draft must open the capture
 * review aimed at this same change (`?into=<change id>`). The capture-run edge call is stubbed because a local run
 * has no AI provider, so this proves the wiring only, not the quality of any drafted edit.
 */
import { expect, test } from '@playwright/test';
import { clickNavItem, signUpCreateOrgAndModel } from './fixtures/goldenPath';
import { chooseButton, optionAction } from './fixtures/decisionLayout';

test('an option\'s change offers Draft the edits with AI, filled in from the option, and sends the review back to that change', async ({ page }) => {
  await signUpCreateOrgAndModel(page, 'option-draft-edits');

  await clickNavItem(page, 'Decisions');
  const decisionTitle = `How do we connect a new customer? ${Date.now().toString()}`;
  await page.getByPlaceholder('Title (e.g. What replaces SAP PM?)').fill(decisionTitle);
  await page.getByLabel('What is the problem or need?').fill('New customers wait weeks to be billed.');
  await page.getByRole('button', { name: 'Start decision' }).click();
  await expect(page.getByRole('heading', { name: decisionTitle })).toBeVisible();

  for (const title of ['Buy a billing product', 'Build it ourselves']) {
    await page.getByLabel('Add your own option').fill(title);
    await page.getByTestId('add-your-own-option').getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByText(title).first()).toBeVisible();
  }

  await (await chooseButton(page, 'Buy a billing product')).click();
  await page.getByPlaceholder('The reasons this option was chosen over the others').fill('Faster to start.');
  await page.getByPlaceholder(/the vendor price rises/).fill('The price rises.');
  await page.getByRole('button', { name: 'Confirm choice' }).click();
  await expect(page.getByText('accepted', { exact: true })).toBeVisible();

  await (await optionAction(page, 'Buy a billing product', 'Start delivery')).click();
  await expect(page).toHaveURL(/\/changes\//);
  const changeId = page.url().split('/changes/')[1]?.split(/[?#]/)[0] ?? '';
  expect(changeId).not.toBe('');

  // The new button, on the option's change that has no edits yet.
  await page.getByRole('button', { name: 'Draft the edits with AI' }).click();
  await expect(page.getByLabel('Change title')).toHaveValue('Buy a billing product');
  // Buy needs a product name before it can be an instruction; Generate draft waits for it.
  await expect(page.getByRole('button', { name: 'Generate draft' })).toBeDisabled();
  await page.getByLabel('Which product?').fill('BillCo');
  await expect(page.getByLabel('Change brief')).toHaveValue(/Add a new system called BillCo\./);
  await expect(page.getByLabel('Change brief')).toHaveValue(/Option: Buy a billing product/);
  await expect(page.getByText('Changing:')).toBeVisible();

  const captureRun = page.waitForRequest('**/functions/v1/capture-run');
  await page.route('**/functions/v1/capture-run', async (route) => {
    await route.fulfill({ json: { status: 'noop', jobStatus: 'pending' } });
  });
  await page.getByRole('button', { name: 'Generate draft' }).click();
  await expect(page.getByRole('heading', { name: 'Capture review' })).toBeVisible();
  expect(page.url()).toContain(`into=${changeId}`);
  await captureRun;
});
