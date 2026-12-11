/**
 * What a project's scope covers, in plain words, read from the live model (Start a project form,
 * proposals/start-project-form). Pure: `WhereThingsStand` in, rows and stakeholders out. Nothing is
 * stored or guessed: key stakeholders are whoever the model records as owning something in scope, so a
 * change of scope changes them (Simon, 2026-12-11).
 */
import type { UUID } from '../../contracts/delta';
import { standMonthYear, type StandCapability, type StandSystem, type WhereThingsStand } from '../decisions/whereThingsStand';
import type { ProjectScopeItem } from './projectModel';

export interface CoverageRow {
  id: UUID;
  name: string;
  kind: 'capability' | 'system';
  /** Plain-words facts, one per line. */
  facts: string[];
  /** A visible gap or warning in words (never a block): no owner, no supporting system, support ending. */
  flags: string[];
}

export interface Stakeholder {
  name: string;
  /** What they own in scope, e.g. "business owner of Health, Safety & Environment". */
  holds: string[];
}

export interface ScopeCoverage {
  rows: CoverageRow[];
  stakeholders: Stakeholder[];
  /** What nobody is recorded as owning, in scope: shown as a gap next to the stakeholders. */
  unowned: string[];
}

const OWNER_LABEL = /^(.*) \((business|technical|service)\)$/;

/** "Dana Reeves (business)" -> who and in which role; an owner with no recorded role has none. */
export function parseOwnerLabel(label: string): { name: string; role: string | null } {
  const m = OWNER_LABEL.exec(label);
  return m === null ? { name: label, role: null } : { name: m[1] ?? label, role: m[2] ?? null };
}

function ownerWords(owners: readonly string[]): string {
  return owners.join(', ');
}

function supportEnd(system: Pick<StandSystem, 'plannedEnd'>, now: Date): string | null {
  if (system.plannedEnd === null) return null;
  return `${system.plannedEnd.getTime() <= now.getTime() ? 'Support ended' : 'Support ends'} ${standMonthYear(system.plannedEnd)}`;
}

function capabilityRow(c: StandCapability): CoverageRow {
  const supporters = c.systems.map((s) => s.name);
  const flags: string[] = [];
  const facts: string[] = [];
  if (supporters.length === 0) flags.push('No active supporting system recorded');
  else facts.push(`Supported today by: ${supporters.join(', ')}`);
  if (c.owners.length === 0) flags.push('Owner: not recorded');
  else facts.push(`Owner: ${ownerWords(c.owners)}`);
  return { id: c.id, name: c.name, kind: 'capability', facts, flags };
}

function systemRow(id: UUID, name: string, stand: WhereThingsStand, now: Date): CoverageRow {
  const supports = stand.capabilities.filter((c) => c.systems.some((s) => s.id === id));
  const found = supports.flatMap((c) => c.systems.filter((s) => s.id === id))[0];
  const facts: string[] = [];
  const flags: string[] = [];
  if (supports.length === 0) flags.push('Supports no capability yet');
  else facts.push(`Supports: ${supports.map((c) => c.name).join(', ')}`);
  if (found !== undefined) {
    if (found.owners.length === 0) flags.push('Owner: not recorded');
    else facts.push(`Owner: ${ownerWords(found.owners)}`);
    const end = supportEnd(found, now);
    if (end !== null) flags.push(end);
  } else {
    flags.push('Owner: not recorded');
  }
  return { id, name, kind: 'system', facts, flags };
}

/** One row per scope item, in the order the person chose them, and the stakeholders the scope implies. */
export function buildScopeCoverage(stand: WhereThingsStand | null, scope: readonly ProjectScopeItem[], now: Date): ScopeCoverage {
  if (stand === null) {
    return { rows: scope.map((s) => ({ id: s.elementId, name: s.name, kind: s.elementType === 'capability' ? 'capability' : 'system', facts: [], flags: [] })), stakeholders: [], unowned: [] };
  }
  const rows: CoverageRow[] = [];
  const byName = new Map<string, Map<string, string[]>>();
  const unowned: string[] = [];
  const hold = (label: string, what: string) => {
    const { name, role } = parseOwnerLabel(label);
    const roles = byName.get(name) ?? new Map<string, string[]>();
    const words = role === null ? 'owner of' : `${role} owner of`;
    roles.set(words, [...(roles.get(words) ?? []), what]);
    byName.set(name, roles);
  };
  for (const item of scope) {
    const capability = stand.capabilities.find((c) => c.id === item.elementId);
    if (capability !== undefined) {
      rows.push(capabilityRow(capability));
      if (capability.owners.length === 0) unowned.push(capability.name);
      for (const o of capability.owners) hold(o, capability.name);
      continue;
    }
    const system = stand.capabilities.flatMap((c) => c.systems).find((s) => s.id === item.elementId);
    const name = system?.name ?? item.name;
    rows.push(systemRow(item.elementId, name, stand, now));
    if (system === undefined || system.owners.length === 0) unowned.push(name);
    else for (const o of system.owners) hold(o, name);
  }
  const stakeholders: Stakeholder[] = [...byName.entries()]
    .map(([name, roles]) => ({ name, holds: [...roles.entries()].map(([words, what]) => `${words} ${[...new Set(what)].join(', ')}`) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { rows, stakeholders, unowned };
}
