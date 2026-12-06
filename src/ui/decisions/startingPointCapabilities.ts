import type { UUID } from '../../contracts/delta';
import { isSystemLikeType } from '../../contracts/elementKinds';
import type { RelationshipsHeadRow } from '../../contracts/rows';

type Edge = Pick<RelationshipsHeadRow, 'relationship_type' | 'from_element_id' | 'to_element_id'>;

/**
 * The capabilities starting points are worked out for, whatever a decision is
 * linked to (Simon, 2026-12-06: paths only pre-fill, they never change what the
 * form offers). A capability stands for itself. A system or module stands for the
 * capabilities it supports. A value stream or stage stands for the capabilities
 * that enable it. Anything else (an actor) stands for nothing. Each capability is
 * returned once, in order of first appearance. Nothing is linked or changed: this
 * only decides where the starting points are read from.
 */
export function capabilitiesForStartingPoints(elements: readonly { id: UUID; type: string }[], edges: readonly Edge[]): UUID[] {
  const out: UUID[] = [];
  const add = (id: UUID) => {
    if (!out.includes(id)) out.push(id);
  };
  for (const element of elements) {
    if (element.type === 'capability') add(element.id);
    else if (isSystemLikeType(element.type)) {
      for (const edge of edges) if (edge.relationship_type === 'supports' && edge.from_element_id === element.id) add(edge.to_element_id);
    } else if (element.type === 'value_stream') {
      for (const edge of edges) if (edge.relationship_type === 'enables' && edge.to_element_id === element.id) add(edge.from_element_id);
    }
  }
  return out;
}
