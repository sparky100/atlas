/**
 * The Portfolio table/cards' own filters — kind, signal, cost band,
 * criticality (the task's own item 6) — each independent and combinable,
 * `'all'` meaning "don't filter on this facet". Client-side over the
 * already-loaded rows, same shape `portfolioSort.ts` uses alongside it.
 * The containers-inclusion toggle is a separate, coarser display decision
 * (`PortfolioView.tsx`'s own state, not this file) — these filters apply
 * to whichever rows that toggle currently makes visible.
 */
import type { AnnualRunCost, Criticality, Disposition } from '../../contracts/delta';
import { aiAutonomyOf, aiUseReportValueOf } from '../../engine/elementRead/aiAgent';
import type { PortfolioSignalKey } from './portfolioSignals';
import { rowKindOf, type PortfolioRowKind } from './portfolioRowKind';
import type { PortfolioRow } from './usePortfolio';

export interface PortfolioFilters {
  kind: PortfolioRowKind | 'all';
  signal: PortfolioSignalKey | 'all';
  /** One band, or `over_1m` (£1m a year or more: the two top bands). */
  cost: AnnualRunCost | typeof COST_OVER_1M | 'all';
  criticality: Criticality | 'all';
  /** F11: one disposition, rows with none recorded, or `move_or_switch_off` (migrate or eliminate). */
  disposition: Disposition | 'not_assessed' | typeof MOVE_OR_SWITCH_OFF | 'all';
  /** `none` = no business owner recorded. */
  owner: 'all' | 'none';
  /** `uses_ai` = any recorded AI use (agent, built-in features, or an AI model or service); `acts_alone` = an AI agent that acts without checking first. */
  ai: 'all' | 'uses_ai' | 'acts_alone';
}

export const COST_OVER_1M = 'over_1m' as const;
export const MOVE_OR_SWITCH_OFF = 'move_or_switch_off' as const;
/** The cost bands that make up `over_1m`, as the stored report filter lists them. */
export const COST_OVER_1M_BANDS: readonly AnnualRunCost[] = ['1m_5m', 'over_5m'];
/** The dispositions that make up `move_or_switch_off`. */
export const MOVE_OR_SWITCH_OFF_LEVELS: readonly Disposition[] = ['eliminate', 'migrate'];

export const DEFAULT_PORTFOLIO_FILTERS: PortfolioFilters = { kind: 'all', signal: 'all', cost: 'all', criticality: 'all', disposition: 'all', owner: 'all', ai: 'all' };

export function matchesPortfolioFilters(row: PortfolioRow, filters: PortfolioFilters): boolean {
  if (filters.kind !== 'all' && rowKindOf(row.element) !== filters.kind) return false;
  if (filters.signal !== 'all' && !row.signals.some((s) => s.key === filters.signal)) return false;
  if (filters.cost === COST_OVER_1M) {
    if (row.cost === null || !COST_OVER_1M_BANDS.includes(row.cost)) return false;
  } else if (filters.cost !== 'all' && row.cost !== filters.cost) return false;
  if (filters.criticality !== 'all' && row.criticality !== filters.criticality) return false;
  if (filters.disposition === 'not_assessed' && row.disposition !== null) return false;
  if (filters.disposition === MOVE_OR_SWITCH_OFF) {
    if (row.disposition === null || !MOVE_OR_SWITCH_OFF_LEVELS.includes(row.disposition)) return false;
  } else if (filters.disposition !== 'all' && filters.disposition !== 'not_assessed' && row.disposition !== filters.disposition) return false;
  if (filters.owner === 'none' && row.businessOwner !== null) return false;
  if (filters.ai === 'uses_ai' && aiUseReportValueOf(row.element) === null) return false;
  if (filters.ai === 'acts_alone' && aiAutonomyOf(row.element) !== 'acts_alone') return false;
  return true;
}

export function filterPortfolioRows(rows: readonly PortfolioRow[], filters: PortfolioFilters): PortfolioRow[] {
  return rows.filter((row) => matchesPortfolioFilters(row, filters));
}
