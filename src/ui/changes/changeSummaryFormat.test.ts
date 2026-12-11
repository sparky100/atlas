import { describe, expect, it } from 'vitest';
import type { Delta } from '../../contracts/delta';
import { describeDelta } from './changeSummaryFormat';

describe('describeDelta', () => {
  it('describes each delta kind on one line', () => {
    const cases: { delta: Delta; expected: string }[] = [
      {
        delta: { kind: 'element.create', id: 'd', elementId: 'e', elementType: 'system', name: 'Housing Options', parentId: null, attributes: { lifecycleStatus: 'active', isExternal: false }, sourceId: 's', confidence: 1 },
        expected: 'Created — "Housing Options"',
      },
      { delta: { kind: 'element.update', id: 'd', elementId: 'e', elementType: 'system', attribute: 'vendor', value: 'Acme', previousDeltaId: 'p', sourceId: 's', confidence: 1 }, expected: 'vendor → Acme' },
      { delta: { kind: 'element.update', id: 'd', elementId: 'e', elementType: 'system', attribute: 'isExternal', value: true, previousDeltaId: 'p', sourceId: 's', confidence: 1 }, expected: 'isExternal → true' },
      { delta: { kind: 'element.retract', id: 'd', elementId: 'e', elementType: 'system', previousDeltaId: 'p', sourceId: 's', confidence: 1 }, expected: 'Retracted' },
      { delta: { kind: 'element.restore', id: 'd', elementId: 'e', elementType: 'system', previousDeltaId: 'p', sourceId: 's', confidence: 1 }, expected: 'Restored' },
      { delta: { kind: 'relationship.create', id: 'd', relationshipId: 'r', relationshipType: 'uses', fromElementId: 'a', toElementId: 'b', attributes: {}, sourceId: 's', confidence: 1 }, expected: 'Created (uses)' },
      { delta: { kind: 'relationship.retract', id: 'd', relationshipId: 'r', relationshipType: 'uses', previousDeltaId: 'p', sourceId: 's', confidence: 1 }, expected: 'Retracted' },
    ];
    for (const { delta, expected } of cases) {
      expect(describeDelta(delta)).toBe(expected);
    }
  });
});

import { describeDeltaSentence } from './changeSummaryFormat';

describe('describeDeltaSentence', () => {
  const base = { id: 'd', sourceId: 's', confidence: 1 };
  it('reads each edit as a plain sentence', () => {
    expect(describeDeltaSentence({ ...base, kind: 'element.create', elementId: 'e', elementType: 'system', name: 'New system', parentId: null, attributes: { lifecycleStatus: 'active', isExternal: false } }, { subjectName: 'New system' })).toBe('New system is added as a new system.');
    expect(describeDeltaSentence({ ...base, kind: 'element.update', elementId: 'e', elementType: 'system', attribute: 'plannedEnd', value: '2028-03-28', previousDeltaId: 'p' }, { subjectName: 'Legacy Spreadsheet' })).toBe('Legacy Spreadsheet will be retired on 28 March 2028.');
    expect(describeDeltaSentence({ ...base, kind: 'relationship.create', relationshipId: 'r', relationshipType: 'replaces', fromElementId: 'a', toElementId: 'b', attributes: {} }, { subjectName: 'x', fromName: 'New system', toName: 'Legacy Spreadsheet' })).toBe('New system replaces Legacy Spreadsheet.');
    expect(describeDeltaSentence({ ...base, kind: 'relationship.create', relationshipId: 'r', relationshipType: 'supports', fromElementId: 'a', toElementId: 'b', attributes: {} } as Delta, { subjectName: 'x', fromName: 'New system', toName: 'Health, Safety & Environment' })).toBe('New system supports Health, Safety & Environment.');
    expect(describeDeltaSentence({ ...base, kind: 'element.retract', elementId: 'e', elementType: 'system', previousDeltaId: 'p' }, { subjectName: 'Old' })).toBe('Old is retired.');
  });
});
