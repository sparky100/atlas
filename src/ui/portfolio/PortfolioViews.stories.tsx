import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import type { AnnualRunCost, Criticality, Disposition, FitForPurpose } from '../../contracts/delta';
import { parseReportSpec } from '../../contracts/reportSpec';
import { portfolioStateToSpec } from '../reports/portfolioReport';
import { STANDARD_DASHBOARDS } from '../reports/standardDashboards';
import { fakeElement, fakeRow } from './portfolioTestFixtures';
import { PortfolioView } from './PortfolioView';
import type { PortfolioData, PortfolioRow } from './usePortfolio';

/*
 * Visual review only (1280 / 900 / 390): the Portfolio page with its ready-made
 * views, over made-up applications, with the saved-reports request answered
 * from this file so no database is needed. The team's saved reports include
 * every standard dashboard tile, as a real model has, to show that none of them
 * clutters the list. Story content, never reachable from the app (rule 7).
 */
const MODEL = '11111111-1111-4111-8111-111111111111';
const ORG = '22222222-2222-4222-8222-222222222222';

interface Demo { name: string; cost: AnnualRunCost | null; fit: FitForPurpose | null; criticality: Criticality | null; disposition: Disposition | null; owner: string | null; attrs?: Record<string, string>; costlyPoorFit?: boolean }
const demo: Demo[] = [
  { name: 'Legacy Billing', cost: '1m_5m', fit: 'poor', criticality: 'critical', disposition: null, owner: 'Finance', costlyPoorFit: true },
  { name: 'Field Scheduler', cost: '250k_1m', fit: 'poor', criticality: 'high', disposition: 'migrate', owner: 'Operations', costlyPoorFit: true },
  { name: 'Smallworld GIS', cost: '250k_1m', fit: 'poor', criticality: 'high', disposition: null, owner: null, costlyPoorFit: true },
  { name: 'Customer Portal', cost: '50k_250k', fit: 'good', criticality: 'high', disposition: 'invest', owner: 'Customer Service', attrs: { aiUse: 'built_in' } },
  { name: 'Outage Triage Agent', cost: 'under_50k', fit: 'good', criticality: 'medium', disposition: null, owner: null, attrs: { aiAutonomy: 'acts_alone' } },
  { name: 'Meter Data Store', cost: 'over_5m', fit: 'adequate', criticality: 'critical', disposition: 'tolerate', owner: 'Operations' },
  { name: 'HR Records', cost: 'under_50k', fit: 'good', criticality: 'low', disposition: 'tolerate', owner: 'People' },
];

function rowsFor(items: readonly Demo[]): PortfolioRow[] {
  return items.map((d, i) =>
    fakeRow({
      element: fakeElement(`33333333-3333-4333-8333-33333333333${String(i)}`, 'system', d.attrs ?? {}),
      name: d.name,
      cost: d.cost,
      fit: d.fit,
      criticality: d.criticality,
      disposition: d.disposition,
      lifecycleStatus: 'active',
      businessOwner: d.owner === null ? null : fakeElement(`44444444-4444-4444-8444-44444444444${String(i)}`, 'system'),
      signals: d.costlyPoorFit === true ? [{ key: 'costly_poor_fit', calm: false, reason: 'Costs a lot to run and fits the business poorly.' } as never] : [],
    }),
  );
}

function dataFor(items: readonly Demo[]): PortfolioData {
  return { commitId: '55555555-5555-4555-8555-555555555555', rows: rowsFor(items), capabilitiesById: new Map() };
}

const made = portfolioStateToSpec({ includeContainers: false, lifecycleStates: ['active'], filters: { kind: 'all', signal: 'all', cost: 'all', criticality: 'high', disposition: 'all', owner: 'all', ai: 'all' }, sortKey: 'owner', sortDirection: 'asc' });
const owned = made.ok ? parseReportSpec(JSON.parse(JSON.stringify(made.spec))) : made;
const savedRows = [
  ...(owned.ok ? [{ id: '66666666-6666-4666-8666-666666666666', org_id: ORG, model_id: MODEL, name: 'High criticality by owner', description: 'High criticality, grouped by owner for the board pack.', spec: owned.spec, spec_version: 1, visibility: 'organisation', created_by: ORG, created_at: '2026-11-20T00:00:00Z', updated_at: '2026-11-20T00:00:00Z' }] : []),
  ...STANDARD_DASHBOARDS.flatMap((d) => d.tiles.map((t, i) => ({ id: `77777777-7777-4777-8777-${String(STANDARD_DASHBOARDS.indexOf(d))}${String(i).padStart(11, '0')}`, org_id: ORG, model_id: MODEL, name: t.name, description: t.description, spec: t.spec, spec_version: 1, visibility: 'organisation', created_by: ORG, created_at: '2026-11-23T00:00:00Z', updated_at: '2026-11-23T00:00:00Z' }))),
];

// The saved-reports request is the only network call the page makes here.
const realFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.includes('/rest/v1/saved_reports')) return Promise.resolve(new Response(JSON.stringify(savedRows), { status: 200, headers: { 'content-type': 'application/json' } }));
  return realFetch(input, init);
};

const common = { elementHref: (id: string) => `#${id}`, savedReports: { modelId: MODEL, orgId: ORG, userId: ORG, role: 'contributor' as const } };

const meta = { title: 'Portfolio/Views', component: PortfolioView, parameters: { layout: 'padded' }, decorators: [(Story) => <MemoryRouter><Story /></MemoryRouter>] } satisfies Meta<typeof PortfolioView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithAiRecorded: Story = { args: { ...common, data: dataFor(demo) } };
/** No system records AI use, so the AI views are not offered; nothing is planned to move, so that view shows its explanation. */
export const NoAiAndNothingPlanned: Story = { args: { ...common, data: dataFor(demo.filter((d) => d.attrs === undefined).map((d) => ({ ...d, disposition: null }))) } };
