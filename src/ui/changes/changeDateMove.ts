import type { BranchRow } from '../../db/types';

/**
 * Step 4 of the dates walkthrough: a planned change's target date can still be moved once it has been
 * submitted, because delivery dates slip after approval. While it is a draft the Edit panel handles the
 * date; once it has landed or been stopped there is nothing left to plan. Every move is recorded by the
 * database (`date_changes`) and shown as Date history, so the move is never silent.
 */
export function canMoveChangeTargetDate(branch: Pick<BranchRow, 'kind' | 'intent' | 'status'>): boolean {
  return branch.kind === 'change' && branch.intent === 'propose' && (branch.status === 'proposed' || branch.status === 'in_review' || branch.status === 'approved');
}

/**
 * Step 5: a planned change with no target date is asked for one, softly, so chosen work does not sit
 * undated and out of the Roadmap and the "View as at" pictures. A prompt, never a block: the change can be
 * carried on, submitted and reviewed without it. Shown on the change page a decision's Start delivery opens.
 */
export function shouldPromptForTargetDate(branch: Pick<BranchRow, 'kind' | 'intent' | 'status' | 'target_date'>): boolean {
  return branch.kind === 'change' && branch.intent === 'propose' && branch.target_date === null && (branch.status === 'draft' || branch.status === 'proposed' || branch.status === 'in_review' || branch.status === 'approved');
}
