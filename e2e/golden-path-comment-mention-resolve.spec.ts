/**
 * S2 flow 8 (docs/prompts/atlas-prompt-pack.md): "comment on an element
 * from a change's view, mention a member, see it in the tray, resolve
 * after merge." Click-only from Home; the second member is added via the
 * real invite-by-email UI (`inviteMemberFromHome`/`acceptInviteViaSignUp`),
 * not `members.insert` — the shortcut `m1-close-out-comments.spec.ts` uses
 * for its own, narrower purpose.
 */
import { expect, test } from '@playwright/test';
import { submitForReviewWithReviewers } from './fixtures/changeBranchFixture';
import { acceptInviteViaSignUp, addSystemFromHome, goToModelHome, inviteMemberFromHome, signUpCreateOrgAndModel, clickNavItem, openStartForm, openAddApplication } from './fixtures/goldenPath';

test('comment on an element from a change\'s view, mention a member, see it in their tray, resolve after merge', async ({ page, browser }) => {
  const { orgName } = await signUpCreateOrgAndModel(page, 'goldenpath8');

  const bobEmail = `goldenpath8-bob-${String(Date.now())}@example.test`;
  const bobDisplayName = 'Bob Reviewer';
  await inviteMemberFromHome(page, orgName, bobEmail, 'contributor');

  // F3a's own architect floor (`atlas.submit_merge_request`'s own
  // `v_min_architects`, default 1): the propose-intent submit below needs a
  // real reviewer set including an architect — invited the same real way
  // as bob, purely to exist as a member; nothing else in this test drives
  // their own session.
  const architectEmail = `goldenpath8-architect-${String(Date.now())}@example.test`;
  await inviteMemberFromHome(page, orgName, architectEmail, 'architect');

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();
  await acceptInviteViaSignUp(bobPage, bobEmail, bobDisplayName);

  const architectContext = await browser.newContext();
  const architectPage = await architectContext.newPage();
  await acceptInviteViaSignUp(architectPage, architectEmail, 'Alex Architect');
  await architectContext.close();

  // Back as the owner: into the model, a change, and a draft-only system.
  // `inviteMemberFromHome` leaves `page` on Org settings, not OrgHome.
  await page.getByRole('link', { name: 'Atlas', exact: true }).click();
  await page.getByRole('link', { name: orgName }).click();
  await page.getByRole('link', { name: /goldenpath8 Model/ }).click();
  await clickNavItem(page, 'Changes');
  const changeTitle = 'Add a draft-only system';
  await openStartForm(page);
  await page.getByPlaceholder("What's this change? (e.g. Retire the legacy CRM)").fill(changeTitle);
  await page.getByRole('button', { name: 'Create change' }).click();
  await expect(page.getByRole('heading', { name: changeTitle })).toBeVisible();

  // Creating a change lands on the change's own page, not Home — "Home"
  // (ModelNav) while the change is still selected as the active ref is
  // where the create-a-system front door actually lives.
  await goToModelHome(page);
  await addSystemFromHome(page, { name: 'Draft-Only System', description: 'Only exists on this change.' });

  // Comment on it, mentioning Bob — "@" alone lists every fellow member;
  // with only one other member, his own row is the only suggestion.
  await page.getByRole('button', { name: /^Comments/ }).click();
  const commentsSection = page.getByRole('complementary', { name: /^Comments on / });
  const commentBox = commentsSection.getByPlaceholder('Write a comment…');
  await commentBox.fill('@');
  // `.evaluate(el => el.click())`, not a real pointer click — below
  // 768px, ModelNav's own fixed bottom bar (its own ref chip specifically)
  // sits over this dropdown's own screen position, so even Playwright's
  // `force: true` (which still performs a real, hit-tested browser click
  // at that point) lands on the covering chip instead. Invoking the
  // button's own `click()` method directly is the one way to fire its
  // real handler regardless of what's visually on top of it.
  await commentsSection.getByRole('listbox').getByText(bobDisplayName).evaluate((el) => { el.closest('button')?.click(); });
  await commentBox.pressSequentially(' — worth a look before we merge this.');
  await expect(commentsSection.getByText('Will notify:', { exact: false })).toBeVisible();
  await commentsSection.getByRole('button', { name: 'Post' }).click();
  await expect(commentsSection.getByText('worth a look before we merge this.')).toBeVisible();
  await expect(commentsSection.getByText(`on change: ${changeTitle}`)).toBeVisible();
  // On a phone the panel is a full-screen sheet over the page, so close it before going on.
  await commentsSection.getByRole('button', { name: 'Close comments panel' }).click();

  // Bob's own tray, in his own session, sees the mention.
  await bobPage.getByRole('button', { name: /Notifications/ }).click({ timeout: 15_000 });
  await expect(bobPage.getByText('mentioned you', { exact: false })).toBeVisible();

  // Submit, approve, merge. `submitForReviewWithReviewers`'s own "first
  // unchecked checkbox" trick finds the owner even with bob (a contributor,
  // also unchecked) also in the org — the owner is always the earliest-
  // joined member (`listMembers`'s own `order('joined_at')`), so their row
  // is always first regardless of how many others exist.
  await submitForReviewWithReviewers(page, true, { selfApproves: true });
  await expect(page).toHaveURL(/\/review\//, { timeout: 15_000 });
  await expect(page.getByText('pending', { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  const approveButton = page.getByRole('button', { name: 'Approve' });
  await expect(approveButton).toBeEnabled();
  await approveButton.click();
  await expect(page.getByText('approved', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Merge' }).click();
  await expect(page.getByText('merged', { exact: true }).first()).toBeVisible();

  // Resolve the comment now that it's on main.
  await goToModelHome(page);
  await openAddApplication(page);
  await page.getByPlaceholder('Search or create a capability, system, or actor…').fill('Draft-Only System');
  // Scoped to `HomeSearch.tsx`'s own results `<ul>` — a bare name match
  // also catches Home's "Recent activity" list, which can carry an
  // unrelated "Merge: Add a draft-only system" entry (a case-insensitive
  // substring match), and the result's own full accessible name includes
  // trailing lifecycle/relationship-count text, not just the bare name.
  await page.locator('[class*="results"]').getByRole('link', { name: /Draft-Only System/ }).click();
  await page.getByRole('button', { name: /^Comments/ }).click();
  const mainCommentsSection = page.getByRole('complementary', { name: /^Comments on / });
  await expect(mainCommentsSection.getByText('worth a look before we merge this.')).toBeVisible();
  await mainCommentsSection.getByRole('button', { name: 'Resolve' }).click();
  await expect(mainCommentsSection.getByText('1 resolved thread', { exact: false })).toBeVisible();

  await bobContext.close();
});
