import { useCallback, useEffect, useState } from 'react';
import type { UUID } from '../../contracts/delta';
import { listDecisionsForModel } from '../../db/decisions';
import type { DecisionRow } from '../../db/types';
import { reportError } from '../errors/errorBannerStore';
import { supabase } from '../supabaseClient';

export type DecisionsStatus = 'loading' | 'idle';

export interface UseDecisionsResult {
  status: DecisionsStatus;
  decisions: DecisionRow[];
  error: string | null;
  reload: () => void;
}

/**
 * The Decisions list: every decision on this model. Starting one is
 * `StartDecisionForm` / `startDecision.ts`, shared by every place a decision
 * can be started from.
 */
export function useDecisions(modelId: UUID): UseDecisionsResult {
  const [status, setStatus] = useState<DecisionsStatus>('loading');
  const [decisions, setDecisions] = useState<DecisionRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    listDecisionsForModel(supabase, modelId)
      .then((rows) => {
        if (cancelled) return;
        setDecisions(rows);
        setStatus('idle');
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Couldn't load this model's decisions.");
          setStatus('idle');
          reportError("Couldn't load this model's decisions.", e);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [modelId, reloadToken]);

  const reload = useCallback(() => {
    setReloadToken((t) => t + 1);
  }, []);

  return { status, decisions, error, reload };
}
