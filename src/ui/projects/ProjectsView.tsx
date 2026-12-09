import { Loading } from '../components/Loading/Loading';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { UUID } from '../../contracts/delta';
import type { ProjectRow } from '../../db/types';
import { useMainBranch } from '../branches/useMainBranch';
import { profileLabel } from '../comments/profileLabel';
import { Button } from '../components/Button/Button';
import { LinkButton } from '../components/Button/LinkButton';
import { Chip } from '../components/Chip/Chip';
import { EmptyState } from '../components/EmptyState/EmptyState';
import { Panel } from '../components/Panel/Panel';
import { Text } from '../components/Text/Text';
import type { DecisionPrefill } from '../decisions/decisionPrefill';
import { DecisionLinkPicker } from '../decisions/DecisionLinkPicker';
import { useMembers } from '../orgs/useMembers';
import { CollapsibleSection } from '../components/CollapsibleSection/CollapsibleSection';
import { groupProjectsByStatus, PROPOSED_PROJECT_EXPLAINER, projectStatusLabel, projectStatusTone, scopeHasCapability, type ProjectScopeItem } from './projectModel';
import { ProjectManagerField } from './ProjectManagerField';
import { NO_PROJECT_MANAGER, projectManagerToInput, type ProjectManagerValue } from './projectManagerValue';
import { projectFormFromPrefill } from './projectPrefill';
import {
  buildCardFacts,
  DEFAULT_FILTERS,
  duplicateTitles,
  filterProjects,
  filtersAreDefault,
  filtersFromParams,
  filtersToParams,
  isOverdue,
  progressLine,
  sortProjects,
  type FilterContext,
  type ProjectCardFacts,
  type ProjectListFilters,
} from './projectListModel';
import { useProjectListFacts } from './useProjectListFacts';
import { ProblemCapabilitySuggestions } from '../start/ProblemCapabilitySuggestions';
import { useProblemCapabilities } from '../start/useProblemCapabilities';
import { WorkKindHint } from '../start/WorkKindHint';
import { useProjects } from './useProjects';
import { useSupportedCapabilities } from './useSupportedCapabilities';
import styles from './ProjectsView.module.css';
import layoutStyles from '../styles/layout.module.css';

export interface ProjectsViewProps {
  modelId: UUID;
  orgId: UUID;
  userId: UUID | null;
  orgSlug: string;
  modelSlug: string;
  /** `projects_insert`'s floor — the form is omitted, not disabled, when false. */
  canCreate: boolean;
  /** Owner or architect: may start a project outright. Anyone else who can create one (a contributor) can only propose it. Defaults to true. */
  canStartActive?: boolean;
  /** F10 step 7: "Start a project" from a health finding or an element page opens the form filled in. */
  prefill: DecisionPrefill | null;
}

/**
 * F10 step 2 (ADR-024 §6.1): the Projects list — grouped by status, live
 * work first — and the "Start a project" form (title, purpose, owner,
 * dates, optional declared scope).
 */
export function ProjectsView({ modelId, orgId, userId, orgSlug, modelSlug, canCreate, canStartActive = true, prefill }: ProjectsViewProps) {
  const navigate = useNavigate();
  const { status, projects, error, createProjectWithScope } = useProjects(modelId, orgId, userId);
  const { branch: main } = useMainBranch(modelId);
  const { members } = useMembers(orgId);
  const initial = prefill ? projectFormFromPrefill(prefill) : null;
  const [title, setTitle] = useState(() => initial?.title ?? '');
  const [purpose, setPurpose] = useState(() => initial?.purpose ?? '');
  const [ownerId, setOwnerId] = useState(userId ?? '');
  const [manager, setManager] = useState<ProjectManagerValue>(NO_PROJECT_MANAGER);
  const [startDate, setStartDate] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [scope, setScope] = useState<ProjectScopeItem[]>(() => initial?.scope ?? []);
  const [proposalChoice, setAsProposal] = useState(false);
  // A contributor can only propose; an owner or architect chooses.
  const asProposal = !canStartActive || proposalChoice;
  const supportNotices = useSupportedCapabilities(main?.head_commit_id ?? null, scope, setScope);
  const [params, setParams] = useSearchParams();
  const filters = filtersFromParams(params);
  const setFilters = (next: ProjectListFilters) => {
    setParams(filtersToParams(next), { replace: true });
  };
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const listFacts = useProjectListFacts(modelId, main?.head_commit_id ?? null, projects);
  const cards = useMemo(() => buildCardFacts(projects, listFacts.facts, listFacts.elements), [projects, listFacts.facts, listFacts.elements]);
  const shown = useMemo(() => {
    const ctx: FilterContext = { userId, canAccept: canStartActive, today };
    return sortProjects(filterProjects(projects, cards, filters, ctx), filters.sort);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `filters` is rebuilt from the URL each render; its string key is what matters.
  }, [projects, cards, params, userId, canStartActive, today]);
  const duplicates = useMemo(() => duplicateTitles(shown), [shown]);
  const groups = groupProjectsByStatus(shown);
  const memberLabel = (id: string | null) => {
    const m = members.find((x) => x.member.user_id === id);
    return m ? profileLabel(m.profile) : null;
  };
  const capabilityOptions = uniqueScopeOptions(cards, 'capabilities');
  const systemOptions = uniqueScopeOptions(cards, 'systems');
  const architectIds = [...new Set(projects.map((p) => p.owner_id))];
  const found = useProblemCapabilities(main?.head_commit_id ?? null, modelId, purpose);
  // Plan A1 / Simon's rule: a project must name at least one capability.
  const hasCapability = scopeHasCapability(scope);

  return (
    <div className={layoutStyles.page}>
      {canCreate && (
        <Panel className={layoutStyles.formCard}>
          <Text as="h2" size="lg">
            {canStartActive ? 'Start a project' : 'Propose a project'}
          </Text>
          <form
            className={styles.form}
            onSubmit={(e) => {
              e.preventDefault();
              if (!ownerId || !hasCapability) return;
              void createProjectWithScope({
                title,
                purpose,
                ownerId,
                ...projectManagerToInput(manager),
                startDate,
                targetDate,
                ...(initial?.sourceFindingKey ? { sourceFindingKey: initial.sourceFindingKey } : {}),
                asProposal,
                scopeElementIds: scope.map((s) => s.elementId),
              }).then((project) => {
                if (project) void navigate(`/o/${orgSlug}/m/${modelSlug}/projects/${project.id}`);
              });
            }}
          >
            <div className={styles.pair}>
            <textarea
              className={[styles.textarea, styles.needBox].join(' ')}
              aria-label="What is the problem or need?"
              placeholder="What is the problem or need? In your own words, e.g. Customers wait two days for a connection quote. The business wants quotes the same day."
              value={purpose}
              onChange={(e) => {
                setPurpose(e.target.value);
              }}
            />
            <div className={styles.stack}>
            {main?.head_commit_id && (
              <DecisionLinkPicker
                commitId={main.head_commit_id}
                modelId={modelId}
                selected={scope}
                placeholder="Search a capability this project serves (and any systems it touches)…"
                onAdd={(elementId, name, elementType) => {
                  setScope((prev) => [...prev, { elementId, name, elementType }]);
                }}
                onRemove={(elementId) => {
                  setScope((prev) => prev.filter((s) => s.elementId !== elementId));
                }}
              />
            )}
            <ProblemCapabilitySuggestions
              found={found}
              selectedIds={new Set(scope.map((s) => s.elementId))}
              onAdd={(elementId, name, elementType) => {
                setScope((prev) => (prev.some((s) => s.elementId === elementId) ? prev : [...prev, { elementId, name, elementType }]));
              }}
            />
            <WorkKindHint current="project" problem={purpose} elements={scope} base={`/o/${orgSlug}/m/${modelSlug}`} />
            <input
              className={styles.input}
              type="text"
              aria-label="Project title"
              placeholder="Name the work, e.g. Same-day connection quotes"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
              }}
            />
            </div>
            </div>
            <div className={styles.formRow}>
              <label htmlFor="project-owner">
                <Text as="span" size="sm" tone="muted">
                  Architect
                </Text>
              </label>
              <select
                id="project-owner"
                className={styles.select}
                value={ownerId}
                onChange={(e) => {
                  setOwnerId(e.target.value);
                }}
              >
                <option value="">Choose an architect…</option>
                {members.map((m) => (
                  <option key={m.member.user_id} value={m.member.user_id}>
                    {profileLabel(m.profile)}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.formRow}>
              <Text as="span" size="sm" tone="muted">
                Project manager
              </Text>
              <ProjectManagerField
                value={manager}
                members={members.map((m) => ({ id: m.member.user_id, label: profileLabel(m.profile) }))}
                onChange={setManager}
                selectClassName={styles.select}
                inputClassName={styles.input}
              />
            </div>
            <div className={styles.datesRow}>
              <div className={styles.formRow}>
                <label htmlFor="project-start">
                  <Text as="span" size="sm" tone="muted">
                    Start date (optional)
                  </Text>
                </label>
                <input
                  id="project-start"
                  className={styles.input}
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                  }}
                />
              </div>
              <div className={styles.formRow}>
                <label htmlFor="project-target">
                  <Text as="span" size="sm" tone="muted">
                    Target date (optional)
                  </Text>
                </label>
                <input
                  id="project-target"
                  className={styles.input}
                  type="date"
                  value={targetDate}
                  onChange={(e) => {
                    setTargetDate(e.target.value);
                  }}
                />
              </div>
            </div>
            {supportNotices.map((text) => (
              <Text key={text} as="p" size="sm" tone="muted">
                {text}
              </Text>
            ))}
            {!hasCapability && (
              <Text as="p" size="sm" tone="muted">
                Name at least one capability this project serves — a project can’t stand apart from a capability.
              </Text>
            )}
            {canStartActive && (
              <label>
                <input
                  type="checkbox"
                  checked={asProposal}
                  onChange={(e) => {
                    setAsProposal(e.target.checked);
                  }}
                />{' '}
                <Text as="span" size="sm">
                  Start as a proposal
                </Text>
              </label>
            )}
            <div data-testid="project-proposal-note">
              <Text as="p" size="sm" tone="muted">
                {canStartActive ? PROPOSED_PROJECT_EXPLAINER : `You can propose a project; an owner or architect decides whether it goes ahead. ${PROPOSED_PROJECT_EXPLAINER}`}
              </Text>
            </div>
            <Button variant="primary" type="submit" disabled={status === 'creating' || !ownerId || title.trim().length === 0 || !hasCapability}>
              {status === 'creating' ? 'Starting…' : asProposal ? 'Propose project' : 'Start project'}
            </Button>
          </form>
          {error !== null && <Text as="p">{error}</Text>}
        </Panel>
      )}

      {status === 'loading' && <Loading />}
      {projects.length === 0 && status !== 'loading' && <EmptyState>No projects yet. {canCreate ? 'Start one above.' : 'Nobody has started one.'}</EmptyState>}
      {projects.length > 0 && (
        <div className={styles.filterBar} role="search" aria-label="Filter projects">
          <div className={styles.seg} role="group" aria-label="Whose projects">
            {(
              [
                ['all', 'All'],
                ['mine', 'Mine'],
                ['needs_me', 'Needs me'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={filters.who === key ? [styles.segButton, styles.segOn].join(' ') : styles.segButton}
                aria-pressed={filters.who === key}
                onClick={() => {
                  setFilters({ ...filters, who: key });
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            className={[styles.input, styles.searchBox].join(' ')}
            type="search"
            aria-label="Search projects"
            placeholder="Search title, need, capability or system"
            value={filters.query}
            onChange={(e) => {
              setFilters({ ...filters, query: e.target.value });
            }}
          />
          <select
            className={styles.select}
            aria-label="Filter by status"
            value={filters.status}
            onChange={(e) => {
              setFilters({ ...filters, status: e.target.value as ProjectListFilters['status'] });
            }}
          >
            <option value="in_hand">In hand</option>
            <option value="proposed">Proposed</option>
            <option value="active">Active</option>
            <option value="on_hold">On hold</option>
            <option value="closed">Closed</option>
            <option value="cancelled">Cancelled</option>
            <option value="all">All</option>
          </select>
          <select
            className={styles.select}
            aria-label="Filter by capability"
            value={filters.capabilityId}
            onChange={(e) => {
              setFilters({ ...filters, capabilityId: e.target.value });
            }}
          >
            <option value="">Any capability</option>
            {capabilityOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <select
            className={styles.select}
            aria-label="Sort projects by"
            value={filters.sort}
            onChange={(e) => {
              setFilters({ ...filters, sort: e.target.value as ProjectListFilters['sort'] });
            }}
          >
            <option value="target">Sort: target date</option>
            <option value="started">Sort: recently started</option>
            <option value="title">Sort: title</option>
          </select>
          <details className={styles.moreFilters}>
            <summary>More filters</summary>
            <div className={styles.moreRow}>
              <select
                className={styles.select}
                aria-label="Accountable person"
                value={filters.architectId}
                onChange={(e) => {
                  setFilters({ ...filters, architectId: e.target.value });
                }}
              >
                <option value="">Any architect</option>
                {architectIds.map((id) => (
                  <option key={id} value={id}>
                    {memberLabel(id) ?? 'Someone'}
                  </option>
                ))}
              </select>
              <select
                className={styles.select}
                aria-label="Filter by system"
                value={filters.systemId}
                onChange={(e) => {
                  setFilters({ ...filters, systemId: e.target.value });
                }}
              >
                <option value="">Any system</option>
                {systemOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
          </details>
          {!filtersAreDefault(filters) && (
            <div className={styles.filterCount} role="status">
              {String(shown.length)} of {String(projects.length)} shown{' '}
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => {
                  setFilters(DEFAULT_FILTERS);
                }}
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      )}
      {projects.length > 0 && shown.length === 0 && status !== 'loading' && (
        <EmptyState>
          No projects match.{' '}
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => {
              setFilters(DEFAULT_FILTERS);
            }}
          >
            Clear filters
          </button>
        </EmptyState>
      )}
      {groups.map((group) => (
        <CollapsibleSection
          key={group.status}
          // An owner or architect sees the proposals waiting for them as exactly that.
          title={group.status === 'proposed' && canStartActive ? 'Needs an owner or architect' : `${projectStatusLabel(group.status)} projects`}
          meta={`(${String(group.projects.length)})`}
          // Work in hand stays open; finished and cancelled projects are one click away.
          defaultOpen={group.status !== 'cancelled' && group.status !== 'closed'}
        >
          {group.status === 'proposed' && (
            <Text as="p" size="sm" tone="muted">
              {PROPOSED_PROJECT_EXPLAINER}
            </Text>
          )}
          <ul className={styles.list}>
            {group.projects.map((project) => (
              <ProjectRowItem
                key={project.id}
                project={project}
                card={cards.get(project.id)}
                detailsReady={listFacts.ready}
                showStarted={duplicates.has(project.title.trim().toLowerCase())}
                today={today}
                personLabel={memberLabel}
                orgSlug={orgSlug}
                modelSlug={modelSlug}
              />
            ))}
          </ul>
        </CollapsibleSection>
      ))}
    </div>
  );
}

function uniqueScopeOptions(cards: ReadonlyMap<string, ProjectCardFacts>, key: 'capabilities' | 'systems') {
  const byId = new Map<string, string>();
  for (const card of cards.values()) for (const e of card[key]) byId.set(e.id, e.name);
  return [...byId].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

const formatDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

interface ProjectRowItemProps {
  project: ProjectRow;
  card: ProjectCardFacts | undefined;
  /** False while the scope and counts are still loading, so a card never claims "no capability" it has not checked. */
  detailsReady: boolean;
  /** Another card in this list has the same title, so this one says when it started. */
  showStarted: boolean;
  today: string;
  personLabel: (id: string | null) => string | null;
  orgSlug: string;
  modelSlug: string;
}

function ProjectRowItem({ project, card, detailsReady, showStarted, today, personLabel, orgSlug, modelSlug }: ProjectRowItemProps) {
  const architect = personLabel(project.owner_id) ?? 'Someone';
  const pm = project.project_manager_id !== null ? personLabel(project.project_manager_id) : project.project_manager_name;
  const overdue = isOverdue(project, today);
  const started = project.start_date ?? project.created_at.slice(0, 10);
  const proposer = personLabel(project.created_by) ?? 'Someone';
  const caps = card?.capabilities ?? [];
  const systems = card?.systems ?? [];
  return (
    <li className={styles.row}>
      <div className={styles.rowText}>
        <Text as="span" size="lg">
          {project.title}
        </Text>
        {showStarted && (
          <Text as="span" tone="faint" size="xs">
            {' '}
            · started {formatDay(started)}
          </Text>
        )}
        {project.purpose !== '' && (
          <Text as="p" tone="muted" size="sm">
            {project.purpose}
          </Text>
        )}
        <div className={styles.rowMeta}>
          <Chip tone={projectStatusTone(project.status)}>{projectStatusLabel(project.status)}</Chip>
          {caps.slice(0, 3).map((c) => (
            <Chip key={c.id} tone="info">
              {c.name}
            </Chip>
          ))}
          {caps.length > 3 && (
            <Text as="span" tone="faint" size="xs">
              +{String(caps.length - 3)} more
            </Text>
          )}
          {systems.slice(0, 3).map((x) => (
            <Chip key={x.id}>{x.name}</Chip>
          ))}
          {systems.length > 3 && (
            <Text as="span" tone="faint" size="xs">
              +{String(systems.length - 3)} more
            </Text>
          )}
          {detailsReady && caps.length === 0 && (
            <Text as="span" tone="faint" size="xs">
              No capability named yet
            </Text>
          )}
        </div>
        <div className={styles.rowFacts}>
          {project.status === 'proposed' ? (
            <>
              <span>
                Proposed by <b>{proposer}</b>, {formatDay(project.created_at.slice(0, 10))}
              </span>
              <span>Architect: not yet accepted</span>
            </>
          ) : (
            <>
              <span>
                Architect <b>{architect}</b>
              </span>
              <span>
                Project manager <b>{pm ?? 'none'}</b>
              </span>
            </>
          )}
          {project.accepted_by !== null && project.accepted_at !== null && (
            <span>
              Accepted by <b>{personLabel(project.accepted_by) ?? 'Someone'}</b>, {formatDay(project.accepted_at.slice(0, 10))}
            </span>
          )}
          <span>
            Target <b className={overdue ? styles.overdue : undefined}>{project.target_date === null ? 'no date' : `${formatDay(project.target_date)}${overdue ? ' (overdue)' : ''}`}</b>
          </span>
          {detailsReady && card && <span>{progressLine(card)}</span>}
        </div>
      </div>
      <LinkButton to={`/o/${orgSlug}/m/${modelSlug}/projects/${project.id}`} variant="secondary" className={styles.rowAction} aria-label={`Open ${project.title}`}>
        Open →
      </LinkButton>
    </li>
  );
}
