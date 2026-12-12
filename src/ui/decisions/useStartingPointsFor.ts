import { useEffect, useMemo, useState } from 'react';
import type { UUID } from '../../contracts/delta';
import { getElementsByIds } from '../../db/elements';
import { listAllSupportsEdgeRows } from '../../db/landscape';
import { listAllEnablesEdges } from '../../db/valueStreams';
import { isSystemLike } from '../../contracts/elementKinds';
import { reportError } from '../errors/errorBannerStore';
import { supabase } from '../supabaseClient';
import { suggestOptions, type OptionSuggestion } from './optionSuggestions';
import { capabilitiesForStartingPoints } from './startingPointCapabilities';
import { useEstateSuggestions } from './useEstateSuggestions';

/** At most this many linked elements are looked up, so the read stays small (CLAUDE.md rule 8). */
const MAX_ELEMENTS = 20;

/**
 * The no-AI starting points for a decision that has not been started yet: the
 * same ones the saved decision page offers, worked out from what the form
 * says the decision is about. A linked capability counts as itself, a system or module as the
 * capabilities it supports, a value stream stage as the capabilities that enable it. Read-only. `null` while loading; an empty list when no capability is linked.
 */
export function useStartingPointsFor(mainHeadCommitId: UUID | null, elementIds: readonly UUID[]): OptionSuggestion[] | null {
  const [capabilities, setCapabilities] = useState<readonly { id: UUID; name: string }[] | null>(null);
  // The systems and modules the decision itself names: only these are offered for "Consolidate onto X".
  const [namedSystems, setNamedSystems] = useState<readonly string[]>([]);
  const key = elementIds.join(',');
  useEffect(() => {
    if (!mainHeadCommitId || elementIds.length === 0) {
      setCapabilities([]);
      setNamedSystems([]);
      return undefined;
    }
    const guard = { cancelled: false };
    void (async () => {
      try {
        const found = await getElementsByIds(supabase, mainHeadCommitId, elementIds.slice(0, MAX_ELEMENTS));
        const linked = elementIds.flatMap((id) => {
          const element = found.get(id);
          return element ? [{ id: element.element_id, type: element.element_type }] : [];
        });
        // Only a system, module or stage needs its links read: a capability stands for itself.
        const needsEdges = linked.some((e) => e.type !== 'capability');
        const edges = needsEdges ? [...(await listAllSupportsEdgeRows(supabase, mainHeadCommitId)), ...(await listAllEnablesEdges(supabase, mainHeadCommitId))] : [];
        const capabilityIds = capabilitiesForStartingPoints(linked, edges).slice(0, MAX_ELEMENTS);
        const names = capabilityIds.every((id) => found.has(id)) ? found : await getElementsByIds(supabase, mainHeadCommitId, capabilityIds);
        const caps = capabilityIds.flatMap((id) => {
          const element = names.get(id) ?? found.get(id);
          return element ? [{ id: element.element_id, name: element.name }] : [];
        });
        if (!guard.cancelled) {
          setNamedSystems(elementIds.flatMap((id) => { const element = found.get(id); return element && isSystemLike(element) ? [element.name] : []; }));
          setCapabilities(caps);
        }
      } catch (e) {
        reportError('Could not read what the decision is about, so starting points are not shown.', e);
        if (!guard.cancelled) setCapabilities([]);
      }
    })();
    return () => {
      guard.cancelled = true;
    };
    // `key` stands for the id list's content.
  }, [mainHeadCommitId, key]);
  const supporters = useEstateSuggestions(mainHeadCommitId, (capabilities ?? []).map((c) => c.id));
  return useMemo(
    () => (capabilities === null || capabilities.length === 0 || supporters === null ? (capabilities === null ? null : []) : suggestOptions(capabilities.map((c) => c.name), supporters, new Date(), namedSystems)),
    [capabilities, supporters, namedSystems],
  );
}
