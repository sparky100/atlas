import { describe, expect, it } from 'vitest';
import type { BranchRow, DecisionLinkRow, DecisionOptionRow } from '../../db/types';
import { isRemovedOption, keptWithOption, withoutRemovedOptions } from './removedOptions';

function option(id: string, branchId: string | null, removedAt: string | null): DecisionOptionRow {
  return {
    id, decision_id: 'd', branch_id: branchId, title: id, summary: '', to_weigh: '', position: 1, approach: null, source: 'manual', agent: null,
    drafted_at: null, draft_run_id: null, edited_by: null, edited_at: null, created_by: 'u', created_at: 't', updated_by: 'u', updated_at: 't',
    removed_at: removedAt, removed_by: removedAt === null ? null : 'u', removed_reason: null,
  };
}
const link = (branchId: string): DecisionLinkRow => ({ decision_id: 'd', linked_type: 'branch', linked_id: branchId } as DecisionLinkRow);
const branch = (id: string): BranchRow => ({ id } as BranchRow);

describe('withoutRemovedOptions', () => {
  it('returns the data untouched when nothing is removed', () => {
    const data = { options: [option('a', null, null)], links: [], linkedBranchesById: new Map<string, BranchRow>() };
    const { shown, removed } = withoutRemovedOptions(data);
    expect(shown).toBe(data);
    expect(removed).toEqual([]);
  });

  it('splits removed options off and drops their change from the comparison, keeping the others', () => {
    const data = {
      options: [option('a', 'b1', null), option('b', 'b2', '2026-12-03T10:00:00Z'), option('c', null, '2026-12-03T10:00:00Z')],
      links: [link('b1'), link('b2')],
      linkedBranchesById: new Map([['b1', branch('b1')], ['b2', branch('b2')]]),
    };
    const { shown, removed } = withoutRemovedOptions(data);
    expect(shown.options.map((o) => o.id)).toEqual(['a']);
    expect(removed.map((o) => o.id)).toEqual(['b', 'c']);
    expect(shown.links.map((l) => l.linked_id)).toEqual(['b1']);
    expect([...shown.linkedBranchesById.keys()]).toEqual(['b1']);
    expect(removed.every(isRemovedOption)).toBe(true);
  });
});

describe('keptWithOption', () => {
  it('says what stays, in plain words', () => {
    expect(keptWithOption({ ratings: 0, sources: 0, hasChange: false })).toBe('Nothing else is lost.');
    expect(keptWithOption({ ratings: 1, sources: 0, hasChange: false })).toBe('Its 1 rating is kept.');
    expect(keptWithOption({ ratings: 3, sources: 2, hasChange: false })).toBe('Its 3 ratings and 2 sources are kept.');
    expect(keptWithOption({ ratings: 0, sources: 0, hasChange: true })).toBe('Its change stays in Changes, where it can be cancelled.');
    expect(keptWithOption({ ratings: 2, sources: 0, hasChange: true })).toBe('Its 2 ratings are kept. Its change stays in Changes, where it can be cancelled.');
  });
});
