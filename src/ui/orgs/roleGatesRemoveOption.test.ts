import { describe, expect, it } from 'vitest';
import type { DecisionRow } from '../../db/types';
import { canRemoveDecisionOption } from './roleGates';

const open = { status: 'proposed' } as DecisionRow;
const decided = { status: 'accepted' } as DecisionRow;
const mine = { createdBy: 'me' };
const theirs = { createdBy: 'someone-else' };

describe('canRemoveDecisionOption', () => {
  it('lets owners and architects remove any option on an open decision', () => {
    for (const role of ['owner', 'architect'] as const) {
      expect(canRemoveDecisionOption(role, open, theirs, 'me', false)).toBe(true);
    }
  });

  it('lets a contributor remove only an option they added', () => {
    expect(canRemoveDecisionOption('contributor', open, mine, 'me', false)).toBe(true);
    expect(canRemoveDecisionOption('contributor', open, theirs, 'me', false)).toBe(false);
    expect(canRemoveDecisionOption('contributor', open, mine, null, false)).toBe(false);
  });

  it('offers nothing to a viewer or a signed-out role', () => {
    expect(canRemoveDecisionOption('viewer', open, mine, 'me', false)).toBe(false);
    expect(canRemoveDecisionOption(null, open, mine, 'me', false)).toBe(false);
  });

  it('never offers the baseline or chosen option, or anything once the decision is decided', () => {
    expect(canRemoveDecisionOption('owner', open, mine, 'me', true)).toBe(false);
    expect(canRemoveDecisionOption('owner', decided, mine, 'me', false)).toBe(false);
  });
});
