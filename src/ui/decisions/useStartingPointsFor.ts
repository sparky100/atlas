import { useEffect, useMemo, useState } from 'react';
import type { UUID } from '../../contracts/delta';
import { getElementsByIds } from '../../db/elements';
import { reportError } from '../errors/errorBannerStore';
import { supabase } from '../supabaseClient';
import { suggestOptions, type OptionSuggestion } from './optionSuggestions';
import { useEstateSuggestions } from './useEstateSuggestions';

/** At most this many linked elements are looked up, so the read stays small (CLAUDE.md rule 8). */
const MAX_ELEMENTS = 20;

/**
 * The no-AI starting points for a decision that has not been started yet: the
 * same ones the saved decision page offers, worked out from what the form
 * says the decision is about. Only a linked capability counts, as on the saved
 * page. Read-only. `null` while loading; an empty list when no capability is linked.
 */
export function useStartingPointsFor(mainHeadCommitId: UUID | null, elementIds: readonly UUID[]): OptionSuggestion[] | null {
  const [capabilities, setCapabilities] = useState<readonly { id: UUID; name: string }[] | null>(null);
  const key = elementIds.join(',');
  useEffect(() => {
    if (!mainHeadCommitId || elementIds.length === 0) {
      setCapabilities([]);
      return undefined;
    }
    const guard = { cancelled: false };
    void (async () => {
      try {
        const found = await getElementsByIds(supabase, mainHeadCommitId, elementIds.slice(0, MAX_ELEMENTS));
        const caps = elementIds.flatMap((id) => {
          const element = found.get(id);
          return element?.element_type === 'capability' ? [{ id: element.element_id, name: element.name }] : [];
        });
        if (!guard.cancelled) setCapabilities(caps);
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
    () => (capabilities === null || capabilities.length === 0 || supporters === null ? (capabilities === null ? null : []) : suggestOptions(capabilities.map((c) => c.name), supporters)),
    [capabilities, supporters],
  );
}
