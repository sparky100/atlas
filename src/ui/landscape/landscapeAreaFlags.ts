import type { FitForPurpose, UUID } from '../../contracts/delta';
import type { ElementsHeadRow, RelationshipsHeadRow } from '../../contracts/rows';
import { fitForPurposeOf, lifecycleProblemOf } from '../../engine/elementRead/fitAndExposure';
import type { LandscapeGroup } from './landscapeGroups';

/** What is worth a second look in one area of the landscape, as counts of systems and modules. */
export interface AreaFlags {
  retired: number;
  retiring: number;
  /** Systems with a poor or adequate fit rated on a link into this area. */
  weakFit: number;
}

export const NO_FLAGS: AreaFlags = { retired: 0, retiring: 0, weakFit: 0 };

export function flagTotal(flags: AreaFlags): number {
  return flags.retired + flags.retiring + flags.weakFit;
}

/**
 * The phone landscape cannot draw the picture, so each area card says what is wrong in it. Same facts and words as the capability map's Whole map: a system whose end has passed (retired) or is near with nothing replacing it (retiring), and a poor or adequate fit rated on a link into the area. A system is counted once per kind. A replaced system is not counted: that is already being handled.
 */
export function areaFlags(group: LandscapeGroup, supportsEdges: readonly RelationshipsHeadRow[], l1AncestorByCapabilityId: ReadonlyMap<UUID, ElementsHeadRow>, replacedIds: ReadonlySet<UUID>, now: Date = new Date()): AreaFlags {
  let retired = 0;
  let retiring = 0;
  for (const member of group.members) {
    const problem = lifecycleProblemOf(member.system, replacedIds, now);
    if (problem === 'retired') retired += 1;
    else if (problem === 'retiring') retiring += 1;
  }
  const weak = weakFitInArea(group, supportsEdges, l1AncestorByCapabilityId);
  return { retired, retiring, weakFit: weak.size };
}

/** One poor or adequate fit rated on a supports link, with the capability it is rated for. */
export interface WeakFitLink {
  fit: Extract<FitForPurpose, 'poor' | 'adequate'>;
  capabilityId: UUID;
  capabilityName: string;
}

const NO_NAMES: ReadonlyMap<UUID, ElementsHeadRow> = new Map();

function weakFitOf(edge: RelationshipsHeadRow): WeakFitLink['fit'] | null {
  const fit = fitForPurposeOf(edge);
  return fit === 'poor' || fit === 'adequate' ? fit : null;
}

function worstFirst(a: WeakFitLink, b: WeakFitLink): number {
  return Number(b.fit === 'poor') - Number(a.fit === 'poor') || a.capabilityName.localeCompare(b.capabilityName);
}

/**
 * The weak-fit links of the systems in one area, by system: a poor or adequate fit rated on a link into a capability under that area. The area card's count is the size of this map, so the count and the tags on the opened rows cannot disagree. `capabilitiesById` only supplies names; the area's own name stands in for a capability it does not know.
 */
export function weakFitInArea(group: LandscapeGroup, supportsEdges: readonly RelationshipsHeadRow[], l1AncestorByCapabilityId: ReadonlyMap<UUID, ElementsHeadRow>, capabilitiesById: ReadonlyMap<UUID, ElementsHeadRow> = NO_NAMES): Map<UUID, WeakFitLink[]> {
  const memberIds = new Set(group.members.map((member) => member.system.element_id));
  const bySystem = new Map<UUID, WeakFitLink[]>();
  for (const edge of supportsEdges) {
    if (!memberIds.has(edge.from_element_id)) continue;
    const fit = weakFitOf(edge);
    if (fit === null) continue;
    const l1 = l1AncestorByCapabilityId.get(edge.to_element_id);
    if ((l1?.element_id ?? edge.to_element_id) !== group.key) continue;
    const links = bySystem.get(edge.from_element_id) ?? [];
    links.push({ fit, capabilityId: edge.to_element_id, capabilityName: capabilitiesById.get(edge.to_element_id)?.name ?? l1?.name ?? group.label });
    bySystem.set(edge.from_element_id, links);
  }
  for (const links of bySystem.values()) links.sort(worstFirst);
  return bySystem;
}

/** The weak-fit links of every system, in any area: what a landscape tile and the side panel show. */
export function weakFitBySystem(supportsEdges: readonly RelationshipsHeadRow[], capabilitiesById: ReadonlyMap<UUID, ElementsHeadRow>, l1AncestorByCapabilityId: ReadonlyMap<UUID, ElementsHeadRow>): Map<UUID, WeakFitLink[]> {
  const bySystem = new Map<UUID, WeakFitLink[]>();
  for (const edge of supportsEdges) {
    const fit = weakFitOf(edge);
    if (fit === null) continue;
    const links = bySystem.get(edge.from_element_id) ?? [];
    links.push({ fit, capabilityId: edge.to_element_id, capabilityName: capabilitiesById.get(edge.to_element_id)?.name ?? l1AncestorByCapabilityId.get(edge.to_element_id)?.name ?? 'a capability' });
    bySystem.set(edge.from_element_id, links);
  }
  for (const links of bySystem.values()) links.sort(worstFirst);
  return bySystem;
}

/** The words for a system's weak fit: the worse rating, and the capabilities it is rated for. */
export function weakFitSummary(links: readonly WeakFitLink[]): { label: string; detail: string } {
  const worst = links[0]?.fit === 'poor' ? 'Poor fit' : 'Adequate fit';
  const names = [...new Set(links.map((link) => link.capabilityName))];
  return { label: worst, detail: `${worst} for ${names.join(', ')}` };
}

/** Totals across the areas, for the one summary line. `areas` counts areas with something flagged. */
export function sumFlags(all: readonly AreaFlags[]): AreaFlags & { areas: number } {
  const total = { ...NO_FLAGS, areas: 0 };
  for (const flags of all) {
    total.retired += flags.retired;
    total.retiring += flags.retiring;
    total.weakFit += flags.weakFit;
    if (flagTotal(flags) > 0) total.areas += 1;
  }
  return total;
}
