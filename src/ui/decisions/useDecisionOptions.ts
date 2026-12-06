import { useCallback, useState } from 'react';
import type { UUID } from '../../contracts/delta';
import { chooseDecisionOption, updateDecision } from '../../db/decisions';
import type { OptionApproach } from '../../contracts/optionApproach';
import { createDecisionOption, removeDecisionOption, restoreDecisionOption, setDecisionOptionApproach, workOnDecisionOption } from '../../db/decisionOptions';
import type { BranchRow, DecisionOptionRow, DecisionRow } from '../../db/types';
import { supabase } from '../supabaseClient';
import { addBaseline, type AddBaselineInput } from './addBaseline';

export type DecisionOptionsStatus = 'idle' | 'adding' | 'choosing' | 'baseline' | 'working' | 'removing';

export interface AddOptionInput {
  decisionId: UUID;
  /** What the person typed. No delivery branch is created until someone works on it. */
  title: string;
  /** What kind of option the person said it is; null = not decided yet. */
  approach?: OptionApproach | null;
  /** What the option is, in words; a starting point passes what Atlas knows and does not know. */
  summary?: string;
  userId: UUID;
}

export interface UseDecisionOptionsResult {
  status: DecisionOptionsStatus;
  error: string | null;
  /**
   * F3's own "Add an option" - writes a candidate row with no delivery
   * branch. The branch is created only by `workOnOption`, so adding a
   * candidate does not appear in the Changes list or reserve a branch.
   */
  addOption: (input: AddOptionInput) => Promise<DecisionOptionRow | null>;
  /** Takes an option out of the comparison (nothing is deleted; `restoreOption` brings it back). */
  removeOption: (optionId: UUID, userId: UUID, reason?: string) => Promise<boolean>;
  /** Brings a removed option back with its ratings, sources and change. */
  restoreOption: (optionId: UUID, userId: UUID) => Promise<boolean>;
  /** Changes what kind of option this is (Keep, Configure, Buy, Build), keeping everything else. */
  setOptionApproach: (optionId: UUID, approach: OptionApproach | null, userId: UUID) => Promise<boolean>;
  /** Creates the delivery branch only when this option is actually worked on, then refreshes the page data. */
  workOnOption: (optionId: UUID) => Promise<BranchRow | null>;
  /** Gives a decision that has none its "Stay as we are" baseline option (`addBaseline.ts`). */
  addBaselineOption: (input: AddBaselineInput) => Promise<boolean>;
  /** Saves the baseline's two plain-text answers (operational risk of staying, what speaks for staying, or holds us back from changing). */
  saveBaselineText: (decisionId: UUID, stayRisk: string, stayReason: string) => Promise<boolean>;
  /** F3's own "Choose" — `atlas.choose_decision_option` in one call (`src/db/decisions.ts`'s `chooseDecisionOption`). Optionally records what would make the choice be reconsidered, and a review date. */
  chooseOption: (decisionId: UUID, optionId: UUID | null, reasons: string, reconsider?: { reconsiderIf: string; reviewBy: string }) => Promise<boolean>;
}

/**
 * Neither action calls the decision page's own full `reload()` any more
 * (decision-side-completion follow-up: "Choose... still unmount[ed]
 * everything after each action") — each patches local state directly
 * from its own write's already-known result, the same "no full-page
 * loading state after the first load" approach `useDecisionRatings.ts`
 * already established for ratings. `addOption` patches in the candidate
 * row it just wrote; `workOnOption` and `chooseOption` await
 * `refreshOptionsAndArguments` for the branch/link/status changes their
 * RPCs make beyond the single row each can return.
 *
 * Four direct callbacks, not one bundled object - a call site would
 * have to build a fresh object literal every render to pass a single
 * param, which would change identity every render even when the
 * individual callbacks are themselves `useCallback`-stable, defeating
 * the `useCallback` memoization below.
 */
export function useDecisionOptions(
  /** `useDecision.ts`'s own candidate patch - the branchless Add-an-option and baseline paths. */
  applyCreatedOption: (option: DecisionOptionRow) => void,
  /** `useDecision.ts`'s own patch - called with `chooseDecisionOption`'s own return value; no re-fetch. */
  applyDecisionUpdate: (decision: DecisionRow) => void,
  /** `useDecision.ts`'s own targeted refresh for exactly what Choose's RPC changes beyond the decision row itself (every option branch's status, the new argument row) — see that file's doc comment. */
  refreshOptionsAndArguments: () => Promise<void>,
): UseDecisionOptionsResult {
  const [status, setStatus] = useState<DecisionOptionsStatus>('idle');
  const [error, setError] = useState<string | null>(null);

  const addOption = useCallback(
    async (input: AddOptionInput): Promise<DecisionOptionRow | null> => {
      const trimmedTitle = input.title.trim();
      if (trimmedTitle.length === 0) {
        setError('Say what this option is first.');
        return null;
      }
      setError(null);
      setStatus('adding');
      try {
        const option = await createDecisionOption(supabase, { decisionId: input.decisionId, title: trimmedTitle, approach: input.approach ?? null, ...(input.summary !== undefined ? { summary: input.summary } : {}), createdBy: input.userId });
        applyCreatedOption(option);
        return option;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not add this option.');
        return null;
      } finally {
        setStatus('idle');
      }
    },
    [applyCreatedOption],
  );

  const removeOption = useCallback(
    async (optionId: UUID, userId: UUID, reason?: string): Promise<boolean> => {
      setError(null);
      setStatus('removing');
      try {
        applyCreatedOption(await removeDecisionOption(supabase, optionId, userId, reason));
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not remove this option.');
        return false;
      } finally {
        setStatus('idle');
      }
    },
    [applyCreatedOption],
  );

  const restoreOption = useCallback(
    async (optionId: UUID, userId: UUID): Promise<boolean> => {
      setError(null);
      setStatus('removing');
      try {
        applyCreatedOption(await restoreDecisionOption(supabase, optionId, userId));
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not bring this option back.');
        return false;
      } finally {
        setStatus('idle');
      }
    },
    [applyCreatedOption],
  );

  const setOptionApproach = useCallback(
    async (optionId: UUID, approach: OptionApproach | null, userId: UUID): Promise<boolean> => {
      setError(null);
      try {
        applyCreatedOption(await setDecisionOptionApproach(supabase, optionId, approach, userId));
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not change what kind of option this is.');
        return false;
      }
    },
    [applyCreatedOption],
  );

  const workOnOption = useCallback(
    async (optionId: UUID): Promise<BranchRow | null> => {
      setError(null);
      setStatus('working');
      try {
        const branch = await workOnDecisionOption(supabase, optionId);
        await refreshOptionsAndArguments();
        return branch;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not start work on this option.');
        return null;
      } finally {
        setStatus('idle');
      }
    },
    [refreshOptionsAndArguments],
  );

  const addBaselineOption = useCallback(
    async (input: AddBaselineInput): Promise<boolean> => {
      setError(null);
      setStatus('baseline');
      try {
        const added = await addBaseline(input);
        applyCreatedOption(added.option);
        applyDecisionUpdate(added.decision);
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not add the baseline.');
        return false;
      } finally {
        setStatus('idle');
      }
    },
    [applyCreatedOption, applyDecisionUpdate],
  );

  const saveBaselineText = useCallback(
    async (decisionId: UUID, stayRisk: string, stayReason: string): Promise<boolean> => {
      setError(null);
      setStatus('baseline');
      try {
        applyDecisionUpdate(await updateDecision(supabase, decisionId, { stayRisk: stayRisk.trim(), stayReason: stayReason.trim() }));
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not save the baseline.');
        return false;
      } finally {
        setStatus('idle');
      }
    },
    [applyDecisionUpdate],
  );

  const chooseOption = useCallback(
    async (decisionId: UUID, optionId: UUID | null, reasons: string, reconsider?: { reconsiderIf: string; reviewBy: string }): Promise<boolean> => {
      if (reasons.trim().length === 0) {
        setError('Reasons are required.');
        return false;
      }
      setError(null);
      setStatus('choosing');
      try {
        if (optionId === null) {
          setError('This option cannot be chosen.');
          return false;
        }
        const decision = await chooseDecisionOption(supabase, decisionId, optionId, reasons.trim(), {
          ...(reconsider !== undefined && reconsider.reconsiderIf.trim().length > 0 ? { reconsiderIf: reconsider.reconsiderIf.trim() } : {}),
          ...(reconsider !== undefined && reconsider.reviewBy.length > 0 ? { reviewBy: reconsider.reviewBy } : {}),
        });
        applyDecisionUpdate(decision);
        await refreshOptionsAndArguments();
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not choose this option.');
        return false;
      } finally {
        setStatus('idle');
      }
    },
    [applyDecisionUpdate, refreshOptionsAndArguments],
  );

  return { status, error, addOption, removeOption, restoreOption, setOptionApproach, workOnOption, addBaselineOption, saveBaselineText, chooseOption };
}
