import { describe, expect, it } from 'vitest';
import type { Delta } from '../contracts/delta';
import { describeConnection, findConnectedSystems } from './changeConnectedSystems';
import { emptyHead, type ElementRow, type RelationshipRow } from './deltas';

const el = (elementType: ElementRow['elementType'], name: string, parentId: string | null = null): ElementRow => ({ elementType, name, parentId, attributes: {}, existsDeltaId: `c-${name}` });
const rel = (relationshipType: RelationshipRow['relationshipType'], from: string, to: string): RelationshipRow => ({ relationshipType, fromElementId: from, toElementId: to, attributes: {}, existsDeltaId: `r-${from}-${to}` });
const edit = (id: string, elementId: string): Delta => ({ kind: 'element.update', id, elementId, elementType: 'system', attribute: 'name', value: 'n', previousDeltaId: 'x', sourceId: 's', confidence: 1 });
const retract = (id: string, elementId: string): Delta => ({ kind: 'element.retract', id, elementId, elementType: 'system', previousDeltaId: 'x', sourceId: 's', confidence: 1 });

function head() {
  const h = emptyHead();
  h.elements.set('a', el('system', 'Spreadsheet'));
  h.elements.set('p', el('system', 'Ofgem Portal'));
  h.elements.set('q', el('system', 'Analytics'));
  h.elements.set('z', el('system', 'Unrelated'));
  h.relationships.set('r1', rel('flows_to', 'a', 'p'));
  h.relationships.set('r2', rel('flows_to', 'q', 'a'));
  h.relationships.set('r3', rel('uses', 'z', 'p'));
  return h;
}

const addLink = (id: string, from: string, to: string): Delta => ({ kind: 'relationship.create', id, relationshipId: `rel-${id}`, relationshipType: 'uses', fromElementId: from, toElementId: to, attributes: {}, sourceId: 's', confidence: 1 });

describe('findConnectedSystems', () => {
  it('a new link from a system to another lists the other system as a possible impact, not the consumer itself', () => {
    const h = emptyHead();
    h.elements.set('a', el('system', 'Alpha'));
    h.elements.set('g', el('system', 'GIS'));
    h.relationships.set('rel-d1', rel('uses', 'a', 'g'));
    const result = findConnectedSystems([addLink('d1', 'a', 'g')], h, h);
    expect(result.map((c) => c.system.name)).toEqual(['GIS']);
    expect(describeConnection(result[0] as never)).toBe('Is used by Alpha');
  });

  it('lists systems linked to a touched system, both directions, and not systems linked only to something else', () => {
    const h = head();
    const result = findConnectedSystems([edit('d1', 'a')], h, h);
    expect(result.map((c) => `${c.system.name}|${c.direction}`)).toEqual(['Analytics|in', 'Ofgem Portal|out']);
    expect(describeConnection(result[1] as never)).toBe('Receives data from Spreadsheet');
    expect(describeConnection(result[0] as never)).toBe('Sends data to Spreadsheet');
  });

  it('shows who was connected to a system the change removes', () => {
    const asIs = head();
    const toBe = emptyHead();
    toBe.elements.set('p', el('system', 'Ofgem Portal'));
    toBe.elements.set('q', el('system', 'Analytics'));
    toBe.elements.set('z', el('system', 'Unrelated'));
    const result = findConnectedSystems([retract('d1', 'a')], asIs, toBe);
    expect(result.map((c) => c.system.name)).toEqual(['Analytics', 'Ofgem Portal']);
  });

  it('counts a module as its platform and never lists a touched system as merely connected', () => {
    const h = head();
    h.elements.set('m', el('container', 'Module', 'a'));
    h.relationships.set('r4', rel('uses', 'm', 'q'));
    const result = findConnectedSystems([edit('d1', 'm'), edit('d2', 'q')], h, h);
    expect(result.map((c) => c.system.name)).toEqual(['Ofgem Portal']);
  });

  it('reports nothing when the change touches no connected system', () => {
    const h = head();
    h.elements.set('lonely', el('system', 'Lonely'));
    expect(findConnectedSystems([edit('d1', 'lonely')], h, h)).toEqual([]);
  });
});
