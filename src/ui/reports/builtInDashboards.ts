/**
 * The dashboards every member sees without anyone setting them up. A built-in
 * dashboard is a *definition in code* (`standardDashboards.ts`), run live over
 * the model's main head like any saved report. Nothing is stored: there are
 * no `dashboards`, `saved_reports` or `dashboard_tiles` rows behind it, so it
 * needs no migration, no backfill, and every existing and new organisation
 * has it at once. It creates no fact about the architecture (rule 7: a query
 * definition, not seed data). Only the Application portfolio overview is
 * built in; it has no cost column or tile (A2). Pure.
 */
import type { UUID } from '../../contracts/delta';
import type { DashboardRow, DashboardTileRow, SavedReportRow } from '../../db/types';
import { STANDARD_DASHBOARDS, type StandardDashboard } from './standardDashboards';

/** The only built-in dashboard: its key in `STANDARD_DASHBOARDS` and in the URL (`/reports/dashboards/built-in/:key`). */
export const BUILT_IN_DASHBOARD_KEYS = ['portfolio-overview'] as const;
export type BuiltInDashboardKey = (typeof BUILT_IN_DASHBOARD_KEYS)[number];

export function isBuiltInDashboardKey(key: string | undefined): key is BuiltInDashboardKey {
  return BUILT_IN_DASHBOARD_KEYS.some((k) => k === key);
}

/** The standard dashboards a person may still add as their own copy; the built-in ones are already there for everyone. */
export function addableStandardDashboards(): readonly StandardDashboard[] {
  return STANDARD_DASHBOARDS.filter((d) => !isBuiltInDashboardKey(d.key));
}

export interface BuiltInDashboard {
  definition: StandardDashboard;
  dashboard: DashboardRow;
  tiles: DashboardTileRow[];
  reports: SavedReportRow[];
}

/** Zero is not a user: these rows exist only in memory and are never written anywhere. */
const NOBODY: UUID = '00000000-0000-4000-8000-000000000000';
const EPOCH = '1970-01-01T00:00:00.000Z';

/** Stable ids from position alone (rule 6: nothing random). */
function fixedId(kind: number, n: number): UUID {
  return `b17b17b1-0000-4000-8000-${String(kind).padStart(4, '0')}${String(n).padStart(8, '0')}`;
}

export function builtInDashboard(key: BuiltInDashboardKey, orgId: UUID, modelId: UUID): BuiltInDashboard | null {
  const definition = STANDARD_DASHBOARDS.find((d) => d.key === key);
  if (definition === undefined) return null;
  const dashboard: DashboardRow = { id: fixedId(1, 0), org_id: orgId, model_id: modelId, name: definition.name, visibility: 'organisation', created_by: NOBODY, created_at: EPOCH, updated_at: EPOCH };
  const reports: SavedReportRow[] = definition.tiles.map((t, i) => ({
    id: fixedId(2, i),
    org_id: orgId,
    model_id: modelId,
    name: t.name,
    description: t.description,
    spec: JSON.parse(JSON.stringify(t.spec)) as SavedReportRow['spec'],
    spec_version: t.spec.specVersion,
    visibility: 'organisation',
    created_by: NOBODY,
    created_at: EPOCH,
    updated_at: EPOCH,
  }));
  const tiles: DashboardTileRow[] = definition.tiles.map((t, i) => ({ id: fixedId(3, i), dashboard_id: dashboard.id, report_id: fixedId(2, i), position: i, kind: t.kind, size: t.size, row_limit: t.rowLimit ?? null }));
  return { definition, dashboard, tiles, reports };
}
