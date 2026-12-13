import { describe, expect, it } from 'vitest';
import type { ElementsHeadRow, RelationshipsHeadRow } from '../../contracts/rows';
import type { CapabilityMapTree } from './layout';
import { buildWholeMap } from './wholeMap';

function el(id: string, name: string, type: 'capability' | 'system', attributes: Record<string, unknown> = {}): ElementsHeadRow {
  return { element_id: id, name, element_type: type, attributes } as unknown as ElementsHeadRow;
}
function supports(system: string, capability: string): RelationshipsHeadRow {
  return { relationship_id: `${system}-${capability}`, relationship_type: 'supports', from_element_id: system, to_element_id: capability, attributes: {} } as unknown as RelationshipsHeadRow;
}

const tree: CapabilityMapTree = {
  l1: [{ capability: el('d1', 'Network', 'capability'), l2: [{ capability: el('c1', 'Switching', 'capability'), l3: [] }, { capability: el('c2', 'Metering', 'capability'), l3: [] }] }],
  orphans: [],
};

describe('buildWholeMap', () => {
  it('tints only the capability with no supporting system, in words, and leaves the supported one plain', () => {
    const systems = new Map([['s1', el('s1', 'SCADA', 'system')]]);
    const map = buildWholeMap(tree, 'metric:supportingSystemCount', [supports('s1', 'c1')], systems, new Set());
    const [column] = map.columns;
    expect(column?.tiles.map((t) => [t.capability.name, t.tone, t.label])).toEqual([
      ['Switching', undefined, undefined],
      ['Metering', 'warn', 'no supporting systems'],
    ]);
    expect(map.problemCount).toBe(1);
    expect(map.legend).toEqual([{ tone: 'warn', label: 'no supporting systems', count: 1 }]);
  });

  it('shows no legend and no tint when nothing is a problem', () => {
    const systems = new Map([['s1', el('s1', 'SCADA', 'system')]]);
    const map = buildWholeMap(tree, 'metric:supportingSystemCount', [supports('s1', 'c1'), supports('s1', 'c2')], systems, new Set());
    expect(map.problemCount).toBe(0);
    expect(map.legend).toEqual([]);
  });

  it('shows nothing at all when colouring is switched off', () => {
    const map = buildWholeMap(tree, 'none', [], new Map(), new Set());
    expect(map.problemCount).toBe(0);
  });

  describe('problems colouring (the default)', () => {
    const now = new Date('2026-12-13T00:00:00Z');
    const edge = (system: string, capability: string, fit?: string): RelationshipsHeadRow => ({ ...supports(system, capability), attributes: fit ? { fitForPurpose: fit } : {} });
    const problemTree: CapabilityMapTree = {
      l1: [
        {
          capability: el('d1', 'Network', 'capability'),
          l2: [
            { capability: el('c1', 'Retired thing', 'capability'), l3: [] },
            { capability: el('c2', 'Nothing here', 'capability'), l3: [] },
            { capability: el('c3', 'Poor fit', 'capability'), l3: [] },
            { capability: el('c4', 'Healthy', 'capability'), l3: [] },
            { capability: el('c5', 'Parent of a gap', 'capability'), l3: [el('c6', 'Leaf gap', 'capability')] },
          ],
        },
      ],
      orphans: [],
    };
    const systems = new Map([
      ['s1', el('s1', 'Old', 'system', { lifecycleStatus: 'retired' })],
      ['s2', el('s2', 'Fine', 'system')],
    ]);
    const edges = [edge('s1', 'c1'), edge('s2', 'c3', 'poor'), edge('s2', 'c4', 'good'), edge('s2', 'c5')];

    it('says one plain word per flagged capability, worst first, and leaves healthy ones plain', () => {
      const map = buildWholeMap(problemTree, 'problems', edges, systems, new Set(), now);
      const [column] = map.columns;
      expect(column?.tiles.map((t) => [t.capability.name, t.tone, t.label])).toEqual([
        ['Retired thing', 'danger', 'System retired'],
        ['Nothing here', 'neutral', 'No system recorded'],
        ['Poor fit', 'warn', 'Weak fit'],
        ['Healthy', undefined, undefined],
        ['Parent of a gap', 'neutral', 'No system recorded'],
      ]);
      expect(map.problemCount).toBe(4);
      expect(map.legend.map((i) => [i.label, i.count])).toEqual([['System retired', 1], ['Weak fit', 1], ['No system recorded', 2]]);
    });

    it('counts the capabilities needing attention on each area header', () => {
      const [column] = buildWholeMap(problemTree, 'problems', edges, systems, new Set(), now).columns;
      expect(column?.label).toBe('4 of 5 need attention');
      const calm = buildWholeMap(problemTree, 'problems', [edge('s2', 'c1'), edge('s2', 'c2'), edge('s2', 'c3', 'good'), edge('s2', 'c4'), edge('s2', 'c5'), edge('s2', 'c6')], systems, new Set(), now);
      expect(calm.columns[0]?.label).toBe('Nothing needs attention');
    });

    it('treats a retiring system with a planned replacement as already being handled, not a problem', () => {
      const retiring = new Map([['s1', el('s1', 'Old', 'system', { plannedEnd: '2026-12-20' })]]);
      const [column] = buildWholeMap(problemTree, 'problems', [edge('s1', 'c1')], retiring, new Set(['s1']), now).columns;
      expect(column?.tiles[0]).toMatchObject({ tone: 'info', label: 'Replacement planned' });
    });
  });
});
