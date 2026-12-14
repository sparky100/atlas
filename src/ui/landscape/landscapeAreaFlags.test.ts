import { describe, expect, it } from 'vitest';
import type { ElementsHeadRow, RelationshipsHeadRow } from '../../contracts/rows';
import { areaFlags, sumFlags, weakFitBySystem, weakFitInArea, weakFitSummary } from './landscapeAreaFlags';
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

describe('weak fit by system', () => {
  const cap = (id: string, name: string) => ({ element_id: id, name }) as unknown as ElementsHeadRow;
  const l1 = new Map([['leaf', cap('lane', 'Records')]]);
  const names = new Map([['leaf', cap('leaf', 'Retention')]]);

  it('lists, for every counted system, the links behind the area count — the same systems, never more or fewer', () => {
    const g = group('lane', [system('a'), system('b'), system('c')]);
    const edges = [supports('a', 'leaf', 'adequate'), supports('a', 'leaf', 'poor'), supports('b', 'leaf', 'good'), supports('c', 'elsewhere', 'poor')];
    const byAdd = weakFitInArea(g, edges, l1, names);
    expect([...byAdd.keys()]).toEqual(['a']);
    expect(byAdd.size).toBe(areaFlags(g, edges, l1, new Set(), now).weakFit);
    expect(byAdd.get('a')?.map((link) => link.fit)).toEqual(['poor', 'adequate']);
    expect(byAdd.get('a')?.[0]?.capabilityName).toBe('Retention');
  });

  it('says the worse rating and names each capability once', () => {
    const links = weakFitInArea(group('lane', [system('a')]), [supports('a', 'leaf', 'adequate')], l1, names).get('a') ?? [];
    expect(weakFitSummary(links)).toEqual({ label: 'Adequate fit', detail: 'Adequate fit for Retention' });
  });

  it('wide screens: every weak link of a system, whatever the area', () => {
    const all = weakFitBySystem([supports('a', 'leaf', 'poor'), supports('a', 'other', 'adequate'), supports('b', 'leaf')], names, l1);
    expect([...all.keys()]).toEqual(['a']);
    expect(all.get('a')).toHaveLength(2);
  });
});
