import type { Locator, Page } from '@playwright/test';
import { DECISION_CRITERIA } from '../../src/contracts/decisionCriteria';

/** Decision comparisons use tables on a wide screen and full-width cards on a phone. */
export function compactDecision(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1280) <= 800;
}

export function optionSurface(page: Page, title: string): Locator {
  // A candidate with no delivery branch has no change-page link yet, so find
  // it by its header text rather than by a link.
  if (compactDecision(page)) return page.getByTestId('decision-option-card').filter({ hasText: title });
  return page.getByTestId('decision-criteria-grid').locator('th').filter({ hasText: title });
}

export async function ratingControl(page: Page, title: string, criterion: string): Promise<Locator> {
  if (compactDecision(page)) {
    const key = DECISION_CRITERIA.find((c) => c.label === criterion)?.key;
    if (!key) throw new Error(`Unknown criterion ${criterion}`);
    return optionSurface(page, title).getByTestId(`decision-rating-${key}`).getByRole('button');
  }
  const table = page.getByTestId('decision-criteria-grid').locator('table');
  const headers = await table.locator('th').allTextContents();
  const column = headers.findIndex((text) => text.includes(title));
  if (column < 1) throw new Error(`Unknown option ${title}`);
  // The Stay as we are column is not scored, so it has no rating buttons.
  const baselineColumns = headers.filter((text) => text.includes('Stay as we are')).length;
  return table.locator('tr', { hasText: criterion }).locator('button').nth(column - 1 - baselineColumns);
}

export function changesSurface(page: Page): Locator {
  return compactDecision(page) ? page.getByTestId('what-changes-cards') : page.locator('table').filter({ has: page.locator('th', { hasText: 'Row' }) });
}

/** Step 2 of the options: the card for one option (what it changes, and Work on this option, Research the web, Preview impact, Remove option). Same on a wide screen and a phone. */
export function optionCard(page: Page, title: string): Locator {
  return page.getByTestId('option-effect-note').filter({ hasText: title });
}

/** All the option cards. */
export function optionCards(page: Page): Locator {
  return page.getByTestId('option-effect-notes');
}

/** One option's cell in a row of How the options compare (the Rated row, the Choose row): the cell in that row on a wide screen, the option's card on a phone. */
async function compareRowCell(page: Page, title: string, rowTestId: string): Promise<Locator> {
  if (compactDecision(page)) return optionSurface(page, title);
  const grid = page.getByTestId('decision-criteria-grid');
  const headers = await grid.locator('thead th').allTextContents();
  const column = headers.findIndex((text) => text.includes(title));
  if (column < 1) throw new Error(`Unknown option ${title}`);
  return grid.getByTestId(rowTestId).locator('td').nth(column);
}

/** A button for one option in the aligned Choose row (Choose, Start delivery, Open the delivery change). */
export async function optionAction(page: Page, title: string, name: string): Promise<Locator> {
  return (await compareRowCell(page, title, 'choose-row')).getByRole('button', { name });
}

/** The Choose button for one option. */
export async function chooseButton(page: Page, title: string): Promise<Locator> {
  return optionAction(page, title, 'Choose');
}

/** Where one option's "n/6" rated count shows. */
export async function ratedCount(page: Page, title: string): Promise<Locator> {
  return compareRowCell(page, title, 'rated-row');
}
