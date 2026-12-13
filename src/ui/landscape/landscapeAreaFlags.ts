import type { UUID } from '../../contracts/delta';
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
  const memberIds = new Set(group.members.map((member) => member.system.element_id));
  let retired = 0;
  let retiring = 0;
  for (const member of group.members) {
    const problem = lifecycleProblemOf(member.system, replacedIds, now);
    if (problem === 'retired') retired += 1;
    else if (problem === 'retiring') retiring += 1;
  }
  const weak = new Set<UUID>();
  for (const edge of supportsEdges) {
    if (!memberIds.has(edge.from_element_id)) continue;
    const fit = fitForPurposeOf(edge);
    if (fit !== 'poor' && fit !== 'adequate') continue;
    const lane = l1AncestorByCapabilityId.get(edge.to_element_id)?.element_id ?? edge.to_element_id;
    if (lane === group.key) weak.add(edge.from_element_id);
  }
  return { retired, retiring, weakFit: weak.size };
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
