import { useCallback, useEffect } from 'react';
import type { ProjectScopeItem } from './projectModel';

/** What is kept of an unfinished "Start a project" form on this device (not on the server, not shared). */
export interface ProjectFormDraft {
  purpose: string;
  outcome: string;
  title: string;
  startDate: string;
  targetDate: string;
  scope: ProjectScopeItem[];
}

const keyFor = (modelId: string) => `atlas.projectDraft.${modelId}`;

export function readProjectFormDraft(modelId: string): ProjectFormDraft | null {
  try {
    const raw = window.sessionStorage.getItem(keyFor(modelId));
    if (raw === null) return null;
    const d = JSON.parse(raw) as Partial<ProjectFormDraft>;
    if (typeof d.purpose !== 'string' || typeof d.outcome !== 'string' || typeof d.title !== 'string' || !Array.isArray(d.scope)) return null;
    return { purpose: d.purpose, outcome: d.outcome, title: d.title, startDate: d.startDate ?? '', targetDate: d.targetDate ?? '', scope: d.scope };
  } catch {
    return null;
  }
}

export function draftHasContent(d: ProjectFormDraft): boolean {
  return d.purpose.trim() !== '' || d.outcome.trim() !== '' || d.title.trim() !== '' || d.scope.length > 0 || d.startDate !== '' || d.targetDate !== '';
}

/**
 * Keeps an unfinished form while the person looks elsewhere in the same tab, and drops it when they start or cancel.
 * `active` is false while a prefilled start (from a finding or an element) is showing: that arrives complete and must not be mixed with an old draft.
 */
export function useProjectFormDraft(modelId: string, draft: ProjectFormDraft, active: boolean): { clear: () => void } {
  useEffect(() => {
    if (!active) return;
    try {
      if (draftHasContent(draft)) window.sessionStorage.setItem(keyFor(modelId), JSON.stringify(draft));
      else window.sessionStorage.removeItem(keyFor(modelId));
    } catch {
      // Storage unavailable (private mode): the draft just isn't kept; the form still works.
    }
  }, [modelId, draft, active]);
  const clear = useCallback(() => {
    try {
      window.sessionStorage.removeItem(keyFor(modelId));
    } catch {
      // Nothing to clear.
    }
  }, [modelId]);
  return { clear };
}
