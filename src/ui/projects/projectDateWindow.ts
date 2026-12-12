import type { BranchRow, ProjectRow } from '../../db/types';

/** Where a change's own target date sits against the project's dates. Dates are ISO `yyyy-mm-dd`, so string comparison is date comparison. */
export type ChangeDateFit = 'inside' | 'after-target' | 'before-start' | 'undated';

/**
 * Read-only: says whether a change's target date fits its project's window. It never moves a date and
 * stores nothing. A project with neither date has no window, so every change fits. Closed and
 * cancelled projects have nothing left to act on, so they raise nothing either.
 */
export function changeDateFit(project: Pick<ProjectRow, 'status' | 'start_date' | 'target_date'>, change: Pick<BranchRow, 'target_date'>): ChangeDateFit {
  if (project.status === 'closed' || project.status === 'cancelled') return 'inside';
  if (project.start_date === null && project.target_date === null) return 'inside';
  if (change.target_date === null) return 'undated';
  if (project.target_date !== null && change.target_date > project.target_date) return 'after-target';
  if (project.start_date !== null && change.target_date < project.start_date) return 'before-start';
  return 'inside';
}

/** The plain-words line for a change that does not fit, or null when it fits. */
export function changeDateFitLine(project: Pick<ProjectRow, 'start_date' | 'target_date'>, fit: ChangeDateFit): string | null {
  switch (fit) {
    case 'after-target':
      return `Lands after the project's target date (${project.target_date ?? ''})`;
    case 'before-start':
      return `Starts before the project's start date (${project.start_date ?? ''})`;
    case 'undated':
      return 'No target date yet';
    case 'inside':
      return null;
  }
}

/** Changes whose date no longer fits the project, in the order given. An option's sketch (intent 'explore') is not a dated plan, so it is left out. Used after the project's dates are saved. */
export function changesOutsideWindow<T extends Pick<BranchRow, 'target_date' | 'status' | 'intent'>>(project: Pick<ProjectRow, 'status' | 'start_date' | 'target_date'>, changes: readonly T[]): T[] {
  return changes.filter((c) => c.intent !== 'explore' && c.status !== 'merged' && c.status !== 'cancelled' && c.status !== 'rejected' && c.status !== 'archived' && changeDateFit(project, c) !== 'inside');
}
