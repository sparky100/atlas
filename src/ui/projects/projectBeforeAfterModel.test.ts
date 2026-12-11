import { describe, expect, it } from 'vitest';
import type { ElementType, RelationshipType } from '../../contracts/delta';
import { emptyHead, type Head } from '../../engine/deltas';
import { buildProjectBeforeAfter, capPictureSystems, PICTURE_SYSTEM_CAP, splitBySystemScope } from './projectBeforeAfterModel';

const NOW = new Date('2026-11-19T00:00:00Z');

function head(spec: { elements: [string, ElementType, string][]; edges: [string, RelationshipType, string, string, Record<string, string>?][] }): Head {
  const h = emptyHead();
  for (const [id, elementType, name] of spec.elements) h.elements.set(id, { elementType, name, parentId: null, attributes: {}, existsDeltaId: `d-${id}` });
  for (const [id, relationshipType, from, to, attributes] of spec.edges) h.relationships.set(id, { relationshipType, fromElementId: from, toElementId: to, attributes: attributes ?? {}, existsDeltaId: `d-${id}` });
  return h;
}

const base = {
  elements: [
    ['cap', 'capability', 'Billing'],
    ['old', 'system', 'Old Billing'],
    ['crm', 'system', 'CRM'],
    ['bank', 'system', 'Bank Feed'],
  ] as [string, ElementType, string][],
  edges: [
    ['s1', 'supports', 'old', 'cap'],
    ['f1', 'flows_to', 'old', 'crm', { description: 'sends invoices' }],
  ] as [string, RelationshipType, string, string, Record<string, string>?][],
};

describe('buildProjectBeforeAfter', () => {
  it('lists today’s supporters with their connected apps, and says when nothing supports a capability', () => {
    const today = head(base);
    const [capability] = buildProjectBeforeAfter(today, [], [{ id: 'cap', name: 'Billing' }], NOW);
    expect(capability?.today.systems.map((s) => s.name)).toEqual(['Old Billing']);
    expect(capability?.today.systems[0]?.connections.map((c) => [c.appName, c.label])).toEqual([['CRM', 'sends invoices ⇢']]);
    expect(capability?.after).toEqual([]);

    const [empty] = buildProjectBeforeAfter(head({ elements: [['cap', 'capability', 'Billing']], edges: [] }), [], [{ id: 'cap', name: 'Billing' }], NOW);
    expect(empty?.today.systems).toEqual([]);
  });

  it('after a change: a replacement is new, the replaced system ends, and rewired apps are marked', () => {
    const today = head(base);
    const toBe = head({
      elements: [...base.elements, ['new', 'system', 'New Billing']],
      edges: [
        ['s2', 'supports', 'new', 'cap'],
        ['f2', 'flows_to', 'new', 'crm', { description: 'sends invoices' }],
        ['f3', 'flows_to', 'bank', 'new', { description: 'pays into' }],
      ],
    });
    const [capability] = buildProjectBeforeAfter(today, [{ id: 'chg', title: 'Replace billing', head: toBe }], [{ id: 'cap', name: 'Billing' }], NOW);
    const after = capability?.after[0];
    expect(after?.title).toBe('After: Replace billing');
    expect(after?.systems.map((s) => [s.name, s.mark])).toEqual([['New Billing', 'new'], ['Old Billing', 'ends']]);
    expect(after?.systems[0]?.connections.map((c) => [c.appName, c.mark])).toEqual([['Bank Feed', 'new'], ['CRM', 'new']]);
  });

  it('marks a connection that disappears or appears on a system that stays', () => {
    const today = head(base);
    const toBe = head({
      elements: base.elements,
      edges: [
        ['s1', 'supports', 'old', 'cap'],
        ['f3', 'flows_to', 'bank', 'old', { description: 'pays into' }],
      ],
    });
    const [capability] = buildProjectBeforeAfter(today, [{ id: 'chg', title: 'Rewire', head: toBe }], [{ id: 'cap', name: 'Billing' }], NOW);
    const system = capability?.after[0]?.systems[0];
    expect(system?.mark).toBe('same');
    expect(system?.connections.map((c) => [c.appName, c.mark])).toEqual([['Bank Feed', 'new'], ['CRM', 'ends']]);
  });
});

describe('replacement, retirement and moved connections', () => {
  const elements = [...base.elements, ['new', 'system', 'New Billing']] as [string, ElementType, string][];
  const withEnd = (end: string): Head => {
    const h = head({
      elements,
      edges: [
        ['s1', 'supports', 'old', 'cap'],
        ['s2', 'supports', 'new', 'cap'],
        ['f2', 'flows_to', 'new', 'crm', { description: 'sends invoices' }],
        ['r1', 'replaces', 'new', 'old'],
      ],
    });
    const oldRow = h.elements.get('old');
    if (oldRow) oldRow.attributes = { plannedEnd: end };
    return h;
  };

  it('says a system stays today but is replaced by another on a date, and that the other replaces it', () => {
    const [capability] = buildProjectBeforeAfter(head(base), [{ id: 'chg', title: 'Buy', head: withEnd('2028-03-28') }], [{ id: 'cap', name: 'Billing' }], NOW);
    const systems = capability?.after[0]?.systems ?? [];
    const old = systems.find((s) => s.id === 'old');
    const added = systems.find((s) => s.id === 'new');
    expect(old?.mark).toBe('same');
    expect(old?.retiring).toBe('Replaced by New Billing on 28 March 2028');
    expect(old?.replacedById).toBe('new');
    expect(added?.replaces).toBe('Replaces Old Billing');
  });

  it('pairs a connection that ends on one system and starts on another as a move, and does not also list it as ending', () => {
    const [capability] = buildProjectBeforeAfter(
      head(base),
      [{ id: 'chg', title: 'Buy', head: head({ elements, edges: [['s1', 'supports', 'old', 'cap'], ['s2', 'supports', 'new', 'cap'], ['f2', 'flows_to', 'new', 'crm', { description: 'sends invoices' }]] }) }],
      [{ id: 'cap', name: 'Billing' }],
      NOW,
    );
    const systems = capability?.after[0]?.systems ?? [];
    expect(systems.find((s) => s.id === 'new')?.connections[0]?.movedFrom).toBe('Old Billing');
    expect(systems.find((s) => s.id === 'old')?.connections).toEqual([]);
  });

  it('says only "Retiring <date>" when the option sets an end date and names no replacement, and nothing when the date was already there', () => {
    const noLink = head({ elements: base.elements, edges: base.edges });
    const row = noLink.elements.get('old');
    if (row) row.attributes = { plannedEnd: '2028-03-28' };
    const [capability] = buildProjectBeforeAfter(head(base), [{ id: 'chg', title: 'Date', head: noLink }], [{ id: 'cap', name: 'Billing' }], NOW);
    expect(capability?.after[0]?.systems[0]?.retiring).toBe('Retiring 28 March 2028');
    const [again] = buildProjectBeforeAfter(noLink, [{ id: 'chg', title: 'Nothing', head: noLink }], [{ id: 'cap', name: 'Billing' }], NOW);
    expect(again?.after[0]?.systems[0]?.retiring).toBeUndefined();
  });

  it('keeps a retiring system in the project group, not among "other systems"', () => {
    const { inProject } = splitBySystemScope([{ id: 'a', name: 'a', mark: 'same', retiring: 'Retiring 28 March 2028', connections: [] }], new Set());
    expect(inProject).toHaveLength(1);
  });
});

describe('splitBySystemScope', () => {
  const sys = (id: string, mark: 'same' | 'new' | 'ends' = 'same') => ({ id, name: id, mark, connections: [] });
  it('keeps scope systems and changed systems in the project, and sets other supporters apart', () => {
    const { inProject, alsoSupports } = splitBySystemScope([sys('a'), sys('b'), sys('c', 'new'), sys('d', 'ends')], new Set(['a']));
    expect(inProject.map((s) => s.id)).toEqual(['a', 'c', 'd']);
    expect(alsoSupports.map((s) => s.id)).toEqual(['b']);
  });
  it('treats every supporter as "also supports" when no system is in scope', () => {
    const { inProject, alsoSupports } = splitBySystemScope([sys('a'), sys('b')], new Set());
    expect(inProject).toEqual([]);
    expect(alsoSupports).toHaveLength(2);
  });
});

describe('capPictureSystems', () => {
  const sys = (id: string, note?: string) => (note === undefined ? { id } : { id, note });

  it('draws everything up to the cap, in the given order', () => {
    const systems = [sys('a'), sys('b', 'Poor fit')];
    expect(capPictureSystems(systems, 2).map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('beyond the cap, draws the systems with a problem first, then the rest in order', () => {
    const systems = [sys('a'), sys('b'), sys('c', 'Poor fit'), sys('d'), sys('e', 'Fit not rated')];
    expect(capPictureSystems(systems, 3).map((s) => s.id)).toEqual(['c', 'e', 'a']);
  });

  it('keeps the first problems when more systems have one than the cap allows', () => {
    const systems = [sys('a', 'x'), sys('b', 'y'), sys('c', 'z')];
    expect(capPictureSystems(systems, 2).map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('defaults to PICTURE_SYSTEM_CAP and never changes its input', () => {
    const systems = Array.from({ length: PICTURE_SYSTEM_CAP + 3 }, (_, i) => sys(`s${String(i)}`));
    expect(capPictureSystems(systems)).toHaveLength(PICTURE_SYSTEM_CAP);
    expect(systems).toHaveLength(PICTURE_SYSTEM_CAP + 3);
  });
});
