/**
 * Which open projects affect one element, and why, for the element page's "Projects affecting this" section.
 * Derived on every load from the projects' current rows, scope links and open changes (nothing stored; rule 2).
 * A project affects the element when its scope names it, or when one of its own open changes touches it. A change
 * still being compared as an option is said to be one, so it is not read as agreed (P4). Pure.
 */
import type { UUID } from '../../contracts/delta';
import type { BranchRow, ProjectRow } from '../../db/types';

export interface ProjectAffecting {
  project: Pick<ProjectRow, 'id' | 'title' | 'status' | 'start_date' | 'target_date'>;
  /** Plain-words reasons, scope first, then each change by title. */
  reasons: string[];
}

const OPEN_PROJECT_STATUSES: readonly string[] = ['active', 'on_hold'];

function changeReason(branch: Pick<BranchRow, 'title' | 'name' | 'status' | 'intent'>): string {
  const title = branch.title ?? branch.name;
  return branch.intent === 'explore' ? `option being compared: ${title}` : `change ${title} (${branch.status.replace('_', ' ')})`;
}

export function projectsAffectingElement(
  elementId: UUID,
  projects: readonly Pick<ProjectRow, 'id' | 'title' | 'status' | 'start_date' | 'target_date'>[],
  scope: readonly { projectId: UUID; elementId: UUID }[],
  inFlightBranches: readonly Pick<BranchRow, 'title' | 'name' | 'status' | 'intent' | 'project_id'>[],
): ProjectAffecting[] {
  const reasons = new Map<UUID, string[]>();
  const add = (projectId: UUID, reason: string): void => {
    const list = reasons.get(projectId) ?? [];
    if (!list.includes(reason)) list.push(reason);
    reasons.set(projectId, list);
  };
  for (const link of scope) if (link.elementId === elementId) add(link.projectId, 'in the project\'s scope');
  for (const branch of inFlightBranches) if (branch.project_id !== null) add(branch.project_id, changeReason(branch));
  return projects
    .filter((p) => OPEN_PROJECT_STATUSES.includes(p.status) && reasons.has(p.id))
    .map((project) => ({ project, reasons: reasons.get(project.id) ?? [] }))
    .sort((a, b) => a.project.title.localeCompare(b.project.title));
}
