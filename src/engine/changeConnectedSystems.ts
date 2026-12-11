/**
 * Possible impact through connections (Simon, 2026-12-11): a system this change touches may be linked, by a `uses` or `flows_to`
 * interface, to other systems the change does not touch. Those are not edited, but they could be affected, so they are listed as a
 * *potential* impact — never as a direct one. A module counts as its platform. Links are read from both the live model and the
 * draft, so a system the change removes or a link it cuts still shows who was connected. Actors are not systems and are skipped.
 *
 * Pure: heads in, plain data out. Mirrors the touched-system rule of `changeImpactProblems.ts`, but looks at both ends of every link.
 */
import type { Delta, UUID } from '../contracts/delta';
import { subjectOf } from '../contracts/delta';
import type { ElementsHeadRow } from '../contracts/rows';
import type { ElementRow, Head } from './deltas';
import { moduleDisplayName } from './elementRead/moduleDisplayName';
import type { NamedElement } from './changeImpactProblems';

export interface ConnectedSystem {
  /** The system that might be affected. */
  system: NamedElement;
  /** The touched system it is linked to. */
  via: NamedElement;
  relationshipType: 'uses' | 'flows_to';
  /** `out`: the touched system uses it / sends data to it. `in`: it uses the touched system / sends data to it. */
  direction: 'out' | 'in';
}

function headRow(id: UUID, row: ElementRow): ElementsHeadRow {
  return { element_id: id, element_type: row.elementType, name: row.name, parent_id: row.parentId, attributes: row.attributes, exists_delta_id: row.existsDeltaId };
}

export function findConnectedSystems(ownDeltas: readonly Delta[], asIsHead: Head, toBeHead: Head): ConnectedSystem[] {
  const element = (id: UUID): ElementRow | undefined => toBeHead.elements.get(id) ?? asIsHead.elements.get(id);
  const named = (id: UUID): NamedElement => {
    const row = element(id);
    if (!row) return { id, name: id };
    const parent = row.elementType === 'container' && row.parentId !== null ? element(row.parentId) : undefined;
    return { id, name: moduleDisplayName(headRow(id, row), parent && row.parentId !== null ? headRow(row.parentId, parent) : null) };
  };
  /** The system an element stands for: itself, or a module's platform. Null for anything else (an actor, a capability). */
  const owningSystemId = (id: UUID): UUID | null => {
    const row = element(id);
    // system-only: a system is its own owning system; the next line resolves a module to its platform.
    if (row?.elementType === 'system') return id;
    // system-only: a module's parent must be a platform system.
    if (row?.elementType === 'container' && row.parentId !== null && element(row.parentId)?.elementType === 'system') return row.parentId;
    return null;
  };
  const relationshipOf = (id: UUID) => toBeHead.relationships.get(id) ?? asIsHead.relationships.get(id);

  const touched = new Set<UUID>();
  for (const delta of ownDeltas) {
    const { subjectType, subjectId } = subjectOf(delta);
    if (subjectType === 'element') {
      const owner = owningSystemId(subjectId);
      if (owner !== null) touched.add(owner);
    } else {
      const rel = relationshipOf(subjectId);
      if (rel && (rel.relationshipType === 'uses' || rel.relationshipType === 'flows_to')) {
        // The consuming end is the one the change edits (as in `changeImpactProblems.ts`); the other end is exactly what this lists.
        const owner = owningSystemId(rel.fromElementId);
        if (owner !== null) touched.add(owner);
      }
    }
  }

  const found = new Map<string, ConnectedSystem>();
  for (const head of [asIsHead, toBeHead]) {
    for (const rel of head.relationships.values()) {
      if (rel.relationshipType !== 'uses' && rel.relationshipType !== 'flows_to') continue;
      const from = owningSystemId(rel.fromElementId);
      const to = owningSystemId(rel.toElementId);
      if (from === null || to === null || from === to) continue;
      const pairs: [UUID, UUID, 'out' | 'in'][] = [];
      if (touched.has(from) && !touched.has(to)) pairs.push([to, from, 'out']);
      if (touched.has(to) && !touched.has(from)) pairs.push([from, to, 'in']);
      for (const [other, via, direction] of pairs) {
        found.set(`${other}|${via}|${rel.relationshipType}|${direction}`, { system: named(other), via: named(via), relationshipType: rel.relationshipType, direction });
      }
    }
  }
  return [...found.values()].sort((a, b) => a.system.name.localeCompare(b.system.name) || a.via.name.localeCompare(b.via.name));
}

/** One plain sentence: how this system is linked to the touched one. */
export function describeConnection(c: ConnectedSystem): string {
  if (c.relationshipType === 'flows_to') return c.direction === 'out' ? `Receives data from ${c.via.name}` : `Sends data to ${c.via.name}`;
  return c.direction === 'out' ? `Is used by ${c.via.name}` : `Uses ${c.via.name}`;
}
