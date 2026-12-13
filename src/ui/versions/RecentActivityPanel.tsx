import { Link } from 'react-router';
import type { UUID } from '../../contracts/delta';
import type { CommitRow } from '../../contracts/rows';
import { CollapsibleSection } from '../components/CollapsibleSection/CollapsibleSection';
import { EmptyState } from '../components/EmptyState/EmptyState';
import { Panel } from '../components/Panel/Panel';
import { Text } from '../components/Text/Text';
import { selectRecentActivity, splitActivitySubjects, type GroupedActivityItem } from '../home/groupRecentActivity';
import { truncateTitle } from '../home/buildHealthFindings';
import { formatRelativeTime } from '../time';
import styles from './RecentActivityPanel.module.css';
import { useRecentActivity } from './useRecentActivity';

function ActivitySubjects({ subjects, elementHref }: { subjects: { elementId: string; name: string }[]; elementHref: (elementId: string) => string }) {
  const { visible, hidden } = splitActivitySubjects(subjects);
  return (
    <Text as="p" tone="faint" size="xs">
      {visible.map((s, i) => (
        <span key={s.elementId}>
          {i > 0 && ', '}
          <Link to={elementHref(s.elementId)}>{s.name}</Link>
        </span>
      ))}
      {hidden.length > 0 && ` and ${String(hidden.length)} more`}
    </Text>
  );
}

/**
 * "What changed": the latest changes to the live model, who made them and what they touched. It was Home's Recent activity, moved to the History page (proposals/home-three-lenses, step 4a). Consecutive edits to one element read as one line.
 */
export function RecentActivityPanel({ modelId, userId, orgSlug, modelSlug }: { modelId: UUID; userId: UUID | null; orgSlug: string; modelSlug: string }) {
  const state = useRecentActivity(modelId, userId);
  const now = new Date();
  const elementHref = (elementId: string) => `/o/${orgSlug}/m/${modelSlug}/e/${elementId}`;
  const commitDiffHref = (commit: CommitRow) => (commit.parent_commit_id ? `/o/${orgSlug}/m/${modelSlug}/diff?ref=commit:${commit.id}&diff=commit:${commit.parent_commit_id}` : null);
  const { shown, rest } = selectRecentActivity(state.status === 'ready' ? state.commits : [], 5);

  function row(group: GroupedActivityItem) {
    const { latest, count, subject } = group;
    const diffHref = commitDiffHref(latest.commit);
    const title = truncateTitle(count > 1 && subject ? `${String(count)} edits to ${subject.name}` : latest.commit.title);
    return (
      <li key={group.key} className={styles.row}>
        <div className={styles.main}>
          {diffHref && count === 1 ? (
            <Link to={diffHref}>
              <Text as="span" size="sm">
                {title}
              </Text>
            </Link>
          ) : (
            <Text as="span" size="sm">
              {title}
            </Text>
          )}
          {count === 1 && latest.subjects.length > 0 && <ActivitySubjects subjects={latest.subjects} elementHref={elementHref} />}
          {count > 1 && subject && (
            <Text as="p" tone="faint" size="xs">
              <Link to={elementHref(subject.elementId)}>{subject.name}</Link>
            </Text>
          )}
        </div>
        <div className={styles.meta}>
          <Text as="span" tone="muted" size="sm">
            {latest.authorDisplay}
          </Text>
          <Text as="span" tone="faint" size="sm">
            {formatRelativeTime(latest.commit.created_at, now)}
          </Text>
        </div>
      </li>
    );
  }

  return (
    <Panel data-testid="recent-activity">
      <Text as="h2" size="xl">
        What changed
      </Text>
      {state.status === 'loading' && (
        <Text as="p" tone="muted" size="sm">
          Loading…
        </Text>
      )}
      {state.status === 'error' && (
        <Text as="p" tone="muted" size="sm">
          {state.message}
        </Text>
      )}
      {state.status === 'ready' &&
        (shown.length === 0 ? (
          <EmptyState>Nothing has changed yet.</EmptyState>
        ) : (
          <>
            <ul className={styles.list}>{shown.map(row)}</ul>
            {rest.length > 0 && (
              <CollapsibleSection title="View all" meta={`(${String(rest.length)} more)`} defaultOpen={false}>
                <ul className={styles.list}>{rest.map(row)}</ul>
              </CollapsibleSection>
            )}
          </>
        ))}
    </Panel>
  );
}
