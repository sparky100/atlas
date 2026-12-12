import { describe, expect, it } from 'vitest';
import { canMoveChangeTargetDate, shouldPromptForTargetDate } from './changeDateMove';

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

describe('shouldPromptForTargetDate', () => {
  it('asks for a date on an open planned change that has none', () => {
    for (const status of ['draft', 'proposed', 'in_review', 'approved'] as const) expect(shouldPromptForTargetDate({ kind: 'change', intent: 'propose', status, target_date: null })).toBe(true);
  });
  it('stays quiet once there is a date, or the change is finished, not planned, or an option', () => {
    expect(shouldPromptForTargetDate({ kind: 'change', intent: 'propose', status: 'draft', target_date: '2027-06-30' })).toBe(false);
    expect(shouldPromptForTargetDate({ kind: 'change', intent: 'propose', status: 'merged', target_date: null })).toBe(false);
    expect(shouldPromptForTargetDate({ kind: 'change', intent: 'propose', status: 'cancelled', target_date: null })).toBe(false);
    expect(shouldPromptForTargetDate({ kind: 'change', intent: 'explore', status: 'draft', target_date: null })).toBe(false);
    expect(shouldPromptForTargetDate({ kind: 'change', intent: 'record', status: 'draft', target_date: null })).toBe(false);
  });
});
