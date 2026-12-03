import { useCallback, useMemo, useState } from 'react';
import type { DecisionSectionId } from './decisionSections';

/**
 * Which decision-page sections this person opened or closed, remembered per
 * decision in this browser only (localStorage). A view hint, not data: no
 * table, no migration. A section they never touched follows the stage default.
 */
export interface DecisionSectionsState {
  /** `forceOpen` keeps a section open while something in it is waiting (unsaved or failed options). */
  isOpen: (id: string, stageDefault: boolean, forceOpen?: boolean) => boolean;
  setOpen: (id: string, open: boolean) => void;
}

function read(key: string): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return {};
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function useDecisionSectionsState(decisionId: string): DecisionSectionsState {
  const key = `atlas.decisionSections.${decisionId}`;
  const [stored, setStored] = useState<Record<string, boolean>>(() => read(key));
  const setOpen = useCallback(
    (id: string, open: boolean) => {
      setStored((current) => {
        const next = { ...current, [id]: open };
        try {
          window.localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // Best-effort: a blocked store only means the choice is not remembered.
        }
        return next;
      });
    },
    [key],
  );
  return useMemo(() => ({ isOpen: (id, stageDefault, forceOpen = false) => forceOpen || (stored[id] ?? stageDefault), setOpen }), [stored, setOpen]);
}

export type { DecisionSectionId };
