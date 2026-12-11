import { useMemo, useRef } from 'react';
import type { UUID } from '../../contracts/delta';
import { useWhereThingsStand } from '../decisions/useWhereThingsStand';
import type { WhereThingsStand } from '../decisions/whereThingsStand';
import type { ProjectScopeItem } from './projectModel';
import { buildScopeCoverage, type ScopeCoverage } from './scopeCoverage';

export interface ScopeCoverageState {
  coverage: ScopeCoverage;
  /** Reading the live model for the first time. */
  loading: boolean;
  /** The live model could not be read; names are still shown, facts are not. */
  failed: boolean;
}

/**
 * The live-model facts behind "What it covers" and "Key stakeholders", for scope that may not be saved yet.
 * The last good answer is kept while a new one loads, so adding an item does not blank the list.
 */
export function useScopeCoverage(modelId: UUID, commitId: UUID | null, scope: readonly ProjectScopeItem[]): ScopeCoverageState {
  const query = useWhereThingsStand(
    modelId,
    commitId,
    scope.map((s) => s.elementId),
    true,
  );
  const last = useRef<WhereThingsStand | null>(null);
  if (query.data) last.current = query.data;
  const stand = query.data ?? last.current;
  const coverage = useMemo(() => buildScopeCoverage(scope.length === 0 ? null : stand, scope, new Date()), [stand, scope]);
  return { coverage, loading: scope.length > 0 && commitId !== null && stand === null && !query.isError, failed: query.isError && stand === null };
}
