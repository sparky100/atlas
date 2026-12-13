import { describe, expect, it } from 'vitest';
import type { ElementsHeadRow, RelationshipsHeadRow } from '../../contracts/rows';
import { areaFlags, sumFlags } from './landscapeAreaFlags';
import type { LandscapeGroup } from './landscapeGroups';

const now = new Date('2026-12-13T00:00:00Z');
const system = (id: string, attributes: Record<string, unknown> = {}): ElementsHeadRow => ({ element_id: id, name: id, element_type: 'system', attributes }) as unknown as ElementsHeadRow;
const supports = (from: string, to: string, fit?: string): RelationshipsHeadRow => ({ relationship_id: `${from}-${to}`, relationship_type: 'supports', from_element_id: from, to_element_id: to, attributes: fit ? { fitForPurpose: fit } : {} }) as unknown as RelationshipsHeadRow;
const group = (key: string, systems: ElementsHeadRow[]): LandscapeGroup => ({ key, label: key, region: 'capability', members: systems.map((s) => ({ system: s, usesCount: 0, usedByCount: 0 })), referencedBy: [] }) as unknown as LandscapeGroup;

describe('areaFlags', () => {
  const l1 = new Map([['leaf', { element_id: 'lane' } as ElementsHeadRow]]);

  it('counts retired, retiring and weak-fit systems once each, in the capability map\'s terms', () => {
    const g = group('lane', [system('old', { lifecycleStatus: 'retired' }), system('soon', { plannedEnd: '2027-01-31' }), system('poor'), system('fine')]);
    const flags = areaFlags(g, [supports('poor', 'leaf', 'poor'), supports('fine', 'leaf', 'good')], l1, new Set(), now);
    expect(flags).toEqual({ retired: 1, retiring: 1, weakFit: 1 });
  });

  it('does not count a system a replacement is already retiring', () => {
    const g = group('lane', [system('old', { lifecycleStatus: 'retired' }), system('soon', { plannedEnd: '2027-01-31' })]);
    expect(areaFlags(g, [], l1, new Set(['old', 'soon']), now)).toEqual({ retired: 0, retiring: 0, weakFit: 0 });
  });

  it('only counts a weak fit rated on a link into this area', () => {
    const g = group('lane', [system('a')]);
    expect(areaFlags(g, [supports('a', 'elsewhere', 'poor')], l1, new Set(), now).weakFit).toBe(0);
    expect(areaFlags(g, [supports('a', 'lane', 'adequate')], l1, new Set(), now).weakFit).toBe(1);
  });

  it('sums areas and counts the ones with something flagged', () => {
    expect(sumFlags([{ retired: 1, retiring: 0, weakFit: 1 }, { retired: 0, retiring: 0, weakFit: 0 }, { retired: 0, retiring: 2, weakFit: 0 }])).toEqual({ retired: 1, retiring: 2, weakFit: 1, areas: 2 });
  });
});
