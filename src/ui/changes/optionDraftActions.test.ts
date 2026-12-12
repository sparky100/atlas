import { describe, expect, it } from 'vitest';
import { optionDraftActions, optionDraftLabel } from './optionDraftActions';

const sys = (n: number, name: string) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, name });
const labels = (kind: Parameters<typeof optionDraftActions>[0], concerned: ReturnType<typeof sys>[], supporters: ReturnType<typeof sys>[], caps: string[]) => optionDraftActions(kind, concerned, supporters, caps).map(optionDraftLabel);

describe('optionDraftActions', () => {
  const quote = sys(1, 'Quote Tool');

  it('buy: retire and replace the supporting system, never "extend"', () => {
    expect(labels('buy', [], [quote], ['Connection Quotations'])).toEqual(['Add a new system for Connection Quotations', 'Retire Quote Tool and replace it with a new system']);
  });

  it('use: the same first edit as buy', () => {
    expect(labels('use', [quote], [quote], ['Connection Quotations'])).toEqual(['Retire Quote Tool and replace it with a new system']);
  });

  it('buy: only the system the decision names, not the capability\'s other supporters', () => {
    expect(labels('buy', [quote], [quote, sys(2, 'IS-U')], ['Billing'])).toEqual(['Add a new system for Billing', 'Retire Quote Tool and replace it with a new system']);
  });

  it('buy: Smallworld GIS decision offers only Smallworld GIS, though other systems support the capability', () => {
    const smallworld = sys(3, 'Smallworld GIS');
    const others = [sys(4, 'Utility Network'), sys(5, 'DIgSILENT PowerFactory')];
    expect(labels('buy', [smallworld], [smallworld, ...others], ['Network Mapping'])).toEqual(['Add a new system for Network Mapping', 'Retire Smallworld GIS and replace it with a new system']);
    expect(labels('configure', [smallworld], [smallworld, ...others], ['Network Mapping'])).toEqual(['Extend Smallworld GIS to cover Network Mapping']);
    expect(labels('build', [smallworld], [smallworld, ...others], ['Network Mapping'])).toEqual(['Add a new system for Network Mapping', 'Add a module to Smallworld GIS for Network Mapping', 'Retire Smallworld GIS and replace it with a custom-built app']);
  });

  it('buy: a decision about a capability, naming no system, offers the capability\'s supporters', () => {
    expect(labels('buy', [], [quote, sys(2, 'IS-U')], ['Billing'])).toEqual(['Add a new system for Billing', 'Retire Quote Tool and replace it with a new system', 'Retire IS-U and replace it with a new system']);
  });

  it('configure: extend the supporting system to cover the capability', () => {
    expect(labels('configure', [], [quote], ['Connection Quotations'])).toEqual(['Extend Quote Tool to cover Connection Quotations']);
  });

  it('configure: nothing to extend when the decision names no capability', () => {
    expect(labels('configure', [], [quote], [])).toEqual([]);
  });

  it('build: retire the existing system and replace it with a custom-built app', () => {
    expect(labels('build', [], [quote], ['Connection Quotations'])).toEqual(['Add a new system for Connection Quotations', 'Add a module to Quote Tool for Connection Quotations', 'Retire Quote Tool and replace it with a custom-built app']);
  });

  it('build on a platform we keep: offers a module of that platform, and never one for a module', () => {
    const module = { id: 'm1' as never, name: 'Billing', module: true };
    const actions = optionDraftActions('build', [quote], [], ['C']);
    expect(actions[1]).toMatchObject({ kind: 'add-module', systemId: quote.id, systemName: 'Quote Tool' });
    expect(optionDraftActions('build', [module], [], ['C']).map((a) => a.kind)).toEqual(['create', 'retire-and-replace']);
  });

  it('buy with a named product: the new-system start names the product and says what stays', () => {
    const actions = optionDraftActions('buy', [sys(3, 'Smallworld GIS')], [], ['Network Mapping'], 'Esri ArcGIS Utility Network');
    expect(actions.map(optionDraftLabel)).toEqual(['Add Esri ArcGIS Utility Network as a new system (keeps Smallworld GIS)', 'Retire Smallworld GIS and replace it with Esri ArcGIS Utility Network']);
  });

  it('build: with no existing system known, only the add-a-new-system start is offered', () => {
    expect(labels('build', [], [], ['Connection Quotations'])).toEqual(['Add a new system for Connection Quotations']);
    expect(labels('build', [], [], [])).toEqual(['Add a new system']);
  });

  it('buy and build always offer a new system first, so a new product that replaces nothing is possible', () => {
    expect(optionDraftActions('buy', [quote], [], ['C'])[0]).toMatchObject({ kind: 'create', systemId: null });
    expect(optionDraftActions('build', [quote], [], ['C'])[0]).toMatchObject({ kind: 'create', systemId: null });
    expect(optionDraftActions('use', [quote], [], ['C']).some((a) => a.kind === 'create')).toBe(false);
  });

  it('keep and unknown options get no starter', () => {
    expect(labels('keep', [quote], [quote], ['C'])).toEqual([]);
    expect(labels(null, [quote], [quote], ['C'])).toEqual([]);
  });

  it('caps buy at three', () => {
    const many = [1, 2, 3, 4, 5].map((n) => sys(n, `S${String(n)}`));
    expect(optionDraftActions('buy', many, [], ['C'])).toHaveLength(4);
  });

  it('names the product a Use <product> option carries as the replacement', () => {
    const actions = optionDraftActions('buy', [sys(1, 'Smallworld GIS')], [], ['Network Mapping'], 'Esri ArcGIS Utility Network');
    expect(actions.map(optionDraftLabel)).toEqual(['Add Esri ArcGIS Utility Network as a new system (keeps Smallworld GIS)', 'Retire Smallworld GIS and replace it with Esri ArcGIS Utility Network']);
    expect(actions[1]?.product).toBe('Esri ArcGIS Utility Network');
    expect(optionDraftActions('buy', [sys(1, 'Smallworld GIS')], [], ['Network Mapping']).map(optionDraftLabel)).toEqual(['Add a new system for Network Mapping', 'Retire Smallworld GIS and replace it with a new system']);
  });

  it('modules: a module that only supports the capability is not suggested; one the decision names is, as a module', () => {
    const smallworld = sys(3, 'Smallworld GIS');
    const utilityNetwork = { ...sys(4, 'Utility Network'), module: true };
    expect(labels('buy', [], [smallworld, utilityNetwork], ['Network Mapping'])).toEqual(['Add a new system for Network Mapping', 'Retire Smallworld GIS and replace it with a new system']);
    expect(labels('buy', [utilityNetwork], [smallworld, utilityNetwork], ['Network Mapping'])).toEqual(['Add a new system for Network Mapping', 'Retire the Utility Network module and replace it with a new system']);
    expect(labels('configure', [utilityNetwork], [], ['Network Mapping'])).toEqual(['Extend the Utility Network module to cover Network Mapping']);
  });

  it('buy: a poor fit for one capability offers to remove just that link, before retiring the whole system', () => {
    const appA = sys(6, 'App A');
    const out = optionDraftActions('buy', [appA], [appA], ['Capability X'], null, [appA]);
    expect(out.map(optionDraftLabel)).toEqual(['Add a new system for Capability X', 'Stop App A supporting Capability X (removes only that link)', 'Retire App A and replace it with a new system']);
    expect(out[1]).toMatchObject({ kind: 'stop-using', systemId: appA.id });
  });

  it('keep, configure and no change never offer to remove the link; nor does a system that does not support the capability', () => {
    const appA = sys(6, 'App A');
    for (const kind of ['keep', 'configure', 'no_change'] as const) expect(optionDraftActions(kind, [appA], [appA], ['Capability X'], null, [appA]).some((a) => a.kind === 'stop-using')).toBe(false);
    expect(optionDraftActions('buy', [appA], [appA], ['Capability X']).some((a) => a.kind === 'stop-using')).toBe(false);
  });
});

describe('consolidation: a Use option that keeps one system', () => {
  const a = sys(1, 'Survey A');
  const b = sys(2, 'Survey B');
  const c = sys(3, 'Survey C');

  it('offers "Retire Y and replace it with X" for every other system the decision names, never for X itself', () => {
    const actions = optionDraftActions('use', [a, b, c], [a, b, c], ['Run surveys'], 'Survey A', [], 'Survey A');
    expect(actions.map(optionDraftLabel)).toEqual(['Retire Survey B and replace it with Survey A', 'Retire Survey C and replace it with Survey A']);
    expect(actions.every((x) => x.systemId !== a.id)).toBe(true);
  });

  it('also offers only a link removal for the others when they still serve other capabilities, but never for the kept system', () => {
    const actions = optionDraftActions('use', [a, b], [a, b], ['Run surveys'], 'Survey A', [a, b], 'Survey A');
    expect(actions.map(optionDraftLabel)).toEqual(['Stop Survey B supporting Run surveys (removes only that link)', 'Retire Survey B and replace it with Survey A']);
  });

  it('is unchanged for a Use option that keeps nothing', () => {
    expect(optionDraftActions('use', [a], [a], ['Run surveys'], 'Qualtrics').map(optionDraftLabel)).toEqual(['Retire Survey A and replace it with Qualtrics']);
  });
});
