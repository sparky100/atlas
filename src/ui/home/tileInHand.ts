import type { UUID } from '../../contracts/delta';
import type { OpenDecisionElementLink } from '../../db/decisions';
import type { ElementProjectScope } from '../../db/healthFindings';
import type { CapabilityTileData } from '../../db/modelHome';
import type { DecisionRow } from '../../db/types';

/**
 * Overview's weak tiles say what's already addressing them (UI-principles
 * §3, 2026-10-04): an open project whose declared scope (ADR-024
 * `project_links`) names the capability, or an open decision that names it
 * (`decision_links`). A tile with something in hand drops its own "Start a
 * decision / Start a project" actions — the work is already started.
 *
 * What counts as naming a tile (2026-12-03: narrowed, a decision about one
 * capability under a domain must not hide actions for an unrelated system):
 * its level-1 capability, a capability it rates a weak fit, one of the
 * systems causing its exposure (`exposedSystems`), or a capability one of
 * those systems supports. Not any other capability beneath the domain, and
 * not every supporting system: a project scoped to a shared platform would
 * otherwise mark every tile that platform supports as in hand.
 */

export interface InHandItem {
  id: UUID;
  title: string;
}

export interface TileInHand {
  projects: InHandItem[];
  /** Open decisions naming the tile that aren't already part of one of `projects` — a decision inside a listed project is shown by its project. */
  decisions: InHandItem[];
  /**
   * The tile's exposed systems that an in-hand item names. Kept per system
   * so a project about one retiring system never hides the "Start a
   * decision" on another system's row — the tile-level line names every
   * item, but each row only defers to work that is about its own system.
   */
  systemsInHand: ReadonlySet<UUID>;
  /**
   * `true` when an in-hand item names the tile's capability or a capability
   * beneath it — work that covers the tile as a whole (its fit concerns and
   * its "nothing recorded" row). Work scoped only to an exposed system does
   * not: replacing one system says nothing about a child capability's fit.
   */
  capabilityCovered: boolean;
  /**
   * `true` when work covers the tile's fit concerns: it names the tile's own
   * capability, or names every capability the tile flags as a weak fit.
   * Work on some other capability beneath the tile does not.
   */
  fitCovered: boolean;
}

export const NOTHING_IN_HAND: TileInHand = { projects: [], decisions: [], systemsInHand: new Set(), capabilityCovered: false, fitCovered: false };

export function isNothingInHand(inHand: TileInHand): boolean {
  return inHand.projects.length === 0 && inHand.decisions.length === 0;
}

export function computeTileInHand(
  tiles: readonly CapabilityTileData[],
  projectScope: readonly ElementProjectScope[],
  decisionLinks: readonly OpenDecisionElementLink[],
  /** Every decision on the model — only open ones are ever matched (`decisionLinks` is already open-only). */
  decisions: readonly DecisionRow[],
  /** `supports` edges in force: which capabilities each exposed system supports. */
  supportsEdges: readonly { from_element_id: UUID; to_element_id: UUID }[] = [],
): Map<UUID, TileInHand> {
  const supportedBy = new Map<UUID, Set<UUID>>();
  for (const edge of supportsEdges) {
    const set = supportedBy.get(edge.from_element_id) ?? new Set<UUID>();
    set.add(edge.to_element_id);
    supportedBy.set(edge.from_element_id, set);
  }
  // What counts as work on a tile: only what the tile itself flags — its own
  // capability, a capability it rates a weak fit, an exposed system, or a
  // capability that an exposed system supports. A decision about some other
  // capability under the same domain is not about this tile's problems.
  const tilesByElement = new Map<UUID, Set<UUID>>();
  const addTile = (elementId: UUID, tileId: UUID) => {
    const set = tilesByElement.get(elementId) ?? new Set<UUID>();
    set.add(tileId);
    tilesByElement.set(elementId, set);
  };
  const tileIds = new Set(tiles.map((t) => t.capability.element_id));
  // Per tile: which element ids stand for each exposed system's own capabilities.
  const systemOfCapability = new Map<UUID, Map<UUID, Set<UUID>>>();
  for (const tile of tiles) {
    const tileId = tile.capability.element_id;
    addTile(tileId, tileId);
    for (const weak of tile.weakFitCapabilities) addTile(weak.capability.element_id, tileId);
    const byCapability = new Map<UUID, Set<UUID>>();
    for (const system of tile.exposedSystems) {
      addTile(system.element_id, tileId);
      for (const capabilityId of supportedBy.get(system.element_id) ?? []) {
        addTile(capabilityId, tileId);
        const owners = byCapability.get(capabilityId) ?? new Set<UUID>();
        owners.add(system.element_id);
        byCapability.set(capabilityId, owners);
      }
    }
    systemOfCapability.set(tileId, byCapability);
  }

  // Why a tile is covered, recorded as each link is matched so the tile, its
  // fit concerns and each system row can answer different questions.
  const exposedByTile = new Map<UUID, Set<UUID>>();
  for (const tile of tiles) exposedByTile.set(tile.capability.element_id, new Set(tile.exposedSystems.map((s) => s.element_id)));
  const coverage = new Map<UUID, { systems: Set<UUID>; capability: boolean; named: Set<UUID> }>();
  const cover = (tileId: UUID, elementId: UUID) => {
    const entry = coverage.get(tileId) ?? { systems: new Set<UUID>(), capability: false, named: new Set<UUID>() };
    entry.named.add(elementId);
    if (elementId === tileId) entry.capability = true;
    else if (exposedByTile.get(tileId)?.has(elementId) === true) entry.systems.add(elementId);
    else for (const systemId of systemOfCapability.get(tileId)?.get(elementId) ?? []) entry.systems.add(systemId);
    coverage.set(tileId, entry);
  };

  const decisionsById = new Map(decisions.map((d) => [d.id, d]));
  const projectsByTile = new Map<UUID, Map<UUID, InHandItem>>();
  const decisionsByTile = new Map<UUID, Map<UUID, InHandItem>>();
  const add = (index: Map<UUID, Map<UUID, InHandItem>>, tileId: UUID, item: InHandItem) => {
    const items = index.get(tileId) ?? new Map<UUID, InHandItem>();
    items.set(item.id, item);
    index.set(tileId, items);
  };

  for (const scope of projectScope) {
    for (const tileId of tilesByElement.get(scope.elementId) ?? []) {
      add(projectsByTile, tileId, { id: scope.projectId, title: scope.projectTitle });
      cover(tileId, scope.elementId);
    }
  }
  for (const link of decisionLinks) {
    const decision = decisionsById.get(link.decisionId);
    if (decision?.status !== 'proposed') continue;
    for (const tileId of tilesByElement.get(link.elementId) ?? []) {
      add(decisionsByTile, tileId, { id: decision.id, title: decision.title });
      cover(tileId, link.elementId);
    }
  }

  const byTitle = (a: InHandItem, b: InHandItem) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
  const result = new Map<UUID, TileInHand>();
  for (const tileId of tileIds) {
    const projects = [...(projectsByTile.get(tileId)?.values() ?? [])].sort(byTitle);
    const projectIds = new Set(projects.map((p) => p.id));
    const tileDecisions = [...(decisionsByTile.get(tileId)?.values() ?? [])].filter((d) => {
      const projectId = decisionsById.get(d.id)?.project_id ?? null;
      return projectId === null || !projectIds.has(projectId);
    });
    result.set(tileId, projects.length === 0 && tileDecisions.length === 0
      ? NOTHING_IN_HAND
      : {
          projects,
          decisions: tileDecisions.sort(byTitle),
          systemsInHand: coverage.get(tileId)?.systems ?? new Set(),
          capabilityCovered: coverage.get(tileId)?.capability ?? false,
          fitCovered: fitCovered(tiles.find((t) => t.capability.element_id === tileId), coverage.get(tileId)),
        });
  }
  return result;
}

function fitCovered(tile: CapabilityTileData | undefined, entry: { capability: boolean; named: ReadonlySet<UUID> } | undefined): boolean {
  if (!entry) return false;
  if (entry.capability) return true;
  const weak = tile?.weakFitCapabilities ?? [];
  return weak.length > 0 && weak.every((w) => entry.named.has(w.capability.element_id));
}
