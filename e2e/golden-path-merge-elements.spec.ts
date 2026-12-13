/**
 * E7 (docs/prompts/atlas-prompt-pack.md): "merge two near-duplicate
 * systems, old name found by search, undo." Click-only from Home (S2's own
 * rule) — no seeding beyond org/user, no `page.goto` after the first, no
 * URL construction.
 */
import { expect, test } from '@playwright/test';
import { addSystemFromHome, goToModelHome, mergeElementInto, signUpCreateOrgAndModel, homeSearchResult, openAddApplication } from './fixtures/goldenPath';

test('merge two near-duplicate systems, undo, then find a merged duplicate old name by search', async ({ page }) => {
  await signUpCreateOrgAndModel(page, 'goldenpath-merge');

  // The survivor — the canonical system these two duplicates both describe.
  await addSystemFromHome(page, { name: 'Customer Billing System', description: 'Handles customer billing.' });

  // The loser — a near-duplicate created by mistake, currently on screen.
  await goToModelHome(page);
  await addSystemFromHome(page, { name: 'Customer Billing Systm', description: 'Near-duplicate created by mistake.' });

  await mergeElementInto(page, 'Customer Billing System', 'Same real system — this is a duplicate created by mistake.');

  // Merging retracts the loser; its page has nothing left to show, so the
  // action lands on the survivor instead.
  await expect(page.getByRole('heading', { name: 'Customer Billing System' })).toBeVisible();
  await expect(page.getByText('Merged "Customer Billing Systm" into "Customer Billing System"')).toBeVisible();

  // Undo, from the toast the merge itself reported. The toast lasts four
  // seconds, so this comes straight after the merge, before anything else.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('Undid merge of "Customer Billing Systm" into "Customer Billing System"')).toBeVisible();

  // The loser is back under its own real name, reachable by search again.
  await goToModelHome(page);
  await openAddApplication(page);
  const searchBox = page.getByPlaceholder('Search or create a capability, system, or actor…');
  await searchBox.fill('Customer Billing Systm');
  await homeSearchResult(page, 'Customer Billing Systm').click();
  await expect(page.getByRole('heading', { name: 'Customer Billing Systm' })).toBeVisible();

  // "Old name found by search": a third, differently named duplicate is merged
  // into the survivor, and its own former name is now a real alias of the
  // survivor, so searching it from Home surfaces the survivor, not an empty
  // result or a "Create…" offer for something that already exists under a
  // different name.
  await goToModelHome(page);
  await addSystemFromHome(page, { name: 'CBS Legacy Billing', description: 'Another duplicate of the billing system.' });
  await mergeElementInto(page, 'Customer Billing System', 'Same real system — this is a duplicate created by mistake.');
  await expect(page.getByRole('heading', { name: 'Customer Billing System' })).toBeVisible();
  await goToModelHome(page);
  await searchBox.fill('CBS Legacy Billing');
  await homeSearchResult(page, 'Customer Billing System').click();
  await expect(page.getByRole('heading', { name: 'Customer Billing System' })).toBeVisible();
});
