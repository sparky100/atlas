import { describe, expect, it } from 'vitest';
import { canMoveChangeTargetDate } from './changeDateMove';

describe('canMoveChangeTargetDate', () => {
  it('allows a planned change that has been submitted and not yet landed', () => {
    for (const status of ['proposed', 'in_review', 'approved'] as const) expect(canMoveChangeTargetDate({ kind: 'change', intent: 'propose', status })).toBe(true);
  });
  it('leaves drafts to the Edit panel and finished changes alone', () => {
    for (const status of ['draft', 'merged', 'rejected', 'archived', 'cancelled'] as const) expect(canMoveChangeTargetDate({ kind: 'change', intent: 'propose', status })).toBe(false);
  });
  it('only applies to planned changes', () => {
    expect(canMoveChangeTargetDate({ kind: 'change', intent: 'record', status: 'in_review' })).toBe(false);
    expect(canMoveChangeTargetDate({ kind: 'change', intent: 'explore', status: 'proposed' })).toBe(false);
    expect(canMoveChangeTargetDate({ kind: 'main', intent: null, status: 'approved' })).toBe(false);
  });
});
