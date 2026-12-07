import { useQuery } from '@tanstack/react-query';
import type { UUID } from '../../contracts/delta';
import { listDecisionsForModel, listOpenDecisionElementLinksForModel } from '../../db/decisions';
import { listOpenChangesTouchingElements } from '../../db/elements';
import { listOpenProjectScopeForModel } from '../../db/healthFindings';
import { supabase } from '../supabaseClient';
import { openWorkByElement, type OpenWorkItem } from './openWorkTouching';

/** What the open-work check shows for one element: still looking, could not look, or the lists (possibly empty). */
export type WorkState = 'loading' | 'failed' | readonly OpenWorkItem[];

/**
 * Open projects, proposed decisions and open changes already touching the shown elements. Read-only; the decision's own
 * record, its project and its own option changes are left out. Reads are model-scoped with no id lists (CLAUDE.md rule 8).
 */
export function useOpenWork(args: { modelId: UUID; mainHeadCommitId: string | null; decisionId: UUID; projectId: UUID | null; ownBranchIds: readonly UUID[]; shownIds: readonly UUID[]; enabled: boolean }): (id: UUID) => WorkState {
  const { modelId, mainHeadCommitId, decisionId, projectId, ownBranchIds, shownIds, enabled } = args;
  const query = useQuery({
    queryKey: ['decisionOpenWork', modelId, mainHeadCommitId, decisionId, projectId, shownIds.join(','), [...ownBranchIds].sort().join(',')],
    enabled: enabled && shownIds.length > 0,
    queryFn: async () => {
      const [projectScope, decisionLinks, decisions, changes] = await Promise.all([
        listOpenProjectScopeForModel(supabase, modelId),
        listOpenDecisionElementLinksForModel(supabase, modelId),
        listDecisionsForModel(supabase, modelId),
        listOpenChangesTouchingElements(supabase, modelId, new Set(shownIds), new Set(ownBranchIds)),
      ]);
      return openWorkByElement({
        projectScope,
        decisionLinks,
        decisionTitles: new Map(decisions.map((d) => [d.id, d.title])),
        changes: changes.map((c) => ({ id: c.branch.id, title: c.branch.title ?? c.branch.name, status: c.branch.status, touchedElementIds: c.touchedElementIds })),
        thisDecisionId: decisionId,
        thisProjectId: projectId,
        elementIds: shownIds,
      });
    },
  });
  return (id) => (query.isError ? 'failed' : query.data === undefined ? 'loading' : (query.data.get(id) ?? []));
}
