import { HomeViewLink } from './HomeViewLink';
import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import { Chip } from '../components/Chip/Chip';
import { Button } from '../components/Button/Button';
import { CollapsibleSection } from '../components/CollapsibleSection/CollapsibleSection';
import { EmptyState } from '../components/EmptyState/EmptyState';
import { Panel } from '../components/Panel/Panel';
import { Text } from '../components/Text/Text';
import type { MemberRole, ProjectRow } from '../../db/types';
import { formatDate, formatRelativeTime } from '../time';
import { projectsWaitingForAcceptance } from '../projects/projectModel';
import { useAuth } from '../auth/useAuth';
import { branchStatusTone } from '../changes/branchStatus';
import { decisionCardFacts, duplicateCardTitles, projectCardFacts } from './homeCards';
import { buildMyWorkRows, myChangesBreakdown, myWorkDetail } from './myWork';
import { useProposedDecisionCount } from '../decisions/useProposedDecisionCount';
import { GoalsWithoutCapabilityNote } from '../goals/GoalsWithoutCapabilityNote';
import { PrincipleDeparturesNote } from '../principles/PrincipleDeparturesNote';
import { canAcceptProject, canApproveOrMergeRequest, canStartProject } from '../orgs/roleGates';
import { useOrganisationBySlug } from '../orgs/useOrganisationBySlug';
import { useDesignerTrial } from '../decisions/useDesignerTrial';
import { useMembers } from '../orgs/useMembers';
import { profileLabel } from '../comments/profileLabel';
import { canOfferDesigner, designerUnavailableReason } from '../decisions/designerRequest';
import { selectRecentActivity, splitActivitySubjects, type GroupedActivityItem } from './groupRecentActivity';
import { MissingFactsStat } from '../gaps/MissingFactsStat';
import type { ArchitectHomeData } from './useArchitectHome';
import type { ArchitectHomeInsightsState, RecentCommitRow } from './useArchitectHomeInsights';
import styles from './DoorHome.module.css';
import { HealthFindingsPanel } from './HealthFindingsPanel';
import { buildHealthFindings, plural, truncateTitle } from './buildHealthFindings';

/** A commit's named subjects: the first few as links, the rest behind a "+N more" toggle so a bulk import doesn't dump hundreds of names into Home. */
function ActivitySubjects({ subjects, elementHref }: { subjects: { elementId: string; name: string }[]; elementHref: (elementId: string) => string }) {
  const [expanded, setExpanded] = useState(false);
  const { visible, hidden } = splitActivitySubjects(subjects);
  const shown = expanded ? subjects : visible;
  return (
    <Text as="p" tone="faint" size="xs">
      {shown.map((s, index) => (
        <Fragment key={s.elementId}>
          {index > 0 && ', '}
          <Link to={elementHref(s.elementId)}>{s.name}</Link>
        </Fragment>
      ))}
      {hidden.length > 0 && (
        <>
          {' '}
          <button type="button" aria-expanded={expanded} onClick={() => { setExpanded((v) => !v); }} className={styles.moreToggle}>
            {expanded ? 'Show fewer' : `+${String(hidden.length)} more`}
          </button>
        </>
      )}
    </Text>
  );
}

export interface ArchitectHomeProps {
  data: ArchitectHomeData;
  modelId: string;
  /** Main's head commit, so the missing-facts count doesn't re-resolve it. */
  mainCommitIdHint?: string | null | undefined;
  /** E8 item (4): Health findings and Recent activity load after first paint, in their own state machine (`useArchitectHomeInsights.ts`) — this component renders `data`'s Review-queue/My-changes panels regardless of this state, and shows a muted "Loading…" in place of the two panels that need it. */
  insights: ArchitectHomeInsightsState;
  /** Gates every "Start a decision →" card action below (`canStartDecision`) — omitted entirely, not shown disabled, for a viewer. */
  role: MemberRole | null;
  orgSlug: string;
  modelSlug: string;
  /** Switches Home to Overview — UI-principles §3's one-home-per-finding rule: capability weakness lives on Overview, so this door links across to it rather than repeating it. */
  onShowOverview: () => void;
}


/**
 * The architect's door (UI-principles §3.2, built to Handoff 7d's
 * architect-door amendment for Health findings —
 * `docs/HANDOFF-7d-architect-door.md`; still scoped down from §3.2's full
 * three-column dashboard otherwise, see `useArchitectHome.ts`'s own
 * comment for exactly what's deferred).
 *
 * Architect-door layout prompt (per-item-actions follow-up): five changes
 * from the door's previous "collapsed row → expand to a paginated list"
 * shape (Sprint U4-1 B3), all in service of one goal — the whole door
 * visible at 1080p without scrolling for a realistically-sized model.
 *
 * 1. A headline stat row (Review queue / findings needing attention /
 *    assurance items / my open changes / duplicates flagged — F4 added the
 *    fifth), the same big-number/muted-label style the director door's own
 *    `.statsRow` already uses — this replaces the standalone "Review queue"
 *    panel's own oversized count, which now duplicates into one of these
 *    numbers instead.
 *    "Findings needing attention" counts active *checks* (high+medium),
 *    not raw item counts — the same unit "N checks clear" already uses
 *    elsewhere on this door, and the only one that stays meaningful across
 *    checks whose items are systems, relationships, and capabilities all
 *    at once (a judgment call: summing heterogeneous item counts into one
 *    number would answer a different, less useful question).
 * 2. Every active high/medium check renders as a compact 2-line
 *    `FindingCard` in a responsive grid (`FindingCard.tsx`'s own doc
 *    comment has the full shape) instead of `HealthFinding`'s old
 *    expand/paginate plate — `HealthFinding.tsx` is retired entirely, its
 *    per-item action slot's one real use (a decision-shaped finding's
 *    per-item "Start a decision") having moved to the browse table's own
 *    rows (`resolveCardAction`'s own doc comment, `ElementBrowseTable.tsx`'s
 *    `decisionRowAction`).
 * 3. Active *informational* checks are excluded from the grid — they
 *    render as single-line rows beneath it instead (`infoRows` below),
 *    same as before never competing visually with a real gap. "N checks
 *    clear" (`partitionHealthChecks`/`checksClearLabel`) is unchanged.
 * 4. Recent activity keeps its one-line-per-item shape and inline subject
 *    links, now with `truncateTitle` capping a raw commit title at ~60
 *    characters — a collapsed-run synthetic title ("N edits to X") is
 *    already short and untouched by this in practice.
 * 5. Assurance keeps its own `<h3>` but renders through the identical grid
 *    (`gridAssuranceChecks`/`infoAssuranceChecks` below) rather than a
 *    second, parallel layout.
 */
export function ArchitectHome({ data, modelId, mainCommitIdHint, insights, role, orgSlug, modelSlug, onShowOverview }: ArchitectHomeProps) {
  // The Designer lives one click on, in a decision started from a finding. Say so here, so it can be found from where the findings are (Simon, 2026-11-19).
  const { organisation } = useOrganisationBySlug(orgSlug);
  const trialStatus = useDesignerTrial(organisation?.id ?? null);
  const { members: orgMembers } = useMembers(organisation?.id ?? null);
  const designerOwnerNames = orgMembers.filter((m) => m.member.role === 'owner').map((m) => profileLabel(m.profile));
  const designerArgs = { role, assistantEnabled: organisation?.ai_assistant_enabled === true, agentsEnabled: organisation?.ai_agents_enabled === true, keySet: organisation?.ai_agent_key_set === true, ...(trialStatus ? { trial: trialStatus } : {}) };
  const designerOffered = canOfferDesigner(designerArgs);
  const designerWhyNot = designerUnavailableReason({ ...designerArgs, ownerNames: designerOwnerNames });
  const now = new Date();
  const { userId: homeUserId } = useAuth();
  const approverNames = orgMembers.filter((m) => m.member.role === 'owner' || m.member.role === 'architect').map((m) => profileLabel(m.profile));
  const otherApproverExists = orgMembers.some((m) => (m.member.role === 'owner' || m.member.role === 'architect') && m.member.user_id !== homeUserId);
  // Decisions still open on this model: an owner or architect is the one who chooses, so Home says so.
  const openDecisionCount = useProposedDecisionCount(modelId);
  const decisionsToChoose = role === 'owner' || role === 'architect' ? (openDecisionCount ?? 0) : 0;
  const waitingProjects = projectsWaitingForAcceptance(data.allProjects, canAcceptProject(role), homeUserId, otherApproverExists);
  // E8 item (4): `null` while Health findings/Recent activity are still
  // loading (or failed) — every array below built from it defaults to
  // empty in that case, and the panels that show them render a muted
  // "Loading…" instead, rather than an empty/misleadingly-clear state.
  const insightsData = insights.status === 'ready' ? insights.data : null;
  const myWorkRows = buildMyWorkRows(data.myOpenBranches, data.allDecisions, data.allProjects, data.options);
  // Where the headline "open changes of mine" sits, shown only while that
  // count is filtering the page (it is the total, so the panels alone do
  // not account for every change once project cards stop listing them).
  const changesBreakdown = myChangesBreakdown(myWorkRows);
  // Three sections, in this order, nothing listed twice (Simon, 2026-11-19): projects (with their decisions and changes inside), decisions outside a project, changes outside both.
  const ownedDecisionsOutside = data.myOwnedWork.decisions.filter(({ projectTitle }) => projectTitle === null);
  const standaloneChangeRows = myWorkRows.filter((row) => row.kind === 'change');
  // Keep the home page a summary: a handful of project cards, then a link to
  // the full Projects list. The card grid keeps several visible at once.
  const PROJECT_CARD_LIMIT = 4;
  const shownProjects = data.myOwnedWork.projects.slice(0, PROJECT_CARD_LIMIT);
  const DECISION_CARD_LIMIT = 4;
  const shownOwnedDecisions = ownedDecisionsOutside.slice(0, DECISION_CARD_LIMIT);
  const todayIso = now.toISOString().slice(0, 10);
  const duplicateProjectTitles = duplicateCardTitles(shownProjects.map((s) => s.project.title));
  const duplicateDecisionTitles = duplicateCardTitles(shownOwnedDecisions.map((d) => d.decision.title));
  const projectManagerLabel = (project: ProjectRow): string | null => {
    if (project.project_manager_id === null) return project.project_manager_name;
    const m = orgMembers.find((x) => x.member.user_id === project.project_manager_id);
    return m ? profileLabel(m.profile) : null;
  };
  const modelHref = `/o/${orgSlug}/m/${modelSlug}`;
  // Headline counts filter the page to what they counted — the same
  // approach as the director door's "Where to focus": pressing one shows
  // only the panels holding those items, so nothing has to be hunted for
  // below the fold. One at a time; pressing the active one clears it.
  const [statFilter, setStatFilter] = useState<'findings' | 'assurance' | 'changes' | null>(null);
  const elementHref = (elementId: string) => `/o/${orgSlug}/m/${modelSlug}/e/${elementId}`;
  // A commit's diff against its own parent (Sprint U4-1 B2) — main's genesis
  // commit has no parent to diff against, so it stays plain text below
  // rather than linking anywhere.
  const commitDiffHref = (commit: RecentCommitRow['commit']) =>
    commit.parent_commit_id ? `/o/${orgSlug}/m/${modelSlug}/diff?ref=commit:${commit.id}&diff=commit:${commit.parent_commit_id}` : null;
  // F4 (ADR-019 "Amended (F4, ...)"): the architect door's own link into the
  // standing duplicates report.
  const duplicatesHref = `/o/${orgSlug}/m/${modelSlug}/duplicates`;
  const { gridHealthChecks, infoHealthChecks, clearHealthChecks, gridAssuranceChecks, infoAssuranceChecks, clearAssuranceChecks, activeAssuranceChecks } = buildHealthFindings(insightsData, role, orgSlug, modelSlug);

  // Item 1's own stat row: "findings needing attention" counts active
  // *checks* at high/medium severity — the same unit "N checks clear"
  // already uses (see this component's own module comment for why this,
  // not a sum of raw item counts, is the right number here). Assurance
  // counts every active assurance check regardless of severity — its own
  // informational row (external-organisation-access) is still something
  // worth a director-adjacent glance, unlike Health findings' own
  // informational checks which are folded out of "needing attention".
  const findingsNeedingAttentionCount = gridHealthChecks.length;
  const assuranceItemsCount = activeAssuranceChecks.length;
  // What each pressed count isolates: findings and assurance each show
  // their own part of the health panel; "my open changes" shows the three
  // panels that between them hold every open change of the viewer's.
  const showReviewQueue = statFilter === null;
  const showMyWorkPanels = statFilter === null || statFilter === 'changes';
  // Empty boxes are hidden (Simon, 2026-11-15 and 2026-12-03). A person with nothing of their own in hand gets one prompt instead of three empty panels.
  const hasProjects = data.myOwnedWork.projects.length > 0;
  const hasDecisions = ownedDecisionsOutside.length > 0;
  const hasChanges = standaloneChangeRows.length > 0;
  const nothingOfMine = !hasProjects && !hasDecisions && !hasChanges;
  const showHealthPanel = statFilter === null || statFilter === 'findings' || statFilter === 'assurance';
  const showHealthFindings = statFilter === null || statFilter === 'findings';
  const showAssurance = statFilter === null || statFilter === 'assurance';

  const { shown: shownActivity, rest: restActivity } = selectRecentActivity(insightsData?.recentCommits ?? [], 5);

  function activityRow(group: GroupedActivityItem) {
    const { latest, count, subject } = group;
    const diffHref = commitDiffHref(latest.commit);
    // A real, ungrouped commit keeps its own title; a collapsed run gets
    // the synthetic "N edits to X" summary the prompt's own example names
    // ("3 edits to Dynamics") — never both, and never a "1 edit to X" for
    // a group of one (`count > 1` is the only condition that matters here,
    // `subject` is already guaranteed non-null whenever `count > 1` —
    // `groupRecentActivity.ts`'s own collapsing rule).
    const title = truncateTitle(count > 1 && subject ? `${String(count)} edits to ${subject.name}` : latest.commit.title);
    return (
      <li key={group.key} className={styles.commitRow}>
        <div className={styles.commitMain}>
          {diffHref && count === 1 ? (
            <Link to={diffHref}>
              <Text as="span" size="sm">
                {title}
              </Text>
            </Link>
          ) : (
            <Text as="span" size="sm">
              {title}
            </Text>
          )}
          {count === 1 && latest.subjects.length > 0 && (
            <ActivitySubjects subjects={latest.subjects} elementHref={elementHref} />
          )}
          {count > 1 && subject && (
            <Text as="p" tone="faint" size="xs">
              <Link to={elementHref(subject.elementId)}>{subject.name}</Link>
            </Text>
          )}
        </div>
        <div className={styles.commitMeta}>
          <Text as="span" tone="muted" size="sm">
            {latest.authorDisplay}
          </Text>
          <Text as="span" tone="faint" size="sm">
            {formatRelativeTime(latest.commit.created_at, now)}
          </Text>
        </div>
      </li>
    );
  }

  return (
    <div>
      {waitingProjects > 0 ? (
        <div data-testid="projects-waiting-for-you">
          <Text as="p">
            <Link to={`${modelHref}/projects`}>
              {waitingProjects === 1 ? '1 project is waiting for you to accept it →' : `${String(waitingProjects)} projects are waiting for you to accept them →`}
            </Link>
          </Text>
        </div>
      ) : null}
      {decisionsToChoose > 0 ? (
        <div data-testid="decisions-waiting-for-you">
          <Text as="p">
            <Link to={`${modelHref}/decisions`}>
              {decisionsToChoose === 1 ? '1 decision is open and needs a choice →' : `${String(decisionsToChoose)} decisions are open and need a choice →`}
            </Link>
          </Text>
        </div>
      ) : null}
      {/* Item 1: the same big-number/muted-label stat style the director
          door's own `.statsRow` uses — see this component's own module
          comment for what each of the four numbers counts and why. */}
      <div className={styles.statsRow}>
        {/* F9 step 2: a link into the queue, like the duplicates stat below —
            the queue stopped being its own nav item (it's a tab of
            Changes now), so this is the door's one-click way in. */}
        <div className={styles.stat}>
          <Link to={`/o/${orgSlug}/m/${modelSlug}/review`}>
            <Text as="span" size="2xl">
              {data.reviewQueueCount}
            </Text>{' '}
            <Text as="span" tone="muted" size="sm">
              review queue
            </Text>
          </Link>
        </div>
        {/* The same doorway rule as the director door: a count that names a
            problem filters the page to the items behind it. */}
        <StatButton
          count={insightsData ? findingsNeedingAttentionCount : '…'}
          warn={insightsData !== null && findingsNeedingAttentionCount > 0}
          label={`finding${findingsNeedingAttentionCount === 1 ? '' : 's'} needing attention`}
          active={statFilter === 'findings'}
          disabled={insightsData === null || findingsNeedingAttentionCount === 0}
          onToggle={() => { setStatFilter(statFilter === 'findings' ? null : 'findings'); }}
        />
        <StatButton
          count={insightsData ? assuranceItemsCount : '…'}
          warn={insightsData !== null && assuranceItemsCount > 0}
          label={`assurance item${assuranceItemsCount === 1 ? '' : 's'}`}
          active={statFilter === 'assurance'}
          disabled={insightsData === null || assuranceItemsCount === 0}
          onToggle={() => { setStatFilter(statFilter === 'assurance' ? null : 'assurance'); }}
        />
        <StatButton
          count={data.myOpenBranches.length}
          label={`open change${data.myOpenBranches.length === 1 ? '' : 's'} of mine`}
          active={statFilter === 'changes'}
          disabled={data.myOpenBranches.length === 0}
          onToggle={() => { setStatFilter(statFilter === 'changes' ? null : 'changes'); }}
        />        {/* F4 (ADR-019 "Amended (F4, ...)"): the fifth stat — the standing
            duplicates report's own open-candidate count, real from here on
            (previously a permanent "wired to 0" placeholder line below the
            grid instead of a stat at all). */}
        <MissingFactsStat modelId={modelId} mainCommitIdHint={mainCommitIdHint ?? null} orgSlug={orgSlug} modelSlug={modelSlug} className={styles.stat} />
        <div className={styles.stat}>
          <Link to={duplicatesHref}>
            <Text as="span" size="2xl" className={insightsData && insightsData.duplicatesCount > 0 ? styles.statWarn : undefined}>
              {insightsData ? insightsData.duplicatesCount : '…'}
            </Text>{' '}
            <Text as="span" tone="muted" size="sm">
              duplicate{insightsData?.duplicatesCount === 1 ? '' : 's'} flagged
            </Text>
          </Link>
        </div>
      </div>

      {statFilter === 'changes' && changesBreakdown !== '' && (
        <Text as="p" tone="muted" size="sm" className={styles.filterNote}>
          {changesBreakdown}
        </Text>
      )}

      {statFilter !== null && (
        <div className={styles.filterClear}>
          <Button variant="ghost" onClick={() => { setStatFilter(null); }}>
            Show everything
          </Button>
        </div>
      )}

      <div className={styles.columns}>
        <div className={styles.main}>
          {showReviewQueue && (
          <Panel>
            <Text as="h2" size="xl" className={styles.sectionTitle}>
              Waiting for review
            </Text>
            {data.overdueReviews[0] && data.reviewPeriodDays !== null && (
              <p>
                <Chip tone="warn">Overdue</Chip>{' '}
                <Link to={`/o/${orgSlug}/m/${modelSlug}/review/${data.overdueReviews[0].id}`}>
                  <Text as="span" size="sm">
                    {data.overdueReviews.length} {plural(data.overdueReviews.length, 'review', 'reviews')} waiting longer than {data.reviewPeriodDays} days — oldest first →
                  </Text>
                </Link>
                {!canApproveOrMergeRequest(role) && (
                  <span data-testid="overdue-who-can-act">
                    {' '}
                    <Text as="span" tone="muted" size="sm">
                      Only an owner or architect can approve{approverNames.length > 0 ? `: ${approverNames.join(', ')}` : ''}.
                    </Text>
                  </span>
                )}
              </p>
            )}
            {data.oldestReviewItem ? (
              <Link to={`/o/${orgSlug}/m/${modelSlug}/review/${data.oldestReviewItem.id}`}>
                <Text as="span" size="sm">
                  Oldest: opened {formatRelativeTime(data.oldestReviewItem.created_at, now)} →
                </Text>
              </Link>
            ) : (
              <EmptyState>Nothing in review right now.</EmptyState>
            )}
          </Panel>
          )}

          {statFilter === null && (
            <>
              <GoalsWithoutCapabilityNote modelId={modelId} goalsHref={`${modelHref}/goals`} />
              <PrincipleDeparturesNote modelId={modelId} principlesHref={`${modelHref}/principles`} />
            </>
          )}

          {/* UI-principles §3 (2026-10-04, step 3): what's waiting on this
              user as an owner — their open decisions (overdue first) and
              the projects they're accountable for. In the main column,
              straight after the review queue, so a phone (where the side
              column stacks last) reaches them before the health findings. */}
          {showMyWorkPanels && statFilter === null && nothingOfMine && (
          <Panel data-testid="my-work-empty">
            <Text as="h2" size="xl" className={styles.sectionTitle}>
              My work
            </Text>
            <EmptyState>Nothing of yours is in hand yet.</EmptyState>
            {canStartProject(role) && (
              <p>
                <Link to={`${modelHref}/projects`}>
                  <Text as="span" size="sm">
                    Start a project →
                  </Text>
                </Link>
              </p>
            )}
          </Panel>
          )}

          {showMyWorkPanels && hasProjects && (
          <Panel>
            <Text as="h2" size="xl" className={styles.sectionTitle}>
              My projects
            </Text>
            {(
              <ul className={styles.workCardGrid} aria-label="My projects">
                {shownProjects.map((summary) => {
                  const { project } = summary;
                  const facts = projectCardFacts(summary, projectManagerLabel(project), todayIso, duplicateProjectTitles.has(project.title.trim().toLowerCase()), formatDate);
                  return (
                    <li key={project.id} className={styles.workCard}>
                      <Link to={`${modelHref}/projects/${project.id}`}>
                        <Text as="span" size="sm">
                          {project.title}
                        </Text>
                      </Link>
                      <div className={styles.cardChips}>
                        <Chip tone={facts.status.tone}>{facts.status.label}</Chip>
                        {facts.attention !== null && (
                          <Link to={`${modelHref}/projects/${project.id}`}>
                            <Chip tone={facts.attention.tone}>{facts.attention.label}</Chip>
                          </Link>
                        )}
                      </div>
                      <div className={styles.cardFacts}>
                        <span>
                          Project manager <b>{facts.projectManager}</b>
                        </span>
                        <span>
                          Target <b className={facts.target.passed ? styles.cardFactWarn : undefined}>{facts.target.text}</b>
                        </span>
                        {facts.started !== null && <span>Started {facts.started}</span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {data.myOwnedWork.projects.length > shownProjects.length && (
              <Text as="p" size="sm" className={styles.seeAll}>
                <Link to={`${modelHref}/projects`}>See all {String(data.myOwnedWork.projects.length)} projects →</Link>
              </Text>
            )}
          </Panel>
          )}

          {showMyWorkPanels && hasDecisions && (
          <Panel>
            <Text as="h2" size="xl" className={styles.sectionTitle}>
              Decisions outside a project
            </Text>
            {(
              <ul className={styles.workCardGrid} aria-label="Decisions outside a project">
                {shownOwnedDecisions.map(({ decision, overdue }) => {
                  const facts = decisionCardFacts(decision, overdue, duplicateDecisionTitles.has(decision.title.trim().toLowerCase()), formatDate);
                  return (
                    <li key={decision.id} className={styles.workCard}>
                      <Link to={`${modelHref}/decisions/${decision.id}`}>
                        <Text as="span" size="sm">
                          {decision.title}
                        </Text>
                      </Link>
                      <div className={styles.cardChips}>
                        <Chip tone={facts.status.tone}>{facts.status.label}</Chip>
                      </div>
                      <div className={styles.cardFacts}>
                        <span>
                          Needed by <b className={facts.neededBy.overdue ? styles.cardFactWarn : undefined}>{facts.neededBy.text}</b>
                        </span>
                        {facts.started !== null && <span>Started {facts.started}</span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {ownedDecisionsOutside.length > shownOwnedDecisions.length && (
              <Text as="p" size="sm" className={styles.seeAll}>
                <Link to={`${modelHref}/decisions`}>See all {String(ownedDecisionsOutside.length)} decisions →</Link>
              </Text>
            )}
          </Panel>
          )}

          {showMyWorkPanels && hasChanges && (
          <Panel>
            <Text as="h2" size="xl" className={styles.sectionTitle}>
              Changes outside a project or decision
            </Text>
            {(
              <ul className={styles.branchList} data-testid="my-work-list">
                {standaloneChangeRows.map((row) => (
                  <li key={row.key} className={styles.ownedRow}>
                    <div className={styles.branchRow}>
                      <Link to={`${modelHref}/${row.target.kind === 'project' ? 'projects' : row.target.kind === 'decision' ? 'decisions' : 'changes'}/${row.target.id}`}>
                        <Text as="span" size="sm">
                          {row.title}
                        </Text>
                      </Link>
                      {row.status !== null && <Chip tone={branchStatusTone(row.status)}>{row.status}</Chip>}
                    </div>
                    <Text as="p" tone="muted" size="xs">
                      {myWorkDetail(row)}
                    </Text>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          )}

          {showHealthPanel && (
            <HealthFindingsPanel
              insights={insights}
              role={role}
              orgSlug={orgSlug}
              modelSlug={modelSlug}
              findings={{ gridHealthChecks, infoHealthChecks, clearHealthChecks, gridAssuranceChecks, infoAssuranceChecks, clearAssuranceChecks }}
              showHealthFindings={showHealthFindings}
              showAssurance={showAssurance}
              designerOffered={designerOffered}
              designerWhyNot={designerWhyNot}
              hasOrganisation={organisation !== null}
              crossLink={<HomeViewLink onClick={onShowOverview}>Where capabilities are weak is on Overview →</HomeViewLink>}
            />
          )}
        </div>

        <div className={styles.side}>
          <Panel>
            <Text as="h2" size="xl" className={styles.sectionTitle}>
              Recent activity
            </Text>
            {/* E8 item (4): loads after first paint, same as Health findings above. */}
            {insights.status === 'error' ? (
              <Text as="p" tone="muted" size="sm">
                {insights.message}
              </Text>
            ) : !insightsData ? (
              <Text as="p" tone="muted" size="sm">
                Loading…
              </Text>
            ) : insightsData.recentCommits.length === 0 ? null : (
              <>
                <ul className={styles.commitList}>{shownActivity.map(activityRow)}</ul>
                {restActivity.length > 0 && (
                  <CollapsibleSection title="View all" meta={`(${String(restActivity.length)} more)`} defaultOpen={false}>
                    <ul className={styles.commitList}>{restActivity.map(activityRow)}</ul>
                  </CollapsibleSection>
                )}
              </>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

/** One headline count on My work: a big number and a muted label that together filter the page to what they counted — the same doorway the director door's "Where to focus" counters are. */
function StatButton({ count, label, warn = false, active, disabled, onToggle }: { count: number | string; label: string; warn?: boolean; active: boolean; disabled: boolean; onToggle: () => void }) {
  return (
    <button type="button" className={styles.statButton} aria-pressed={active} aria-label={`${String(count)} ${label}`} disabled={disabled} onClick={onToggle}>
      <Text as="span" size="2xl" className={warn ? styles.statWarn : undefined}>
        {count}
      </Text>{' '}
      <Text as="span" tone="muted" size="sm" className={styles.statLabel}>
        {label}
      </Text>
    </button>
  );
}
