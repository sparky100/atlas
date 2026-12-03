import { describe, expect, it } from 'vitest';
import type { SavedReportRow } from '../../db/types';
import { runReport } from '../../engine/reportQuery';
import { portfolioReportRow, portfolioStateToSpec, specToPortfolioState, type PortfolioReportState } from '../reports/portfolioReport';
import { STANDARD_DASHBOARDS } from '../reports/standardDashboards';
import { DEFAULT_PORTFOLIO_FILTERS, filterPortfolioRows } from './portfolioFilter';
import { PORTFOLIO_VIEWS, offeredSavedReports, portfolioViewSpec, portfolioViewsFor } from './portfolioViews';
import { fakeElement, fakeRow } from './portfolioTestFixtures';
import { sortPortfolioRows } from './portfolioSort';
import { visiblePortfolioRows } from './portfolioVisibility';

const owner = fakeElement('o', 'system');
const rows = [
  fakeRow({ element: fakeElement('a'), name: 'Alpha', cost: 'over_5m', fit: 'poor', criticality: 'critical', disposition: 'eliminate', businessOwner: owner, signals: [{ key: 'costly_poor_fit' } as never] }),
  fakeRow({ element: fakeElement('b', 'system', { aiUse: 'built_in' }), name: 'Beta', cost: '1m_5m', criticality: 'high', disposition: 'migrate' }),
  fakeRow({ element: fakeElement('c', 'system', { aiAutonomy: 'acts_alone' }), name: 'Gamma', cost: '50k_250k', businessOwner: owner, disposition: 'invest' }),
  fakeRow({ element: fakeElement('d'), name: 'Delta', cost: null }),
];

function names(rs: typeof rows): string[] {
  return rs.map((r) => r.name);
}

describe('ready-made Portfolio views', () => {
  it.each(PORTFOLIO_VIEWS.map((v) => [v.name, v] as const))('%s: the page and the report engine agree, and the view survives a save', (_n, view) => {
    const spec = portfolioViewSpec(view);
    const back = specToPortfolioState(JSON.parse(JSON.stringify(spec)) as typeof spec);
    expect(back).toEqual({ ok: true, state: view.state });
    const s = view.state;
    const page = sortPortfolioRows(filterPortfolioRows(visiblePortfolioRows(rows, s.includeContainers, s.lifecycleStates), s.filters), s.sortKey, s.sortDirection);
    const report = runReport(rows.map(portfolioReportRow), spec).rows.map((r) => r[0] as string);
    expect(report).toEqual(names(page));
  });

  it('picks the rows each question names', () => {
    const pick = (key: string) => {
      const v = PORTFOLIO_VIEWS.find((x) => x.key === key);
      if (!v) throw new Error(key);
      return names(sortPortfolioRows(filterPortfolioRows(rows, v.state.filters), v.state.sortKey, v.state.sortDirection));
    };
    expect(pick('critical')).toEqual(['Alpha']);
    expect(pick('no-planned-action')).toEqual(['Delta']);
    expect(pick('no-owner')).toEqual(['Beta', 'Delta']);
    expect(pick('costly-poor-fit')).toEqual(['Alpha']);
    expect(pick('move-or-switch-off')).toEqual(['Alpha', 'Beta']);
    expect(pick('cost-over-1m')).toEqual(['Alpha', 'Beta']);
    expect(pick('uses-ai')).toEqual(['Beta', 'Gamma']);
    expect(pick('ai-acts-alone')).toEqual(['Gamma']);
  });

  it('every view says what an empty answer means', () => {
    for (const v of PORTFOLIO_VIEWS) expect(v.whenEmpty.length).toBeGreaterThan(10);
  });

  it('offers the AI views only once some system records AI use', () => {
    expect(portfolioViewsFor([rows[0] as never, rows[3] as never]).some((v) => v.group === 'ai')).toBe(false);
    expect(portfolioViewsFor(rows).some((v) => v.group === 'ai')).toBe(true);
  });
});

describe('new Portfolio filters', () => {
  it('defaults filter nothing', () => {
    expect(filterPortfolioRows(rows, DEFAULT_PORTFOLIO_FILTERS)).toHaveLength(4);
  });
  it('£1m or more never counts an unset cost', () => {
    expect(names(filterPortfolioRows(rows, { ...DEFAULT_PORTFOLIO_FILTERS, cost: 'over_1m' }))).toEqual(['Alpha', 'Beta']);
  });
});

function savedRow(name: string, spec: unknown, over: Partial<SavedReportRow> = {}): SavedReportRow {
  return { id: `id-${name}`, org_id: 'o', model_id: 'm', name, description: '', spec: spec as SavedReportRow['spec'], spec_version: 1, visibility: 'organisation', created_by: 'u', created_at: '', updated_at: '', ...over };
}

function firstView(): PortfolioReportState {
  const v = PORTFOLIO_VIEWS[0];
  if (!v) throw new Error('no views');
  return v.state;
}

describe('saved reports offered on the Portfolio page', () => {
  it('offers none of the standard dashboard tiles: they are charts, counts, copies of a ready-made view, or beyond the page', () => {
    const tiles = STANDARD_DASHBOARDS.flatMap((d) => d.tiles.map((t) => savedRow(t.name, t.spec)));
    expect(offeredSavedReports(tiles).map((o) => o.row.name)).toEqual([]);
  });

  it('offers a team report the page can show, once', () => {
    const made = portfolioStateToSpec({ ...firstView(), sortKey: 'owner', sortDirection: 'asc' });
    if (!made.ok) throw new Error(made.reason);
    const a = savedRow('Renewals by owner', made.spec);
    const b = savedRow('Renewals by owner', made.spec, { id: 'second' });
    expect(offeredSavedReports([a, b]).map((o) => o.row.id)).toEqual(['id-Renewals by owner']);
  });

  it('leaves out a report with a chart or row limit, and one the page cannot express', () => {
    const made = portfolioStateToSpec(firstView());
    if (!made.ok) throw new Error(made.reason);
    const chart = savedRow('Chart', { ...made.spec, groupBy: 'lifecycle', presentation: { kind: 'donut' } });
    const limited = savedRow('Top ten', { ...made.spec, sort: [{ field: 'owner', direction: 'asc' }], presentation: { kind: 'table', limit: 10 } });
    const odd = savedRow('Odd', { ...made.spec, filters: [{ field: 'name', operator: 'eq', value: 'x' }] });
    expect(offeredSavedReports([chart, limited, odd])).toEqual([]);
  });
});
