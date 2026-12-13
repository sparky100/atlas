import { Link } from 'react-router';
import { CollapsibleSection } from '../components/CollapsibleSection/CollapsibleSection';
import { FindingCard } from '../components/HealthFinding/FindingCard';
import { joinWithMore } from '../components/HealthFinding/healthFindingFormat';
import { Panel } from '../components/Panel/Panel';
import { Text } from '../components/Text/Text';
import type { MemberRole } from '../../db/types';
import { canStartDecision } from '../orgs/useMembership';
import { checksClearLabel, type HealthCheck } from './healthChecks';
import type { ArchitectHomeInsightsState } from './useArchitectHomeInsights';
import styles from './DoorHome.module.css';
import type { ReactNode } from 'react';

import { resolveCardAction, type HealthFindingsGroups } from './buildHealthFindings';

export interface HealthFindingsPanelProps {
  insights: ArchitectHomeInsightsState;
  role: MemberRole | null;
  orgSlug: string;
  modelSlug: string;
  findings: HealthFindingsGroups;
  showHealthFindings: boolean;
  showAssurance: boolean;
  designerOffered: boolean;
  designerWhyNot: { text: string; canFix: boolean } | null | undefined;
  hasOrganisation: boolean;
  /** A link across to where the other kind of finding lives (Home links to Overview). */
  crossLink?: ReactNode;
}

/** The Health findings and Assurance panel: finding cards, one-line information rows and "N checks clear". */
export function HealthFindingsPanel({ insights, role, orgSlug, modelSlug, findings, showHealthFindings, showAssurance, designerOffered, designerWhyNot, hasOrganisation, crossLink }: HealthFindingsPanelProps) {
  const insightsData = insights.status === 'ready' ? insights.data : null;
  const { gridHealthChecks, infoHealthChecks, clearHealthChecks, gridAssuranceChecks, infoAssuranceChecks, clearAssuranceChecks } = findings;
  function findingGrid(checks: readonly HealthCheck[]) {
    if (checks.length === 0) return null;
    return (
      <div className={styles.findingGrid}>
        {checks.map((check) => (
          <FindingCard key={check.key} count={check.count} summary={check.summary} items={check.items} severity={check.severity} action={resolveCardAction(check)} elementHref={(id) => `/o/${orgSlug}/m/${modelSlug}/e/${id}`} />
        ))}
      </div>
    );
  }

  // Item 3: "informational findings as single-line rows beneath the
  // grid" — one line each, no card box or tint, but still naming the
  // affected items (truncated the same "and N more" way a grid card's own
  // names line does) and carrying the same inline action a grid card
  // would — the only thing that changes for an informational finding is
  // the chrome, not whether its own names/action are one click away.
  function infoRows(checks: readonly HealthCheck[]) {
    if (checks.length === 0) return null;
    return (
      <div className={styles.infoRows}>
        {checks.map((check) => (
          <Text key={check.key} as="p" size="sm" tone="muted">
            {check.summary}
            {check.items.length > 0 && ` — ${joinWithMore(check.items)}`}
            {check.browseHref !== undefined && (
              <>
                {' · '}
                <Link to={check.browseHref}>
                  <Text as="span" size="sm">
                    {check.browseLabel ?? 'Review →'}
                  </Text>
                </Link>
              </>
            )}
          </Text>
        ))}
      </div>
    );
  }

  function clearChecksSection(checks: readonly HealthCheck[]) {
    if (checks.length === 0) return null;
    return (
      <CollapsibleSection title={checksClearLabel(checks.length)} defaultOpen={false}>
        <div className={styles.infoRows}>
          {checks.map((check) => (
            <Text key={check.key} as="p" tone="muted">
              {check.summary}
            </Text>
          ))}
        </div>
      </CollapsibleSection>
    );
  }


  return (
          <Panel data-testid="health-findings-panel">
            <Text as="h2" size="xl" className={styles.sectionTitle}>
              Health findings
            </Text>

            {/* Prompt 7k item 3's own link into BoundaryCrossingsPage.tsx's
                full list. */}
            <Link to={`/o/${orgSlug}/m/${modelSlug}/boundary-crossings`}>
              <Text as="span" tone="muted" size="sm">
                View boundary crossings →
              </Text>
            </Link>
            {/* UI-principles §3: where capabilities are weak is Overview's to show, not repeated here. */}
            {crossLink}
            {canStartDecision(role) && hasOrganisation && (
              <div data-testid="designer-hint">
                <Text as="p" tone="muted" size="sm">
                  {designerOffered
                    ? 'The Designer can draft options for a finding: choose "Start a decision →" on it, then "Draft options with the Designer".'
                    : (designerWhyNot?.text ?? '')}{' '}
                  {!designerOffered && designerWhyNot?.canFix === true && <Link to={`/o/${orgSlug}/settings`}>Open organisation settings</Link>}
                </Text>
              </div>
            )}

            {/* E8 item (4): Health findings load after first paint
                (`useArchitectHomeInsights.ts`) — everything below reads
                `insightsData`, so it's all gated on that being ready. */}
            {insights.status === 'error' ? (
              <Text as="p" tone="muted" size="sm">
                {insights.message}
              </Text>
            ) : !insightsData ? (
              <Text as="p" tone="muted" size="sm">
                Loading…
              </Text>
            ) : (
              <>
                {showHealthFindings && (
                  <>
                    {findingGrid(gridHealthChecks)}
                    {infoHealthChecks.length > 0 && <div className={styles.infoRows}>{infoRows(infoHealthChecks)}</div>}
                    {clearChecksSection(clearHealthChecks)}
                  </>
                )}

                {/* Item 5: Assurance keeps its own heading but uses the same
                    grid/info-rows shape as Health findings above. */}
                {showAssurance && (
                  <>
                    <Text as="h3" size="lg" className={styles.subsectionTitle}>
                      Assurance
                    </Text>
                    {findingGrid(gridAssuranceChecks)}
                    {infoRows(infoAssuranceChecks)}
                    {clearChecksSection(clearAssuranceChecks)}
                  </>
                )}
              </>
            )}
          </Panel>
  );
}
