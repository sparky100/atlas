/**
 * F10 (ADR-024) golden path, click-only from Home at 1280 and 390 (S2's
 * own rule): start a project from Overview's "nothing recorded" tile → start a decision in
 * it → two options → rate → choose → the chosen change is in the project
 * → design it, submit, approve, merge → close the project.
 */
import { compactDecision, optionSurface, ratingControl, chooseButton, optionAction } from './fixtures/decisionLayout';
import { expect, test, type Page } from '@playwright/test';
import { addCapability, addSystemFromHome, clickNavItem, expectNavCurrent, goToModelHome, signUpCreateOrgAndModel } from './fixtures/goldenPath';

const PROJECT_TITLE = 'Find support for Housing Repairs';

async function openProject(page: Page): Promise<void> {
  await clickNavItem(page, 'Projects');
  await expect(page.getByRole('heading', { name: 'Projects', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: `Open ${PROJECT_TITLE}` }).click();
  await expect(page.getByRole('heading', { name: PROJECT_TITLE, level: 1 })).toBeVisible();
}

test('project lifecycle: start from a finding, decide inside it, deliver the chosen change, close it', async ({ page }) => {
  test.slow();
  await signUpCreateOrgAndModel(page, 'projectlifecycle');

  // A capability nothing supports — flagged "nothing recorded" on Overview, that
  // finding's one home (UI-principles §3).
  await addCapability(page, 'Housing Repairs');
  await goToModelHome(page);
  await page.getByRole('button', { name: 'Overview', exact: true }).click();

  // 1. Start a project from the finding: the form opens already filled in.
  await page.getByRole('link', { name: 'Start a project →' }).click();
  await expect(page.getByRole('heading', { name: 'Start a project' })).toBeVisible();
  await expect(page.getByLabel('Project title')).toHaveValue(PROJECT_TITLE);
  await expect(page.getByRole('button', { name: 'Remove Housing Repairs' })).toBeVisible();
  await page.getByLabel('Architect').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Start project' }).click();
  await expect(page.getByRole('heading', { name: PROJECT_TITLE, level: 1 })).toBeVisible();
  await expectNavCurrent(page, 'Projects');
  await expect(page.getByRole('heading', { name: 'Scope', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Housing Repairs' }).first()).toBeVisible();

  // The project remembers which finding it started from, and says so.
  await expect(page.getByTestId('project-source-finding')).toContainText('Started from a health finding: a capability nothing supports.');

  // 2. The page says what to do next, and the decision form is right there in that card.
  const nextStep = page.getByTestId('start-project-decision');
  await expect(page.getByRole('heading', { name: 'Decisions', exact: true })).toBeVisible();
  await expect(nextStep.getByLabel('Decision title')).toHaveValue('Options for Housing Repairs');
  await nextStep.getByLabel('Decision title').fill('Which system supports repairs?');
  // Inside a project the decision is about the project's scope, so it does not ask which capabilities it concerns again.
  await expect(nextStep.getByTestId('decision-inherits-project-scope')).toContainText('Housing Repairs');
  await expect(nextStep.getByRole('button', { name: 'Scope section above' })).toBeVisible();
  await expect(nextStep.getByRole('link', { name: 'project page' })).toHaveCount(0);
  // There is no second scope picker here: the project page is the one place to change it.
  await expect(nextStep.getByPlaceholder(/Search capabilities or systems in scope/)).toHaveCount(0);
  await expect(nextStep.getByText('Which capabilities does this concern?')).toHaveCount(0);
  // Item 3: the outcome the business wants goes with the need.
  await nextStep.getByLabel('Outcome: what will be better, for whom, by when').fill('Tenants book a repair in one call, by June 2027');
  // The starting points are offered on the start form too, as tick boxes; none is ticked, so none is added.
  await expect(nextStep.getByTestId('option-suggestions')).toContainText('Nothing is saved until you start the decision');
  const startTicks = nextStep.getByTestId('option-suggestions').getByRole('checkbox');
  await expect(startTicks).toHaveCount(2);
  await expect(nextStep.getByTestId('option-suggestions').locator('input:checked')).toHaveCount(0);
  // One tick picks it; unticking takes the pick back.
  await startTicks.first().check();
  await expect(startTicks.first()).toBeChecked();
  await startTicks.first().uncheck();
  await expect(startTicks.first()).not.toBeChecked();
  // Select all ticks them all, and Clear takes them all back.
  await nextStep.getByTestId('select-all-starting-points').click();
  await expect(nextStep.getByTestId('option-suggestions').locator('input:checked')).toHaveCount(2);
  await nextStep.getByTestId('clear-starting-points').click();
  await expect(nextStep.getByTestId('option-suggestions').locator('input:checked')).toHaveCount(0);
  // Add your own: a typed option is listed, and removable, before the decision starts.
  await nextStep.getByLabel('Add your own option').fill('Share a platform with a neighbour');
  await nextStep.getByTestId('add-your-own-option').getByRole('button', { name: 'Add' }).click();
  await expect(nextStep.getByTestId('start-own-options')).toContainText('Share a platform with a neighbour');
  await nextStep.getByTestId('start-own-options').getByRole('button', { name: 'Remove' }).click();
  await expect(nextStep.getByTestId('start-own-options')).not.toContainText('Share a platform with a neighbour');
  await page.getByRole('button', { name: 'Start decision', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Which system supports repairs?' })).toBeVisible();
  await expect(page.getByRole('link', { name: PROJECT_TITLE }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: PROJECT_TITLE, exact: true })).toHaveCount(1);
  await expect(page.getByTestId('decision-source-finding')).toContainText('Started from a health finding: a capability nothing supports.');
  await expect(page.getByTestId('decision-outcome')).toContainText('Tenants book a repair in one call, by June 2027');
  // It starts from where the person came from: the project's capability is what it concerns, filled in on the same form as everywhere else.
  await expect(page.getByRole('link', { name: 'Housing Repairs' }).first()).toBeVisible();
  // Starting points read from the model: the person adds one, edits it, or ignores them.
  const suggestions = page.getByTestId('option-suggestions');
  await expect(suggestions).toContainText('it is saved at once');
  // Estate check: nothing we run supports Housing Repairs, so Buy and Build say plainly that nothing has been checked.
  await expect(suggestions.getByTestId('estate-reading').first()).toContainText('Nothing we use has been checked for this option yet.');
  await suggestions.getByRole('listitem').filter({ hasText: 'Build ourselves' }).getByRole('button', { name: 'Add to comparison' }).click();
  // One press adds it: no extra form, the option is in the comparison, and the confirmation sits above the list.
  await expect(page.getByLabel("What's this option?")).toHaveCount(0);
  const addedNotice = page.getByTestId('starting-point-added-notice');
  await expect(addedNotice).toContainText('Build ourselves');
  await expect(addedNotice).toContainText('to the comparison');
  // The list stays open, as it does on the project's own start form, and the one just added is no longer offered.
  await expect(suggestions.getByRole('button', { name: 'Add to comparison' })).toHaveCount(1);
  await expect(suggestions.getByTestId('starting-point-included')).toHaveCount(0);
  // Undo puts it back: the option goes, and both starting points are offered again.
  await addedNotice.getByRole('button', { name: 'Undo' }).click();
  await expect(addedNotice).toHaveCount(0);
  await expect(suggestions.getByRole('button', { name: 'Add to comparison' })).toHaveCount(2);

  // 3. Two options, one rating, choose the first.
  for (const [, title] of [
    ['repairs-hub', 'Build Repairs Hub'],
    ['extend-crm', 'Extend the CRM'],
  ] as const) {
    await page.getByRole('button', { name: '+ Add an option' }).click();
    await page.getByPlaceholder("What's this option? (e.g. Replace with Workday)").fill(title);
    await page.getByRole('button', { name: 'Add option' }).click();
    await expect(page.getByText(title).first()).toBeVisible();
  }
  if (compactDecision(page)) {
    await expect(page.getByTestId('decision-option-card')).toHaveCount(3); // Stay as we are, then the two options
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
  }
  await (await ratingControl(page, 'Build Repairs Hub', 'Cost')).click();
  const editor = page.getByTestId('decision-rating-editor');
  await editor.getByRole('button', { name: 'Low' }).click();
  await editor.getByRole('button', { name: 'Save rating' }).click();
  await expect(editor).toHaveCount(0);
  const hubHeader = optionSurface(page, 'Build Repairs Hub');
  await (await chooseButton(page, 'Build Repairs Hub')).click();
  await page.getByPlaceholder('The reasons this option was chosen over the others').fill('A dedicated hub is cheaper to run.');
  await page.getByRole('button', { name: 'Confirm choice' }).click();
  await expect(page.getByText('accepted', { exact: true }).first()).toBeVisible();

  // Choosing records the choice only (item 5): no change exists yet, and every
  // place that shows the option says so in the same words.
  await expect(hubHeader).toContainText('Chosen · delivery not started');
  await expect(page.getByTestId('chosen-option-state')).toHaveText('Chosen · delivery not started');
  await expect(hubHeader.getByRole('link', { name: 'Build Repairs Hub' })).toHaveCount(0);
  await openProject(page);
  await expect(page.getByTestId('project-chosen-state')).toHaveText('Chosen · delivery not started');
  await goToModelHome(page);
  await expect(page.getByTestId('home-chosen-option')).toContainText('Option chosen: Build Repairs Hub, delivery not started');
  await openProject(page);
  await page.getByRole('link', { name: 'Build Repairs Hub' }).first().click();
  await expect(page.getByTestId('chosen-option-state')).toHaveText('Chosen · delivery not started');

  // 4. Start delivery on the chosen option: its change is made now, and the system added in it.
  await (await optionAction(page, 'Build Repairs Hub', 'Start delivery')).click();
  await expect(page).toHaveURL(/\/changes\//);
  await expect(page.getByRole('button', { name: 'Editing in this change' })).toBeVisible();
  await expect(page.getByRole('link', { name: PROJECT_TITLE }).first()).toBeVisible();
  await goToModelHome(page);
  await addSystemFromHome(page, { name: 'Repairs Hub', description: 'Schedules and tracks housing repairs.', capabilityName: 'Housing Repairs' });

  // See the draft's impact before it is delivered, using the same
  // capability comparison the project will show after choosing.
  await openProject(page);
  await page.getByRole('link', { name: 'Build Repairs Hub' }).first().click();
  const preview = page.getByTestId('change-impact-preview');
  await expect(preview).toBeVisible();
  await preview.locator('summary').click();
  await expect(preview.getByTestId('project-before-after')).toContainText('Housing Repairs');
  await preview.getByRole('button', { name: 'Diagram' }).click();
  await expect(preview.getByTestId('project-diagram')).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);

  // 5. The project shows the decision accepted, the chosen design open,
  // the other option closed, and what the design touches beyond scope.
  await openProject(page);
  await expect(page.getByText('Option chosen', { exact: true })).toBeVisible();
  await expect(page.getByTestId('project-chosen-state')).toHaveText('Delivery started');
  await expect(page.getByRole('link', { name: 'Build Repairs Hub' }).first()).toBeVisible();
  await expect(page.getByText('Other options remain on the decision page; they are not the chosen design.')).toBeVisible();
  await page.locator('summary', { hasText: 'Review scope against draft changes' }).click();
  await expect(page.getByText('Touched by this project\'s changes, not in scope')).toBeVisible();
  await page.locator('summary', { hasText: 'Compare live model with chosen option' }).click();
  const comparison = page.getByTestId('project-before-after');
  await expect(comparison).not.toContainText('Loading comparison.');
  const alsoSupports = comparison.getByTestId('also-supports');
  if (await alsoSupports.count() > 0) {
    await alsoSupports.first().locator('summary').click();
  }
  await expect(page.getByTestId('project-before-after').getByRole('link', { name: 'Repairs Hub', exact: true }).first()).toBeVisible();
  await page.getByTestId('project-before-after').getByRole('button', { name: 'Diagram' }).click();
  await expect(page.getByTestId('project-before-after').getByTestId('project-diagram').first()).toBeVisible();
  // Closing is refused while the design is open — and the page says what's open.
  await expect(page.getByRole('button', { name: 'Close project' })).toHaveCount(0);
  await page.locator('summary', { hasText: 'Why can’t this project close?' }).click();
  await expect(page.getByText('To close or cancel this project, first finish or cancel what is still open in it:')).toBeVisible();

  // 6. Submit, approve and merge the design (the owner is the required reviewer).
  await page.getByRole('link', { name: 'Build Repairs Hub' }).first().click();
  await page.getByRole('button', { name: 'Submit for review' }).click();
  await expect(page.getByRole('button', { name: 'Submit for review' })).toHaveCount(2);
  const unchecked = page.getByRole('checkbox', { checked: false });
  if ((await unchecked.count()) > 0) await unchecked.first().check();
  await page.getByRole('button', { name: 'Submit for review' }).last().click();
  // Submitting lands on the review request's own page.
  await expect(page.getByRole('heading', { name: 'Review request', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('approved', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Merge' }).click();
  await expect(page.getByText('merged', { exact: true }).first()).toBeVisible();

  // 7. Nothing is open any more: close the project.
  await goToModelHome(page);
  await openProject(page);
  await expect(page.getByTestId('project-chosen-state')).toHaveText('In the live model');
  await expect(page.getByRole('link', { name: 'Build Repairs Hub' }).first()).toBeVisible();
  await expect(page.getByTestId('project-decision-outcome')).toContainText('Tenants book a repair in one call, by June 2027');

  // Item 3, part 2: once it is in the live model, record whether the outcome came.
  await page.getByRole('link', { name: 'Which system supports repairs?' }).first().click();
  const benefit = page.getByTestId('decision-benefit');
  await expect(benefit).toContainText('Did we get the outcome?');
  await expect(benefit).toContainText('We wanted: Tenants book a repair in one call, by June 2027');
  await expect(benefit).toContainText('Not recorded yet.');
  await benefit.getByLabel('Partly').check();
  await benefit.getByLabel('What happened (optional)').fill('Most repairs are booked in one call.');
  await benefit.getByRole('button', { name: 'Record the answer' }).click();
  await expect(benefit.getByTestId('decision-benefit-latest')).toContainText(/Benefit confirmed by .+ on \d{4}-\d{2}-\d{2}: Partly\. Most repairs are booked in one call\./);
  await expect(benefit.getByRole('button', { name: 'Record the answer' })).toHaveCount(0);
  await openProject(page);
  await page.getByRole('button', { name: 'Close project' }).click();
  await expect(page.getByText('Closed', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: '✎ Edit project' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Project details' })).toBeVisible();

  // No horizontal overflow on the project page (meaningful at 390).
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});
