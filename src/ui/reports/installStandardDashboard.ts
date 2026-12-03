/**
 * Creates a standard dashboard as ordinary, editable saved reports, a
 * dashboard and its tiles, owned by whoever adds it (ADR-027). Used by "Add
 * standard dashboards…" and by "Make my own copy to edit" on a built-in one.
 */
import type { UUID } from "../../contracts/delta";
import { addDashboardTile, createDashboard, createSavedReport } from "../../db/reports";
import { supabase } from "../supabaseClient";
import type { StandardDashboard } from "./standardDashboards";

export async function installStandardDashboard(
  d: StandardDashboard,
  ids: { orgId: UUID; modelId: UUID; userId: UUID },
  visibility: "private" | "organisation",
  name: string = d.name,
): Promise<UUID> {
  const dashboardId = crypto.randomUUID();
  // Reports first: a tile needs its report to exist, and a shared dashboard may only show shared reports.
  const reportIds: UUID[] = [];
  for (const t of d.tiles) {
    const created = await createSavedReport(supabase, {
      id: crypto.randomUUID(),
      orgId: ids.orgId,
      modelId: ids.modelId,
      name: t.name,
      description: t.description,
      spec: t.spec,
      visibility,
      createdBy: ids.userId,
    });
    reportIds.push(created.id);
  }
  await createDashboard(supabase, {
    id: dashboardId,
    orgId: ids.orgId,
    modelId: ids.modelId,
    name,
    visibility,
    createdBy: ids.userId,
  });
  for (const [position, t] of d.tiles.entries()) {
    const reportId = reportIds[position];
    if (reportId === undefined) continue;
    await addDashboardTile(supabase, {
      id: crypto.randomUUID(),
      dashboardId,
      reportId,
      position,
      kind: t.kind,
      size: t.size,
      rowLimit: t.rowLimit ?? null,
    });
  }
  return dashboardId;
}

