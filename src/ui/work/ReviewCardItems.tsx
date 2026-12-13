import { Link } from 'react-router';
import type { UUID } from '../../contracts/delta';
import { useAuth } from '../auth/useAuth';
import { Chip } from '../components/Chip/Chip';
import { Text } from '../components/Text/Text';
import { captureJobStatusLabel, captureJobStatusTone } from '../capture/captureJobStatus';
import { useCaptureJobs } from '../capture/useCaptureJob';
import { mergeRequestStatusLabel, mergeRequestStatusTone } from '../reviews/mergeRequestStatus';
import { useReviewQueue } from '../reviews/useReviewQueue';
import styles from '../routes/WorkPage.module.css';

/**
 * The items behind the Work overview's "Waiting for review" count: the open merge requests and the import drafts with something left to decide, the same two things the review page lists, each linking to where the person reviews it. Without this the card showed only a number.
 */
export function ReviewCardItems({ modelId, orgId, base, emptyText, limit }: { modelId: UUID; orgId: UUID | null; base: string; emptyText: string; limit: number }) {
  const state = useReviewQueue(modelId);
  const { userId } = useAuth();
  const { jobs } = useCaptureJobs(modelId, orgId ?? modelId, userId);
  if (state.status === 'loading') return <div className={styles.empty}>Checking…</div>;
  if (state.status === 'error') return <div className={styles.empty}>{state.message}</div>;
  const drafts = jobs.filter((j) => j.status === 'parsed');
  if (state.rows.length === 0 && drafts.length === 0) return <div className={styles.empty}>{emptyText}</div>;
  const items = [
    ...state.rows.map((row) => ({
      key: row.request.id,
      title: row.branch?.title ?? row.branch?.name ?? row.request.branch_id,
      to: `${base}/review/${row.request.id}`,
      chipLabel: mergeRequestStatusLabel(row.request.status),
      tone: mergeRequestStatusTone(row.request.status),
      kind: 'Change',
    })),
    ...drafts.map((job) => ({ key: job.id, title: job.inputName, to: `${base}/review/capture/${job.id}`, chipLabel: captureJobStatusLabel(job), tone: captureJobStatusTone(job), kind: 'Import draft' })),
  ];
  return (
    <>
      {items.slice(0, limit).map((item) => (
        <div key={item.key} className={styles.item}>
          <Link to={item.to}>{item.title}</Link>
          <div className={styles.itemMeta}>
            <Chip tone={item.tone}>{item.chipLabel}</Chip>
            <Text as="span" size="xs" tone="muted">
              {item.kind}
            </Text>
          </div>
        </div>
      ))}
    </>
  );
}
