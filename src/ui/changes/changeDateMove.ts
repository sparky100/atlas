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
