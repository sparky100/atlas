import type { BranchRow } from '../../db/types';

/**
 * The capture review screen names the change it makes for an AI brief `ai-draft-<job id>` (`useCaptureReviewQueue`'s `createTargetBranch`).
 * That name is the only record that the AI drafted the edits, so the change page reads it to say so (rule A1).
 */
export const AI_DRAFT_NAME_PREFIX = 'ai-draft-';

export function isAiDraftChange(branch: Pick<BranchRow, 'name'>): boolean {
  return branch.name.startsWith(AI_DRAFT_NAME_PREFIX);
}
