import { useQuery } from '@tanstack/react-query';
import type { UUID } from '../../contracts/delta';
import type { ElementsHeadRow, RelationshipsHeadRow } from '../../contracts/rows';
import { listAllSupportsEdges } from '../../db/modelHome';
import { systemsLeftSupportingNothing } from '../../engine/elementRead/systemsLeftSupportingNothing';
import { reportError } from '../errors/errorBannerStore';
import { supabase } from '../supabaseClient';

/**
 * For the "Remove from model" confirmation of a capability: the live systems and modules that would be left
 * supporting nothing. Read-only. `null` while loading or when it could not be read (the confirmation then just
 * omits the list, which is only a heads-up). Reads every supports link once and filters here (CLAUDE.md rule 8).
 */
export function useSystemsLeftSupportingNothing(
  enabled: boolean,
  commitId: UUID,
  capabilityId: UUID,
  relationships: readonly RelationshipsHeadRow[],
  endpoints: ReadonlyMap<UUID, ElementsHeadRow>,
): ElementsHeadRow[] | null {
  const { data } = useQuery({
    queryKey: ['elements', 'leftSupportingNothing', commitId, capabilityId],
    enabled,
    queryFn: async () => {
      try {
        const supporters = relationships
          .filter((r) => r.relationship_type === 'supports' && r.to_element_id === capabilityId)
          .flatMap((r) => { const e = endpoints.get(r.from_element_id); return e ? [e] : []; });
        if (supporters.length === 0) return [];
        return systemsLeftSupportingNothing(capabilityId, supporters, await listAllSupportsEdges(supabase, commitId));
      } catch (e) {
        reportError("Couldn't check which systems would be left supporting nothing.", e);
        throw e;
      }
    },
  });
  return data ?? null;
}
