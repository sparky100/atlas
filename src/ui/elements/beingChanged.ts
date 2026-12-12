/**
 * What is acting on one element right now, for the element page's "Being changed" panel: open projects, proposed
 * decisions and in-flight changes that name or touch it, grouped and in a fixed order. Derived on every load from
 * rows the page already reads (nothing stored, rule 2). A decision that has been chosen or closed is history, not
 * "being changed", and stays in "Past decisions" (P4: states stay truthful). Pure.
 */
import type { BranchRow, DecisionRow } from '../../db/types';
import type { ProjectAffecting } from './projectsAffecting';

export type BeingChangedGroup = 'project' | 'decision' | 'change';

export interface BeingChangedProject {
  group: 'project';
  id: string;
  title: string;
  status: string;
  startDate: string | null;
  targetDate: string | null;
  reasons: string[];
}
export interface BeingChangedDecision {
  group: 'decision';
  id: string;
  title: string;
  status: string;
  optionCount: number;
}
export interface BeingChangedChange {
  group: 'change';
  id: string;
  title: string;
  status: string;
  projectId: string | null;
  projectTitle: string | null;
}
export type BeingChangedRow = BeingChangedProject | BeingChangedDecision | BeingChangedChange;

export interface BeingChanged {
  rows: BeingChangedRow[];
  counts: { projects: number; decisions: number; changes: number };
}

/** "2 projects · 1 decision · 1 change", leaving out any group with none. Empty string when nothing is in flight. */
export function beingChangedSummary(counts: BeingChanged['counts']): string {
  const part = (n: number, one: string, many: string): string | null => (n === 0 ? null : `${String(n)} ${n === 1 ? one : many}`);
  return [part(counts.projects, 'project', 'projects'), part(counts.decisions, 'decision', 'decisions'), part(counts.changes, 'change', 'changes')].filter((p): p is string => p !== null).join(' · ');
}

export function buildBeingChanged(
  projects: readonly ProjectAffecting[],
  decisions: readonly { decision: Pick<DecisionRow, 'id' | 'title' | 'status'>; options: readonly unknown[] }[],
  changes: readonly Pick<BranchRow, 'id' | 'title' | 'name' | 'status' | 'project_id'>[],
  projectTitles: ReadonlyMap<string, string>,
): BeingChanged {
  const projectRows: BeingChangedProject[] = projects.map(({ project, reasons }) => ({
    group: 'project',
    id: project.id,
    title: project.title,
    status: project.status,
    startDate: project.start_date,
    targetDate: project.target_date,
    reasons,
  }));
  const decisionRows: BeingChangedDecision[] = decisions
    .filter((d) => d.decision.status === 'proposed')
    .map((d) => ({ group: 'decision', id: d.decision.id, title: d.decision.title, status: d.decision.status, optionCount: d.options.length }));
  const changeRows: BeingChangedChange[] = changes.map((c) => ({
    group: 'change',
    id: c.id,
    title: c.title ?? c.name,
    status: c.status,
    projectId: c.project_id,
    projectTitle: c.project_id === null ? null : (projectTitles.get(c.project_id) ?? null),
  }));
  return {
    rows: [...projectRows, ...decisionRows, ...changeRows],
    counts: { projects: projectRows.length, decisions: decisionRows.length, changes: changeRows.length },
  };
}
