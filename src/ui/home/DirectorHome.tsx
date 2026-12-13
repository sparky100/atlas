import { HomeViewLink } from './HomeViewLink';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { BlueprintFrame } from '../components/BlueprintFrame/BlueprintFrame';
import { Button } from '../components/Button/Button';
import { LinkButton } from '../components/Button/LinkButton';
import { domainCoverageSummary } from '../capabilityMap/domainSummary';
import { Chip } from '../components/Chip/Chip';
import { EmptyState } from '../components/EmptyState/EmptyState';
import { Text } from '../components/Text/Text';
import { WORK_COPY } from '../work/workCopy';
import type { UUID } from '../../contracts/delta';
import type { MemberRole } from '../../db/types';
import { formatDate } from '../time';
import { CapabilityMapImportPanel } from '../capabilityMap/CapabilityMapImportPanel';
import { attributesRecord } from '../elements/attributesRecord';
import { decisionPrefillToSearchParams, prefillFromCapabilityNoSupportersFinding, prefillFromWeakFitCapabilities, prefillFromSystemAtEndOfLife, projectPrefillFromDecisionPrefill } from '../decisions/decisionPrefill';
import { GoalsWithoutCapabilityNote } from '../goals/GoalsWithoutCapabilityNote';
import { PrincipleDeparturesNote } from '../principles/PrincipleDeparturesNote';
import { capabilityMetaLine, unrecordedFactsSummary } from './capabilityImportance';
import { compareWeakTiles, formatWeakFitPillLabel, isCapabilityTileWeak, tileMatchesFocus, tileSeverity, weakFitPillTone, type FocusFilter } from './capabilityTileFit';
import { ValueStreamsOutcomeView } from '../valueStreams/ValueStreamsOutcomeView';
import { canStartDecision } from '../orgs/useMembership';
import { canStartProject } from '../orgs/roleGates';
import { StartProjectLink } from '../projects/StartProjectLink';
import type { CapabilityTileData } from '../../db/modelHome';
import type { DirectorHomeData } from './useDirectorHome';
import type { OpenDecisionSummary, ProjectSummary, RecentRecord } from './whatWeAreDoing';
import { isNothingInHand, NOTHING_IN_HAND, type TileInHand } from './tileInHand';
import { formatProjectProgress, projectStatusLabel, projectStatusTone } from '../projects/projectModel';
import styles from './DirectorHome.module.css';

export interface DirectorHomeProps {
  data: DirectorHomeData;
  reload: () => void;
  modelId: UUID;
  userId: UUID | null;
  /** Gates the door's only create controls — "Start a project" / "Start a decision" ("What we're doing") and each weak tile's own actions — the same way every other entry point to them is gated. */
  role: MemberRole | null;
  orgSlug: string;
  modelSlug: string;
  /** The director door's own already-resolved main head commit id — passed straight to `ValueStreamsOutcomeView` (the "By outcome" reading) the same way `useDirectorHome` already uses it. */
  mainCommitIdHint: UUID | null;
  /** Switches Home to My work — UI-principles §3's one-home-per-finding rule: model-quality findings live on My work, so this door links across to them rather than repeating them. */
  onShowMyWork: () => void;
}

/**
 * The director's door (UI-principles §3.1, built to Handoff 7d —
 * `docs/HANDOFF-7d-director-door.md`, revised by UI-principles §3 on
 * 2026-10-04): one vertical read — weakness first, then what we're doing
 * about it (projects in hand and open decisions, never raw changes), then
 * what's recent. No branch selector and no inline edit; its only create
 * controls start a project or a decision (the search box lives in
 * `ModelHome`'s shared title row, common to
 * both doors — see this component's own module comment in the handoff
 * doc for the one place this build simplified the literal layout: the
 * title/search chrome stays the existing shared header rather than a
 * director-only redesign of it, to avoid touching the architect door).
 */
export function DirectorHome({ data, reload, modelId, userId, role, orgSlug, modelSlug, mainCommitIdHint, onShowMyWork }: DirectorHomeProps) {
  const capabilityMapHref = `/o/${orgSlug}/m/${modelSlug}/capability-map`;
  // The same glance rule for the side column: a few rows of work at first,
  // then "Show all" — otherwise every extra project in hand lengthens the
  // page and pushes "What's recent" out of view.
  const [showAllWork, setShowAllWork] = useState(false);
  const modelHref = `/o/${orgSlug}/m/${modelSlug}`;
  const { whatWeAreDoing } = data;
  const openDecisionCount = whatWeAreDoing.decisionsOutsideProjects.length + whatWeAreDoing.projects.reduce((n, p) => n + p.progress.openDecisions, 0);
  // One cap per list, the same glance rule as the focus tiles: a long tail
  // of projects (or of portfolio decisions) lengthens the page and pushes
  // "What's recent" out of view, so each list shows a few rows and the rest
  // sit behind "Show all". Kept per list so neither kind can disappear.
  const workItemCount = whatWeAreDoing.projects.length + whatWeAreDoing.decisionsOutsideProjects.length;
  const hasMoreWork = whatWeAreDoing.projects.length > WORK_ROWS_SHOWN || whatWeAreDoing.decisionsOutsideProjects.length > WORK_ROWS_SHOWN;
  const shownProjects = showAllWork ? whatWeAreDoing.projects : whatWeAreDoing.projects.slice(0, WORK_ROWS_SHOWN);
  const shownDecisionsOutsideProjects = showAllWork
    ? whatWeAreDoing.decisionsOutsideProjects
    : whatWeAreDoing.decisionsOutsideProjects.slice(0, WORK_ROWS_SHOWN);

  if (data.tiles.length === 0) {
    return (
      <div className={styles.empty}>
        <Text as="h2" size="xl">
          The map is empty
        </Text>
        <Text as="p" tone="muted" className={styles.emptyIntro}>
          Exposure, changes, and versions all read off the capability map — there's nothing to show until it has at least one capability.
        </Text>
        <CapabilityMapImportPanel modelId={modelId} userId={userId} onImported={reload} />
      </div>
    );
  }

  return (
    <div className={styles.door}>
      <div className={styles.layout}>
      <WhereToFocus data={data} modelId={modelId} role={role} orgSlug={orgSlug} modelSlug={modelSlug} mainCommitIdHint={mainCommitIdHint} onShowMyWork={onShowMyWork} />

      <aside className={styles.sideColumn} aria-label="Work in progress and what's recent">
        <section className={styles.sidePanel} aria-label="Work in progress">
          <div className={styles.sectionHeader}>
            <Text as="h2" size="xl" className={styles.sectionTitle}>
              Work in progress
            </Text>
            <Text as="span" tone="muted" size="sm">
              {plural(whatWeAreDoing.projects.length, 'project', 'projects')} in hand · {plural(openDecisionCount, 'open decision', 'open decisions')}
            </Text>
            {/* UI-principles §3 (2026-10-04): how a director starts work —
                a project or a decision. Starting a change is My work's and
                the Changes page's, not a briefing's. */}
            <div className={styles.sideActions}>
            {canStartProject(role) && (
              <LinkButton variant="ghost" to={`${modelHref}/projects`}>
                Start a project
              </LinkButton>
            )}
            {canStartDecision(role) && (
              <LinkButton variant="ghost" to={`${modelHref}/decisions`}>
                Start a decision
              </LinkButton>
            )}
            </div>
            {(canStartProject(role) || canStartDecision(role)) && (
              <Text as="p" size="sm" tone="muted">
                A project: {WORK_COPY.project.toLowerCase()} A decision: {WORK_COPY.decision.toLowerCase()} Either one starts with the problem in your own words.
              </Text>
            )}
          </div>
          <GoalsWithoutCapabilityNote modelId={modelId} goalsHref={`${modelHref}/goals`} />
          <PrincipleDeparturesNote modelId={modelId} principlesHref={`${modelHref}/principles`} />
          {whatWeAreDoing.projects.length === 0 && whatWeAreDoing.decisionsOutsideProjects.length === 0 ? (
            <EmptyState>No projects or open decisions right now.</EmptyState>
          ) : (
            <>
              {shownProjects.length > 0 && (
                <ul className={styles.workList} aria-label="Projects in hand">
                  {shownProjects.map((summary) => (
                    <ProjectWorkRow key={summary.project.id} summary={summary} modelHref={modelHref} />
                  ))}
                </ul>
              )}
              {shownDecisionsOutsideProjects.length > 0 && (
                <>
                  <Text as="h3" size="lg" className={styles.subsectionTitle}>
                    Decisions outside a project
                  </Text>
                  <ul className={styles.workList} aria-label="Decisions outside a project">
                    {shownDecisionsOutsideProjects.map((summary) => (
                      <DecisionWorkRow key={summary.decision.id} summary={summary} modelHref={modelHref} />
                    ))}
                  </ul>
                </>
              )}
              {hasMoreWork && (
                <div className={styles.showAll}>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setShowAllWork((open) => !open);
                    }}
                    aria-expanded={showAllWork}
                  >
                    {showAllWork ? 'Show fewer' : `Show all ${String(workItemCount)} →`}
                  </Button>
                </div>
              )}
            </>
          )}
        </section>

        <section className={styles.sidePanel} aria-label="What's recent">
          <Text as="h2" size="xl" className={styles.sectionTitle}>
            What's recent
          </Text>
          {/* UI-principles §3 (2026-10-04, step 4): what's moved since the
              last version — decisions made, projects closed — before the
              version stamps themselves. */}
          <Text as="h3" size="lg" className={styles.subsectionTitle}>
            {data.recentSince ? `Since ${data.recentSince.name}` : 'Decided and closed'}
          </Text>
          {data.recentRecords.length === 0 ? (
            <EmptyState>{data.recentSince ? `No decisions made or projects closed since ${data.recentSince.name}.` : 'No decisions made or projects closed yet.'}</EmptyState>
          ) : (
            <ul className={styles.workList} aria-label="Decided and closed">
              {data.recentRecords.slice(0, RECENT_SHOWN).map((record) => (
                <li key={`${record.kind}-${record.id}`} className={styles.workRow}>
                  <Link to={`${modelHref}/${record.kind === 'decision' ? 'decisions' : 'projects'}/${record.id}`}>
                    <Text as="span">{record.title}</Text>
                  </Link>
                  <Text as="p" tone="muted" size="sm">
                    {RECENT_OUTCOME_LABEL[record.outcome]} {formatDate(record.at)}
                  </Text>
                </li>
              ))}
              {data.recentRecords.length > RECENT_SHOWN && (
                <li className={styles.workRow}>
                  <Text as="span" tone="muted" size="sm">
                    +{data.recentRecords.length - RECENT_SHOWN} more
                  </Text>
                </li>
              )}
            </ul>
          )}
          <Text as="h3" size="lg" className={styles.subsectionTitle}>
            Versions
          </Text>
          {data.versions.length === 0 ? (
            <EmptyState>No versions tagged yet.</EmptyState>
          ) : (
            <div className={styles.versionPlates}>
              {data.versions.map((version, index) => {
                const body = (
                  <>
                    <Text as="p" size="lg">
                      {version.tag.name}
                    </Text>
                    <Text as="p" tone="muted" size="sm">
                      tagged {formatDate(version.tag.created_at)} by {version.authorDisplay}
                      {version.commitsSincePrevious !== null ? ` · ${version.commitsSincePrevious.toString()} changes since previous version` : ''}
                    </Text>
                  </>
                );
                return (
                  <Link key={version.tag.id} to={`${capabilityMapHref}?ref=tag:${version.tag.name}`} className={styles.versionLink}>
                    {index === 0 ? <BlueprintFrame>{body}</BlueprintFrame> : <div className={styles.versionPlate}>{body}</div>}
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </aside>
      </div>
    </div>
  );
}

export interface WhereToFocusProps {
  data: DirectorHomeData;
  modelId: UUID;
  role: MemberRole | null;
  orgSlug: string;
  modelSlug: string;
  mainCommitIdHint: UUID | null;
  /** Home links across to My work; the capability map's Problems view has no such link. */
  onShowMyWork?: () => void;
  /** A link across to where the model-quality findings live, in place of the My work link (the capability map's Problems view points to Portfolio's Health view). */
  crossLink?: ReactNode;
  /** Home links to the capability map; the Problems view is already on it. Defaults to true. */
  showMapLink?: boolean;
}

/**
 * "Where to focus": the weak capabilities, with counters that filter them and a Start a project button on each. Shared by Home (Overview) and the capability map's Problems view while Home is being retired (proposals/home-three-lenses, step 1).
 */
export function WhereToFocus({ data, modelId, role, orgSlug, modelSlug, mainCommitIdHint, onShowMyWork, crossLink, showMapLink = true }: WhereToFocusProps) {
  const capabilityMapHref = `/o/${orgSlug}/m/${modelSlug}/capability-map`;
  // F6 Step 6 (ADR-023 "Views" item 2): the director door's own "By
  // capability / By outcome" toggle — plain unpersisted component state
  // (the "route via platforms" precedent), not a `user_preferences` column.
  const [weaknessView, setWeaknessView] = useState<'capability' | 'outcome'>('capability');
  // Only the most urgent few cards show at first so Work in progress and What's recent stay in view; "Show all" opens the rest.
  const [showAllTiles, setShowAllTiles] = useState(false);
  // Which counter in "Where to focus" is filtering the cards — `null` shows
  // every weak tile. One at a time; pressing the active one clears it.
  const [focusFilter, setFocusFilter] = useState<FocusFilter | null>(null);
  // F6.1 ("make capability fit-for-purpose visible to directors"): a tile
  // is weak when its exposure tone says so *or* it has a poor-fit
  // capability — a display rule only (`isCapabilityTileWeak`'s own doc
  // comment); fit itself never becomes part of `tone` (ADR-023).
  // Ordering only (the task's own rule): importance high → low, unset
  // last, then fit/exposure severity, then name — `compareWeakTiles`'s
  // own doc comment (`capabilityTileFit.ts`). Healthy capabilities are not listed here at all —
  // the capability map shows every capability; this list is only the
  // ones a director is actually deciding what to do about.
  const weakTiles = data.tiles.filter((t) => isCapabilityTileWeak(t)).sort(compareWeakTiles);
  const weakFitCount = weakTiles.filter((t) => t.weakFitCapabilities.length > 0).length;

  // The counters filter the cards rather than sitting above them as a
  // caption: a pressed counter shows every tile it counted (that is what
  // asking for it means), while the unfiltered view keeps its glance cap.
  const focusedTiles = focusFilter === null ? weakTiles : weakTiles.filter((t) => tileMatchesFocus(t, focusFilter));
  const shownTiles = focusFilter !== null || showAllTiles ? focusedTiles : focusedTiles.slice(0, FOCUS_TILES_SHOWN);

  return (
    <section aria-label="Where to focus" className={styles.focusColumn}>
        <div className={styles.sectionHeader}>
          <Text as="h2" size="xl" className={styles.sectionTitle}>
            Where to focus
          </Text>
          {showMapLink && (
            <Link to={capabilityMapHref} className={styles.sectionLink}>
              <Text as="span" size="sm">
                Open capability map →
              </Text>
            </Link>
          )}
        </div>
        {/* UI-principles §3: model-quality findings are My work's to show, not repeated here. */}
        {crossLink ?? (onShowMyWork && <HomeViewLink onClick={onShowMyWork}>Missing owners, links, labels and stale values are on My work →</HomeViewLink>)}
        <div className={styles.viewToggle} role="group" aria-label="Weakness view">
          <Button variant={weaknessView === 'capability' ? 'primary' : 'ghost'} onClick={() => { setWeaknessView('capability'); }} aria-pressed={weaknessView === 'capability'}>
            By capability
          </Button>
          <Button variant={weaknessView === 'outcome' ? 'primary' : 'ghost'} onClick={() => { setWeaknessView('outcome'); }} aria-pressed={weaknessView === 'outcome'}>
            By value stream
          </Button>
        </div>
        {weaknessView === 'capability' && (
          <>
            {/* Visual pass item 4: these are the first thing a director should
                read, so they get the same big-number/muted-label stat
                treatment ArchitectHome.tsx's own Review queue count already
                uses. They are also the way into the cards: each is a toggle
                that filters the grid to the capabilities it counted, so a
                director never has to scan every card to find "the 3". */}
            <div className={styles.statsRow}>
              <FocusStat
                count={data.exposedCount}
                tone={data.exposedCount > 0 ? 'warn' : 'plain'}
                label={`${data.exposedCount === 1 ? 'capability depends' : 'capabilities depend'} on a system at end of life`}
                active={focusFilter === 'exposed'}
                disabled={data.exposedCount === 0}
                onToggle={() => { setFocusFilter(focusFilter === 'exposed' ? null : 'exposed'); }}
              />
              <FocusStat
                count={data.unrecordedCount}
                tone={data.unrecordedCount > 0 ? 'neutral' : 'plain'}
                label={`${data.unrecordedCount === 1 ? 'capability' : 'capabilities'} with no system recorded`}
                active={focusFilter === 'unrecorded'}
                disabled={data.unrecordedCount === 0}
                onToggle={() => { setFocusFilter(focusFilter === 'unrecorded' ? null : 'unrecorded'); }}
              />
              <FocusStat
                count={weakFitCount}
                tone={weakFitCount > 0 ? 'warn' : 'plain'}
                label={`${weakFitCount === 1 ? 'capability' : 'capabilities'} with a weak fit`}
                active={focusFilter === 'fit'}
                disabled={weakFitCount === 0}
                onToggle={() => { setFocusFilter(focusFilter === 'fit' ? null : 'fit'); }}
              />
            </div>

            {unrecordedFactsSummary(shownTiles) !== '' && (
              <div data-testid="unrecorded-facts-summary">
                <Text as="p" tone="muted" size="sm">
                  {unrecordedFactsSummary(shownTiles)}
                </Text>
              </div>
            )}
            {weakTiles.length === 0 && (
              <Text as="p" tone="muted" size="sm">
                No capability needs attention. The capability map shows all of them.
              </Text>
            )}
            <div className={styles.tileGrid}>
              {shownTiles.map((tile) => (
                <CapabilityTile key={tile.capability.element_id} tile={tile} orgSlug={orgSlug} modelSlug={modelSlug} emphasised role={role} inHand={data.inHandByTile.get(tile.capability.element_id) ?? NOTHING_IN_HAND} />
              ))}
            </div>
            {focusFilter !== null ? (
              <div className={styles.showAll}>
                <Button variant="ghost" onClick={() => { setFocusFilter(null); }}>
                  Show all capabilities
                </Button>
              </div>
            ) : weakTiles.length > FOCUS_TILES_SHOWN ? (
              <div className={styles.showAll}>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setShowAllTiles((open) => !open);
                  }}
                  aria-expanded={showAllTiles}
                >
                  {showAllTiles ? 'Show fewer' : `Show all ${String(weakTiles.length)} →`}
                </Button>
              </div>
            ) : null}
          </>
        )}
        {weaknessView === 'outcome' && (
          <ValueStreamsOutcomeView modelId={modelId} orgSlug={orgSlug} modelSlug={modelSlug} mainCommitIdHint={mainCommitIdHint} />
        )}
    </section>
  );
}

/** How many weak capability cards "Where to focus" shows before "Show all". */
const FOCUS_TILES_SHOWN = 6;

/** How many rows each list in "Work in progress" shows before "Show all" — the same glance rule as the focus tiles, so the side column cannot grow without limit. */
const WORK_ROWS_SHOWN = 5;

/** How many recent records "What's recent" lists before "+N more". */
const RECENT_SHOWN = 5;

const RECENT_OUTCOME_LABEL: Record<RecentRecord['outcome'], string> = {
  decided: 'Decision made',
  closed: 'Project closed',
  cancelled: 'Project cancelled',
};

function plural(count: number, one: string, many: string): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

/** One "Where to focus" counter: a big number and a muted label that together filter the cards to what they counted. */
function FocusStat({ count, label, tone, active, disabled, onToggle }: { count: number; label: string; tone: 'warn' | 'neutral' | 'plain'; active: boolean; disabled: boolean; onToggle: () => void }) {
  const numberClass = tone === 'warn' ? styles.statWarn : tone === 'neutral' ? styles.statNeutral : undefined;
  return (
    <button type="button" className={styles.statButton} aria-pressed={active} aria-label={`${String(count)} ${label}`} disabled={disabled} onClick={onToggle}>
      <Text as="span" size="2xl" className={numberClass}>
        {count}
      </Text>{' '}
      <Text as="span" tone="muted" size="sm" className={styles.statLabel}>
        {label}
      </Text>
    </button>
  );
}

/** One project in hand: title (to its page), status when not simply active, owner, target date, progress counts, and its decisions' timing — overdue ones flagged in words, never colour alone. */
function ProjectWorkRow({ summary, modelHref }: { summary: ProjectSummary; modelHref: string }) {
  const { project, ownerDisplay, progress, overdueDecisions, nextDecisionDue, chosenOptions } = summary;
  return (
    <li className={styles.workRow}>
      <div className={styles.workRowTitle}>
        <Link to={`${modelHref}/projects/${project.id}`}>
          <Text as="span" size="lg">
            {project.title}
          </Text>
        </Link>
        {project.status !== 'active' && <Chip tone={projectStatusTone(project.status)}>{projectStatusLabel(project.status)}</Chip>}
        {overdueDecisions > 0 && (
          <Link to={`${modelHref}/projects/${project.id}`}>
            <Chip tone="warn">{plural(overdueDecisions, 'decision overdue', 'decisions overdue')}</Chip>
          </Link>
        )}
      </div>
      <Text as="p" tone="muted" size="sm">
        {ownerDisplay}
        {project.target_date !== null ? ` · target ${formatDate(project.target_date)}` : ''}
        {nextDecisionDue !== null ? ` · next decision due ${formatDate(nextDecisionDue)}` : ''}
      </Text>
      <Text as="p" tone="faint" size="xs">
        {formatProjectProgress(progress)}
      </Text>
      {chosenOptions.map((line) => (
        <span key={line.decisionId} data-testid="home-chosen-option">
          <Text as="p" tone="muted" size="sm">
            <Link to={`${modelHref}/decisions/${line.decisionId}`}>Option chosen: {line.optionTitle}</Link>, {line.phrase}
          </Text>
        </span>
      ))}
    </li>
  );
}

/** One open decision that belongs to no project — a portfolio-level decision (ADR-024 §1). */
function DecisionWorkRow({ summary, modelHref }: { summary: OpenDecisionSummary; modelHref: string }) {
  const { decision, ownerDisplay, overdue } = summary;
  return (
    <li className={styles.workRow}>
      <div className={styles.workRowTitle}>
        <Link to={`${modelHref}/decisions/${decision.id}`}>
          <Text as="span">{decision.title}</Text>
        </Link>
        {overdue && <Chip tone="warn">overdue</Chip>}
      </div>
      <Text as="p" tone="muted" size="sm">
        {ownerDisplay}
        {decision.needed_by !== null ? ` · needed by ${formatDate(decision.needed_by)}` : ''}
      </Text>
    </li>
  );
}

/** How many in-hand items a tile names before "+N more" — a tile is a glance, the project page and the decision list hold the rest. */
const IN_HAND_SHOWN = 2;

/** A weak tile's "In hand" line: the projects and decisions already addressing it, each a link to its own page — or, plainly, "No project or decision yet". Real links, rendered as siblings after the tile's own primary link (never inside it). */
function TileInHandLine({ inHand, modelHref }: { inHand: TileInHand; modelHref: string }) {
  if (isNothingInHand(inHand)) {
    return (
      <Text as="p" tone="muted" size="xs" className={styles.inHand}>
        No project or decision yet
      </Text>
    );
  }
  const items = [
    ...inHand.projects.map((p) => ({ key: `p-${p.id}`, href: `${modelHref}/projects/${p.id}`, label: `Project: ${p.title}` })),
    ...inHand.decisions.map((d) => ({ key: `d-${d.id}`, href: `${modelHref}/decisions/${d.id}`, label: `Decision: ${d.title}` })),
  ];
  const shown = items.slice(0, IN_HAND_SHOWN);
  const more = items.length - shown.length;
  return (
    <div className={styles.inHand}>
      <Text as="span" tone="muted" size="xs">
        Being handled by:
      </Text>
      <ul className={styles.inHandList}>
        {shown.map((item) => (
          <li key={item.key}>
            <Link to={item.href}>
              <Text as="span" size="xs">
                {item.label}
              </Text>
            </Link>
          </li>
        ))}
        {more > 0 && (
          <li>
            <Text as="span" tone="muted" size="xs">
              +{more} more
            </Text>
          </li>
        )}
      </ul>
    </div>
  );
}

interface CapabilityTileProps {
  tile: CapabilityTileData;
  orgSlug: string;
  modelSlug: string;
  emphasised: boolean;
  /** The one action below a weak tile is the project (its own next step starts the decision) — omitted entirely, not shown disabled, for a viewer; never rendered at all on a healthy tile. */
  role: MemberRole | null;
  /** The open projects and decisions already addressing this tile (`tileInHand.ts`) — named on a weak tile, and when there are any, the tile's own start actions are dropped. */
  inHand: TileInHand;
}

/** One issue on a weak tile: the item as a link, what is wrong with it beside it, and its own "Start a project" (only when nothing is in hand and the person may act). The project's own next step starts the decision, so the person is not asked to choose a shape here. */
function IssueRow({ item, problem, actions }: { item: { name: string; to: string }; problem: string; actions: { project: string } | null }) {
  return (
    <li>
      <Link to={item.to}>
        <Text as="span" size="sm">
          {item.name}
        </Text>
      </Link>{' '}
      <Text as="span" tone="muted" size="sm">
        {problem}
      </Text>
      {actions !== null && (
        <div className={styles.tileActions}>
          <StartProjectLink href={actions.project} />
        </div>
      )}
    </li>
  );
}

function CapabilityTile({ tile, orgSlug, modelSlug, emphasised, role, inHand }: CapabilityTileProps) {
  const href = `/o/${orgSlug}/m/${modelSlug}/e/${tile.capability.element_id}`;
  // Visual pass item 1: "no known supporters" specifically, not every weak
  // tile — `buildCapabilityTiles` (`modelHome.ts`) sets `tone: 'neutral'`
  // exactly when `supportingSystems.length === 0`, so this reuses that
  // existing classification rather than re-deriving it from the list.
  const severity = tileSeverity(tile);
  // Prompt pack F3 PR6: F3's own second named golden path, "from the
  // director door's weak-capability tile, start a decision" — gated on
  // the tile's own exposure tone specifically (not `emphasised`, which
  // F6.1 widened to also cover a tone-ok/poor-fit-only tile — the exact
  // "shows no known exposure" copy `prefillFromWeakCapability` writes
  // would be wrong for a tile that's only weak because of fit), and
  // rendered as a sibling *after* the tile's own primary link, not nested
  // inside it (an `<a>` cannot legally contain another `<a>`).
  // A "nothing recorded" tile is the capability-no-supporters finding,
  // whose one home is this grid since 2026-10-03 (UI-principles §3) — it
  // keeps that finding's own, more specific prefill ("Who supports X?",
  // `sourceFindingKey: 'capability-no-supporters'`) rather than the
  // generic weak-capability one.
  const tileCapability = { id: tile.capability.element_id, name: tile.capability.name };
  const projectsBase = `/o/${orgSlug}/m/${modelSlug}/projects?`;
  // A "no system recorded" tile is the capability-no-supporters finding, whose one home is this grid since 2026-10-03 (UI-principles §3) — its row keeps that finding's own prefill ("Who supports X?").
  const noSystemPrefill = tile.tone === 'neutral' ? prefillFromCapabilityNoSupportersFinding(tileCapability) : null;
  const noSystemProjectHref = noSystemPrefill && canStartProject(role) ? `${projectsBase}${decisionPrefillToSearchParams(projectPrefillFromDecisionPrefill(noSystemPrefill)).toString()}` : null;
  // F6.1: the fit reason — concerns are the individual poor-fit capabilities under this tile
  // (`prefillFromWeakFitCapabilities`), never the level-1 tile itself.
  // Suppressed once every poor-fit edge already has a planned
  // replacement recorded (`weakFitAllReplacementPlanned`) — the fit pill
  // reads "replacement planned" instead in that case, nothing left to fix.
  const fitPrefill =
    tile.weakFitCapabilities.length > 0 && !tile.weakFitAllReplacementPlanned
      ? prefillFromWeakFitCapabilities(tile.capability.name, tile.weakFitCapabilities.map((entry) => ({ id: entry.capability.element_id, name: entry.capability.name })))
      : null;
  // The one action for a problem is a project: the project is the container,
  // and its own "What to do next" starts the decision inside it. A decision is
  // not offered alongside, so the person is not asked to choose a shape at the
  // point of the problem. A portfolio decision starts from the Decisions page.
  const fitActionProjectHref = !inHand.fitCovered && fitPrefill !== null && canStartProject(role)
    ? `${projectsBase}${decisionPrefillToSearchParams(projectPrefillFromDecisionPrefill(fitPrefill)).toString()}`
    : null;
  // A row defers only to work about its own system (or about the capability
  // itself): one retiring system's project must not hide another system's
  // fix. A null systemId is the "nothing recorded" row, which only
  // capability-scoped work covers.
  const rowActions = (systemId: UUID | null, projectHref: string | null) =>
    projectHref !== null && canStartProject(role) && !inHand.capabilityCovered && (systemId === null || !inHand.systemsInHand.has(systemId))
      ? { project: projectHref }
      : null;
  // One meta line, above the tile's problems: importance (or its "not set"
  // prompt) and, on a flagged tile, the missing owner. Ownership is a
  // precondition for acting on anything below it ("who do I chase for the
  // renewal?"), and it is a record-keeping gap, not a finding with an action
  // — so it never sits in the issue rows with the retiring system.
  const metaLine = capabilityMetaLine({ importance: tile.importance });
  const content = (
    <>
      <span className={styles.statusBar} data-tone={severity.tone} aria-hidden="true" />
      <Chip tone={severity.tone}>{severity.label}</Chip>
      <Text as="p" size="lg" className={styles.tileName}>
        {tile.capability.name}
      </Text>
      <Text as="p" tone="muted" size="xs" className={styles.tileFooter}>
        {tile.supportingSystems.length === 0
          ? 'no system supports this'
          : `${tile.supportingSystems.length.toString()} ${tile.supportingSystems.length === 1 ? 'system' : 'systems'}${tile.exposedSystems.length > 0 ? ` · ${tile.exposedSystems.length.toString()} at end of life` : ''}`}
        {' · '}
        {domainCoverageSummary(tile.supportedCapabilityCount, tile.totalCapabilityCount)}
      </Text>
      {/* The task's own rule: a real level shows on every tile; the
          gentle "Importance not set" prompt shows only on a flagged
          (emphasised) tile — a healthy tile with nothing assessed isn't
          worth nudging about. The missing owner shares this one faint line
          (see `capabilityMetaLine`), above the pill and the issue rows. */}
      {metaLine !== '' && (
        <Text as="p" tone={tile.importance === null ? 'faint' : 'muted'} size="xs" className={styles.tileImportance}>
          {metaLine}
        </Text>
      )}
      {/* F6.1: a second, visually distinct pill — its own glyph shape (a
          triangle, not the tone chip's round dot) so the two never read as
          one combined status even before colour is considered (§6.3/§8.4's
          "never colour alone"). Rendered off `weakFitCapabilities` directly,
          not `emphasised` — the instruction's own "independently of tone". */}
      {tile.weakFitCapabilities.length > 0 && (
        <Chip tone={weakFitPillTone(tile.weakFitAllReplacementPlanned)} glyph={<span className={styles.fitGlyph} aria-hidden="true" />}>
          {formatWeakFitPillLabel(tile.weakFitCapabilities.length - tile.adequateFitCount, tile.adequateFitCount, tile.weakFitAllReplacementPlanned)}
        </Chip>
      )}
    </>
  );

  // The frame (an emphasised tile's) wraps the whole tile — its primary
  // link, the fit-capability links and the actions — so the actions sit
  // inside the card they belong to rather than trailing below it after a
  // gap (found at 390px: the link used to reserve room for them *outside*
  // the frame, and a two-action tile stacked them below even that).
  const body = (
    <>
      <Link to={href} className={emphasised ? styles.tileEmphasised : styles.tile}>
        {content}
      </Link>
      {/* F6.1: "link to the capabilities concerned" — real, individually
          navigable links, rendered as DOM siblings after the tile's own
          primary link (never nested inside it, same reasoning as
          `StartProjectLink` below - an `<a>` cannot legally contain
          another `<a>`). */}
      {/* One row per issue: the item (a real link, a sibling of the tile link, never nested in it), what is wrong with it, and the actions that are about it. */}
      {(tile.exposedSystems.length > 0 || tile.tone === 'neutral') && (
        <ul className={styles.exposingSystems}>
          {tile.exposedSystems.map((system) => {
            const lifecycleStatus = attributesRecord(system.attributes).lifecycleStatus;
            const replacementPlanned = tile.tone === 'info';
            const prefill = prefillFromSystemAtEndOfLife({ id: system.element_id, name: system.name }, tileCapability, replacementPlanned);
            const projectHref = canStartProject(role) ? `${projectsBase}${decisionPrefillToSearchParams(projectPrefillFromDecisionPrefill(prefill)).toString()}` : null;
            return (
              <IssueRow
                key={system.element_id}
                item={{ name: system.name, to: `/o/${orgSlug}/m/${modelSlug}/e/${system.element_id}` }}
                problem={`${typeof lifecycleStatus === 'string' && lifecycleStatus !== '' ? lifecycleStatus : 'at end of life'}, ${replacementPlanned ? 'replacement planned' : 'no replacement'}`}
                actions={rowActions(system.element_id, projectHref)}
              />
            );
          })}
          {tile.tone === 'neutral' && <IssueRow item={{ name: tile.capability.name, to: href }} problem="has no system supporting it" actions={rowActions(null, noSystemProjectHref)} />}
        </ul>
      )}
      {tile.weakFitCapabilities.length > 0 && (
        <div className={styles.fitCapabilityList}>
          <Text as="p" tone="muted" size="xs" className={styles.fitCapabilityLabel}>
            Fit ratings
          </Text>
          <ul aria-label="Capabilities rated poor or adequate">
            {tile.weakFitCapabilities.map(({ capability, rating }) => (
              <li key={capability.element_id}>
                <Link to={`/o/${orgSlug}/m/${modelSlug}/e/${capability.element_id}`}>
                  <Text as="span" size="xs">
                    {capability.name}
                  </Text>
                </Link>
                <Text as="span" tone="muted" size="xs">
                  {' — '}
                  {rating} fit
                </Text>
              </li>
            ))}
          </ul>
        </div>
      )}
      {emphasised && <TileInHandLine inHand={inHand} modelHref={`/o/${orgSlug}/m/${modelSlug}`} />}
      {fitActionProjectHref !== null && (
        <div className={styles.tileActions}>
          <StartProjectLink href={fitActionProjectHref} />
        </div>
      )}
    </>
  );

  return <div className={styles.tileWrapper}>{body}</div>;
}
