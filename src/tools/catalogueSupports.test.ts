import { describe, expect, it } from 'vitest';
import type { CapabilitySetItem, CapabilitySetOption } from '../contracts/catalogueAdmin';
import { buildPool, chunkCount, chunkPool, currentSectorSets, setLabelText, supportRequest, suggestionsToSupportProposals, wasTurnedDown } from './catalogueSupports';
import { suggestLinksRequestSchema } from './catalogueSuggestLinks';

const set = (id: string, sector: string, version: number, status: CapabilitySetOption['status'] = 'published', title: string | null = null): CapabilitySetOption => ({ id, sector, version, status, title });
const item = (code: string, name: string): CapabilitySetItem => ({ id: `i-${code}`, code, name, parentCode: null, level: 1, order: 1, description: `${name} definition` });
const product = { id: 'p1', product: 'Crew Planner', vendor: 'Acme', summary: 'This product schedules field crews across the network.', claims: ['Acme says it dispatches crews.'] };

describe('currentSectorSets', () => {
  it('keeps one published set per sector, the highest version, and leaves out the general set', () => {
    const out = currentSectorSets([set('a', 'utility', 1), set('b', 'utility', 3), set('c', 'utility', 4, 'draft'), set('d', 'nhs', 2), set('e', 'any_organisation', 9), set('f', 'housing', 1, 'deprecated')]);
    expect(out.map((row) => row.id)).toEqual(['d', 'b']);
  });
});

describe('buildPool and chunkPool', () => {
  const pool = buildPool({
    sectorSets: [{ set: set('s1', 'utility', 2, 'published', 'Utilities'), items: [item('1.1', 'General in a sector'), item('9.1', 'Field scheduling'), item('9.2', 'Outage reporting')] }],
    general: [{ capabilityId: 'g1', code: '2.1', name: 'Finance', definition: 'Money.', level: 1 }],
    generalMapId: 'gm',
  });
  it('puts general capabilities first, skips general codes inside sector sets, and labels each by its set', () => {
    expect(pool.map((row) => `${row.kind}:${row.code}`)).toEqual(['general:2.1', 'sector:9.1', 'sector:9.2']);
    expect(pool[1]?.setLabel).toBe('Utilities, version 2');
    expect(pool[0]?.setLabel).toBe('General capabilities');
  });
  it('leaves general capabilities out when there is no general set', () => {
    expect(buildPool({ sectorSets: [], general: [{ capabilityId: 'g1', code: '2.1', name: 'F', definition: '', level: 1 }], generalMapId: null })).toEqual([]);
  });
  it('cuts the pool into chunks the suggester accepts', () => {
    const sample = pool[1];
    if (sample === undefined) throw new Error('no sample');
    const big = Array.from({ length: 130 }, (_, index) => ({ ...sample, code: `9.${String(index)}` }));
    expect(chunkPool(big).map((chunk) => chunk.length)).toEqual([60, 60, 10]);
    expect(chunkCount(130)).toBe(3);
  });
});

describe('supportRequest and suggestionsToSupportProposals', () => {
  const chunk = buildPool({ sectorSets: [{ set: set('s1', 'utility', 2), items: [item('9.1', 'Field scheduling'), item('9.2', 'Outage reporting')] }, { set: set('s2', 'nhs', 1), items: [item('9.1', 'Bed planning')] }], general: [], generalMapId: null });
  it('uses position codes so codes repeating across sets cannot collide, and the request is one the suggester accepts', () => {
    const request = supportRequest(product, chunk);
    expect(request.capabilities.map((row) => row.code)).toEqual(['c0', 'c1', 'c2']);
    expect(suggestLinksRequestSchema.safeParse(request).success).toBe(true);
  });
  it('uses the product name when it has no summary', () => {
    expect(supportRequest({ ...product, summary: '  ' }, chunk).product.summary).toBe('Crew Planner');
  });
  it('maps answers back by position, keeps the set, and drops codes outside the chunk', () => {
    const out = suggestionsToSupportProposals(product, chunk, [
      { code: 'c2', howItSupports: 'Plans beds.', quote: 'schedules field crews' },
      { code: 'c0', howItSupports: 'Schedules crews.', quote: 'schedules field crews' },
      { code: 'c9', howItSupports: 'Nothing.', quote: 'x' },
      { code: 'bad', howItSupports: 'Nothing.', quote: 'x' },
    ]);
    expect(out.map((row) => `${row.capability.setLabel}|${row.capability.name}`)).toEqual(['nhs, version 1|Bed planning', 'utility, version 2|Field scheduling']);
    expect(new Set(out.map((row) => row.key)).size).toBe(2);
    expect(out[0]?.proposal.origin).toBe('researcher');
    expect(out[0]?.proposal.why).toContain('From the product text: “schedules field crews”');
  });
});

describe('wasTurnedDown', () => {
  it('matches by set and code, or by capability name in any set', () => {
    const rejected = [{ productId: 'p1', mapId: 'm1', code: '9.1', name: 'Field scheduling' }];
    expect(wasTurnedDown('p1', { mapId: 'm1', code: '9.1', name: 'x' }, rejected)).toBe(true);
    expect(wasTurnedDown('p1', { mapId: 'm2', code: '5.5', name: ' field SCHEDULING ' }, rejected)).toBe(true);
    expect(wasTurnedDown('p2', { mapId: 'm1', code: '9.1', name: 'Field scheduling' }, rejected)).toBe(false);
    expect(setLabelText({ sector: 'local_government', title: null, version: 3 })).toBe('local government, version 3');
  });
});
