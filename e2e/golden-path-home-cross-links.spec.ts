/**
 * Each finding has one home (UI-principles §3, now carried by the capability map's Problems view and Portfolio's Health view): a capability with nothing
 * supporting it shows under Problems only; Health does not list it, and the two views link to each other. Click-only from the nav at 1280 and 390.
 */
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { addCapability, openHealthView, signUpCreateOrgAndModel } from './fixtures/goldenPath';

test('a capability with no supporters shows under Problems only, and Problems and Health link to each other', async ({ page }) => {
  await signUpCreateOrgAndModel(page, 'homecrosslinks');

  const capabilityName = `Payments ${randomUUID().slice(0, 8)}`;
  await addCapability(page, capabilityName);

  // Health: findings have loaded once the capability's own "no owner" finding is showing; the unsupported capability is not one of its findings.
  await openHealthView(page);
  const healthFindings = page.getByTestId('health-findings-panel');
  await expect(healthFindings.getByText(/1 capability with no owner/)).toBeVisible();
  await expect(healthFindings.getByText(/with no known supporters/)).toHaveCount(0);

  await page.getByRole('link', { name: 'Where capabilities are weak is on the capability map →' }).click();
  await expect(page.getByRole('region', { name: 'Where to focus' })).toBeVisible();
  await expect(page.getByText(capabilityName, { exact: true }).first()).toBeVisible();

  // And back: Problems points to Health for the model-quality findings.
  await page.getByRole('link', { name: 'Missing owners, links, labels and stale values are on Portfolio, Health →' }).click();
  await expect(page.getByTestId('health-findings-panel')).toBeVisible();
});
