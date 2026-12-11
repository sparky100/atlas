import { describe, expect, it } from 'vitest';
import { savedAndNotSaved, startedFromState } from './projectStartedSummary';

const base = { proposed: false, hasOutcome: false, hasDates: false, hasManager: false, capabilities: 1, systems: 1 };

describe('project started banner', () => {
  it('says what was saved and what was not', () => {
    expect(savedAndNotSaved(base)).toEqual({ saved: 'need, title, architect, 1 capability, 1 system', notYet: 'outcome, dates, project manager' });
    expect(savedAndNotSaved({ ...base, hasOutcome: true, hasDates: true, hasManager: true, capabilities: 2, systems: 0 })).toEqual({ saved: 'need, outcome, title, architect, 2 capabilities, 0 systems', notYet: null });
  });
  it('ignores navigation state that did not come from the start form', () => {
    expect(startedFromState(null)).toBeNull();
    expect(startedFromState({ started: { proposed: 'yes' } })).toBeNull();
    expect(startedFromState({ started: base })).toEqual(base);
  });
});
