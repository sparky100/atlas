import type { DecisionRow, ProjectRow } from '../../db/types';
import { isOverdue } from '../projects/projectListModel';
import { projectStatusLabel, projectStatusTone } from '../projects/projectModel';
import type { ProjectProgress } from '../projects/projectModel';

/**
 * Home's "My projects" and "Decisions outside a project" cards (Simon, 2026-12-12):
 * just the project or the decision, never its children. Status, dates and people
 * are labels. Pure: today's date is passed in, nothing is read or written here.
 */
export interface CardChip {
  label: string;
  tone: ReturnType<typeof projectStatusTone>;
}

export interface ProjectCardFacts {
  status: CardChip;
  /** One "needs you" label, only when true; never a list of the decisions. */
  attention: CardChip | null;
  projectManager: string;
  /** "no date", or the date; `passed` says the target date has gone (never "late"). */
  target: { text: string; passed: boolean };
  /** Shown only when another card has the same title, so identical names can be told apart. */
  started: string | null;
}

/** Titles that appear more than once in a list, compared the way the Projects page does. */
export function duplicateCardTitles(titles: readonly string[]): Set<string> {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const title of titles) {
    const key = title.trim().toLowerCase();
    if (seen.has(key)) dup.add(key);
    seen.add(key);
  }
  return dup;
}

export function projectCardFacts(
  summary: { project: ProjectRow; progress: ProjectProgress; overdueDecisions: number },
  projectManagerLabel: string | null,
  today: string,
  isDuplicateTitle: boolean,
  formatDay: (iso: string) => string,
): ProjectCardFacts {
  const { project, progress, overdueDecisions } = summary;
  const attention: CardChip | null =
    overdueDecisions > 0 ? { label: 'Decision overdue', tone: 'warn' } : progress.openDecisions > 0 ? { label: 'Decision open', tone: 'info' } : null;
  const passed = isOverdue(project, today);
  return {
    status: { label: projectStatusLabel(project.status), tone: projectStatusTone(project.status) },
    attention,
    projectManager: projectManagerLabel ?? 'none',
    target: project.target_date === null ? { text: 'no date', passed: false } : { text: `${formatDay(project.target_date)}${passed ? ' (passed)' : ''}`, passed },
    started: isDuplicateTitle ? formatDay(project.start_date ?? project.created_at.slice(0, 10)) : null,
  };
}

export interface DecisionCardFacts {
  status: CardChip;
  neededBy: { text: string; overdue: boolean };
  started: string | null;
}

/** Everything listed is open, so the chip is Open or Overdue; "chosen" and "approved" live on the decision page. */
export function decisionCardFacts(decision: DecisionRow, overdue: boolean, isDuplicateTitle: boolean, formatDay: (iso: string) => string): DecisionCardFacts {
  return {
    status: overdue ? { label: 'Overdue', tone: 'warn' } : { label: 'Open', tone: 'info' },
    neededBy: decision.needed_by === null ? { text: 'no date', overdue: false } : { text: `${formatDay(decision.needed_by)}${overdue ? ' (overdue)' : ''}`, overdue },
    started: isDuplicateTitle ? formatDay(decision.created_at.slice(0, 10)) : null,
  };
}
