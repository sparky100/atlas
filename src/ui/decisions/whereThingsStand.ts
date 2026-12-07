/**
 * "Where things stand today" on a decision page: what the live model already
 * records about the capabilities and systems the decision concerns, and what it
 * does not. Every line is read from the live model (a fold of main) and stored
 * nowhere; there is no AI and no cost figure (Simon, 2026-12-03).
 *
 * Scope: a concerned capability is shown with its supporters; a concerned system
 * is shown under each capability it supports. When a decision names no supporter
 * of a capability, all of its supporters count as in scope; otherwise only the
 * named ones do, and the rest are offered behind "Show other systems".
 */
import type { UUID } from '../../contracts/delta';
import { isSystemLike } from '../../contracts/elementKinds';
import { monthsUntil, STALE_AFTER_MONTHS } from '../../contracts/thresholds';
import type { Head } from '../../engine/deltas';
import { attributesRecord } from '../../engine/elementRead/attributesRecord';
import { edgesInForce, fitForPurposeOf, introducedOf, lifecycleStateOf, plannedEndOf } from '../../engine/elementRead/fitAndExposure';
import { FIT_FOR_PURPOSE_ORDER } from '../../engine/elementRead/fitForPurpose';
import { ownersByRole } from '../../engine/elementRead/ownersByRole';
import { moduleDisplayNameFromMap } from '../elements/moduleDisplayName';
import { buildProjectBeforeAfter, viewOf, type BeforeAfterCapability } from '../projects/projectBeforeAfterModel';
import { capabilityProblems, type CapabilityProblem } from '../elements/capabilityProblems';

export interface StandSystem {
  id: UUID;
  name: string;
  /** Named by the decision (or the decision names none of this capability's supporters). */
  inScope: boolean;
  /** Worst fit rating on the supports link to this capability; `null` = not rated. */
  fit: 'poor' | 'adequate' | 'good' | 'excellent' | null;
  fitNote: string;
  criticality: string | null;
  plannedEnd: Date | null;
  /** Business, technical and other owners as "Name (role)". */
  owners: string[];
  /** Other capabilities it supports, by name. */
  alsoSupports: { id: UUID; name: string }[];
  /** Plain words for what the model does not hold. */
  notRecorded: string[];
  /** A warning, never a block: poor or unrated fit, or support ends soon. */
  check: boolean;
}

/** A supporter that is recorded but not active today. Kept apart from `systems` so "today" stays honest. */
export interface OtherSupporter {
  id: UUID;
  name: string;
  state: 'planned' | 'retired';
  /** When it is planned to start (planned) or when it ended (retired), when recorded. */
  from: Date | null;
  to: Date | null;
}

export interface StandCapability {
  id: UUID;
  name: string;
  problems: CapabilityProblem[];
  owners: string[];
  /** Active today only. See `otherSupporters` for recorded but not yet or no longer active. */
  systems: StandSystem[];
  otherSupporters: OtherSupporter[];
  notRecorded: string[];
}

export interface WhereThingsStand {
  capabilities: StandCapability[];
  /** Concerned systems that support no capability: shown as a visible gap (M4). */
  systemsWithoutCapability: { id: UUID; name: string }[];
  /** Today's picture, one per capability, with a plain-words problem marker on each system. */
  diagram: BeforeAfterCapability[];
  /** Systems in scope per capability id, for the picture. */
  scopeByCapability: Map<UUID, Set<UUID>>;
  /** Concerned ids that no longer resolve in the live model. */
  unresolved: number;
}

const FIT_WORD = { poor: 'Poor', adequate: 'Adequate', good: 'Good', excellent: 'Excellent' } as const;
export const fitWord = (fit: NonNullable<StandSystem['fit']>): string => FIT_WORD[fit];

function monthYear(date: Date): string {
  return date.toLocaleString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}
export { monthYear as standMonthYear };

/** Plain words for a recorded supporter that is not active today, shared by every surface that shows it. */
export function otherSupporterWord(o: OtherSupporter): string {
  if (o.state === 'planned') return o.from === null ? `${o.name} is planned` : `${o.name} is planned from ${monthYear(o.from)}`;
  return o.to === null ? `${o.name} has ended` : `${o.name} ended in ${monthYear(o.to)}`;
}

/** The words drawn under a system's name in the picture; `null` when nothing needs saying. */
export function systemNote(s: Pick<StandSystem, 'fit' | 'plannedEnd'>, now: Date): string | null {
  const parts: string[] = [];
  if (s.fit === 'poor') parts.push('Poor fit');
  if (s.fit === null) parts.push('Fit not rated');
  if (s.plannedEnd !== null) {
    const ended = s.plannedEnd.getTime() <= now.getTime();
    if (ended || monthsUntil(s.plannedEnd, now) <= STALE_AFTER_MONTHS) parts.push(`${ended ? 'Support ended' : 'Support ends'} ${monthYear(s.plannedEnd)}`);
  }
  return parts.length === 0 ? null : parts.join(' · ');
}

export function buildWhereThingsStand(head: Head, concernIds: readonly UUID[], now: Date): WhereThingsStand {
  const view = viewOf(head);
  const { elementsById } = view;
  const edges = edgesInForce(view.edges, elementsById, now);
  const supportsEdges = edges.filter((e) => e.relationship_type === 'supports');
  /** Recorded links, whatever the system's lifecycle: the source of "recorded but not active today". */
  const allSupportsEdges = view.edges.filter((e) => e.relationship_type === 'supports');
  const ownsEdges = edges.filter((e) => e.relationship_type === 'owns');

  const concerned = concernIds.flatMap((id) => { const e = elementsById.get(id); return e ? [e] : []; });
  const unresolved = concernIds.length - concerned.length;
  const namedSystemRows = concerned.filter((e) => isSystemLike(e));
  const namedSystems = new Set(namedSystemRows.map((e) => e.element_id));
  const capabilityIds = new Set(concerned.filter((e) => e.element_type === 'capability').map((e) => e.element_id));
  const systemsWithoutCapability: { id: UUID; name: string }[] = [];
  for (const named of namedSystemRows) {
    const id = named.element_id;
    const supported = allSupportsEdges.filter((e) => e.from_element_id === id && elementsById.get(e.to_element_id)?.element_type === 'capability');
    if (supported.length === 0) systemsWithoutCapability.push({ id, name: moduleDisplayNameFromMap(named, elementsById) });
    for (const e of supported) capabilityIds.add(e.to_element_id);
  }

  const ownerLabels = (id: UUID): string[] => {
    const out: string[] = [];
    for (const [role, owners] of ownersByRole(id, ownsEdges, elementsById)) for (const o of owners) out.push(role === 'other' ? o.name : `${o.name} (${role})`);
    return out.sort((a, b) => a.localeCompare(b));
  };

  const capabilities: StandCapability[] = [];
  const scopeByCapability = new Map<UUID, Set<UUID>>();
  for (const capabilityId of capabilityIds) {
    const capability = elementsById.get(capabilityId);
    if (capability === undefined) continue;
    const links = supportsEdges.filter((e) => e.to_element_id === capabilityId);
    const recordedLinks = allSupportsEdges.filter((e) => e.to_element_id === capabilityId);
    const recordedSupporterRows = [...new Set(recordedLinks.map((e) => e.from_element_id))].flatMap((id) => {
      const s = elementsById.get(id);
      return s !== undefined && isSystemLike(s) ? [s] : [];
    });
    const supporterRows = recordedSupporterRows.filter((s) => lifecycleStateOf(s, elementsById, now) === 'active');
    const otherSupporters: OtherSupporter[] = recordedSupporterRows
      .filter((s) => lifecycleStateOf(s, elementsById, now) !== 'active')
      .map((s): OtherSupporter => ({
        id: s.element_id,
        name: moduleDisplayNameFromMap(s, elementsById),
        state: lifecycleStateOf(s, elementsById, now) === 'planned' ? 'planned' : 'retired',
        from: introducedOf(s),
        to: plannedEndOf(s),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const anyNamed = supporterRows.some((s) => namedSystems.has(s.element_id));
    const scope = new Set(supporterRows.filter((s) => !anyNamed || namedSystems.has(s.element_id)).map((s) => s.element_id));
    scopeByCapability.set(capabilityId, scope);
    const systems = supporterRows.map((system): StandSystem => {
      const id = system.element_id;
      let fit: StandSystem['fit'] = null;
      let fitNote = '';
      for (const link of links) {
        if (link.from_element_id !== id) continue;
        const rated = fitForPurposeOf(link);
        if (rated === null || (fit !== null && FIT_FOR_PURPOSE_ORDER[rated] <= FIT_FOR_PURPOSE_ORDER[fit])) continue;
        fit = rated;
        const note = attributesRecord(link.attributes).fitForPurposeNotes;
        fitNote = typeof note === 'string' ? note.trim() : '';
      }
      const attrs = attributesRecord(system.attributes);
      const criticality = typeof attrs.criticality === 'string' ? attrs.criticality : null;
      const plannedEnd = plannedEndOf(system);
      const owners = ownerLabels(id);
      const notRecorded: string[] = [];
      if (fit === null) notRecorded.push('how well it fits');
      if (criticality === null) notRecorded.push('criticality');
      if (plannedEnd === null) notRecorded.push('end of support');
      if (owners.length === 0) notRecorded.push('owner');
      const alsoSupports = [...new Set(supportsEdges.filter((e) => e.from_element_id === id && e.to_element_id !== capabilityId).map((e) => e.to_element_id))]
        .flatMap((cid) => { const c = elementsById.get(cid); return c?.element_type === 'capability' ? [{ id: cid, name: c.name }] : []; })
        .sort((a, b) => a.name.localeCompare(b.name));
      const partial = { fit, plannedEnd };
      return {
        id, name: moduleDisplayNameFromMap(system, elementsById), inScope: scope.has(id), fit, fitNote, criticality, plannedEnd, owners, alsoSupports, notRecorded,
        check: systemNote(partial, now) !== null,
      };
    }).sort((a, b) => Number(b.inScope) - Number(a.inScope) || a.name.localeCompare(b.name));
    const owners = ownerLabels(capabilityId);
    capabilities.push({
      id: capabilityId,
      name: capability.name,
      problems: capabilityProblems({
        supporters: systems.filter((s) => s.inScope).map((s) => ({ systemId: s.id, name: s.name, fit: s.fit, note: s.fitNote })),
        recordedSupporters: recordedSupporterRows.length,
        missingFactsText: '',
      }),
      owners,
      systems,
      otherSupporters,
      notRecorded: owners.length === 0 ? ['owner'] : [],
    });
  }
  capabilities.sort((a, b) => a.name.localeCompare(b.name));

  const noteById = new Map<UUID, string>();
  for (const c of capabilities) for (const s of c.systems) { const n = systemNote(s, now); if (n !== null) noteById.set(`${c.id}|${s.id}`, n); }
  const diagram = buildProjectBeforeAfter(head, [], capabilities.map((c) => ({ id: c.id, name: c.name })), now).map((c) => ({
    ...c,
    today: { ...c.today, systems: c.today.systems.map((s) => { const note = noteById.get(`${c.id}|${s.id}`); return note === undefined ? s : { ...s, note }; }) },
  }));

  return { capabilities, systemsWithoutCapability: systemsWithoutCapability.sort((a, b) => a.name.localeCompare(b.name)), diagram, scopeByCapability, unresolved };
}
