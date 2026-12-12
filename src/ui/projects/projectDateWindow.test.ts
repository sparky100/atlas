import { describe, expect, it } from 'vitest';
import { changeDateFit, changeDateFitLine, changesOutsideWindow } from './projectDateWindow';

const open = { status: 'active' as const, start_date: '2027-01-01', target_date: '2027-09-30' };

describe('changeDateFit', () => {
  it('fits inside the window, edges included', () => {
    expect(changeDateFit(open, { target_date: '2027-05-01' })).toBe('inside');
    expect(changeDateFit(open, { target_date: '2027-09-30' })).toBe('inside');
    expect(changeDateFit(open, { target_date: '2027-01-01' })).toBe('inside');
  });
  it('flags after the target and before the start', () => {
    expect(changeDateFit(open, { target_date: '2027-10-15' })).toBe('after-target');
    expect(changeDateFit(open, { target_date: '2026-12-31' })).toBe('before-start');
  });
  it('flags a change with no date', () => {
    expect(changeDateFit(open, { target_date: null })).toBe('undated');
  });
  it('raises nothing when the project has no dates or is finished', () => {
    expect(changeDateFit({ status: 'active', start_date: null, target_date: null }, { target_date: null })).toBe('inside');
    expect(changeDateFit({ ...open, status: 'closed' }, { target_date: '2030-01-01' })).toBe('inside');
    expect(changeDateFit({ ...open, status: 'cancelled' }, { target_date: null })).toBe('inside');
  });
  it('only checks the end that is set', () => {
    expect(changeDateFit({ status: 'on_hold', start_date: null, target_date: '2027-09-30' }, { target_date: '2020-01-01' })).toBe('inside');
  });
});

describe('changeDateFitLine', () => {
  it('names the date it is compared with', () => {
    expect(changeDateFitLine(open, 'after-target')).toBe("Lands after the project's target date (2027-09-30)");
    expect(changeDateFitLine(open, 'before-start')).toBe("Starts before the project's start date (2027-01-01)");
    expect(changeDateFitLine(open, 'undated')).toBe('No target date yet');
    expect(changeDateFitLine(open, 'inside')).toBeNull();
  });
});

describe('changesOutsideWindow', () => {
  it('lists open changes outside the window and skips finished ones', () => {
    const list = [
      { target_date: '2027-10-15', status: 'draft' as const, intent: 'propose' as const },
      { target_date: '2027-10-15', status: 'merged' as const, intent: 'propose' as const },
      { target_date: '2027-03-01', status: 'draft' as const, intent: 'propose' as const },
    ];
    expect(changesOutsideWindow(open, list)).toEqual([list[0]]);
    expect(changesOutsideWindow(open, [{ target_date: null, status: 'draft' as const, intent: 'explore' as const }])).toEqual([]);
  });
});
