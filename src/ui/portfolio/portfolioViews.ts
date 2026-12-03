/**
 * The ready-made views on the Portfolio page: one click shows a plain question
 * ("Which applications cost a lot and fit poorly?"). Each is a *definition in
 * code* (a set of the page's own filters and a sort), the same pattern as the
 * built-in dashboard (`builtInDashboards.ts`): nothing is stored, no migration,
 * and every member sees them at once. They create no fact about the
 * architecture (rule 7: a query definition, not seed data).
 *
 * Money views use the cost band the Portfolio page already shows to every
 * member; nothing here widens who can see cost, and none of it is passed to
 * Ask Atlas, agents, the API or MCP (A2). Pure.
 */
import { parseReportSpec, type ReportSpec } from '../../contracts/reportSpec';
import type { SavedReportRow } from '../../db/types';
import { aiUseReportValueOf } from '../../engine/elementRead/aiAgent';
import { DEFAULT_PORTFOLIO_REPORT_STATE, portfolioStateToSpec, specToPortfolioState, type PortfolioReportState } from '../reports/portfolioReport';
import { STANDARD_DASHBOARDS } from '../reports/standardDashboards';
import { COST_OVER_1M, MOVE_OR_SWITCH_OFF } from './portfolioFilter';
import type { PortfolioRow } from './usePortfolio';

export type PortfolioViewGroup = 'show' | 'money' | 'ai';

export const PORTFOLIO_VIEW_GROUP_LABEL: Record<PortfolioViewGroup, string> = { show: 'Show me', money: 'Money', ai: 'AI' };

export interface PortfolioViewDef {
  key: string;
  group: PortfolioViewGroup;
  name: string;
  /** One plain sentence: what the list contains. */
  description: string;
  /** Shown when the view finds nothing, so an empty list is never a silent one. */
  whenEmpty: string;
  state: PortfolioReportState;
}

function state(over: Partial<PortfolioReportState['filters']>, sort: Pick<PortfolioReportState, 'sortKey' | 'sortDirection'> = { sortKey: DEFAULT_PORTFOLIO_REPORT_STATE.sortKey, sortDirection: DEFAULT_PORTFOLIO_REPORT_STATE.sortDirection }): PortfolioReportState {
  return { ...DEFAULT_PORTFOLIO_REPORT_STATE, ...sort, filters: { ...DEFAULT_PORTFOLIO_REPORT_STATE.filters, ...over } };
}

const BY_NAME = { sortKey: 'name', sortDirection: 'asc' } as const;
const COSTLIEST_FIRST = { sortKey: 'cost', sortDirection: 'desc' } as const;

export const PORTFOLIO_VIEWS: readonly PortfolioViewDef[] = [
  { key: 'all', group: 'show', name: 'All applications', description: 'Every current system and platform, most expensive to run first.', whenEmpty: 'There are no current applications in this model yet.', state: state({}, COSTLIEST_FIRST) },
  { key: 'critical', group: 'show', name: 'Critical applications', description: 'Applications marked critical to the business.', whenEmpty: 'No application is marked critical yet.', state: state({ criticality: 'critical' }, BY_NAME) },
  { key: 'no-planned-action', group: 'show', name: 'No planned action', description: 'Applications where nobody has said whether to keep, invest, move or switch off.', whenEmpty: 'Every application has a planned action. Nothing is missing.', state: state({ disposition: 'not_assessed' }, BY_NAME) },
  { key: 'no-owner', group: 'show', name: 'No business owner', description: 'Applications with no business owner recorded.', whenEmpty: 'Every application has a business owner.', state: state({ owner: 'none' }, BY_NAME) },
  { key: 'costly-poor-fit', group: 'money', name: 'Costly, poor fit', description: 'Applications flagged as costly to run that fit the business poorly. Most expensive first.', whenEmpty: 'Nothing is flagged as costly with a poor fit. That can also mean run cost or fit has not been entered yet.', state: state({ signal: 'costly_poor_fit' }, COSTLIEST_FIRST) },
  { key: 'move-or-switch-off', group: 'money', name: 'Planned to move or switch off', description: 'Applications whose planned action is to move to another system or switch off. Most expensive first.', whenEmpty: 'Nothing is planned to move or switch off yet.', state: state({ disposition: MOVE_OR_SWITCH_OFF }, COSTLIEST_FIRST) },
  { key: 'cost-over-1m', group: 'money', name: 'Run cost over £1m', description: 'Applications that cost £1m a year or more to run. Most expensive first.', whenEmpty: 'No application is recorded at £1m a year or more to run.', state: state({ cost: COST_OVER_1M }, COSTLIEST_FIRST) },
  { key: 'uses-ai', group: 'ai', name: 'Systems using AI', description: 'Every system that uses AI: an agent, built-in AI features, or an AI model or service.', whenEmpty: 'No system records AI use yet.', state: state({ ai: 'uses_ai' }, BY_NAME) },
  { key: 'ai-acts-alone', group: 'ai', name: 'AI agents that act alone', description: 'AI agents that act without anyone checking first.', whenEmpty: 'No AI agent is recorded as acting alone.', state: state({ ai: 'acts_alone' }, BY_NAME) },
];

/** The AI views are offered only once some system records AI use; before that they would be a row of empty answers. */
export function portfolioViewsFor(rows: readonly PortfolioRow[]): PortfolioViewDef[] {
  const hasAi = rows.some((r) => aiUseReportValueOf(r.element) !== null);
  return PORTFOLIO_VIEWS.filter((v) => v.group !== 'ai' || hasAi);
}

export function portfolioViewSpec(view: PortfolioViewDef): ReportSpec {
  const made = portfolioStateToSpec(view.state);
  if (!made.ok) throw new Error(made.reason);
  return made.spec;
}

const STANDARD_TILE_NAMES: ReadonlySet<string> = new Set(STANDARD_DASHBOARDS.flatMap((d) => d.tiles.map((t) => t.name)));

function questionOf(s: PortfolioReportState): string {
  return JSON.stringify({ c: s.includeContainers, l: s.lifecycleStates, f: s.filters });
}
function sortOf(s: PortfolioReportState): string {
  return `${s.sortKey}:${s.sortDirection}`;
}

export interface OfferedSavedReport {
  row: SavedReportRow;
  spec: ReportSpec;
}

/**
 * The saved reports worth offering on this page: a plain list the page can show
 * as it is. Left out are reports that are charts, counts or row-limited tiles
 * (they belong on a dashboard), reports the page has no controls for, and
 * copies of a ready-made view above (same question and sort, or a standard
 * dashboard tile's name), so nothing appears twice.
 */
export function offeredSavedReports(reports: readonly SavedReportRow[]): OfferedSavedReport[] {
  const built = PORTFOLIO_VIEWS.map((v) => v.state);
  const seen = new Set<string>();
  const offered: OfferedSavedReport[] = [];
  for (const row of reports) {
    const parsed = parseReportSpec(row.spec);
    if (!parsed.ok || parsed.spec.source !== 'portfolio') continue;
    const spec = parsed.spec;
    if (spec.groupBy !== undefined || spec.presentation.kind !== 'table' || spec.presentation.limit !== undefined) continue;
    const restored = specToPortfolioState(spec);
    if (!restored.ok) continue;
    const sameQuestion = built.filter((b) => questionOf(b) === questionOf(restored.state));
    if (sameQuestion.some((b) => sortOf(b) === sortOf(restored.state)) || (sameQuestion.length > 0 && STANDARD_TILE_NAMES.has(row.name))) continue;
    const key = `${row.name}|${questionOf(restored.state)}|${sortOf(restored.state)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    offered.push({ row, spec });
  }
  return offered;
}
