/** What the start form saved, carried to the project page in the navigation state (nothing is stored for it). */
export interface ProjectStartedSummary {
  proposed: boolean;
  hasOutcome: boolean;
  hasDates: boolean;
  hasManager: boolean;
  capabilities: number;
  systems: number;
}

/** Narrows unknown navigation state to the summary the start form sent, so a stale or foreign state shows nothing. */
export function startedFromState(state: unknown): ProjectStartedSummary | null {
  if (typeof state !== 'object' || state === null || !('started' in state)) return null;
  const s = state.started;
  if (typeof s !== 'object' || s === null) return null;
  const r = s as Record<string, unknown>;
  if (typeof r.proposed !== 'boolean' || typeof r.hasOutcome !== 'boolean' || typeof r.hasDates !== 'boolean' || typeof r.hasManager !== 'boolean' || typeof r.capabilities !== 'number' || typeof r.systems !== 'number') return null;
  return { proposed: r.proposed, hasOutcome: r.hasOutcome, hasDates: r.hasDates, hasManager: r.hasManager, capabilities: r.capabilities, systems: r.systems };
}

const plural = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

/** Says what was saved and what was not, then points at the scope, which is the next thing to check. */
export function savedAndNotSaved(s: ProjectStartedSummary): { saved: string; notYet: string | null } {
  const saved = ['need', 'title', 'architect', plural(s.capabilities, 'capability', 'capabilities'), plural(s.systems, 'system', 'systems')];
  if (s.hasOutcome) saved.splice(1, 0, 'outcome');
  const notYet = [s.hasOutcome ? null : 'outcome', s.hasDates ? null : 'dates', s.hasManager ? null : 'project manager'].filter((x): x is string => x !== null);
  return { saved: saved.join(', '), notYet: notYet.length === 0 ? null : notYet.join(', ') };
}

