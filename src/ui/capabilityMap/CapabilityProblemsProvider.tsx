import type { ReactNode } from 'react';
import type { UUID } from '../../contracts/delta';
import { useDirectorHome } from '../home/useDirectorHome';
import { ProblemsContext } from './problemsContext';

/** Reads the model's weak capabilities once for everything on the capability map that needs them (live model only). */
export function CapabilityProblemsProvider({ modelId, orgId, mainCommitIdHint, children }: { modelId: UUID; orgId: UUID; mainCommitIdHint: UUID | null; children: ReactNode }) {
  const state = useDirectorHome(modelId, orgId, mainCommitIdHint);
  return <ProblemsContext.Provider value={state}>{children}</ProblemsContext.Provider>;
}
