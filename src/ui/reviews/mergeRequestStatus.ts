import type { MergeRequestStatus } from '../../db/types';
import type { ChipTone } from '../components/Chip/Chip';

/** Status → chip tone for a merge request — mirrors src/ui/changes/branchStatus.ts's own convention (never colour-only, §6.3/§8.4/§8.7). */
export function mergeRequestStatusTone(status: MergeRequestStatus): ChipTone {
  switch (status) {
    case 'pending':
      return 'info';
    case 'changes_requested':
      return 'warn';
    case 'approved':
      return 'ok';
    case 'merged':
      return 'ok';
    case 'rejected':
      return 'danger';
  }
}

/**
 * Plain, sentence-case label for a merge request's status in the review
 * queue. "Pending" alone says nothing about who has to act; the queue is a
 * list of reviews someone still has to decide (UX rule 7, truthful states).
 */
export function mergeRequestStatusLabel(status: MergeRequestStatus): string {
  switch (status) {
    case 'pending':
      return 'Waiting for review';
    case 'changes_requested':
      return 'Changes requested';
    case 'approved':
      return 'Approved';
    case 'merged':
      return 'Merged';
    case 'rejected':
      return 'Rejected';
  }
}
