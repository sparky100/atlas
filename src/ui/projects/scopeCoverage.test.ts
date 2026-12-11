import { describe, expect, it } from 'vitest';
import type { StandCapability, StandSystem, WhereThingsStand } from '../decisions/whereThingsStand';
import { buildScopeCoverage, parseOwnerLabel } from './scopeCoverage';

const NOW = new Date('2026-12-11T00:00:00Z');

function system(id: string, name: string, over: Partial<StandSystem> = {}): StandSystem {
  return { id, name, inScope: true, fit: null, fitNote: '', criticality: null, plannedEnd: null, owners: [], alsoSupports: [], notRecorded: [], check: false, ...over };
}
function capability(id: string, name: string, systems: StandSystem[], owners: string[] = []): StandCapability {
  return { id, name, problems: [], owners, systems, otherSupporters: [], notRecorded: owners.length === 0 ? ['owner'] : [] };
}
function stand(capabilities: StandCapability[]): WhereThingsStand {
  return { capabilities, systemsWithoutCapability: [], diagram: [], scopeByCapability: new Map(), unresolved: 0 };
}

describe('parseOwnerLabel', () => {
  it('splits a name and a role, and leaves an unroled owner without one', () => {
    expect(parseOwnerLabel('Dana Reeves (business)')).toEqual({ name: 'Dana Reeves', role: 'business' });
    expect(parseOwnerLabel('Ops Team')).toEqual({ name: 'Ops Team', role: null });
    expect(parseOwnerLabel('Sam (Safety) Lead (technical)')).toEqual({ name: 'Sam (Safety) Lead', role: 'technical' });
  });
});

describe('buildScopeCoverage', () => {
  const sheet = system('s1', 'Legacy Spreadsheet', { plannedEnd: new Date('2027-03-01T00:00:00Z') });
  const safetyNet = system('s2', 'SafetyNet', { owners: ['Dana Reeves (technical)'] });
  const hse = capability('c1', 'Health, Safety & Environment', [sheet, safetyNet], ['Dana Reeves (business)']);
  const scope = [
    { elementId: 'c1', name: 'Health, Safety & Environment', elementType: 'capability' as const },
    { elementId: 's1', name: 'Legacy Spreadsheet', elementType: 'system' as const },
  ];

  it('says what each item reaches and keeps the order the person chose', () => {
    const { rows } = buildScopeCoverage(stand([hse]), scope, NOW);
    expect(rows.map((r) => r.name)).toEqual(['Health, Safety & Environment', 'Legacy Spreadsheet']);
    expect(rows[0]?.facts).toEqual(['Supported today by: Legacy Spreadsheet, SafetyNet', 'Owner: Dana Reeves (business)']);
    expect(rows[1]?.facts).toEqual(['Supports: Health, Safety & Environment']);
  });

  it('shows a missing owner and an ending support as visible words, never hides them', () => {
    const { rows, unowned } = buildScopeCoverage(stand([hse]), scope, NOW);
    expect(rows[1]?.flags).toEqual(['Owner: not recorded', 'Support ends Mar 2027']);
    expect(unowned).toEqual(['Legacy Spreadsheet']);
  });

  it('derives stakeholders from ownership: each person once, with what they own in scope', () => {
    const both = [...scope, { elementId: 's2', name: 'SafetyNet', elementType: 'system' as const }];
    const { stakeholders } = buildScopeCoverage(stand([hse]), both, NOW);
    expect(stakeholders).toEqual([{ name: 'Dana Reeves', holds: ['business owner of Health, Safety & Environment', 'technical owner of SafetyNet'] }]);
  });

  it('flags a system that supports no capability and a capability with no supporter', () => {
    const lonely = capability('c2', 'Fleet', []);
    const out = buildScopeCoverage(stand([lonely]), [{ elementId: 'c2', name: 'Fleet', elementType: 'capability' }, { elementId: 'x', name: 'Orphan', elementType: 'system' }], NOW);
    expect(out.rows[0]?.flags).toContain('No active supporting system recorded');
    expect(out.rows[1]?.flags).toContain('Supports no capability yet');
  });

  it('returns names only while the live model is still loading', () => {
    const out = buildScopeCoverage(null, scope, NOW);
    expect(out.rows.map((r) => r.name)).toEqual(['Health, Safety & Environment', 'Legacy Spreadsheet']);
    expect(out.stakeholders).toEqual([]);
  });
});
