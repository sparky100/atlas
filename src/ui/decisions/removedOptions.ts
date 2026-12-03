import type { UUID } from '../../contracts/delta';
import type { BranchRow, DecisionLinkRow, DecisionOptionRow } from '../../db/types';

/**
 * Options someone took out of the comparison are still rows (nothing is
 * deleted), so the decision page splits them off before it builds the table,
 * the next-step prompts, the pack and the "What changes" comparison. A removed
 * option's change is left alone in Changes; here it only stops being a column
 * of this decision's comparison until the option is restored.
 */
export interface DecisionOptionData {
  options: DecisionOptionRow[];
  links: DecisionLinkRow[];
  linkedBranchesById: Map<UUID, BranchRow>;
}

export function isRemovedOption(option: Pick<DecisionOptionRow, 'removed_at'>): boolean {
  return option.removed_at != null;
}

export function withoutRemovedOptions<T extends DecisionOptionData>(data: T): { shown: T; removed: DecisionOptionRow[] } {
  const removed = data.options.filter(isRemovedOption);
  if (removed.length === 0) return { shown: data, removed };
  const hiddenBranches = new Set<UUID>();
  for (const option of removed) if (option.branch_id !== null) hiddenBranches.add(option.branch_id);
  const linkedBranchesById = new Map([...data.linkedBranchesById].filter(([id]) => !hiddenBranches.has(id)));
  return {
    shown: {
      ...data,
      options: data.options.filter((o) => !isRemovedOption(o)),
      links: data.links.filter((l) => !(l.linked_type === 'branch' && hiddenBranches.has(l.linked_id))),
      linkedBranchesById,
    },
    removed,
  };
}

/** What stays with an option when it is removed, in the words the confirm box uses. */
export function keptWithOption(args: { ratings: number; sources: number; hasChange: boolean }): string {
  const parts: string[] = [];
  if (args.ratings > 0) parts.push(args.ratings === 1 ? '1 rating' : `${String(args.ratings)} ratings`);
  if (args.sources > 0) parts.push(args.sources === 1 ? '1 source' : `${String(args.sources)} sources`);
  const sentences: string[] = [];
  if (parts.length > 0) sentences.push(`Its ${parts.join(' and ')} ${parts.length > 1 || args.ratings > 1 || args.sources > 1 ? 'are' : 'is'} kept.`);
  if (args.hasChange) sentences.push('Its change stays in Changes, where it can be cancelled.');
  return sentences.length === 0 ? 'Nothing else is lost.' : sentences.join(' ');
}
