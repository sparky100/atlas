import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { UUID } from '../../contracts/delta';
import { loadProjectHeads } from '../../db/projectHeads';
import { useIsNarrowViewport } from '../landscape/useIsNarrowViewport';
import { supabase } from '../supabaseClient';
import { buildWhereThingsStand } from './whereThingsStand';

const NARROW_PX = 600;

/**
 * Reads the live model once and builds "where things stand" for the given capabilities and systems.
 * Shared by the decision page and the capability page so the two cannot drift (Simon, 2026-12-03).
 */
export function useWhereThingsStand(modelId: UUID, mainHeadCommitId: string | null, concernIds: readonly UUID[], enabled: boolean) {
  return useQuery({
    queryKey: ['decisionContext', modelId, mainHeadCommitId, concernIds.join(',')],
    enabled: enabled && mainHeadCommitId !== null && concernIds.length > 0,
    queryFn: async () => {
      if (mainHeadCommitId === null) return null;
      const heads = await loadProjectHeads(supabase, modelId, mainHeadCommitId, []);
      return buildWhereThingsStand(heads.today, concernIds, new Date());
    },
  });
}

/** The picture is shown at 600px and wider and hidden on a phone, where the written list comes first; a person's choice wins. */
export function usePictureToggle(): { showPicture: boolean; toggle: () => void } {
  const narrow = useIsNarrowViewport(NARROW_PX);
  const [choice, setChoice] = useState<boolean | null>(null);
  const showPicture = choice ?? !narrow;
  return { showPicture, toggle: () => { setChoice(!showPicture); } };
}
