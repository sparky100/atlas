import { describe, expect, it } from 'vitest';
import { openWorkByElement, openWorkStatusLabel, withoutShownWork } from './openWorkTouching';

const base = { thisDecisionId: 'd0', thisProjectId: null as string | null, elementIds: ['cap', 'sys'], projectScope: [], decisionLinks: [], decisionTitles: new Map<string, string>(), changes: [] };

describe('openWorkByElement', () => {
  it('groups open projects, decisions and changes per element, projects first', () => {
    const r = openWorkByElement({
      ...base,
      projectScope: [{ elementId: 'cap', projectId: 'p1', projectTitle: 'Faster quotes', projectStatus: 'active' }],
      decisionLinks: [{ decisionId: 'd1', elementId: 'cap' }],
      decisionTitles: new Map([['d1', 'Which quote tool']]),
      changes: [{ id: 'c1', title: 'Add price book', status: 'draft', touchedElementIds: ['cap', 'sys'] }],
    });
    expect(r.get('cap')?.map((i) => [i.kind, i.title])).toEqual([['project', 'Faster quotes'], ['decision', 'Which quote tool'], ['change', 'Add price book']]);
    expect(r.get('cap')?.map((i) => i.status)).toEqual(['active', 'proposed', 'draft']);
    expect(r.get('sys')?.map((i) => i.kind)).toEqual(['change']);
  });

  it('never lists the decision against itself, or work on elements it does not concern', () => {
    const r = openWorkByElement({
      ...base,
      decisionLinks: [{ decisionId: 'd0', elementId: 'cap' }, { decisionId: 'd2', elementId: 'other' }],
      decisionTitles: new Map([['d0', 'This one'], ['d2', 'Elsewhere']]),
    });
    expect(r.size).toBe(0);
  });

  it('does not list the project the decision sits in', () => {
    const r = openWorkByElement({ ...base, thisProjectId: 'p1', projectScope: [{ elementId: 'cap', projectId: 'p1', projectTitle: 'Mine', projectStatus: 'active' }, { elementId: 'cap', projectId: 'p2', projectTitle: 'Other', projectStatus: 'on_hold' }] });
    expect(r.get('cap')?.map((i) => [i.title, i.status])).toEqual([['Other', 'on_hold']]);
  });

  it('lists a project once even when its scope names the element twice, and skips a decision with no known title', () => {
    const r = openWorkByElement({
      ...base,
      projectScope: [{ elementId: 'cap', projectId: 'p1', projectTitle: 'P', projectStatus: 'active' }, { elementId: 'cap', projectId: 'p1', projectTitle: 'P', projectStatus: 'active' }],
      decisionLinks: [{ decisionId: 'dx', elementId: 'cap' }],
    });
    expect(r.get('cap')).toHaveLength(1);
  });
});

const item = (kind: 'project' | 'decision' | 'change', id: string) => ({ kind, id, title: id, status: 'active' });

describe('openWorkStatusLabel', () => {
  it('names the project, decision and change statuses it shows', () => {
    expect(openWorkStatusLabel('project', 'active')).toBe('Active');
    expect(openWorkStatusLabel('project', 'on_hold')).toBe('On hold');
    expect(openWorkStatusLabel('decision', 'proposed')).toBe('Proposed');
    expect(openWorkStatusLabel('change', 'in_review')).toBe('In review');
    expect(openWorkStatusLabel('project', 'something-new')).toBe('');
  });
});

describe('withoutShownWork', () => {
  it('does not repeat work already named on the capability', () => {
    const above = [item('project', 'p1'), item('decision', 'd1')];
    const systemWork = [item('project', 'p1'), item('decision', 'd1'), item('change', 'c1')];
    expect(withoutShownWork(systemWork, above)).toEqual([item('change', 'c1')]);
  });

  it('leaves work alone when nothing above has loaded, or the check failed', () => {
    const systemWork = [item('project', 'p1')];
    expect(withoutShownWork(systemWork, undefined)).toEqual(systemWork);
    expect(withoutShownWork(systemWork, 'loading')).toEqual(systemWork);
    expect(withoutShownWork('failed', [item('project', 'p1')])).toBe('failed');
  });
});
