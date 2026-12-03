/** ADR-027 (F14 step 6b): the model's dashboards on the Reports hub, and a "New dashboard" form (contributors and above). */
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { UUID } from "../../contracts/delta";
import { createDashboard, listDashboards } from "../../db/reports";
import type { DashboardRow, MemberRole } from "../../db/types";
import { Button } from "../components/Button/Button";
import { Chip } from "../components/Chip/Chip";
import { Text } from "../components/Text/Text";
import { reportError } from "../errors/errorBannerStore";
import { canCreateChangeBranch } from "../orgs/roleGates";
import { supabase } from "../supabaseClient";
import { BUILT_IN_DASHBOARD_KEYS, builtInDashboard } from "./builtInDashboards";
import { StandardDashboardsOffer } from "./StandardDashboardsOffer";
import styles from "./SavedReportsLibrary.module.css";

export interface DashboardsListProps {
  modelId: UUID;
  orgId: UUID;
  userId: UUID | null;
  role: MemberRole | null;
  basePath: string;
}

export function DashboardsList({
  modelId,
  orgId,
  userId,
  role,
  basePath,
}: DashboardsListProps) {
  const navigate = useNavigate();
  const [dashboards, setDashboards] = useState<DashboardRow[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const canCreate = userId !== null && canCreateChangeBranch(role);

  useEffect(() => {
    let cancelled = false;
    listDashboards(supabase, modelId)
      .then((list) => {
        if (!cancelled) setDashboards(list);
      })
      .catch((e: unknown) => {
        reportError("Couldn't load dashboards.", e);
      });
    return () => {
      cancelled = true;
    };
  }, [modelId]);

  // Built in for everyone: always listed first, whatever the role and however empty the model.
  const builtIns = BUILT_IN_DASHBOARD_KEYS.flatMap((key) => {
    const b = builtInDashboard(key, orgId, modelId);
    return b === null ? [] : [{ key, b }];
  });

  return (
    <section className={styles.section}>
      <div className={styles.sectionHeader}>
        <Text as="h2" size="lg">
          Dashboards
        </Text>
        {canCreate && (
          <div className={styles.row}>
            {!creating && (
              <Button
                onClick={() => {
                  setCreating(true);
                }}
              >
                New dashboard…
              </Button>
            )}
            <StandardDashboardsOffer
              modelId={modelId}
              orgId={orgId}
              userId={userId}
              role={role}
              existing={dashboards}
              onAdded={(id) => {
                void navigate(`${basePath}/reports/dashboards/${id}`);
              }}
            />
          </div>
        )}
      </div>
      {dashboards.length === 0 && canCreate && (
        <Text as="p" tone="muted">
          A dashboard shows several saved reports together, live. Start from a
          standard one, or build your own.
        </Text>
      )}
      <ul className={styles.cards}>
        {builtIns.map(({ key, b }) => (
          <li key={key} className={styles.cardItem}>
            <Link
              to={`${basePath}/reports/dashboards/built-in/${key}`}
              className={styles.card}
            >
              <Text as="h3" size="md">
                {b.dashboard.name}
              </Text>
              <Text size="sm" tone="muted">
                {b.definition.summary}
              </Text>
              <span className={styles.cardMeta}>
                <Chip tone="info">Built in</Chip>
                <Text size="sm" tone="muted">
                  For everyone in the organisation
                </Text>
              </span>
            </Link>
          </li>
        ))}
        {dashboards.map((d) => (
          <li key={d.id} className={styles.cardItem}>
            <Link
              to={`${basePath}/reports/dashboards/${d.id}`}
              className={styles.card}
            >
              <Text as="h3" size="md">
                {d.name}
              </Text>
              <span className={styles.cardMeta}>
                <Chip
                  tone={d.visibility === "organisation" ? "info" : "neutral"}
                >
                  {d.visibility === "organisation" ? "Shared" : "Private"}
                </Chip>
                <Text size="sm" tone="muted">
                  Updated {d.updated_at.slice(0, 10)}
                </Text>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {canCreate && creating && (
        <form
          className={styles.row}
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() === "") return;
            const id = crypto.randomUUID();
            createDashboard(supabase, {
              id,
              orgId,
              modelId,
              name: name.trim(),
              createdBy: userId,
            })
              .then(() => navigate(`${basePath}/reports/dashboards/${id}`))
              .catch((err: unknown) => {
                reportError("Couldn't create the dashboard.", err);
                setMessage(
                  err instanceof Error
                    ? err.message
                    : "Couldn't create the dashboard.",
                );
              });
          }}
        >
          <input
            className={styles.input}
            aria-label="Dashboard name"
            value={name}
            maxLength={120}
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
          <Button type="submit" variant="primary" disabled={name.trim() === ""}>
            Create
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setCreating(false);
            }}
          >
            Cancel
          </Button>
          {message !== null && (
            <Text as="p" size="sm">
              {message}
            </Text>
          )}
        </form>
      )}
    </section>
  );
}
