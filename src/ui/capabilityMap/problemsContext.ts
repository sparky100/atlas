import { createContext, useContext } from 'react';
import type { DirectorHomeState } from '../home/useDirectorHome';

/** The capability map page reads the model's weak capabilities once; the summary line and the Problems view both use it. */
export const ProblemsContext = createContext<DirectorHomeState | null>(null);

export function useProblemsState(): DirectorHomeState | null {
  return useContext(ProblemsContext);
}
