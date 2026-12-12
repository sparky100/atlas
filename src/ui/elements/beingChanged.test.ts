import { describe, expect, it } from 'vitest';
import { beingChangedSummary, buildBeingChanged } from './beingChanged';

const project = { project: { id: 'p1', title: 'Replace billing', status: 'active', start_date: null, target_date: '2027-09-01' }, reasons: ["in the project's scope"] } as never;
const decision = (id: string, status: string, options = 2) => ({ decision: { id, title: `D ${id}`, status }, options: new Array<unknown>(options).fill(null) }) as never;
const change = (id: string, projectId: string | null) => ({ id, title: null, name: `chg-${id}`, status: 'draft', project_id: projectId }) as never;

describe('buildBeingChanged', () => {
  it('orders projects, then decisions, then changes, and counts each', () => {
    const r = buildBeingChanged([project], [decision('d1', 'proposed')], [change('c1', 'p1')], new Map([['p1', 'Replace billing']]));
    expect(r.rows.map((x) => x.group)).toEqual(['project', 'decision', 'change']);
    expect(r.counts).toEqual({ projects: 1, decisions: 1, changes: 1 });
  });
  it('keeps only proposed decisions; chosen and closed ones are history', () => {
    const r = buildBeingChanged([], [decision('a', 'accepted'), decision('b', 'rejected'), decision('c', 'superseded'), decision('d', 'proposed', 3)], [], new Map());
    expect(r.rows).toEqual([{ group: 'decision', id: 'd', title: 'D d', status: 'proposed', optionCount: 3 }]);
  });
  it('names the project a change belongs to, or says none', () => {
    const r = buildBeingChanged([], [], [change('c1', 'p1'), change('c2', null)], new Map([['p1', 'Replace billing']]));
    expect(r.rows.map((x) => (x.group === 'change' ? x.projectTitle : 'x'))).toEqual(['Replace billing', null]);
  });
});

describe('beingChangedSummary', () => {
  it('uses plural and singular and leaves out empty groups', () => {
    expect(beingChangedSummary({ projects: 2, decisions: 1, changes: 1 })).toBe('2 projects · 1 decision · 1 change');
    expect(beingChangedSummary({ projects: 0, decisions: 0, changes: 3 })).toBe('3 changes');
    expect(beingChangedSummary({ projects: 0, decisions: 0, changes: 0 })).toBe('');
  });
});
