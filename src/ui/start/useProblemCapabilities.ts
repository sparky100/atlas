import { useEffect, useMemo, useState } from 'react';
import type { UUID } from '../../contracts/delta';
import { loadSearchPoolForTypes, type SearchPoolElement } from '../../db/elementSearch';
import { reportError } from '../errors/errorBannerStore';
import { supabase } from '../supabaseClient';
import { matchProblemToCapabilities, type ProblemMatch } from './matchProblem';

/** Wait for a pause in typing before matching, so the list does not jump on every key. */
const PAUSE_MS = 400;
/** A problem shorter than this is not enough to match on. */
export const MIN_PROBLEM_CHARS = 12;

export interface ProblemCapabilities {
  matches: ProblemMatch[];
  /** True once the person has written enough to match and the model's capabilities have loaded. */
  searched: boolean;
  /** The capabilities could not be loaded; the person can still search for one by name. */
  unavailable: boolean;
}

/** The capabilities in the live model that the problem text is about (no AI; see `matchProblem.ts`). */
export function useProblemCapabilities(commitId: UUID | null, modelId: UUID, problem: string): ProblemCapabilities {
  const [pool, setPool] = useState<SearchPoolElement[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [settled, setSettled] = useState('');

  useEffect(() => {
    if (commitId === null) return undefined;
    let cancelled = false;
    setUnavailable(false);
    loadSearchPoolForTypes(supabase, commitId, modelId, ['capability'])
      .then((loaded) => {
        if (!cancelled) setPool(loaded);
      })
      .catch((e: unknown) => {
        reportError("Couldn't load capabilities to match your problem against.", e);
        if (!cancelled) setUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, [commitId, modelId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(problem);
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [problem]);

  const matches = useMemo(() => (pool === null || settled.trim().length < MIN_PROBLEM_CHARS ? [] : matchProblemToCapabilities(pool, settled)), [pool, settled]);
  return { matches, searched: pool !== null && settled.trim().length >= MIN_PROBLEM_CHARS, unavailable };
}
