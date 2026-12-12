import { useState } from 'react';
import { Link } from 'react-router';
import { beingChangedSummary } from '../../elements/beingChanged';
import type { BeingChanged, BeingChangedRow } from '../../elements/beingChanged';
import { branchStatusTone } from '../../changes/branchStatus';
import { todayIsoDate } from '../../landscape/asAt';
import { projectDateNote } from '../../projects/projectDateNote';
import type { BranchStatus } from '../../../db/types';
import { Chip } from '../Chip/Chip';
import { LinkButton } from '../Button/LinkButton';
import { Text } from '../Text/Text';
import styles from './BeingChangedSection.module.css';

export const BEING_CHANGED_ANCHOR = 'being-changed';
/** Rows shown before "Show all": the first five, in the fixed order projects, decisions, changes. */
export const BEING_CHANGED_VISIBLE = 5;

export interface BeingChangedSectionProps {
  data: BeingChanged;
  orgSlug: string;
  modelSlug: string;
  /** Links for the empty state, absent for a viewer who cannot start either. */
  startProjectHref?: string | undefined;
  startDecisionHref?: string | undefined;
  /** Today as YYYY-MM-DD; injected so a test never depends on the clock. */
  todayIso?: string;
}

const GROUPS: { group: BeingChangedRow['group']; label: string }[] = [
  { group: 'project', label: 'Projects' },
  { group: 'decision', label: 'Decisions' },
  { group: 'change', label: 'Changes' },
];

function projectStatusLabel(status: string): string {
  return status === 'on_hold' ? 'On hold' : status === 'active' ? 'Active' : status;
}

/**
 * The one place the element page says what is acting on this element: open projects, proposed decisions and
 * in-flight changes, with each one's own state and why it is listed. It stays on the page when empty and says so,
 * so "nothing is changing this" reads as an answer and not as a section that did not load.
 */
export function BeingChangedSection({ data, orgSlug, modelSlug, startProjectHref, startDecisionHref, todayIso = todayIsoDate() }: BeingChangedSectionProps) {
  const [showAll, setShowAll] = useState(false);
  const base = `/o/${orgSlug}/m/${modelSlug}`;
  const shown = showAll ? data.rows : data.rows.slice(0, BEING_CHANGED_VISIBLE);
  const total = data.rows.length;

  if (total === 0) {
    return (
      <div data-testid="being-changed-empty">
        <Text as="p" tone="muted">
          Nothing is changing this. No open project, decision or change names it.
        </Text>
        {(startProjectHref !== undefined || startDecisionHref !== undefined) && (
          <div className={styles.actions}>
            {startProjectHref !== undefined && (
              <LinkButton to={startProjectHref} variant="secondary">
                Start a project…
              </LinkButton>
            )}
            {startDecisionHref !== undefined && (
              <LinkButton to={startDecisionHref} variant="secondary">
                Start a decision…
              </LinkButton>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div data-testid="being-changed">
      <Text as="p" tone="muted" size="sm">
        {beingChangedSummary(data.counts)}
      </Text>
      {GROUPS.map(({ group, label }) => {
        const rows = shown.filter((r) => r.group === group);
        if (rows.length === 0) return null;
        return (
          <div key={group}>
            <Text as="p" tone="muted" size="xs" className={styles.groupLabel}>
              {label}
            </Text>
            <ul className={styles.list}>
              {rows.map((row) => (
                <li key={`${row.group}-${row.id}`} className={styles.row}>
                  {row.group === 'project' && (
                    <>
                      <div className={styles.titleLine}>
                        <Link to={`${base}/projects/${row.id}`}>
                          <Text as="span">{row.title}</Text>
                        </Link>
                        <Chip tone={row.status === 'on_hold' ? 'warn' : 'ok'}>{projectStatusLabel(row.status)}</Chip>
                      </div>
                      <Text as="span" tone="muted" size="sm">
                        {projectDateNote({ start_date: row.startDate, target_date: row.targetDate }, todayIso).text}
                      </Text>
                      <Text as="span" tone="muted" size="sm">
                        {row.reasons.join('; ')}
                      </Text>
                    </>
                  )}
                  {row.group === 'decision' && (
                    <>
                      <div className={styles.titleLine}>
                        <Link to={`${base}/decisions/${row.id}`}>
                          <Text as="span">{row.title}</Text>
                        </Link>
                        <Chip tone="neutral">Proposed</Chip>
                      </div>
                      <Text as="span" tone="muted" size="sm">
                        {row.optionCount === 0 ? 'No options yet' : `${String(row.optionCount)} ${row.optionCount === 1 ? 'option' : 'options'}, none chosen`}
                      </Text>
                    </>
                  )}
                  {row.group === 'change' && (
                    <>
                      <div className={styles.titleLine}>
                        <Link to={`${base}/changes/${row.id}`}>
                          <Text as="span">{row.title}</Text>
                        </Link>
                        <Chip tone={branchStatusTone(row.status as BranchStatus)}>{row.status.replace('_', ' ')}</Chip>
                      </div>
                      <Text as="span" tone="muted" size="sm">
                        {row.projectId !== null ? (
                          <>
                            Project: <Link to={`${base}/projects/${row.projectId}`}>{row.projectTitle ?? 'Open project'}</Link>
                          </>
                        ) : (
                          'Not in a project'
                        )}
                      </Text>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {total > BEING_CHANGED_VISIBLE && (
        <button
          type="button"
          onClick={() => {
            setShowAll(!showAll);
          }}
          aria-expanded={showAll}
        >
          {showAll ? 'Show fewer' : `Show all ${String(total)}`}
        </button>
      )}
    </div>
  );
}
