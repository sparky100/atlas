import { describe, expect, it } from 'vitest';
import type { ElementsHeadRow, RelationshipsHeadRow } from '../contracts/rows';
import { poorFitCapabilityIds } from './healthFindings';
import { computeFindings } from './modelFindings';

// Model rule M2: a module carries its own criticality, planned end and vendor support end, so a critical
// module that is ending or past support is exactly as real a finding as a critical system.
const now = new Date('2026-11-26T00:00:00Z');

function element(id: string, type: 'system' | 'container', attributes: Record<string, unknown>, parent: string | null = null): ElementsHeadRow {
  return { element_id: id, element_type: type, name: id, parent_id: parent, attributes: attributes as ElementsHeadRow['attributes'], exists_delta_id: `d-${id}` };
}

function flagged(findings: ReadonlyMap<string, readonly ElementsHeadRow[]>, key: string): string[] {
  return (findings.get(key) ?? []).map((e) => e.element_id);
}

describe('computeFindings includes modules (Model rule M2)', () => {
  const platform = element('platform', 'system', { kind: 'platform' });
  const endingModule = element('ending-module', 'container', { criticality: 'critical', plannedEnd: '2027-01-31' }, 'platform');
  const unsupportedModule = element('unsupported-module', 'container', { criticality: 'critical', supportEndsAt: '2026-06-30' }, 'platform');
  const calmModule = element('calm-module', 'container', { criticality: 'critical', plannedEnd: '2031-01-31', supportEndsAt: '2031-01-31' }, 'platform');
  const lowModule = element('low-module', 'container', { criticality: 'low', plannedEnd: '2027-01-31', supportEndsAt: '2026-06-30' }, 'platform');
  const snapshot = { elements: [platform, endingModule, unsupportedModule, calmModule, lowModule], relationships: [] };

  it('flags a critical module that ends within a year with no replacement', () => {
    expect(flagged(computeFindings({ snapshot, facts: [], now }), 'critical-exposed')).toEqual(['ending-module']);
  });

  it('flags a critical module past its vendor support end', () => {
    expect(flagged(computeFindings({ snapshot, facts: [], now }), 'critical-support-end')).toEqual(['unsupported-module']);
  });
});

describe('computeFindings poor-fit-systems', () => {
  const sys = (id: string) => element(id, 'system', {});
  const cap = (id: string): ElementsHeadRow => ({ ...element(id, 'system', {}), element_type: 'capability' });
  const link = (id: string, from: string, to: string, fit: string | undefined): RelationshipsHeadRow =>
    ({ relationship_id: id, relationship_type: 'supports', from_element_id: from, to_element_id: to, attributes: (fit === undefined ? {} : { fitForPurpose: fit }), exists_delta_id: `d-${id}` });

  it('flags a system poor for one capability even when it is good for another, and ignores unrated links', () => {
    const snapshot = {
      elements: [sys('mixed'), sys('good'), sys('unrated'), cap('cap-a'), cap('cap-b')],
      relationships: [link('r1', 'mixed', 'cap-a', 'poor'), link('r2', 'mixed', 'cap-b', 'good'), link('r3', 'good', 'cap-a', 'good'), link('r4', 'unrated', 'cap-a', undefined)],
    };
    expect(flagged(computeFindings({ snapshot, facts: [], now }), 'poor-fit-systems')).toEqual(['mixed']);
    expect(poorFitCapabilityIds(snapshot.relationships)).toEqual(new Map([['mixed', ['cap-a']]]));
  });
});

describe('computeFindings: capabilities supported by more than one system', () => {
  const cap = { element_id: 'cap', element_type: 'capability', name: 'Run surveys', parent_id: null, attributes: {}, exists_delta_id: 'd-cap' } as ElementsHeadRow;
  const supports = (id: string, from: string) => ({ relationship_id: id, relationship_type: 'supports', from_element_id: from, to_element_id: 'cap', attributes: {}, exists_delta_id: `d-${id}` }) as unknown as RelationshipsHeadRow;
  const a = element('a', 'system', {});
  const live = [a, element('b', 'system', {})];

  it('flags the capability when two live systems support it', () => {
    const snapshot = { elements: [cap, ...live], relationships: [supports('r1', 'a'), supports('r2', 'b')] };
    expect(flagged(computeFindings({ snapshot, facts: [], now }), 'several-supporters')).toEqual(['cap']);
  });

  it('does not count a system that has already ended', () => {
    const ended = element('b', 'system', { plannedEnd: '2025-01-31' });
    const snapshot = { elements: [cap, a, ended], relationships: [supports('r1', 'a'), supports('r2', 'b')] };
    expect(flagged(computeFindings({ snapshot, facts: [], now }), 'several-supporters')).toEqual([]);
  });
});
