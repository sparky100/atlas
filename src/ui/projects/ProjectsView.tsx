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
import { useMembers } from '../orgs/useMembers';
import { CollapsibleSection } from '../components/CollapsibleSection/CollapsibleSection';
import { groupProjectsByStatus, PROPOSED_PROJECT_EXPLAINER, projectStatusLabel, projectStatusTone, scopeHasCapability, type ProjectScopeItem } from './projectModel';
import { ProjectFields, type ProjectFieldValues } from './ProjectFields';
import { ProjectScopePanel } from './ProjectScopePanel';
import { draftHasContent, readProjectFormDraft, useProjectFormDraft } from './useProjectFormDraft';
import { NO_PROJECT_MANAGER, projectManagerToInput } from './projectManagerValue';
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
import { useProblemCapabilities } from '../start/useProblemCapabilities';
import { WorkKindHint } from '../start/WorkKindHint';
import { useProjects } from './useProjects';
import type { ProjectStartedSummary } from './projectStartedSummary';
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
  // A prefilled start (from a finding or an element) arrives complete; otherwise an unfinished form is picked up again.
  const [saved] = useState(() => (initial === null ? readProjectFormDraft(modelId) : null));
  const [fields, setFields] = useState<ProjectFieldValues>(() => ({
    purpose: initial?.purpose ?? saved?.purpose ?? '',
    outcome: saved?.outcome ?? '',
    title: initial?.title ?? saved?.title ?? '',
    ownerId: userId ?? '',
    manager: NO_PROJECT_MANAGER,
    startDate: saved?.startDate ?? '',
    targetDate: saved?.targetDate ?? '',
  }));
  const [scope, setScope] = useState<ProjectScopeItem[]>(() => initial?.scope ?? saved?.scope ?? []);
  const draftKept = saved !== null && draftHasContent(saved);
  const { clear: clearDraft } = useProjectFormDraft(
    modelId,
    useMemo(() => ({ purpose: fields.purpose, outcome: fields.outcome, title: fields.title, startDate: fields.startDate, targetDate: fields.targetDate, scope }), [fields.purpose, fields.outcome, fields.title, fields.startDate, fields.targetDate, scope]),
    initial === null,
  );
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
  const found = useProblemCapabilities(main?.head_commit_id ?? null, modelId, fields.purpose);
  const memberOptions = members.map((m) => ({ id: m.member.user_id, label: profileLabel(m.profile) }));
  // Plan A1 / Simon's rule: a project must name at least one capability.
  const hasCapability = scopeHasCapability(scope);

  return (
    <div className={layoutStyles.page}>
      {canCreate && (
        <Panel className={layoutStyles.formCard}>
          <Text as="h2" size="lg">
            {canStartActive ? 'Start a project' : 'Propose a project'}
          </Text>
          <Text as="p" size="sm" tone="muted">
            Nothing is saved until you press {asProposal ? 'Propose project' : 'Start project'}. Cancel discards it.{draftKept ? ' Your unfinished answers were kept on this device.' : ''}
          </Text>
          <form
            className={styles.form}
            onSubmit={(e) => {
              e.preventDefault();
              if (!fields.ownerId || !hasCapability) return;
              void createProjectWithScope({
                title: fields.title,
                purpose: fields.purpose,
                outcome: fields.outcome,
                ownerId: fields.ownerId,
                ...projectManagerToInput(fields.manager),
                startDate: fields.startDate,
                targetDate: fields.targetDate,
                ...(initial?.sourceFindingKey ? { sourceFindingKey: initial.sourceFindingKey } : {}),
                asProposal,
                scopeElementIds: scope.map((s) => s.elementId),
              }).then((project) => {
                if (!project) return;
                clearDraft();
                const started: ProjectStartedSummary = {
                  proposed: asProposal,
                  hasOutcome: fields.outcome.trim() !== '',
                  hasDates: fields.startDate !== '' && fields.targetDate !== '',
                  hasManager: fields.manager.managerId !== null || fields.manager.managerName.trim() !== '',
                  capabilities: scope.filter((s) => s.elementType === 'capability').length,
                  systems: scope.filter((s) => s.elementType !== 'capability').length,
                };
                void navigate(`/o/${orgSlug}/m/${modelSlug}/projects/${project.id}`, { state: { started } });
              });
            }}
          >
            <div className={styles.startColumns}>
              <ProjectFields
                idPrefix="project"
                chooseArchitect
                values={fields}
                members={memberOptions}
                needPlaceholder="In your own words, e.g. Customers wait two days for a connection quote. The business wants quotes the same day."
                onChange={(patch) => {
                  setFields((prev) => ({ ...prev, ...patch }));
                }}
                afterOutcome={<WorkKindHint current="project" problem={fields.purpose} elements={scope} base={`/o/${orgSlug}/m/${modelSlug}`} />}
              />
              <ProjectScopePanel
                modelId={modelId}
                commitId={main?.head_commit_id ?? null}
                scope={scope}
                found={found}
                notices={supportNotices}
                hasCapability={hasCapability}
                onAdd={(elementId, name, elementType) => {
                  setScope((prev) => (prev.some((x) => x.elementId === elementId) ? prev : [...prev, { elementId, name, elementType }]));
                }}
                onRemove={(elementId) => {
                  setScope((prev) => prev.filter((x) => x.elementId !== elementId));
                }}
              />
            </div>
            <div className={styles.startFooter}>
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
                    Start as a proposal (not work in hand until accepted)
                  </Text>
                </label>
              )}
              <div className={styles.startActions}>
                <Button
                  onClick={() => {
                    clearDraft();
                    setFields({ purpose: '', outcome: '', title: '', ownerId: userId ?? '', manager: NO_PROJECT_MANAGER, startDate: '', targetDate: '' });
                    setScope([]);
                    setAsProposal(false);
                    if (prefill) setFilters(filters);
                  }}
                >
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={status === 'creating' || !fields.ownerId || fields.title.trim().length === 0 || !hasCapability}>
                  {status === 'creating' ? 'Starting…' : asProposal ? 'Propose project' : 'Start project'}
                </Button>
              </div>
            </div>
            <details data-testid="project-proposal-note">
              <summary>
                <Text as="span" size="sm" tone="muted">
                  What is a proposal?
                </Text>
              </summary>
              <Text as="p" size="sm" tone="muted">
                {canStartActive ? PROPOSED_PROJECT_EXPLAINER : `You can propose a project; an owner or architect decides whether it goes ahead. ${PROPOSED_PROJECT_EXPLAINER}`}
              </Text>
            </details>
          </form>
          {error !== null && (
            <div role="alert">
              <Text as="p">{error} Nothing was saved, and your answers are still here. Press {asProposal ? 'Propose project' : 'Start project'} to try again.</Text>
            </div>
          )}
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
