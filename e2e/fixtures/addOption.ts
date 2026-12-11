import { expect, type Page } from '@playwright/test';

/**
 * Adds an option by hand through "Add your own" on a started decision, then, when a kind is given, sets it on the
 * option's card (the add box takes a name only; the kind stays "Not decided yet" until the card's menu says otherwise).
 */
export async function addOwnOption(page: Page, title: string, approach?: 'keep' | 'use' | 'configure' | 'buy' | 'build'): Promise<void> {
  // Wait for the decision page itself: a project page shows the start form, which has a box with the same label.
  await expect(page.getByTestId('decision-outcome')).toBeVisible();
  await page.getByLabel('Add your own option').fill(title);
  await page.getByTestId('add-your-own-option').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(title).first()).toBeVisible();
  if (approach === undefined) return;
  const kind = page.getByRole('combobox', { name: `What kind of option is “${title}”?` }).first();
  await kind.selectOption(approach);
  await expect(kind).toHaveValue(approach);
}
