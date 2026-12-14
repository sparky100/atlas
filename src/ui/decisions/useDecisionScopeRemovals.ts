import { useCallback, useEffect, useState } from 'react';
import type { DecisionScopeRemoval } from '../../contracts/decisionScopeRemoval';
import type { UUID } from '../../contracts/delta';
import { supabase } from '../supabaseClient';
import type { ElementsHeadRow } from '../../contracts/rows';
import { getElementsByIds } from '../../db/elements';
import { listScopeRemovalsForDecision } from '../../db/decisionScopeRemovals';
import { reportError } from '../errors/errorBannerStore';

export interface DecisionScopeRemovals {
  /** Oldest first. Only what was left out and later not added back. */
  removals: readonly DecisionScopeRemoval[];
  nameOf: (elementId: UUID) => string;
  /** A removal that just succeeded, with the name it had, so the list shows it without a fetch. */
  record: (removal: DecisionScopeRemoval, name: string) => void;
}

/** What a decision's scope has had taken out, read from `decision_scope_removals`, with element names from the live model. */
export function useDecisionScopeRemovals(decisionId: UUID, headCommitId: UUID | null): DecisionScopeRemovals {
  const [removals, setRemovals] = useState<readonly DecisionScopeRemoval[]>([]);
  const [names, setNames] = useState<ReadonlyMap<UUID, string>>(new Map());

  useEffect(() => {
    const run = { cancelled: false };
    void (async () => {
      try {
        const found = await listScopeRemovalsForDecision(supabase, decisionId);
        const elements = headCommitId !== null && found.length > 0 ? await getElementsByIds(supabase, headCommitId, found.map((r) => r.elementId)) : new Map<UUID, ElementsHeadRow>();
        if (run.cancelled) return;
        setRemovals(found);
        setNames(new Map([...elements].map(([id, e]) => [id, e.name])));
      } catch (e) {
        if (!run.cancelled) reportError('Could not load what was left out of this decision.', e);
      }
    })();
    return () => { run.cancelled = true; };
  }, [decisionId, headCommitId]);

  const record = useCallback((removal: DecisionScopeRemoval, name: string) => {
    setRemovals((prev) => [...prev, removal]);
    setNames((prev) => new Map(prev).set(removal.elementId, name));
  }, []);

  return { removals, nameOf: (id) => names.get(id) ?? 'An element no longer in the live model', record };
}
