/**
 * Pure logic for the Projects list cards and filters (proposals/projects-list/
 * PROPOSAL-projects-list-cards-and-filters.md, step 1). Everything here is
 * derived from rows that already exist — nothing is stored (ADR-024 §5) and
 * nothing here does I/O or reads the clock: today's date is passed in.
 */
import type { UUID } from '../../contracts/delta';
import type { ElementType } from '../../contracts/delta';
import type { DecisionStatus, BranchStatus, ProjectRow, ProjectStatus } from '../../db/types';
import { projectIsOpen } from './projectModel';

/** The rows the list reads beyond `projects` itself — one batch per model. */
export interface ProjectListFacts {
  /** `project_links` of type element: the declared scope. */
  scope: { projectId: UUID; elementId: UUID }[];
  decisions: { projectId: UUID; status: DecisionStatus }[];
  changes: { projectId: UUID; status: BranchStatus }[];
}

export const EMPTY_LIST_FACTS: ProjectListFacts = { scope: [], decisions: [], changes: [] };

export interface NamedElement {
  id: UUID;
  name: string;
  type: ElementType;
}

export interface ProjectCardFacts {
  capabilities: NamedElement[];
  /** Systems and modules (rule M2). A module is stored as a 'container' element. */
  systems: NamedElement[];
  /** Decisions made (accepted) out of those still counted: cancelled and superseded are history. */
  decisionsMade: number;
  decisionsCounted: number;
  changesInProgress: number;
  changesMerged: number;
}

const CHANGE_IN_PROGRESS: readonly BranchStatus[] = ['draft', 'proposed', 'in_review', 'approved'];

/** Per-project card facts. Elements missing from `elements` (retired, or not on the live model) are left out, never invented. */
export function buildCardFacts(projects: readonly ProjectRow[], facts: ProjectListFacts, elements: ReadonlyMap<UUID, NamedElement>): Map<UUID, ProjectCardFacts> {
  const out = new Map<UUID, ProjectCardFacts>();
  for (const p of projects) {
    out.set(p.id, { capabilities: [], systems: [], decisionsMade: 0, decisionsCounted: 0, changesInProgress: 0, changesMerged: 0 });
  }
  for (const s of facts.scope) {
    const card = out.get(s.projectId);
    const el = elements.get(s.elementId);
    if (!card || !el) continue;
    if (el.type === 'capability') card.capabilities.push(el);
    else if (el.type === 'system' || el.type === 'container') card.systems.push(el);
  }
  for (const d of facts.decisions) {
    const card = out.get(d.projectId);
    if (!card || d.status === 'rejected' || d.status === 'superseded') continue;
    card.decisionsCounted += 1;
    if (d.status === 'accepted') card.decisionsMade += 1;
  }
  for (const c of facts.changes) {
    const card = out.get(c.projectId);
    if (!card) continue;
    if (c.status === 'merged') card.changesMerged += 1;
    else if (CHANGE_IN_PROGRESS.includes(c.status)) card.changesInProgress += 1;
  }
  const byName = (a: NamedElement, b: NamedElement) => a.name.localeCompare(b.name);
  for (const card of out.values()) {
    card.capabilities.sort(byName);
    card.systems.sort(byName);
  }
  return out;
}

const plural = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

/** "1 of 2 decisions made · 1 change in progress". Counts, never a percentage: nothing implies done. */
export function progressLine(card: ProjectCardFacts): string {
  const decisions = card.decisionsCounted === 0 ? 'no decisions yet' : `${String(card.decisionsMade)} of ${plural(card.decisionsCounted, 'decision', 'decisions')} made`;
  const parts = [decisions];
  if (card.changesInProgress > 0) parts.push(`${plural(card.changesInProgress, 'change', 'changes')} in progress`);
  if (card.changesMerged > 0) parts.push(`${String(card.changesMerged)} merged`);
  if (card.changesInProgress === 0 && card.changesMerged === 0) parts.push('no changes yet');
  return parts.join(' · ');
}

/** A target date in the past on a project still in hand. `today` is `YYYY-MM-DD`. */
export function isOverdue(project: ProjectRow, today: string): boolean {
  return project.target_date !== null && projectIsOpen(project.status) && project.target_date < today;
}

export type WhoFilter = 'all' | 'mine' | 'needs_me';
export type StatusFilter = 'in_hand' | 'all' | ProjectStatus;
export type SortKey = 'target' | 'started' | 'title';

export interface ProjectListFilters {
  who: WhoFilter;
  status: StatusFilter;
  /** An element id, or '' for any. */
  capabilityId: string;
  systemId: string;
  /** The architect's user id, or ''. */
  architectId: string;
  query: string;
  sort: SortKey;
}

export const DEFAULT_FILTERS: ProjectListFilters = { who: 'all', status: 'in_hand', capabilityId: '', systemId: '', architectId: '', query: '', sort: 'target' };

export interface FilterContext {
  userId: UUID | null;
  /** An owner or architect: may accept a proposal. */
  canAccept: boolean;
  today: string;
}

export function isMine(p: ProjectRow, userId: UUID | null): boolean {
  return userId !== null && (p.owner_id === userId || p.project_manager_id === userId || p.created_by === userId);
}

/** Proposals the person can accept, and overdue projects they own. */
export function needsMe(p: ProjectRow, ctx: FilterContext): boolean {
  if (p.status === 'proposed' && ctx.canAccept) return true;
  return ctx.userId !== null && p.owner_id === ctx.userId && isOverdue(p, ctx.today);
}

function statusMatches(p: ProjectRow, status: StatusFilter): boolean {
  if (status === 'all') return true;
  if (status === 'in_hand') return projectIsOpen(p.status);
  return p.status === status;
}

export function filterProjects(projects: readonly ProjectRow[], cards: ReadonlyMap<UUID, ProjectCardFacts>, f: ProjectListFilters, ctx: FilterContext): ProjectRow[] {
  const q = f.query.trim().toLowerCase();
  return projects.filter((p) => {
    if (!statusMatches(p, f.status)) return false;
    if (f.who === 'mine' && !isMine(p, ctx.userId)) return false;
    if (f.who === 'needs_me' && !needsMe(p, ctx)) return false;
    if (f.architectId !== '' && p.owner_id !== f.architectId) return false;
    const card = cards.get(p.id);
    if (f.capabilityId !== '' && !card?.capabilities.some((c) => c.id === f.capabilityId)) return false;
    if (f.systemId !== '' && !card?.systems.some((s) => s.id === f.systemId)) return false;
    if (q !== '') {
      const haystack = [p.title, p.purpose, ...(card?.capabilities.map((c) => c.name) ?? []), ...(card?.systems.map((s) => s.name) ?? [])].join('\n').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

/** Soonest target first with undated last; ties and the other sorts are stable on newest-created. */
export function sortProjects(projects: readonly ProjectRow[], sort: SortKey): ProjectRow[] {
  const newest = (a: ProjectRow, b: ProjectRow) => b.created_at.localeCompare(a.created_at);
  const copy = [...projects];
  if (sort === 'title') return copy.sort((a, b) => a.title.localeCompare(b.title) || newest(a, b));
  if (sort === 'started') return copy.sort((a, b) => (b.start_date ?? b.created_at.slice(0, 10)).localeCompare(a.start_date ?? a.created_at.slice(0, 10)) || newest(a, b));
  return copy.sort((a, b) => {
    if (a.target_date === null && b.target_date === null) return newest(a, b);
    if (a.target_date === null) return 1;
    if (b.target_date === null) return -1;
    return a.target_date.localeCompare(b.target_date) || newest(a, b);
  });
}

/** Titles shared by more than one project in the shown list — their cards add the start date. */
export function duplicateTitles(projects: readonly ProjectRow[]): Set<string> {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const p of projects) {
    const key = p.title.trim().toLowerCase();
    if (seen.has(key)) dup.add(key);
    seen.add(key);
  }
  return dup;
}

export function filtersAreDefault(f: ProjectListFilters): boolean {
  return (Object.keys(DEFAULT_FILTERS) as (keyof ProjectListFilters)[]).every((k) => f[k] === DEFAULT_FILTERS[k]);
}

const WHO: readonly WhoFilter[] = ['all', 'mine', 'needs_me'];
const STATUS: readonly StatusFilter[] = ['in_hand', 'all', 'proposed', 'active', 'on_hold', 'closed', 'cancelled'];
const SORT: readonly SortKey[] = ['target', 'started', 'title'];

/** Filters from the URL, so a link or a return from a project keeps them. Unknown values fall back to the defaults. */
export function filtersFromParams(params: URLSearchParams): ProjectListFilters {
  const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T => (allowed as readonly string[]).includes(value ?? '') ? (value as T) : fallback;
  return {
    who: pick(params.get('who'), WHO, DEFAULT_FILTERS.who),
    status: pick(params.get('status'), STATUS, DEFAULT_FILTERS.status),
    capabilityId: params.get('capability') ?? '',
    systemId: params.get('system') ?? '',
    architectId: params.get('architect') ?? '',
    query: params.get('q') ?? '',
    sort: pick(params.get('sort'), SORT, DEFAULT_FILTERS.sort),
  };
}

/** Only the non-default filters, so the plain list has a plain URL. */
export function filtersToParams(f: ProjectListFilters): Record<string, string> {
  const out: Record<string, string> = {};
  if (f.who !== DEFAULT_FILTERS.who) out.who = f.who;
  if (f.status !== DEFAULT_FILTERS.status) out.status = f.status;
  if (f.capabilityId !== '') out.capability = f.capabilityId;
  if (f.systemId !== '') out.system = f.systemId;
  if (f.architectId !== '') out.architect = f.architectId;
  if (f.query.trim() !== '') out.q = f.query;
  if (f.sort !== DEFAULT_FILTERS.sort) out.sort = f.sort;
  return out;
}
