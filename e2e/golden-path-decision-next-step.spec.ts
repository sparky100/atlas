/**
 * Decision "What to do next" (Simon, 2026-11-20): the decision page says what
 * to do next and Home tells an owner that a decision is open. Click-only from
 * Home at 1280 and 390. The contributor wording and the handoff are covered
 * by unit tests (decisionNextStep.test.ts); this spec covers the owner's path.
 */
import { expect, test } from '@playwright/test';
import { clickNavItem, signUpCreateOrgAndModel, openStartForm } from './fixtures/goldenPath';

test('a decision tells the owner what to do next, and Projects says it is open', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'decisionnext');

  await clickNavItem(page, 'Decisions');
  const decisionTitle = `Which replaces the quote tool? ${Date.now().toString()}`;
  await openStartForm(page);
  await page.getByPlaceholder('Title (e.g. What replaces SAP PM?)').fill(decisionTitle);
  await openStartForm(page);
  await page.getByLabel('What is the problem or need?').fill('The quote tool is slow.');
  await page.getByRole('button', { name: 'Start decision' }).click();
  await expect(page.getByRole('heading', { name: decisionTitle })).toBeVisible();

  // Item 3: the outcome comes first. The decision says none is recorded, and the card asks for it.
  const card = page.getByTestId('decision-next-step');
  await expect(card).toContainText('What to do next');
  await expect(page.getByTestId('decision-outcome')).toContainText('No outcome recorded yet');
  await expect(card).toContainText('Say what outcome you want');
  await expect(page.getByTestId('decision-packs').getByTestId('pack-freeze-blocked')).toContainText('Say what outcome we want before freezing a pack');
  await card.getByRole('button', { name: 'Add the outcome' }).click();
  await openStartForm(page);
  const outcomeBox = page.getByTestId('decision-edit-outcome').getByLabel('Outcome: what will be better, for whom, by when');
  await expect(outcomeBox).toBeFocused();
  await outcomeBox.fill('Issue a quote in two days, not ten, by March 2027');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('decision-outcome')).toContainText('Issue a quote in two days, not ten, by March 2027');
  await expect(card).toContainText('Add the options');
  await expect(page.getByTestId('decision-packs').getByTestId('pack-freeze-blocked')).toHaveCount(0);

  for (const title of ['Option 1', 'Option 2']) {
    await page.getByLabel('Add your own option').fill(title);
    await page.getByTestId('add-your-own-option').getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByText(title).first()).toBeVisible();
  }
  await expect(card).toContainText('Choose an option');
  await expect(card).toContainText('0 of 2 options rated');
  await expect(card.getByRole('button', { name: 'Go to the options' })).toBeVisible();
  // The card comes before the outcome, and its button opens How the options compare even if it was closed.
  const cardFirst = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="decision-next-step"]');
    const o = document.querySelector('[data-testid="decision-outcome"]');
    return c !== null && o !== null && Boolean(c.compareDocumentPosition(o) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(cardFirst).toBe(true);
  await page.locator('#decision-compare-section').getByRole('button', { name: /^How the options compare/ }).click();
  await expect(page.locator('#decision-compare')).toHaveCount(0);
  await card.getByRole('button', { name: 'Go to the options' }).click();
  await expect(page.locator('#decision-compare')).toBeVisible();
  // Closed on purpose stays closed after a reload (per person, per decision, in this browser).
  await page.locator('#decision-compare-section').getByRole('button', { name: /^How the options compare/ }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: decisionTitle })).toBeVisible();
  await expect(page.locator('#decision-compare')).toHaveCount(0);
  await card.getByRole('button', { name: 'Go to the options' }).click();
  await expect(page.locator('#decision-compare')).toBeVisible();
  // The comparison leads with whether each option reaches the outcome.
  await expect(page.locator('#decision-compare').getByText('Reaches the outcome').first()).toBeVisible();
  // Find the options, see what each changes, compare them, then the optional AI questions.
  const inReadingOrder = await page.evaluate(() => {
    const options = document.getElementById('decision-options');
    const changes = document.getElementById('decision-effects');
    const compare = document.getElementById('decision-compare-section');
    const review = document.getElementById('second-opinion');
    const before = (a: HTMLElement | null, b: HTMLElement | null) => a !== null && b !== null && Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    return before(options, changes) && before(changes, compare) && before(compare, review);
  });
  expect(inReadingOrder).toBe(true);

  await clickNavItem(page, 'Projects');
  await expect(page.getByTestId('needs-you')).toContainText('1 decision is open and needs a choice');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});
