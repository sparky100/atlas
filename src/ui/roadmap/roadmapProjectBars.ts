/**
 * Plan A3: open projects as bars on the Roadmap's "By capability" view.
 *
 * Derived, nothing stored (CLAUDE.md rules 2 and 3): a project sits on the
 * level-1 capability domain of every capability its declared scope names,
 * spanning its own start and target dates. A project with no dates, or whose
 * scope names no capability yet, has nowhere to sit — it is returned in
 * `unplaced` so the page can list it rather than silently leave it off.
 */
import type { UUID } from '../../contracts/delta';
import type { ElementsHeadRow } from '../../contracts/rows';
import { l1AncestorOf } from '../elements/capabilityDepth';
import type { RoadmapGroup, RoadmapProjectRef } from './roadmapLifecycleRows';
import type { RoadmapBranchEvents } from '../../db/roadmapChangeEvents';

export interface RoadmapProjectBar {
  projectId: UUID;
  title: string;
  href: string;
  /** `start_date`; `undefined` when not recorded (the bar then has no left edge, never defaulted to today). */
  start: string | undefined;
  /** `target_date`; `undefined` when not recorded (no right edge). */
  target: string | undefined;
  /** The capabilities in this project's scope that sit under this domain, by name, so the bar says which part of the domain it is about. */
  capabilityNames: string[];
}

export interface RoadmapUnplacedProject {
  projectId: UUID;
  title: string;
  href: string;
  /** Why it has no place on the plan — shown beside it in plain words. */
  reason: 'no-dates' | 'no-capability';
}

export interface ProjectBarsInput {
  projects: readonly { id: UUID; title: string; status: string; start_date: string | null; target_date: string | null }[];
  /** Declared-scope element links of open projects (`listOpenProjectScopeForModel`). */
  scope: readonly { projectId: UUID; elementId: UUID }[];
  capabilitiesById: ReadonlyMap<UUID, ElementsHeadRow>;
  elementHref: (id: UUID) => string;
  projectHref: (id: UUID) => string;
}

export function attachProjectBars(groups: readonly RoadmapGroup[], input: ProjectBarsInput): { groups: RoadmapGroup[]; unplaced: RoadmapUnplacedProject[] } {
  const { projects, scope, capabilitiesById, elementHref, projectHref } = input;
  // project -> domain -> names of the scope capabilities under that domain
  const domainsByProject = new Map<UUID, Map<UUID, Set<string>>>();
  for (const link of scope) {
    const capability = capabilitiesById.get(link.elementId);
    const l1 = capability === undefined ? null : l1AncestorOf(link.elementId, capabilitiesById);
    if (capability === undefined || l1 === null) continue;
    const byDomain = domainsByProject.get(link.projectId) ?? new Map<UUID, Set<string>>();
    const names = byDomain.get(l1.element_id) ?? new Set<string>();
    names.add(capability.name);
    byDomain.set(l1.element_id, names);
    domainsByProject.set(link.projectId, byDomain);
  }

  const barsByDomain = new Map<UUID, RoadmapProjectBar[]>();
  const unplaced: RoadmapUnplacedProject[] = [];
  for (const project of projects) {
    if (project.status !== 'active' && project.status !== 'on_hold') continue;
    const href = projectHref(project.id);
    const domains = domainsByProject.get(project.id);
    if (domains === undefined || domains.size === 0) {
      unplaced.push({ projectId: project.id, title: project.title, href, reason: 'no-capability' });
      continue;
    }
    if (project.start_date === null && project.target_date === null) {
      unplaced.push({ projectId: project.id, title: project.title, href, reason: 'no-dates' });
      continue;
    }
    for (const [domainId, names] of domains) {
      const bar: RoadmapProjectBar = { projectId: project.id, title: project.title, href, start: project.start_date ?? undefined, target: project.target_date ?? undefined, capabilityNames: [...names].sort((a, b) => a.localeCompare(b)) };
      const list = barsByDomain.get(domainId) ?? [];
      list.push(bar);
      barsByDomain.set(domainId, list);
    }
  }
  const byStart = (a: RoadmapProjectBar, b: RoadmapProjectBar): number => (a.start ?? a.target ?? '').localeCompare(b.start ?? b.target ?? '') || a.title.localeCompare(b.title);

  const merged: RoadmapGroup[] = groups.map((group) => {
    const bars = barsByDomain.get(group.key);
    return bars === undefined ? group : { ...group, projectBars: [...bars].sort(byStart) };
  });
  // A domain with projects but no dated system yet still gets its own row.
  const existing = new Set(groups.map((group) => group.key));
  const extra: RoadmapGroup[] = [...barsByDomain.entries()]
    .filter(([domainId]) => !existing.has(domainId))
    .flatMap(([domainId, bars]) => {
      const domain = capabilitiesById.get(domainId);
      return domain === undefined ? [] : [{ key: domainId, label: domain.name, href: elementHref(domainId), bars: [], projectBars: [...bars].sort(byStart) }];
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  unplaced.sort((a, b) => a.title.localeCompare(b.title));
  return { groups: [...merged, ...extra], unplaced };
}

/**
 * Which open projects affect each system or module, for the tag on its Roadmap row. Derived, nothing stored.
 * A project affects a system when its declared scope names the system itself, or when one of the project's
 * changes adds, retires or replaces it. A system in a project only through a capability it supports is not
 * counted here: that is the capability's own project bar. Pure.
 */
export function projectsBySystem(
  openProjects: ReadonlyMap<UUID, RoadmapProjectRef>,
  scope: readonly { projectId: UUID; elementId: UUID }[],
  branchEvents: readonly RoadmapBranchEvents[],
): Map<UUID, RoadmapProjectRef[]> {
  const found = new Map<UUID, Map<UUID, RoadmapProjectRef>>();
  const add = (systemId: UUID, projectId: UUID | null): void => {
    if (projectId === null) return;
    const project = openProjects.get(projectId);
    if (project === undefined) return;
    const byProject = found.get(systemId) ?? new Map<UUID, RoadmapProjectRef>();
    byProject.set(projectId, project);
    found.set(systemId, byProject);
  };
  for (const link of scope) add(link.elementId, link.projectId);
  for (const { branch, events } of branchEvents) {
    for (const event of events) {
      if (event.kind === 'replace') {
        add(event.fromSystemId, branch.project_id);
        add(event.toSystemId, branch.project_id);
      } else {
        add(event.elementId, branch.project_id);
      }
    }
  }
  const result = new Map<UUID, RoadmapProjectRef[]>();
  for (const [systemId, byProject] of found) result.set(systemId, [...byProject.values()].sort((a, b) => a.title.localeCompare(b.title)));
  return result;
}

/** Puts each system's projects on its bar. Bars are copied, never changed in place, because the same bar can sit in several groups. */
export function attachSystemProjects(groups: readonly RoadmapGroup[], bySystem: ReadonlyMap<UUID, RoadmapProjectRef[]>): RoadmapGroup[] {
  if (bySystem.size === 0) return [...groups];
  return groups.map((group) => ({ ...group, bars: group.bars.map((bar) => { const projects = bySystem.get(bar.systemId); return projects === undefined ? bar : { ...bar, projects }; }) }));
}
