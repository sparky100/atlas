import { describe, expect, it } from 'vitest';
import type { ElementsHeadRow } from '../../contracts/rows';
import { attachProjectBars, attachSystemProjects, projectsBySystem } from './roadmapProjectBars';
import type { RoadmapBranchEvents } from '../../db/roadmapChangeEvents';
import type { RoadmapGroup } from './roadmapLifecycleRows';

function capability(id: string, parentId: string | null = null): ElementsHeadRow {
  return { element_id: id, element_type: 'capability', name: `Cap ${id}`, parent_id: parentId, attributes: {}, exists_delta_id: `d-${id}` };
}

const capabilitiesById = new Map([capability('connect'), capability('quote', 'connect'), capability('bill')].map((c) => [c.element_id, c]));
const elementHref = (id: string) => `/e/${id}`;
const projectHref = (id: string) => `/p/${id}`;
const project = (id: string, over: Partial<{ status: string; start_date: string | null; target_date: string | null }> = {}) => ({ id, title: `Project ${id}`, status: 'active', start_date: '2026-12-01', target_date: '2027-03-01', ...over });
const emptyGroups: RoadmapGroup[] = [];

describe('attachProjectBars (plan A3)', () => {
  it('puts a project on the level-1 domain of a sub-capability it serves, spanning its own dates', () => {
    const { groups, unplaced } = attachProjectBars(emptyGroups, { projects: [project('p1')], scope: [{ projectId: 'p1', elementId: 'quote' }], capabilitiesById, elementHref, projectHref });
    expect(unplaced).toEqual([]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ key: 'connect', label: 'Cap connect', bars: [] });
    expect(groups[0]?.projectBars).toEqual([{ projectId: 'p1', title: 'Project p1', href: '/p/p1', start: '2026-12-01', target: '2027-03-01', capabilityNames: ['Cap quote'] }]);
  });

  it('shows one project on every domain it serves, and once per domain when it names two capabilities there', () => {
    const { groups } = attachProjectBars(emptyGroups, { projects: [project('p1')], scope: [{ projectId: 'p1', elementId: 'connect' }, { projectId: 'p1', elementId: 'quote' }, { projectId: 'p1', elementId: 'bill' }], capabilitiesById, elementHref, projectHref });
    expect(groups.map((g) => [g.key, g.projectBars?.length])).toEqual([['bill', 1], ['connect', 1]]);
  });

  it('adds project bars to an existing system group without disturbing its systems', () => {
    const existing: RoadmapGroup[] = [{ key: 'connect', label: 'Cap connect', href: '/e/connect', bars: [] }];
    const { groups } = attachProjectBars(existing, { projects: [project('p1')], scope: [{ projectId: 'p1', elementId: 'connect' }], capabilitiesById, elementHref, projectHref });
    expect(groups).toHaveLength(1);
    expect(groups[0]?.projectBars).toHaveLength(1);
  });

  it('lists, rather than hides, a project with no dates or no capability', () => {
    const { groups, unplaced } = attachProjectBars(emptyGroups, {
      projects: [project('nodates', { start_date: null, target_date: null }), project('nocap')],
      scope: [{ projectId: 'nodates', elementId: 'connect' }],
      capabilitiesById,
      elementHref,
      projectHref,
    });
    expect(groups).toEqual([]);
    expect(unplaced.map((u) => [u.projectId, u.reason])).toEqual([['nocap', 'no-capability'], ['nodates', 'no-dates']]);
  });

  it('draws a project with only one date as an open-ended bar', () => {
    const { groups } = attachProjectBars(emptyGroups, { projects: [project('p1', { start_date: null })], scope: [{ projectId: 'p1', elementId: 'connect' }], capabilitiesById, elementHref, projectHref });
    expect(groups[0]?.projectBars?.[0]).toMatchObject({ start: undefined, target: '2027-03-01' });
  });

  it('ignores closed and cancelled projects, and scope that is not a capability', () => {
    const { groups, unplaced } = attachProjectBars(emptyGroups, {
      projects: [project('done', { status: 'closed' }), project('sys')],
      scope: [{ projectId: 'done', elementId: 'connect' }, { projectId: 'sys', elementId: 'some-system' }],
      capabilitiesById,
      elementHref,
      projectHref,
    });
    expect(groups).toEqual([]);
    expect(unplaced.map((u) => u.projectId)).toEqual(['sys']);
  });
});

describe('projectsBySystem (projects on a system row)', () => {
  const ref = (id: string) => ({ id, title: `Project ${id}`, href: `/p/${id}` });
  const open = new Map([ref('p1'), ref('p2')].map((r) => [r.id, r]));
  const branch = (projectId: string | null) => ({ id: 'b1', project_id: projectId }) as unknown as RoadmapBranchEvents['branch'];

  it('counts a system named in an open project\'s scope', () => {
    const result = projectsBySystem(open, [{ projectId: 'p1', elementId: 'sysA' }], []);
    expect(result.get('sysA')).toEqual([ref('p1')]);
  });

  it('counts a system a project\'s change adds, retires or replaces, once per project, in title order', () => {
    const events: RoadmapBranchEvents[] = [
      { branch: branch('p2'), events: [{ kind: 'retire', elementId: 'sysA', elementName: 'A' }] },
      { branch: branch('p1'), events: [{ kind: 'replace', fromSystemId: 'sysA', fromSystemName: 'A', toSystemId: 'sysB', toSystemName: 'B' }] },
      { branch: branch('p1'), events: [{ kind: 'add', elementId: 'sysB', elementName: 'B' }] },
    ];
    const result = projectsBySystem(open, [], events);
    expect(result.get('sysA')?.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(result.get('sysB')?.map((p) => p.id)).toEqual(['p1']);
  });

  it('ignores projects that are not open and changes in no project', () => {
    const result = projectsBySystem(open, [{ projectId: 'closed', elementId: 'sysA' }], [{ branch: branch(null), events: [{ kind: 'add', elementId: 'sysA', elementName: 'A' }] }]);
    expect(result.size).toBe(0);
  });

  it('attachSystemProjects copies the bar, leaving the original unchanged', () => {
    const bar = { systemId: 'sysA', name: 'A', introduced: undefined, plannedEnd: undefined, supportEndsAt: undefined, criticality: undefined, lifecycleStatus: undefined, ownerActorIds: [] };
    const groups: RoadmapGroup[] = [{ key: 'g', label: 'G', href: null, bars: [bar] }];
    const out = attachSystemProjects(groups, new Map([['sysA', [ref('p1')]]]));
    expect(out[0]?.bars[0]?.projects).toEqual([ref('p1')]);
    expect(bar).not.toHaveProperty('projects');
  });
});
