import { useQuery } from '@tanstack/react-query';
import type { UUID } from '../../contracts/delta';
import { getBranch } from '../../db/branches';
import { loadChangeSummariesForModel } from '../../db/changeSummary';
import { supabase } from '../supabaseClient';
import { describeReach, splitImpactTiers } from '../changes/impactFocus';

/**
 * One plain line per option saying how far its edits reach ("1 directly affected · 2 also affected · 2 possible"), read from each
 * option's own change. Read only; an option with no edits yet, or nothing beyond itself, gets no line. A failed read just means no line.
 */
export function useOptionReach(modelId: UUID, branchIds: readonly UUID[], scopeIds: ReadonlySet<UUID> | undefined): ReadonlyMap<UUID, string> {
  const key = [...branchIds].sort().join(',');
  const scopeKey = scopeIds === undefined ? '' : [...scopeIds].sort().join(',');
  const { data } = useQuery({
    queryKey: ['option-reach', modelId, key, scopeKey],
    enabled: branchIds.length > 0,
    staleTime: 0,
    queryFn: async () => {
      const branches = (await Promise.all(branchIds.map((id) => getBranch(supabase, id)))).filter((b) => b !== null);
      const summaries = await loadChangeSummariesForModel(supabase, modelId, branches);
      const lines = new Map<UUID, string>();
      for (const branch of branches) {
        const summary = summaries.get(branch.id);
        if (summary === undefined || summary.description === 'No changes yet') continue;
        const tiers = splitImpactTiers(summary.affectedCapabilities, scopeIds ?? null);
        const line = describeReach(tiers.direct.length, tiers.alsoAffected.length, summary.connectedSystems.length);
        if (line !== null) lines.set(branch.id, line);
      }
      return lines;
    },
  });
  return data ?? new Map<UUID, string>();
}
