import type { UUID } from '../../contracts/delta';
import type { ElementsHeadRow, RelationshipsHeadRow } from '../../contracts/rows';
import type { CapabilityMapTree } from './layout';
import { lifecycleProblemOf, plannedEndOf } from '../../engine/elementRead/fitAndExposure';
import { aggregateTileColourFor, supportingSystemIds, tileColourFor, worstFitForPurpose, type ColourByMode } from './metrics';

/**
 * The whole-map view's tint rule: only a problem is tinted, never a healthy or
 * unknown capability (`ok`, `neutral` and "nothing to say" all stay plain).
 * `danger` and `warn` are problems; `info` is a problem someone has already
 * planned around ("replacement planned"). The colours keep the one meaning
 * they have everywhere else in the app, because the tone itself comes from the
 * same `metrics.ts` the list view uses.
 */
export type WholeMapTone = 'danger' | 'warn' | 'info' | 'neutral';

/** What the Whole map colours by: the Problems view's own facts (the default), or any of the map's usual measures. */
export type WholeMapMode = 'problems' | ColourByMode;

const TONE_RANK: Record<WholeMapTone, number> = { danger: 3, warn: 2, info: 1, neutral: 0 };

export interface WholeMapTile {
  capability: ElementsHeadRow;
  tone: WholeMapTone | undefined;
  /** The plain-words reason, shown beside the tint so colour is never the only signal. */
  label: string | undefined;
}

export interface WholeMapColumn {
  domain: ElementsHeadRow;
  tone: WholeMapTone | undefined;
  label: string | undefined;
  tiles: WholeMapTile[];
}

export interface WholeMap {
  columns: WholeMapColumn[];
  /** Each distinct tint on the page with its words, for the legend. Empty when nothing is a problem. */
  legend: { tone: WholeMapTone; label: string; count: number }[];
  problemCount: number;
}

interface Colour {
  tone: WholeMapTone | undefined;
  label: string | undefined;
}

/**
 * The same facts as the Problems view (`tileSeverity`), read for one capability on its own: a retired or retiring system with no replacement, a weak fit (poor or adequate), a replacement already planned, or no system recorded. Healthy capabilities say nothing. Worst first, so one capability carries one word.
 */
export function problemColourFor(capabilityId: UUID, supportsEdges: readonly RelationshipsHeadRow[], systemsById: ReadonlyMap<UUID, ElementsHeadRow>, replacedIds: ReadonlySet<UUID>, now: Date = new Date()): Colour {
  const ids = [...new Set(supportingSystemIds(capabilityId, supportsEdges))];
  if (ids.length === 0) return { tone: 'neutral', label: 'No system recorded' };
  const systems = ids.map((id) => systemsById.get(id)).filter((system): system is ElementsHeadRow => system !== undefined);
  const problems = systems.map((system) => lifecycleProblemOf(system, replacedIds, now));
  if (problems.includes('retired')) return { tone: 'danger', label: 'System retired' };
  if (problems.includes('retiring')) return { tone: 'warn', label: 'System retiring' };
  const fit = worstFitForPurpose(capabilityId, supportsEdges);
  if (fit === 'poor' || fit === 'adequate') return { tone: 'warn', label: 'Weak fit' };
  if (systems.some((system) => replacedIds.has(system.element_id) && plannedEndOf(system) !== null)) return { tone: 'info', label: 'Replacement planned' };
  return { tone: undefined, label: undefined };
}

function worstOf(colours: readonly Colour[]): Colour {
  let worst: Colour = { tone: undefined, label: undefined };
  for (const colour of colours) {
    if (colour.tone === undefined) continue;
    if (worst.tone === undefined || TONE_RANK[colour.tone] > TONE_RANK[worst.tone]) worst = colour;
  }
  return worst;
}

function problemOnly(tone: string | undefined, label: string | undefined): { tone: WholeMapTone | undefined; label: string | undefined } {
  if ((tone === 'danger' || tone === 'warn' || tone === 'info') && label !== undefined) return { tone, label };
  return { tone: undefined, label: undefined };
}

export function buildWholeMap(tree: CapabilityMapTree, mode: WholeMapMode, supportsEdges: readonly RelationshipsHeadRow[], systemsById: ReadonlyMap<UUID, ElementsHeadRow>, replacedIds: ReadonlySet<UUID>, now: Date = new Date()): WholeMap {
  const seen = new Map<string, { tone: WholeMapTone; count: number }>();
  let problemCount = 0;
  const columns = tree.l1.map((column) => {
    const tiles = column.l2.map((card) => {
      let tone: WholeMapTone | undefined;
      let label: string | undefined;
      if (mode === 'problems') {
        // A tile speaks for its own capability and the ones beneath it, so nothing flagged at the third level is hidden.
        ({ tone, label } = worstOf([card.capability, ...card.l3].map((c) => problemColourFor(c.element_id, supportsEdges, systemsById, replacedIds, now))));
      } else {
        const colour = tileColourFor(mode, card.capability.element_id, supportsEdges, systemsById, replacedIds);
        ({ tone, label } = problemOnly(colour.tone, colour.label));
      }
      if (tone !== undefined && label !== undefined) {
        const entry = seen.get(label);
        seen.set(label, { tone, count: (entry?.count ?? 0) + 1 });
        problemCount += 1;
      }
      return { capability: card.capability, tone, label };
    });
    if (mode === 'problems') {
      const flagged = tiles.filter((tile) => tile.tone !== undefined).length;
      const worst = worstOf(tiles.map((tile) => ({ tone: tile.tone, label: tile.label })));
      return { domain: column.capability, tone: worst.tone === 'neutral' ? undefined : worst.tone, label: flagged === 0 ? 'Nothing needs attention' : `${String(flagged)} of ${String(tiles.length)} need attention`, tiles };
    }
    const subtreeIds = [column.capability.element_id, ...column.l2.flatMap((card) => [card.capability.element_id, ...card.l3.map((leaf) => leaf.element_id)])];
    const aggregate = aggregateTileColourFor(mode, subtreeIds, supportsEdges, systemsById, replacedIds);
    const { tone, label } = problemOnly(aggregate.tone, aggregate.label);
    return { domain: column.capability, tone, label, tiles };
  });
  const legend = [...seen.entries()].map(([label, { tone, count }]) => ({ tone, label, count })).sort((a, b) => TONE_RANK[b.tone] - TONE_RANK[a.tone]);
  return { columns, legend, problemCount };
}
