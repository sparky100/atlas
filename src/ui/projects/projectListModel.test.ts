import { describe, expect, it } from 'vitest';
import type { UUID } from '../../contracts/delta';
import type { ProjectRow } from '../../db/types';
import {
  buildCardFacts,
  DEFAULT_FILTERS,
  duplicateTitles,
  filterProjects,
  filtersFromParams,
  filtersToParams,
  isOverdue,
  progressLine,
  sortProjects,
  type FilterContext,
  type NamedElement,
  type ProjectListFacts,
} from './projectListModel';

const id = (n: number): UUID => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ME = id(900);
const OTHER = id(901);

function project(n: number, over: Partial<ProjectRow> = {}): ProjectRow {
  return {
    id: id(n),
    org_id: id(1),
    model_id: id(2),
    title: `Project ${String(n)}`,
    purpose: '',
    outcome: '',
    owner_id: OTHER,
    project_manager_id: null,
    project_manager_name: null,
    status: 'active',
    start_date: null,
    target_date: null,
    source_finding_key: null,
    closed_by: null,
    closed_at: null,
    close_reason: null,
    created_by: OTHER,
    created_at: `2026-11-${String(10 + n).padStart(2, '0')}T00:00:00Z`,
    accepted_by: null,
    accepted_at: null,
    ...over,
  };
}

const cap: NamedElement = { id: id(10), name: 'Network Mapping', type: 'capability' };
const sys: NamedElement = { id: id(11), name: 'Smallworld GIS', type: 'system' };
const mod: NamedElement = { id: id(12), name: 'Fault Viewer', type: 'container' };
const actor: NamedElement = { id: id(13), name: 'Planner', type: 'actor' };
const elements = new Map<UUID, NamedElement>([cap, sys, mod, actor].map((e) => [e.id, e]));
const ctx: FilterContext = { userId: ME, canAccept: false, today: '2026-12-03' };

describe('buildCardFacts', () => {
  const p = project(1);
  const facts: ProjectListFacts = {
    scope: [
      { projectId: p.id, elementId: sys.id },
      { projectId: p.id, elementId: cap.id },
      { projectId: p.id, elementId: mod.id },
      { projectId: p.id, elementId: actor.id },
      { projectId: p.id, elementId: id(99) },
    ],
    decisions: [
      { projectId: p.id, status: 'accepted' },
      { projectId: p.id, status: 'proposed' },
      { projectId: p.id, status: 'rejected' },
      { projectId: p.id, status: 'superseded' },
    ],
    changes: [
      { projectId: p.id, status: 'in_review' },
      { projectId: p.id, status: 'draft' },
      { projectId: p.id, status: 'merged' },
      { projectId: p.id, status: 'cancelled' },
    ],
  };
  const card = buildCardFacts([p], facts, elements).get(p.id) ?? expect.fail('no card');

  it('splits capabilities from systems, counts modules as systems, and drops unknown or other elements', () => {
    expect(card.capabilities.map((c) => c.name)).toEqual(['Network Mapping']);
    expect(card.systems.map((s) => s.name)).toEqual(['Fault Viewer', 'Smallworld GIS']);
  });
  it('counts decisions made out of live ones only', () => {
    expect([card.decisionsMade, card.decisionsCounted]).toEqual([1, 2]);
  });
  it('counts changes in progress and merged, leaving cancelled out', () => {
    expect([card.changesInProgress, card.changesMerged]).toEqual([2, 1]);
  });
  it('says it in plain counts', () => {
    expect(progressLine(card)).toBe('1 of 2 decisions made · 2 changes in progress · 1 merged');
    expect(progressLine({ ...card, decisionsMade: 0, decisionsCounted: 0, changesInProgress: 0, changesMerged: 0 })).toBe('no decisions yet · no changes yet');
  });
});

describe('isOverdue', () => {
  it('only for a project in hand with a past target date', () => {
    expect(isOverdue(project(1, { target_date: '2026-12-01' }), '2026-12-03')).toBe(true);
    expect(isOverdue(project(1, { target_date: '2026-12-03' }), '2026-12-03')).toBe(false);
    expect(isOverdue(project(1, { target_date: '2026-12-01', status: 'closed', closed_by: ME, closed_at: 'x' }), '2026-12-03')).toBe(false);
    expect(isOverdue(project(1), '2026-12-03')).toBe(false);
  });
});

describe('filterProjects', () => {
  const projects = [
    project(1, { owner_id: ME, target_date: '2026-12-01' }),
    project(2, { status: 'proposed', title: 'Replace Smallworld GIS' }),
    project(3, { project_manager_id: ME }),
    project(4, { status: 'closed', closed_by: ME, closed_at: 'x' }),
  ];
  const facts: ProjectListFacts = { scope: [{ projectId: id(2), elementId: cap.id }, { projectId: id(3), elementId: sys.id }], decisions: [], changes: [] };
  const cards = buildCardFacts(projects, facts, elements);
  const names = (f: Partial<typeof DEFAULT_FILTERS>, c: FilterContext = ctx) => filterProjects(projects, cards, { ...DEFAULT_FILTERS, ...f }, c).map((p) => p.id);

  it('shows what is in hand by default and nothing hidden by a filter nobody chose', () => {
    expect(names({})).toEqual([id(1), id(2), id(3)]);
  });
  it('Mine is architect, project manager or proposer', () => {
    expect(names({ who: 'mine' })).toEqual([id(1), id(3)]);
  });
  it('Needs me is overdue projects I own, plus proposals only when I can accept', () => {
    expect(names({ who: 'needs_me' })).toEqual([id(1)]);
    expect(names({ who: 'needs_me' }, { ...ctx, canAccept: true })).toEqual([id(1), id(2)]);
  });
  it('status, capability, system and architect narrow the list', () => {
    expect(names({ status: 'closed' })).toEqual([id(4)]);
    expect(names({ status: 'all' })).toHaveLength(4);
    expect(names({ capabilityId: cap.id })).toEqual([id(2)]);
    expect(names({ systemId: sys.id })).toEqual([id(3)]);
    expect(names({ architectId: ME })).toEqual([id(1)]);
  });
  it('search reads title, need, capability and system names, ignoring case', () => {
    expect(names({ query: 'smallworld' })).toEqual([id(2), id(3)]);
    expect(names({ query: 'network mapping' })).toEqual([id(2)]);
    expect(names({ query: 'nothing like this' })).toEqual([]);
  });
});

describe('sortProjects', () => {
  it('soonest target first, undated last, then newest', () => {
    const list = [project(1), project(2, { target_date: '2027-03-31' }), project(3, { target_date: '2026-12-01' }), project(4)];
    expect(sortProjects(list, 'target').map((p) => p.id)).toEqual([id(3), id(2), id(4), id(1)]);
  });
  it('is the same every time for the same input', () => {
    const list = [project(1), project(2), project(3)];
    expect(sortProjects(list, 'title')).toEqual(sortProjects([...list].reverse(), 'title').slice().sort((a, b) => a.title.localeCompare(b.title)));
  });
});

describe('duplicateTitles', () => {
  it('finds titles that appear more than once, ignoring case and spaces', () => {
    const list = [project(1, { title: 'Decide GIS' }), project(2, { title: ' decide gis ' }), project(3)];
    expect([...duplicateTitles(list)]).toEqual(['decide gis']);
  });
});

describe('filters in the URL', () => {
  it('the default list has a plain URL', () => {
    expect(filtersToParams(DEFAULT_FILTERS)).toEqual({});
  });
  it('round-trips and ignores unknown values', () => {
    const f = { ...DEFAULT_FILTERS, who: 'mine' as const, status: 'all' as const, capabilityId: cap.id, query: 'quote', sort: 'title' as const };
    expect(filtersFromParams(new URLSearchParams(filtersToParams(f)))).toEqual(f);
    expect(filtersFromParams(new URLSearchParams('who=everyone&status=weird&sort=x'))).toEqual(DEFAULT_FILTERS);
  });
});
