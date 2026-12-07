import { describe, expect, it } from 'vitest';
import type { ElementsHeadRow } from '../../contracts/rows';
import type { CapabilityTileData } from '../../db/modelHome';
import type { DecisionRow } from '../../db/types';
import { computeTileInHand, isNothingInHand, NOTHING_IN_HAND } from './tileInHand';

function capability(id: string, parentId: string | null = null): ElementsHeadRow {
  return { element_id: id, element_type: 'capability', name: id, parent_id: parentId, attributes: {}, exists_delta_id: `delta-${id}` };
}

function system(id: string): ElementsHeadRow {
  return { element_id: id, element_type: 'system', name: id, parent_id: null, attributes: {}, exists_delta_id: `delta-${id}` };
}

function tile(id: string, overrides: Partial<CapabilityTileData> = {}): CapabilityTileData {
  return {
    capability: capability(id),
    supportingSystems: [],
    exposedSystems: [],
    tone: 'warn',
    supportedCapabilityCount: 0,
    totalCapabilityCount: 0,
    isOwned: false,
    fitForPurpose: null,
    weakFitCapabilities: [],
    adequateFitCount: 0,
    weakFitAllReplacementPlanned: false,
    importance: null,
    ...overrides,
  };
}

function decision(id: string, overrides: Partial<DecisionRow> = {}): DecisionRow {
  return {
    id,
    org_id: 'o',
    model_id: 'm',
    title: `Decision ${id}`,
    statement: '',
    status: 'proposed',
    owner_id: 'u',
    needed_by: null,
    source_finding_key: null,
    ai_draft_agent: null,
    ai_drafted_at: null,
    ai_draft_edited: false,
    lens_map_url: null,
    decided_by: null,
    decided_at: null,
    cancel_reason: null,
    reconsider_if: null, review_by: null, stay_risk: '', stay_reason: '', baseline_option_id: null, baseline_branch_id: null, chosen_option_id: null, follows_option_id: null, branch_id: null, outcome: '',
    superseded_decision_id: null,
    project_id: null,
    created_by: 'u',
    created_at: '2026-10-01T00:00:00Z',
    ...overrides,
  };
}

// Revenues (L1) > Billing (L2) > Invoicing (L3); Waste (L1) on its own.

describe('computeTileInHand', () => {
  it('names a project scoped to the tile itself, on that tile only, and it covers the tile as a whole', () => {
    const tiles = [tile('revenues'), tile('waste')];
    const result = computeTileInHand(tiles, [{ elementId: 'revenues', projectId: 'p1', projectTitle: 'Revenues replacement', projectStatus: 'active' }], [], []);
    expect(result.get('revenues')?.projects).toEqual([{ id: 'p1', title: 'Revenues replacement' }]);
    expect(result.get('revenues')?.capabilityCovered).toBe(true);
    expect(result.get('revenues')?.fitCovered).toBe(true);
    expect(isNothingInHand(result.get('waste') ?? NOTHING_IN_HAND)).toBe(true);
  });

  it('ignores work on an unrelated capability under the same domain: its systems keep their actions and the tile says nothing is in hand', () => {
    const duos = system('duos');
    const tiles = [tile('revenues', { exposedSystems: [duos], supportingSystems: [duos] })];
    const decisions = [decision('d-quote', { title: 'TEST connect a new customer' })];
    const supports = [{ from_element_id: 'duos', to_element_id: 'billing' }];
    const result = computeTileInHand(tiles, [], [{ decisionId: 'd-quote', elementId: 'quotations' }], decisions, supports);
    const inHand = result.get('revenues') ?? NOTHING_IN_HAND;
    expect(isNothingInHand(inHand)).toBe(true);
    expect(inHand.capabilityCovered).toBe(false);
    expect(inHand.systemsInHand.size).toBe(0);
  });

  it("covers an exposed system's row when work names a capability that system supports", () => {
    const duos = system('duos');
    const other = system('other');
    const tiles = [tile('revenues', { exposedSystems: [duos, other], supportingSystems: [duos, other] })];
    const supports = [
      { from_element_id: 'duos', to_element_id: 'billing' },
      { from_element_id: 'other', to_element_id: 'invoicing' },
    ];
    const result = computeTileInHand(tiles, [], [{ decisionId: 'd', elementId: 'billing' }], [decision('d')], supports);
    expect([...(result.get('revenues')?.systemsInHand ?? [])]).toEqual(['duos']);
    expect(result.get('revenues')?.capabilityCovered).toBe(false);
  });

  it('covers fit concerns only when every weak-fit capability is named', () => {
    const weak = (id: string) => ({ capability: capability(id), rating: 'poor' as const });
    const tiles = [tile('revenues', { weakFitCapabilities: [weak('billing'), weak('invoicing')] })];
    const one = computeTileInHand(tiles, [], [{ decisionId: 'd', elementId: 'billing' }], [decision('d')]);
    expect(one.get('revenues')?.fitCovered).toBe(false);
    const both = computeTileInHand(tiles, [], [{ decisionId: 'd', elementId: 'billing' }, { decisionId: 'd', elementId: 'invoicing' }], [decision('d')]);
    expect(both.get('revenues')?.fitCovered).toBe(true);
  });

  it("names a project scoped to a system the tile is exposed by, but not one scoped to a merely supporting system", () => {
    const northgate = system('northgate');
    const sap = system('sap');
    const tiles = [tile('revenues', { exposedSystems: [northgate], supportingSystems: [northgate, sap] })];
    const result = computeTileInHand(
      tiles,
      [
        { elementId: 'northgate', projectId: 'p-replace', projectTitle: 'Replace Northgate', projectStatus: 'active' },
        { elementId: 'sap', projectId: 'p-sap', projectTitle: 'SAP upgrade', projectStatus: 'active' },
      ],
      [],
      [],
    );
    expect(result.get('revenues')?.projects.map((p) => p.id)).toEqual(['p-replace']);
    // Named through a system, so it covers that system's row only.
    expect([...(result.get('revenues')?.systemsInHand ?? [])]).toEqual(['northgate']);
    expect(result.get('revenues')?.capabilityCovered).toBe(false);
  });

  it('records each exposed system a project names separately — one covered system never stands for another', () => {
    const a = system('sys-a');
    const b = system('sys-b');
    const tiles = [tile('revenues', { exposedSystems: [a, b], supportingSystems: [a, b] })];
    const result = computeTileInHand(tiles, [{ elementId: 'sys-a', projectId: 'p-a', projectTitle: 'Replace A', projectStatus: 'active' }], [], []);
    expect(result.get('revenues')?.systemsInHand.has('sys-a')).toBe(true);
    expect(result.get('revenues')?.systemsInHand.has('sys-b')).toBe(false);
    expect(result.get('revenues')?.capabilityCovered).toBe(false);
  });

  it('counts an open decision linked to the tile capability as covering the tile, not just a system row', () => {
    const tiles = [tile('revenues', { exposedSystems: [system('sys-a')] })];
    const decisions = [decision('d-cap', { title: 'Retire the billing stack?' })];
    const result = computeTileInHand(tiles, [], [{ decisionId: 'd-cap', elementId: 'revenues' }], decisions);
    expect(result.get('revenues')?.capabilityCovered).toBe(true);
    expect(result.get('revenues')?.systemsInHand.size).toBe(0);
  });

  it('names an open decision linked to the tile; a decided or cancelled one never', () => {
    const tiles = [tile('revenues')];
    const decisions = [decision('d-open', { title: 'Replace or upgrade?' }), decision('d-done', { status: 'accepted' }), decision('d-cancelled', { status: 'rejected' })];
    const links = [
      { decisionId: 'd-open', elementId: 'revenues' },
      { decisionId: 'd-done', elementId: 'revenues' },
      { decisionId: 'd-cancelled', elementId: 'revenues' },
    ];
    expect(computeTileInHand(tiles, [], links, decisions).get('revenues')?.decisions).toEqual([{ id: 'd-open', title: 'Replace or upgrade?' }]);
  });

  it("shows a decision that belongs to a project already named on the tile through that project, not twice", () => {
    const tiles = [tile('revenues')];
    const decisions = [decision('d-in-project', { project_id: 'p1' }), decision('d-elsewhere', { project_id: 'p-other' })];
    const result = computeTileInHand(
      tiles,
      [{ elementId: 'revenues', projectId: 'p1', projectTitle: 'Revenues replacement', projectStatus: 'active' }],
      [
        { decisionId: 'd-in-project', elementId: 'revenues' },
        { decisionId: 'd-elsewhere', elementId: 'revenues' },
      ],
      decisions,
    );
    expect(result.get('revenues')?.projects.map((p) => p.id)).toEqual(['p1']);
    expect(result.get('revenues')?.decisions.map((d) => d.id)).toEqual(['d-elsewhere']);
  });

  it('names a project once however many of its scope links fall on the same tile', () => {
    const tiles = [tile('revenues')];
    const scope = [
      { elementId: 'revenues', projectId: 'p1', projectTitle: 'Revenues replacement', projectStatus: 'active' },
      { elementId: 'revenues', projectId: 'p1', projectTitle: 'Revenues replacement', projectStatus: 'active' },
    ];
    expect(computeTileInHand(tiles, scope, [], []).get('revenues')?.projects).toHaveLength(1);
  });

  it('every tile gets an entry — nothing in hand when nothing names it', () => {
    const result = computeTileInHand([tile('revenues'), tile('waste')], [], [], []);
    expect([...result.keys()].sort()).toEqual(['revenues', 'waste']);
    for (const inHand of result.values()) expect(isNothingInHand(inHand)).toBe(true);
    expect([...(result.get('revenues')?.systemsInHand ?? [])]).toEqual([]);
    expect(result.get('revenues')?.capabilityCovered).toBe(false);
  });
});
