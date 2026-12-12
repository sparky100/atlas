import { describe, expect, it } from 'vitest';
import type { DecisionRow, ProjectRow } from '../../db/types';
import { decisionCardFacts, duplicateCardTitles, projectCardFacts } from './homeCards';

const day = (iso: string) => iso;
const project = (over: Partial<ProjectRow> = {}) => ({ title: 'P', status: 'active', target_date: null, start_date: null, created_at: '2026-12-03T10:00:00Z', ...over }) as ProjectRow;
const progress = { openChanges: 0, mergedChanges: 0, openDecisions: 0, decidedDecisions: 0 };

describe('projectCardFacts', () => {
  it('shows status always, even Active, and no attention when nothing is open', () => {
    const f = projectCardFacts({ project: project(), progress, overdueDecisions: 0 }, null, '2026-12-12', false, day);
    expect(f.status.label).toBe('Active');
    expect(f.attention).toBeNull();
    expect(f.projectManager).toBe('none');
    expect(f.target).toEqual({ text: 'no date', passed: false });
    expect(f.started).toBeNull();
  });
  it('says Decision overdue before Decision open', () => {
    expect(projectCardFacts({ project: project(), progress: { ...progress, openDecisions: 2 }, overdueDecisions: 1 }, 'Dana', '2026-12-12', false, day).attention?.label).toBe('Decision overdue');
    expect(projectCardFacts({ project: project(), progress: { ...progress, openDecisions: 2 }, overdueDecisions: 0 }, 'Dana', '2026-12-12', false, day).attention?.label).toBe('Decision open');
  });
  it('marks a passed target, never "late", and a target of today has not passed', () => {
    expect(projectCardFacts({ project: project({ target_date: '2026-06-30' }), progress, overdueDecisions: 0 }, null, '2026-12-12', false, day).target).toEqual({ text: '2026-06-30 (passed)', passed: true });
    expect(projectCardFacts({ project: project({ target_date: '2026-12-12' }), progress, overdueDecisions: 0 }, null, '2026-12-12', false, day).target.passed).toBe(false);
  });
  it('shows the start date only for a duplicate title, falling back to created date', () => {
    expect(projectCardFacts({ project: project(), progress, overdueDecisions: 0 }, null, '2026-12-12', true, day).started).toBe('2026-12-03');
    expect(projectCardFacts({ project: project({ start_date: '2026-12-08' }), progress, overdueDecisions: 0 }, null, '2026-12-12', true, day).started).toBe('2026-12-08');
  });
});

describe('decisionCardFacts', () => {
  const decision = (needed_by: string | null) => ({ needed_by, created_at: '2026-12-09T09:00:00Z' }) as DecisionRow;
  it('is Open or Overdue, with the needed-by date', () => {
    expect(decisionCardFacts(decision(null), false, false, day)).toMatchObject({ status: { label: 'Open' }, neededBy: { text: 'no date' }, started: null });
    expect(decisionCardFacts(decision('2026-12-01'), true, true, day)).toMatchObject({ status: { label: 'Overdue' }, neededBy: { text: '2026-12-01 (overdue)', overdue: true }, started: '2026-12-09' });
  });
});

describe('duplicateCardTitles', () => {
  it('finds titles that repeat, ignoring case and spacing', () => {
    expect([...duplicateCardTitles(['A', ' a ', 'B'])]).toEqual(['a']);
  });
});
