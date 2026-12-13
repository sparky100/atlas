import { Link } from 'react-router';
import type { UUID } from '../../contracts/delta';
import type { MemberRole } from '../../db/types';
import { buildHealthFindings } from '../home/buildHealthFindings';
import { isCapabilityTileWeak } from '../home/capabilityTileFit';
import { useArchitectHomeInsights } from '../home/useArchitectHomeInsights';
import { useNeedsYou } from '../work/useNeedsYou';
import styles from './LensSummaryLine.module.css';
import { useProblemsState } from './problemsContext';

function count(n: number | null, one: string, many: string): string {
  if (n === null) return `… ${many}`;
  return `${String(n)} ${n === 1 ? one : many}`;
}

/**
 * The glance that replaces Home's one-screen briefing: how many problems on the capability map, how many things need you, how many health findings, each a link to where it is dealt with ("3 problems · 2 need you · 4 health findings"). It wraps on a phone and is never cut off. Live model only (proposals/home-three-lenses, step 3).
 */
export function LensSummaryLine({
  modelId,
  orgId,
  userId,
  role,
  orgSlug,
  modelSlug,
  onShowProblems,
}: {
  modelId: UUID;
  orgId: UUID;
  userId: UUID | null;
  role: MemberRole | null;
  orgSlug: string;
  modelSlug: string;
  onShowProblems: () => void;
}) {
  const problemsState = useProblemsState();
  const insights = useArchitectHomeInsights(modelId, userId);
  const needs = useNeedsYou(modelId, orgId, userId, role);
  const problems = problemsState?.status === 'ready' ? problemsState.data.tiles.filter((t) => isCapabilityTileWeak(t)).length : null;
  const findings = insights.status === 'ready' ? buildHealthFindings(insights.data, role, orgSlug, modelSlug).gridHealthChecks.length : null;
  const base = `/o/${orgSlug}/m/${modelSlug}`;
  return (
    <ul className={styles.line} aria-label="At a glance" data-testid="lens-summary">
      <li className={styles.item}>
        <button type="button" className={problems !== null && problems > 0 ? styles.warn : undefined} onClick={onShowProblems}>
          {count(problems, 'problem', 'problems')}
        </button>
      </li>
      <li className={styles.item}>
        <Link to={`${base}/projects`} className={needs !== null && needs.total > 0 ? styles.warn : undefined}>
          {needs === null ? '… need you' : `${String(needs.total)} ${needs.total === 1 ? 'needs' : 'need'} you`}
        </Link>
      </li>
      <li className={styles.item}>
        <Link to={`${base}/portfolio?view=health`} className={findings !== null && findings > 0 ? styles.warn : undefined}>
          {count(findings, 'health finding', 'health findings')}
        </Link>
      </li>
    </ul>
  );
}
