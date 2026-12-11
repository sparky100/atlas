import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useLocation } from 'react-router';
import type { UUID } from '../../contracts/delta';
import { listOpenChangeBranches } from '../../db/branches';
import { listDecisionsForModel } from '../../db/decisions';
import { listDecisionOptionsForModel } from '../../db/decisionOptions';
import { listProjectsForModel } from '../../db/projects';
import { countStandaloneChanges } from './changesHierarchy';
import { reportError } from '../errors/errorBannerStore';
import { useAfterPageData } from '../perf/useAfterPageData';
import { queryKeys } from '../query/keys';
import { supabase } from '../supabaseClient';

/**
 * How many open changes (`OPEN_CHANGE_STATUSES`: not merged, cancelled,
 * rejected or archived) the Changes page lists on its own — the Changes nav
 * item's badge. A change under a project or decision is shown there, not on
 * the Changes page, so it is not counted here. `null` until known, so the badge shows nothing rather than a
 * guessed zero.
 *
 * Re-read on every navigation, not just when the nav mounts: the nav stays
 * mounted across pages on a wide screen, and a change's status moves from
 * many places (submit, merge, reject, cancel, a decision's Choose, a new
 * change) — one re-read here keeps the badge current after any of them
 * without each call site having to remember to invalidate it.
 */
export function useOpenChangeCount(modelId: UUID | null): number | null {
  const { pathname } = useLocation();
  const afterPageData = useAfterPageData();
  const { data, refetch } = useQuery({
    queryKey: queryKeys.openChangeCount(modelId),
    queryFn: async () => {
      if (!modelId) return 0;
      try {
        // The same split the Changes page makes, so the badge counts the rows the page lists.
        const [branches, decisions, projects, options] = await Promise.all([
          listOpenChangeBranches(supabase, modelId),
          listDecisionsForModel(supabase, modelId),
          listProjectsForModel(supabase, modelId),
          listDecisionOptionsForModel(supabase, modelId),
        ]);
        return countStandaloneChanges(branches, decisions, projects, options);
      } catch (e) {
        reportError("Couldn't load the changes count.", e);
        throw e;
      }
    },
    enabled: modelId !== null && afterPageData,
    staleTime: 0,
  });
  useEffect(() => {
    if (modelId !== null && afterPageData) void refetch();
  }, [pathname, modelId, refetch, afterPageData]);
  return data ?? null;
}
