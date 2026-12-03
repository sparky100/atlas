/**
 * Phase C2: sign-off on a frozen decision pack. Click-only from Home.
 * One signed-in person is the only owner of the organisation and froze the
 * pack. Rule P2: a sole owner or architect may sign what they froze, and the
 * sign-off names them and the date (the refusal once a second owner or
 * architect exists, a viewer and another organisation are proved in the
 * integration test, which has several signed-in users). This walks what that
 * person sees: freeze version 1, sign it, then freeze version 2, which is the
 * latest and so the only version still open to sign.
 */
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { signUpCreateOrgAndModel, clickNavItem } from './fixtures/goldenPath';

test('a sole owner can sign the pack they froze, named and dated; only the latest version is open to sign', async ({ page }) => {
  await signUpCreateOrgAndModel(page, 'decisionsignoff');

  await clickNavItem(page, 'Decisions');
  const decisionTitle = `Sign off the new ledger? ${randomUUID().slice(0, 8)}`;
  await page.getByPlaceholder('Title (e.g. What replaces SAP PM?)').fill(decisionTitle);
  await page.getByPlaceholder('Context — why this decision needs making').fill('We need a recorded sign-off before going ahead.');
  await page.getByLabel('Outcome: what will be better, for whom, by when').fill('A recorded sign-off before go-ahead, this quarter');
  await page.getByRole('combobox').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Start decision' }).click();
  await expect(page.getByRole('heading', { name: decisionTitle })).toBeVisible();

  const packs = page.getByTestId('decision-packs');
  await packs.getByRole('button', { name: 'Freeze a pack' }).click();
  await expect(packs.getByText(/Version 1 — frozen .* — not signed yet/)).toBeVisible();

  // Review progress by capacity: nobody has been heard from yet, and no capacity is required.
  await expect(packs.getByRole('list', { name: 'Capacities heard from on version 1' }).getByText('Architecture: not heard from')).toBeVisible();

  const form = packs.getByRole('group', { name: 'Sign off version 1' });
  await expect(form.getByRole('button', { name: 'Approve this version' })).toBeDisabled();
  await form.getByLabel('Signing as').selectOption({ label: 'Architecture' });
  await form.getByLabel('Comment (optional)').fill('Fits the target landscape.');
  await form.getByRole('button', { name: 'Approve this version' }).click();
  await expect(packs.getByText(/Architecture: approved by .* on \d{4}-\d{2}-\d{2}/)).toBeVisible();
  await expect(packs.getByText(/Version 1 — frozen .* — not signed yet/)).toHaveCount(0);

  // Freezing again makes version 2, which nobody has signed.
  await packs.getByRole('button', { name: 'Freeze as version 2' }).click();
  await expect(packs.getByText(/Version 2 — frozen .* — not signed yet/)).toBeVisible();
  await expect(packs.getByRole('group', { name: 'Sign off version 2' })).toBeVisible();
  await expect(packs.getByRole('group', { name: 'Sign off version 1' })).toHaveCount(0);
});
