import { describe, expect, it } from 'vitest';
import { projectDateNote } from './projectDateNote';

const today = '2026-12-12';

describe('projectDateNote', () => {
  it('says so when there are no dates', () => {
    expect(projectDateNote({ start_date: null, target_date: null }, today)).toEqual({ state: 'no-dates', text: 'No dates set' });
  });
  it('reads both dates as they are now', () => {
    expect(projectDateNote({ start_date: '2027-01-01', target_date: '2027-06-30' }, today).text).toBe('From 2027-01-01 to 2027-06-30');
    expect(projectDateNote({ start_date: '2027-02-01', target_date: '2027-09-30' }, today).text).toBe('From 2027-02-01 to 2027-09-30');
  });
  it('says the target date has passed, without calling the project late', () => {
    const note = projectDateNote({ start_date: '2026-01-01', target_date: '2026-11-30' }, today);
    expect(note.state).toBe('target-passed');
    expect(note.text).toBe('From 2026-01-01. Target date has passed (2026-11-30)');
    expect(note.text).not.toMatch(/late|overdue/i);
  });
  it('does not call a target of today passed', () => {
    expect(projectDateNote({ start_date: null, target_date: today }, today).state).toBe('target-only');
  });
  it('handles one date only', () => {
    expect(projectDateNote({ start_date: '2027-01-01', target_date: null }, today).text).toBe('From 2027-01-01, no target date');
    expect(projectDateNote({ start_date: null, target_date: '2027-06-30' }, today).text).toBe('Start date not recorded, target 2027-06-30');
  });
});
