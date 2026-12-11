/**
 * Plan B1 (Simon, 2026-11-19, "A: before/after per capability"): for each
 * capability a project names, the systems that support it today and after
 * each drafted change, with each system's connected apps and integrations.
 * Derived from two heads (nothing stored, CLAUDE.md rules 2 and 3), reusing
 * the Context view's own grouping (`computeContextGroup`) so "related apps"
 * means the same here as on a system's Context page.
 *
 * The "after" column lists what is there afterwards, marked `new` where it
 * wasn't before, plus what goes away, marked `ends`, so a reader sees both.
 * Marks are always shown as words, never colour alone.
 */
import type { UUID } from '../../contracts/delta';
import type { ElementsHeadRow, RelationshipsHeadRow } from '../../contracts/rows';
import type { ElementRow, Head, RelationshipRow } from '../../engine/deltas';
import { edgesInForce, lifecycleStateOf, plannedEndOf } from '../../engine/elementRead/fitAndExposure';
import { computeContextGroup, edgeLabel } from '../context/contextGrouping';
import { moduleDisplayNameFromMap } from '../elements/moduleDisplayName';
import { isSystemLike } from '../../contracts/elementKinds';

export type BeforeAfterMark = 'same' | 'new' | 'ends';

export interface BeforeAfterConnection {
  /** Neighbour id plus the edge's label: stable across heads, so the two sides can be compared. */
  key: string;
  appId: UUID;
  appName: string;
  isExternal: boolean;
  /** The edge's own verb phrase with its direction arrow ("sends invoices ⇢"). */
  label: string;
  mark: BeforeAfterMark;
  /** Set on a new connection that an ending connection of another system hands over: that system's name. */
  movedFrom?: string;
}

export interface BeforeAfterSystem {
  id: UUID;
  name: string;
  mark: BeforeAfterMark;
  /** A plain-words problem marker drawn under the name ("Poor fit"), set only by a caller that wants one; never colour alone. */
  note?: string;
  /** After side only: this system stays today but the option sets its end or names its replacement ("Replaced by B on 28 March 2028", "Retiring 28 March 2028"). */
  retiring?: string;
  /** The system that replaces this one, so a picture can draw the replaces line. */
  replacedById?: UUID;
  /** After side only: "Replaces A" on the system that takes over from others. */
  replaces?: string;
  connections: BeforeAfterConnection[];
}

export interface BeforeAfterColumn {
  /** `null` for "Today"; the change's id for an "After" column. */
  changeId: UUID | null;
  title: string;
  systems: BeforeAfterSystem[];
}

export interface BeforeAfterCapability {
  id: UUID;
  name: string;
  today: BeforeAfterColumn;
  after: BeforeAfterColumn[];
}

export interface BeforeAfterChange {
  id: UUID;
  title: string;
  head: Head;
}

export interface HeadView {
  elementsById: Map<UUID, ElementsHeadRow>;
  edges: RelationshipsHeadRow[];
}

function elementRow(id: UUID, row: ElementRow): ElementsHeadRow {
  return { element_id: id, element_type: row.elementType, name: row.name, parent_id: row.parentId, attributes: row.attributes, exists_delta_id: row.existsDeltaId };
}

function relationshipRow(id: UUID, row: RelationshipRow): RelationshipsHeadRow {
  return { relationship_id: id, relationship_type: row.relationshipType, from_element_id: row.fromElementId, to_element_id: row.toElementId, attributes: row.attributes, exists_delta_id: row.existsDeltaId };
}

export function viewOf(head: Head): HeadView {
  const elementsById = new Map<UUID, ElementsHeadRow>();
  for (const [id, row] of head.elements) elementsById.set(id, elementRow(id, row));
  const edges: RelationshipsHeadRow[] = [];
  for (const [id, row] of head.relationships) edges.push(relationshipRow(id, row));
  return { elementsById, edges };
}

/** Systems in force that support the capability, each with its connected apps, in one head. */
interface SystemIn {
  name: string;
  connections: Map<string, BeforeAfterConnection>;
  /** Its own recorded end date (ISO), if any. */
  plannedEnd: string | null;
  replacedBy: { id: UUID; name: string } | null;
  replaces: { id: UUID; name: string }[];
}

function systemsIn(view: HeadView, capabilityId: UUID, now: Date): Map<UUID, SystemIn> {
  const result = new Map<UUID, SystemIn>();
  const supporterIds = new Set(view.edges.filter((e) => e.relationship_type === 'supports' && e.to_element_id === capabilityId).map((e) => e.from_element_id));
  for (const id of supporterIds) {
    const system = view.elementsById.get(id);
    if (!system || !isSystemLike(system)) continue;
    if (lifecycleStateOf(system, view.elementsById, now) !== 'active') continue;
    const touching = edgesInForce(
      view.edges.filter((e) => e.from_element_id === id || e.to_element_id === id),
      view.elementsById,
      now,
    );
    const group = computeContextGroup(system, touching, view.elementsById);
    const connections = new Map<string, BeforeAfterConnection>();
    for (const [neighbours, isExternal] of [[group.internal, false], [group.external, true]] as const) {
      for (const n of neighbours) {
        for (const edge of n.edges) {
          const label = edgeLabel(edge, id);
          const key = `${n.element.element_id}|${label}`;
          connections.set(key, { key, appId: n.element.element_id, appName: n.displayName, isExternal, label, mark: 'same' });
        }
      }
    }
    const end = plannedEndOf(system);
    const nameOf = (elementId: UUID): string => {
      const e = view.elementsById.get(elementId);
      return e ? moduleDisplayNameFromMap(e, view.elementsById) : '';
    };
    const replacer = view.edges.find((e) => e.relationship_type === 'replaces' && e.to_element_id === id);
    const replaces = view.edges.filter((e) => e.relationship_type === 'replaces' && e.from_element_id === id).map((e) => ({ id: e.to_element_id, name: nameOf(e.to_element_id) })).filter((r) => r.name !== '');
    result.set(id, {
      name: moduleDisplayNameFromMap(system, view.elementsById),
      connections,
      plannedEnd: end === null ? null : end.toISOString(),
      replacedBy: replacer && nameOf(replacer.from_element_id) !== '' ? { id: replacer.from_element_id, name: nameOf(replacer.from_element_id) } : null,
      replaces,
    });
  }
  return result;
}

type SystemsMap = ReturnType<typeof systemsIn>;

function toSystems(map: SystemsMap): BeforeAfterSystem[] {
  return [...map.entries()]
    .map(([id, s]) => ({ id, name: s.name, mark: 'same' as const, connections: [...s.connections.values()].sort((a, b) => a.appName.localeCompare(b.appName) || a.label.localeCompare(b.label)) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** "28 March 2028", always in UTC so the same date reads the same everywhere. */
function plainDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function joinNames(names: readonly string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`;
}

/** Said only when this option sets the end or the replacement; what is already true today is not repeated. */
function retiringText(before: SystemIn | undefined, now: SystemIn): string | undefined {
  const newEnd = now.plannedEnd !== null && now.plannedEnd !== before?.plannedEnd;
  const newReplacer = now.replacedBy !== null && now.replacedBy.id !== before?.replacedBy?.id;
  if (!newEnd && !newReplacer) return undefined;
  const when = now.plannedEnd !== null ? ` on ${plainDate(now.plannedEnd)}` : '';
  if (now.replacedBy !== null) return `Replaced by ${now.replacedBy.name}${when}`;
  return now.plannedEnd !== null ? `Retiring ${plainDate(now.plannedEnd)}` : undefined;
}

function afterSystems(today: SystemsMap, after: SystemsMap): BeforeAfterSystem[] {
  const out: BeforeAfterSystem[] = [];
  const ids = new Set([...today.keys(), ...after.keys()]);
  /** Connections that stop on one system, by key: a new connection with the same key on another system is a move. */
  const stopped = new Map<string, { systemId: UUID; systemName: string }>();
  for (const id of ids) {
    const before = today.get(id);
    const now = after.get(id);
    if (!before) continue;
    for (const c of before.connections.values()) if (!now?.connections.has(c.key)) stopped.set(c.key, { systemId: id, systemName: before.name });
  }
  const handedOver = new Set<string>();
  for (const id of ids) {
    const before = today.get(id);
    const now = after.get(id);
    if (!now) continue;
    for (const c of now.connections.values()) {
      if (before?.connections.has(c.key)) continue;
      const from = stopped.get(c.key);
      if (from && from.systemId !== id) handedOver.add(`${from.systemId}|${c.key}`);
    }
  }
  const replacesText = (now: SystemIn, before: SystemIn | undefined): string | undefined => {
    const fresh = now.replaces.filter((r) => !before?.replaces.some((b) => b.id === r.id));
    return fresh.length === 0 ? undefined : `Replaces ${joinNames(fresh.map((r) => r.name))}`;
  };
  for (const id of ids) {
    const before = today.get(id);
    const now = after.get(id);
    if (before && !now) {
      out.push({ id, name: before.name, mark: 'ends', connections: [...before.connections.values()].filter((c) => !handedOver.has(`${id}|${c.key}`)) });
      continue;
    }
    if (!now) continue;
    const connections: BeforeAfterConnection[] = [];
    for (const c of now.connections.values()) {
      const isNew = !before?.connections.has(c.key);
      const from = isNew ? stopped.get(c.key) : undefined;
      connections.push({ ...c, mark: isNew ? 'new' : 'same', ...(from && from.systemId !== id ? { movedFrom: from.systemName } : {}) });
    }
    if (before) for (const c of before.connections.values()) if (!now.connections.has(c.key) && !handedOver.has(`${id}|${c.key}`)) connections.push({ ...c, mark: 'ends' });
    connections.sort((a, b) => a.appName.localeCompare(b.appName) || a.label.localeCompare(b.label));
    const retiring = retiringText(before, now);
    const replaces = replacesText(now, before);
    out.push({
      id,
      name: now.name,
      mark: before ? 'same' : 'new',
      connections,
      ...(retiring !== undefined ? { retiring } : {}),
      ...(retiring !== undefined && now.replacedBy !== null ? { replacedById: now.replacedBy.id } : {}),
      ...(replaces !== undefined ? { replaces } : {}),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * @param today The live model's head (main).
 * @param changes The project's open changes, each folded to its own head.
 * @param capabilities The capabilities in the project's declared scope.
 */
export function buildProjectBeforeAfter(today: Head, changes: readonly BeforeAfterChange[], capabilities: readonly { id: UUID; name: string }[], now: Date = new Date()): BeforeAfterCapability[] {
  const todayView = viewOf(today);
  const changeViews = changes.map((c) => ({ change: c, view: viewOf(c.head) }));
  return capabilities
    .map((capability) => {
      const before = systemsIn(todayView, capability.id, now);
      return {
        id: capability.id,
        name: capability.name,
        today: { changeId: null, title: 'Today', systems: toSystems(before) },
        after: changeViews.map(({ change, view }) => ({ changeId: change.id, title: `After: ${change.title}`, systems: afterSystems(before, systemsIn(view, capability.id, now)) })),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Simon, 2026-11-19: a capability's supporters are not all this project's. A
 * system is "in this project" when its scope names it, or when a drafted
 * change adds it or ends it. The rest only share the capability, and are shown
 * apart so they are not read as being changed.
 */
export function splitBySystemScope(systems: readonly BeforeAfterSystem[], scopeSystemIds: ReadonlySet<UUID>): { inProject: BeforeAfterSystem[]; alsoSupports: BeforeAfterSystem[] } {
  const inProject: BeforeAfterSystem[] = [];
  const alsoSupports: BeforeAfterSystem[] = [];
  for (const system of systems) (scopeSystemIds.has(system.id) || system.mark !== 'same' || system.retiring !== undefined ? inProject : alsoSupports).push(system);
  return { inProject, alsoSupports };
}

/** How many systems a "where things stand" picture draws before offering "Show all". */
export const PICTURE_SYSTEM_CAP = 8;

/**
 * The systems to draw: all of them up to `cap`; beyond that, ones with a problem written under them first, then the
 * rest in their given order. Only what is drawn changes; the written list beside the picture always has every system.
 */
export function capPictureSystems<T extends { note?: string }>(systems: readonly T[], cap: number = PICTURE_SYSTEM_CAP): T[] {
  if (systems.length <= cap) return [...systems];
  const withProblem = systems.filter((s) => s.note !== undefined);
  const without = systems.filter((s) => s.note === undefined);
  return [...withProblem, ...without].slice(0, cap);
}
