import { describe, expect, it } from 'vitest';
import type { ElementType, Json, RelationshipType } from '../../contracts/delta';
import { emptyHead, type Head } from '../../engine/deltas';
import { buildWhereThingsStand, systemNote } from './whereThingsStand';

const NOW = new Date('2026-12-03T00:00:00Z');

type El = [string, ElementType, string, Record<string, Json>?];
type Ed = [string, RelationshipType, string, string, Record<string, Json>?];
function head(elements: El[], edges: Ed[]): Head {
  const h = emptyHead();
  for (const [id, elementType, name, attributes] of elements) h.elements.set(id, { elementType, name, parentId: null, attributes: attributes ?? {}, existsDeltaId: `d-${id}` });
  for (const [id, relationshipType, from, to, attributes] of edges) h.relationships.set(id, { relationshipType, fromElementId: from, toElementId: to, attributes: attributes ?? {}, existsDeltaId: `d-${id}` });
  return h;
}

const elements: El[] = [
  ['cap', 'capability', 'Connection Quotations'],
  ['other', 'capability', 'Network Planning'],
  ['qe', 'system', 'Quote Engine', { plannedEnd: '2027-03-31', criticality: 'high' }],
  ['cp', 'system', 'Customer Portal'],
  ['old', 'system', 'Legacy Quoter'],
  ['pg', 'system', 'Payment Gateway'],
  ['boss', 'actor', 'Head of Connections'],
];
const edges: Ed[] = [
  ['s1', 'supports', 'qe', 'cap', { fitForPurpose: 'poor', fitForPurposeNotes: 'Cannot price embedded generation' }],
  ['s2', 'supports', 'cp', 'cap'],
  ['s3', 'supports', 'old', 'cap', { fitForPurpose: 'good' }],
  ['s4', 'supports', 'qe', 'other', { fitForPurpose: 'good' }],
  ['o1', 'owns', 'boss', 'qe', { role: 'business' }],
  ['f1', 'flows_to', 'qe', 'pg', { description: 'takes payment' }],
];

describe('buildWhereThingsStand', () => {
  it('a concerned capability alone brings all its supporters into scope, with facts and gaps in plain words', () => {
    const r = buildWhereThingsStand(head(elements, edges), ['cap'], NOW);
    const [cap] = r.capabilities;
    expect(cap?.name).toBe('Connection Quotations');
    expect(cap?.systems.map((s) => [s.name, s.inScope])).toEqual([['Customer Portal', true], ['Legacy Quoter', true], ['Quote Engine', true]]);
    const qe = cap?.systems.find((s) => s.name === 'Quote Engine');
    expect(qe).toMatchObject({ fit: 'poor', fitNote: 'Cannot price embedded generation', criticality: 'high', owners: ['Head of Connections (business)'], check: true });
    expect(qe?.alsoSupports.map((c) => c.name)).toEqual(['Network Planning']);
    expect(qe?.notRecorded).toEqual([]);
    const cp = cap?.systems.find((s) => s.name === 'Customer Portal');
    expect(cp?.notRecorded).toEqual(['how well it fits', 'criticality', 'end of support', 'owner']);
    expect(cap?.problems.map((p) => p.kind)).toEqual(['poor-fit', 'fit-unrated']);
    expect(cap?.notRecorded).toEqual(['owner']);
  });

  it('when the decision names some supporters, only those are in scope and the rest are offered separately', () => {
    const r = buildWhereThingsStand(head(elements, edges), ['cap', 'qe', 'cp'], NOW);
    const systems = r.capabilities.find((c) => c.id === 'cap')?.systems ?? [];
    expect(systems.filter((s) => s.inScope).map((s) => s.name)).toEqual(['Customer Portal', 'Quote Engine']);
    expect(systems.find((s) => s.name === 'Legacy Quoter')?.inScope).toBe(false);
    expect([...(r.scopeByCapability.get('cap') ?? [])].sort()).toEqual(['cp', 'qe']);
  });

  it('a concerned system alone is shown under every capability it supports; one that supports none is a visible gap', () => {
    const r = buildWhereThingsStand(head(elements, edges), ['qe', 'pg'], NOW);
    expect(r.capabilities.map((c) => c.name)).toEqual(['Connection Quotations', 'Network Planning']);
    expect(r.systemsWithoutCapability).toEqual([{ id: 'pg', name: 'Payment Gateway' }]);
  });

  it('draws today’s picture with a plain-words marker on a system that needs a check', () => {
    const r = buildWhereThingsStand(head(elements, edges), ['cap'], NOW);
    const qe = r.diagram.find((c) => c.id === 'cap')?.today.systems.find((s) => s.name === 'Quote Engine');
    expect(qe?.note).toBe('Poor fit · Support ends Mar 2027');
    expect(qe?.connections.map((c) => c.appName)).toEqual(['Payment Gateway']);
  });

  it('nothing linked, or a link that no longer resolves, shows nothing and counts the unresolved', () => {
    expect(buildWhereThingsStand(head(elements, edges), [], NOW).capabilities).toEqual([]);
    const r = buildWhereThingsStand(head(elements, edges), ['gone'], NOW);
    expect(r.capabilities).toEqual([]);
    expect(r.unresolved).toBe(1);
  });

  it('leaves out a retired supporter from today but records it, and never reads or shows cost', () => {
    const retired = elements.map((e): El => (e[0] === 'old' ? [e[0], e[1], e[2], { plannedEnd: '2026-01-01' }] : e));
    const r = buildWhereThingsStand(head(retired, edges), ['cap'], NOW);
    expect(r.capabilities[0]?.systems.map((s) => s.name)).not.toContain('Legacy Quoter');
    expect(r.capabilities[0]?.otherSupporters).toEqual([
      { id: 'old', name: 'Legacy Quoter', state: 'retired', from: null, to: new Date('2026-01-01T00:00:00Z') },
    ]);
    expect(JSON.stringify(r)).not.toMatch(/cost/i);
  });

  it('a planned supporter is recorded, is not support today, and is not a gap', () => {
    const planned: El[] = [
      ...elements,
      ['next', 'capability', 'New Settlement'],
      ['hub', 'system', 'Settlement Hub', { introduced: '2027-11-01' }],
    ];
    const withEdge: Ed[] = [...edges, ['s9', 'supports', 'hub', 'next']];
    const r = buildWhereThingsStand(head(planned, withEdge), ['next'], NOW);
    const [cap] = r.capabilities;
    expect(cap?.systems).toEqual([]);
    expect(cap?.otherSupporters).toEqual([
      { id: 'hub', name: 'Settlement Hub', state: 'planned', from: new Date('2027-11-01T00:00:00Z'), to: null },
    ]);
    expect(cap?.problems).toEqual([]);
  });
});

describe('systemNote', () => {
  it('says nothing for a good fit with no near end of support', () => {
    expect(systemNote({ fit: 'good', plannedEnd: null }, NOW)).toBeNull();
    expect(systemNote({ fit: 'good', plannedEnd: new Date('2031-01-01') }, NOW)).toBeNull();
  });
  it('words an unrated fit and an ended support', () => {
    expect(systemNote({ fit: null, plannedEnd: new Date('2026-01-01') }, NOW)).toBe('Fit not rated · Support ended Jan 2026');
  });
});
