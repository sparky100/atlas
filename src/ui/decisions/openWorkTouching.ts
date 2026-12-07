/**
 * Work already under way on the elements a decision concerns, so nobody starts the same thing twice.
 * Pure: the panel reads open projects' scope, open decisions' links and open changes, and this groups them per
 * element in plain words. Nothing is stored; the decision's own record, its own options and closed work are left out.
 */
import type { UUID } from '../../contracts/delta';
import type { WorkState } from './useOpenWork';

export type OpenWorkKind = 'project' | 'decision' | 'change';

export interface OpenWorkItem {
  kind: OpenWorkKind;
  id: UUID;
  title: string;
  /** The record's own status word (`active`/`on_hold` for a project, the branch or decision status), shown beside it. */
  status: string;
}

export interface OpenWorkInput {
  /** Open (active or on hold) projects' declared scope. */
  projectScope: readonly { elementId: UUID; projectId: UUID; projectTitle: string; projectStatus: string }[];
  /** Open (proposed) decisions' element links, and every decision's title and status by id. */
  decisionLinks: readonly { decisionId: UUID; elementId: UUID }[];
  decisionTitles: ReadonlyMap<UUID, string>;
  /** Open changes with the asked-about elements they touch. */
  changes: readonly { id: UUID; title: string; status: string; touchedElementIds: readonly UUID[] }[];
  /** The decision being looked at, and the project it sits in: never listed against themselves. */
  thisDecisionId: UUID;
  thisProjectId: UUID | null;
  /** Elements the decision concerns. */
  elementIds: readonly UUID[];
}

const KIND_ORDER: Record<OpenWorkKind, number> = { project: 0, decision: 1, change: 2 };

export function openWorkByElement(input: OpenWorkInput): Map<UUID, OpenWorkItem[]> {
  const wanted = new Set(input.elementIds);
  const result = new Map<UUID, OpenWorkItem[]>();
  const add = (elementId: UUID, item: OpenWorkItem): void => {
    if (!wanted.has(elementId)) return;
    const list = result.get(elementId) ?? [];
    if (!list.some((x) => x.kind === item.kind && x.id === item.id)) list.push(item);
    result.set(elementId, list);
  };
  for (const row of input.projectScope) if (row.projectId !== input.thisProjectId) add(row.elementId, { kind: 'project', id: row.projectId, title: row.projectTitle, status: row.projectStatus });
  for (const row of input.decisionLinks) {
    if (row.decisionId === input.thisDecisionId) continue;
    const title = input.decisionTitles.get(row.decisionId);
    if (title !== undefined) add(row.elementId, { kind: 'decision', id: row.decisionId, title, status: 'proposed' });
  }
  for (const change of input.changes) for (const elementId of change.touchedElementIds) add(elementId, { kind: 'change', id: change.id, title: change.title, status: change.status });
  for (const list of result.values()) list.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.title.localeCompare(b.title));
  return result;
}

const KIND_WORD: Record<OpenWorkKind, string> = { project: 'Project', decision: 'Decision', change: 'Change' };
export const openWorkKindWord = (kind: OpenWorkKind): string => KIND_WORD[kind];

const PROJECT_STATUS_WORD: Readonly<Record<string, string | undefined>> = { proposed: 'Proposed', active: 'Active', on_hold: 'On hold', closed: 'Closed', cancelled: 'Cancelled' };
const CHANGE_STATUS_WORD: Readonly<Record<string, string | undefined>> = { draft: 'Draft', proposed: 'Proposed', in_review: 'In review', approved: 'Approved', merged: 'Merged', rejected: 'Rejected', cancelled: 'Cancelled', archived: 'Archived' };

/** The status word shown beside an open-work item; empty when the status is unknown to this panel. */
export function openWorkStatusLabel(kind: OpenWorkKind, status: string): string {
  if (kind === 'project') return PROJECT_STATUS_WORD[status] ?? '';
  if (kind === 'decision') return status === 'proposed' ? 'Proposed' : '';
  return CHANGE_STATUS_WORD[status] ?? '';
}

/**
 * Work already named on the capability above is not repeated under each
 * system: the system list keeps only what the capability list did not show.
 * Loading and failed states pass through untouched, so a still-loading check
 * is never mistaken for "none".
 */
export function withoutShownWork(work: WorkState, shown: WorkState | undefined): WorkState {
  if (work === 'loading' || work === 'failed' || shown === undefined || shown === 'loading' || shown === 'failed') return work;
  const already = new Set(shown.map((w) => `${w.kind}:${w.id}`));
  return work.filter((w) => !already.has(`${w.kind}:${w.id}`));
}
