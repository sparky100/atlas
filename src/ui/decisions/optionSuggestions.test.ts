import { describe, expect, it } from 'vitest';
import { consolidationTarget, findExistingOption, sameIdeaAsExisting, suggestDecisionTitle, suggestOptions, withoutCoveredStartingPoints, withoutExistingOptions } from './optionSuggestions';
import type { EstateSupporter } from './estateUncertainty';

const sys = (name: string, over: Partial<EstateSupporter> = {}): EstateSupporter => ({ name, fit: null, fitNote: null, plannedEnd: null, ...over });

describe('suggestOptions', () => {
  it('suggests extending each system that already supports it, then buy and build', () => {
    const out = suggestOptions(['Billing'], [sys('SAP IS-U'), sys('DUoS Billing Engine')]);
    expect(out.map((o) => o.title)).toEqual(['Configure DUoS Billing Engine', 'Configure SAP IS-U', 'Buy a product', 'Build ourselves']);
    expect(out[0]?.reason).toBe('DUoS Billing Engine already supports Billing.');
  });
  it('always offers buy and build, even when nothing supports it', () => {
    expect(suggestOptions(['Billing'], []).map((o) => o.title)).toEqual(['Buy a product', 'Build ourselves']);
  });
  it('lists a system once and caps how many it names', () => {
    const many = Array.from({ length: 9 }, (_, i) => `System ${String(i)}`);
    expect(suggestOptions(['A'], [...many, 'System 1'].map((n) => sys(n)))).toHaveLength(5 + 2);
  });
});

describe('estate uncertainty', () => {
  const now = new Date('2026-11-26T00:00:00Z');
  const read = (s: EstateSupporter) => suggestOptions(['Connect a new customer'], [s], now)[0];
  it('names what is not recorded and warns when fit is unrated', () => {
    const r = read(sys('CRM'));
    expect(r?.reading?.notRecorded).toEqual(['how well it fits is not rated', 'no end of support is recorded']);
    expect(r?.reading?.check).toBe(true);
    expect(r?.text).toContain('Atlas cannot see capacity or data fit');
  });
  it('shows a rated fit with its note and no warning when fine and no end is near', () => {
    const r = read(sys('CRM', { fit: 'good', fitNote: 'Quotes by hand', plannedEnd: new Date('2031-01-01T00:00:00Z') }));
    expect(r?.reading?.known).toEqual(['fit rated Good: Quotes by hand', 'support ends Jan 2031']);
    expect(r?.reading?.check).toBe(false);
  });
  it('warns on poor fit and on support ending within the stale threshold or already past', () => {
    expect(read(sys('A', { fit: 'poor' }))?.reading?.check).toBe(true);
    expect(read(sys('B', { fit: 'good', plannedEnd: new Date('2027-03-01T00:00:00Z') }))?.reading?.check).toBe(true);
    const past = read(sys('C', { fit: 'good', plannedEnd: new Date('2025-01-01T00:00:00Z') }));
    expect(past?.reading?.known).toContain('support ended Jan 2025');
    expect(past?.reading?.check).toBe(true);
  });
  it('never removes an option, and says plainly that Buy and Build are not checked', () => {
    const out = suggestOptions(['X'], [sys('CRM', { fit: 'poor' })], now);
    expect(out.map((o) => o.approach)).toEqual(['configure', 'buy', 'build']);
    expect(out[1]?.reading).toBeNull();
    expect(out[1]?.text).toContain('We have not checked any product against this need yet.');
    expect(out[2]?.text).toContain('Nothing we use has been checked for it yet');
  });
});

describe('suggestDecisionTitle', () => {
  it('asks about the one system in scope, else the one capability, else leaves it to the person', () => {
    expect(suggestDecisionTitle(['DUoS Billing Engine'], ['Billing'])).toBe('What should we do about DUoS Billing Engine?');
    expect(suggestDecisionTitle([], ['Billing'])).toBe('Options for Billing');
    expect(suggestDecisionTitle(['A', 'B'], ['X', 'Y'])).toBe('');
  });
});

describe('withoutExistingOptions', () => {
  const points = suggestOptions(['Quotes'], [{ name: 'CRM', fit: null, fitNote: null, plannedEnd: null }], new Date('2026-12-05T00:00:00Z'));
  it('keeps every starting point on a decision with no options', () => {
    expect(withoutExistingOptions(points, [])).toHaveLength(points.length);
  });
  it('leaves out one that is already an option, by title or by Buy and Build', () => {
    const left = withoutExistingOptions(points, [{ title: 'Extend CRM to cover this', approach: 'configure' }, { title: 'Build the thing', approach: 'build' }]).map((p) => p.title);
    expect(left).toEqual(['Buy a product']);
  });
  it('treats a product the Designer found ("use") as covering Buy', () => {
    expect(withoutExistingOptions(points, [{ title: 'Use Acme', approach: 'use' }]).map((p) => p.title)).not.toContain('Buy a product');
  });
});

describe('findExistingOption', () => {
  const points = suggestOptions(['Quotes'], [{ name: 'CRM', fit: null, fitNote: null, plannedEnd: null }], new Date('2026-12-05T00:00:00Z'));
  const build = points.find((p) => p.approach === 'build');
  const buy = points.find((p) => p.approach === 'buy');
  if (build === undefined || buy === undefined) throw new Error('the fixture should offer Buy and Build');

  it('matches the option by exact title, whatever its kind', () => {
    const option = { id: 'o1', title: '  build OURSELVES ', approach: null };
    expect(findExistingOption(build, [option])).toBe(option);
  });

  it('matches Buy and Build to another option of the same idea', () => {
    const option = { id: 'o2', title: 'Workday', approach: 'buy' as const };
    expect(findExistingOption(buy, [option])).toBe(option);
  });

  it('treats a Designer product ("use") as the Buy idea, but not as Build', () => {
    const option = { id: 'o3', title: 'Use Acme', approach: 'use' as const };
    expect(findExistingOption(buy, [option])).toBe(option);
    expect(findExistingOption(build, [option])).toBeUndefined();
  });

  it('does not match a different idea with a different name', () => {
    expect(findExistingOption(build, [{ id: 'o4', title: 'Extend CRM to cover this', approach: 'configure' }])).toBeUndefined();
  });
});

describe('sameIdeaAsExisting', () => {
  const existing = [
    { title: 'Buy a product', approach: 'buy' as const },
    { title: 'Extend CRM to cover this', approach: 'configure' as const },
    { title: 'Use Acme', approach: 'use' as const },
  ];
  it('matches the same title whatever the kind', () => {
    expect(sameIdeaAsExisting({ title: '  extend crm TO COVER THIS ', approach: null }, existing)).toBe(true);
  });
  it('treats a generic Buy suggestion as covered by the Buy idea', () => {
    expect(sameIdeaAsExisting({ title: 'Replace with a product', approach: 'buy' }, existing)).toBe(true);
  });
  it('treats a generic Buy as covered by a specific product already in the comparison', () => {
    expect(sameIdeaAsExisting({ title: 'Buy or adopt a new product', approach: 'buy' }, [{ title: 'Use Acme', approach: 'use' }])).toBe(true);
  });
  it('lets a specific product be a new option even when a generic Buy is in the comparison', () => {
    expect(sameIdeaAsExisting({ title: 'Use Salesforce', approach: 'use' }, existing)).toBe(false);
  });
  it('does not match a different Configure with a different name', () => {
    expect(sameIdeaAsExisting({ title: 'Configure CRM for claims', approach: 'configure' }, existing)).toBe(false);
  });
  it('matches a specific Configure to the generic Configure option', () => {
    expect(sameIdeaAsExisting({ title: 'Configure what we run', approach: 'configure' }, [{ title: 'Configure Legacy Safety Reporting Spreadsheet', approach: 'configure' }])).toBe(true);
    expect(sameIdeaAsExisting({ title: 'Configure Legacy Safety Reporting Spreadsheet', approach: 'configure' }, [{ title: 'Configure what we run', approach: 'configure' }])).toBe(true);
  });
  it('matches an old Extend option to a new Configure of the same system', () => {
    expect(sameIdeaAsExisting({ title: 'Configure CRM', approach: 'configure' }, [{ title: 'Extend CRM to cover this', approach: 'configure' }])).toBe(true);
  });
  it('keeps two different systems\' Configure options distinct', () => {
    expect(sameIdeaAsExisting({ title: 'Configure ERP', approach: 'configure' }, [{ title: 'Extend CRM to cover this', approach: 'configure' }])).toBe(false);
  });
});

describe('Keep and tidy up is the same idea as Configure one of the systems', () => {
  const keep = { title: 'Keep and tidy up', approach: 'keep' as const };
  it('treats a Configure starting point as covered by a Keep option, and the reverse', () => {
    expect(sameIdeaAsExisting({ title: 'Configure Wayleave Register', approach: 'configure' }, [keep])).toBe(true);
    expect(sameIdeaAsExisting(keep, [{ title: 'Configure Wayleave Register', approach: 'configure' }])).toBe(true);
  });
  it('does not let Keep cover Buy or Build', () => {
    expect(sameIdeaAsExisting({ title: 'Buy a product', approach: 'buy' }, [keep])).toBe(false);
    expect(sameIdeaAsExisting({ title: 'Build ourselves', approach: 'build' }, [keep])).toBe(false);
  });
  it('hides the Configure starting points once the Designer has drafted a Keep option', () => {
    const points = suggestOptions(['Land, Wayleaves & Consents'], [sys('Wayleave Register')]);
    const left = withoutCoveredStartingPoints(points, [{ approach: 'keep' }]).map((p) => p.approach);
    expect(left).toEqual(['buy', 'build']);
  });
  it('hides the Configure starting points once the Designer has drafted a Configure option, as before', () => {
    const points = suggestOptions(['Land, Wayleaves & Consents'], [sys('Wayleave Register')]);
    expect(withoutCoveredStartingPoints(points, [{ approach: 'configure' }]).map((p) => p.approach)).toEqual(['buy', 'build']);
  });
});

describe('Consolidate onto X starting points', () => {
  const supporter = (name: string): EstateSupporter => ({ name, fit: null, fitNote: null, plannedEnd: null });

  it('offers one per named system, only when the decision names two or more that support the capability, as a Use option that keeps that one', () => {
    const found = suggestOptions(['Run surveys'], [supporter('Survey B'), supporter('Survey A')], new Date(), ['Survey A', 'Survey B']).filter((o) => o.title.startsWith('Consolidate onto '));
    expect(found.map((o) => o.title)).toEqual(['Consolidate onto Survey A', 'Consolidate onto Survey B']);
    expect(found.every((o) => o.approach === 'use')).toBe(true);
    expect(found[0]?.reason).toBe('2 systems support Run surveys. Keep Survey A and move Survey B onto it.');
    expect(found[0]?.text).toContain('only once a change is approved');
  });

  it('offers none for a single supporter, and never replaces Configure, Buy or Build', () => {
    const single = suggestOptions(['Run surveys'], [supporter('Survey A')], new Date(), ['Survey A']);
    expect(single.some((o) => o.title.startsWith('Consolidate'))).toBe(false);
    // Several supporters but the decision names only one (or none): not a consolidation decision, so nothing extra is shown.
    const unnamed = suggestOptions(['Run surveys'], [supporter('Survey A'), supporter('Survey B')], new Date(), ['Survey A']);
    expect(unnamed.some((o) => o.title.startsWith('Consolidate'))).toBe(false);
    expect(suggestOptions(['Run surveys'], [supporter('Survey A'), supporter('Survey B')]).some((o) => o.title.startsWith('Consolidate'))).toBe(false);
    const two = suggestOptions(['Run surveys'], [supporter('Survey A'), supporter('Survey B')], new Date(), ['Survey A', 'Survey B']);
    expect(two.map((o) => o.title)).toEqual(expect.arrayContaining(['Configure Survey A', 'Configure Survey B', 'Buy a product', 'Build ourselves']));
  });

  it('reads the kept system back out of the title', () => {
    expect(consolidationTarget('Consolidate onto Survey A')).toBe('Survey A');
    expect(consolidationTarget('consolidate onto  Survey A ')).toBe('Survey A');
    expect(consolidationTarget('Use Survey A')).toBeNull();
    expect(consolidationTarget('Consolidate onto ')).toBeNull();
  });

  it('two Consolidate options for different systems stay separate ideas', () => {
    const a = { title: 'Consolidate onto Survey A', approach: 'use' as const };
    const b = { title: 'Consolidate onto Survey B', approach: 'use' as const };
    expect(sameIdeaAsExisting(b, [a])).toBe(false);
    expect(sameIdeaAsExisting(a, [a])).toBe(true);
  });
});
