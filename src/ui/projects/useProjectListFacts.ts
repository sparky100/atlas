import { useEffect, useMemo, useState } from 'react';
import type { UUID } from '../../contracts/delta';
import { getElementsByIds } from '../../db/elements';
import { listProjectListFacts } from '../../db/projects';
import { reportError } from '../errors/errorBannerStore';
import { supabase } from '../supabaseClient';
import { EMPTY_LIST_FACTS, type NamedElement, type ProjectListFacts } from './projectListModel';

export interface ProjectListFactsResult {
  facts: ProjectListFacts;
  elements: Map<UUID, NamedElement>;
  /** False until the extra card details have arrived; the plain cards show meanwhile, and a failure leaves them plain. */
  ready: boolean;
}

/**
 * The card details for the Projects list (scope names, decision and change
 * counts), read separately from the project rows so the list itself never
 * waits on them. `reloadKey` changes when the project list reloads.
 */
export function useProjectListFacts(modelId: UUID, headCommitId: UUID | null, reloadKey: unknown): ProjectListFactsResult {
  const [facts, setFacts] = useState<ProjectListFacts>(EMPTY_LIST_FACTS);
  const [names, setNames] = useState<Map<UUID, NamedElement>>(new Map());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!modelId || !headCommitId) return;
    let cancelled = false;
    listProjectListFacts(supabase, modelId)
      .then(async (rows) => {
        const ids = [...new Set(rows.scope.map((s) => s.elementId))];
        const heads = await getElementsByIds(supabase, headCommitId, ids);
        if (cancelled) return;
        setFacts(rows);
        setNames(new Map([...heads].map(([elementId, h]) => [elementId, { id: elementId, name: h.name, type: h.element_type }])));
        setReady(true);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        reportError("Couldn't load the project details for these cards.", e);
      });
    return () => {
      cancelled = true;
    };
  }, [modelId, headCommitId, reloadKey]);

  return useMemo(() => ({ facts, elements: names, ready }), [facts, names, ready]);
}
