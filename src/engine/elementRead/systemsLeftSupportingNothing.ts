import type { UUID } from '../../contracts/delta';
import type { ElementsHeadRow, RelationshipsHeadRow } from '../../contracts/rows';
import { isSystemLike } from '../../contracts/elementKinds';
import { lifecycleStateOf } from './fitAndExposure';

/**
 * When a capability is no longer needed and is removed, which live systems and modules would be left supporting
 * nothing: the ones whose only `supports` link is to this capability. A system that also supports another
 * capability is unaffected. Read from the links already recorded, stored nowhere. The caller says what to do about
 * them; nothing here changes anything (such a system then shows under "Systems not linked to a capability", a visible
 * gap and never a block, M4).
 *
 * `supporters` are the elements at the other end of the capability's own supports links; `allSupports` is every
 * supports link in the model, to find each one's other links. Sorted by name for a stable list.
 */
export function systemsLeftSupportingNothing(
  capabilityId: UUID,
  supporters: readonly ElementsHeadRow[],
  allSupports: readonly RelationshipsHeadRow[],
  now: Date = new Date(),
): ElementsHeadRow[] {
  const byId = new Map(supporters.map((e) => [e.element_id, e]));
  const otherTargets = new Map<UUID, number>();
  for (const edge of allSupports) {
    if (edge.relationship_type !== 'supports' || edge.to_element_id === capabilityId) continue;
    otherTargets.set(edge.from_element_id, (otherTargets.get(edge.from_element_id) ?? 0) + 1);
  }
  return supporters
    .filter((e) => isSystemLike(e) && lifecycleStateOf(e, byId, now) === 'active' && (otherTargets.get(e.element_id) ?? 0) === 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}
