import { describe, expect, it } from 'vitest';
import type { ElementsHeadRow, RelationshipsHeadRow } from '../../contracts/rows';
import { systemsLeftSupportingNothing } from './systemsLeftSupportingNothing';

const now = new Date('2026-12-12T00:00:00Z');
const el = (id: string, type: 'system' | 'container' | 'capability' = 'system', attributes: Record<string, unknown> = {}): ElementsHeadRow =>
  ({ element_id: id, element_type: type, name: id.toUpperCase(), parent_id: null, attributes, exists_delta_id: `d-${id}` }) as ElementsHeadRow;
const supports = (id: string, from: string, to: string): RelationshipsHeadRow =>
  ({ relationship_id: id, relationship_type: 'supports', from_element_id: from, to_element_id: to, attributes: {}, exists_delta_id: `d-${id}` }) as unknown as RelationshipsHeadRow;

describe('systemsLeftSupportingNothing', () => {
  it('lists a system whose only supports link is to the capability, and not one that also supports another', () => {
    const only = el('only');
    const both = el('both');
    const links = [supports('r1', 'only', 'cap'), supports('r2', 'both', 'cap'), supports('r3', 'both', 'other')];
    expect(systemsLeftSupportingNothing('cap', [only, both], links, now).map((e) => e.element_id)).toEqual(['only']);
  });

  it('includes a module the same way, and sorts by name', () => {
    const module = el('b-module', 'container');
    const system = el('a-system');
    const links = [supports('r1', 'b-module', 'cap'), supports('r2', 'a-system', 'cap')];
    expect(systemsLeftSupportingNothing('cap', [module, system], links, now).map((e) => e.element_id)).toEqual(['a-system', 'b-module']);
  });

  it('leaves out a system that has already ended, and anything that is not a system or module', () => {
    const ended = el('ended', 'system', { plannedEnd: '2025-01-31' });
    const actor = el('person', 'capability');
    const links = [supports('r1', 'ended', 'cap'), supports('r2', 'person', 'cap')];
    expect(systemsLeftSupportingNothing('cap', [ended, actor], links, now)).toEqual([]);
  });

  it('is empty when nothing supports the capability', () => {
    expect(systemsLeftSupportingNothing('cap', [], [], now)).toEqual([]);
  });
});
