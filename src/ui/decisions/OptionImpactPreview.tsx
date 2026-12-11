import { ImpactTierList } from '../changes/ImpactTierList';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { UUID } from '../../contracts/delta';
import { getBranch } from '../../db/branches';
import { loadChangeSummariesForModel } from '../../db/changeSummary';
import { ChangeImpactPreviewBody } from '../changes/ChangeImpactPreview';
import { Button } from '../components/Button/Button';
import { Text } from '../components/Text/Text';
import { supabase } from '../supabaseClient';
import styles from './DecisionOptionCards.module.css';

export interface OptionImpactPreviewProps {
  modelId: UUID;
  branchId: UUID;
  /** `/o/<org>/m/<model>` */
  base: string;
  decisionId: UUID;
  /** Elements the decision names in scope (directly affected). */
  scopeIds?: ReadonlySet<UUID> | undefined;
  /** Close the preview. */
  onClose: () => void;
}

/**
 * The change page's Today / After picture for one decision option, drawn where the person is comparing options. It reads the
 * option's own change and the live model; nothing is written and no AI is involved. Loaded only once opened. An option whose
 * change has no edits yet says so and points to the change, rather than showing an empty picture.
 */
export function OptionImpactPreview({ modelId, branchId, base, decisionId, scopeIds, onClose }: OptionImpactPreviewProps) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['option-impact-preview', modelId, branchId],
    queryFn: async () => {
      const branch = await getBranch(supabase, branchId);
      if (branch === null) return null;
      const summary = (await loadChangeSummariesForModel(supabase, modelId, [branch])).get(branchId) ?? null;
      return { branch, summary };
    },
    staleTime: 0,
  });

  let body;
  if (isError) {
    body = (
      <>
        <Text as="p" tone="muted">We couldn&rsquo;t read this option&rsquo;s change just now. The decision itself is unaffected.</Text>
        <div><Button variant="secondary" type="button" onClick={() => { void refetch(); }}>Try again</Button></div>
      </>
    );
  } else if (isPending) {
    body = <Text as="p" tone="muted">Reading the option&rsquo;s change…</Text>;
  } else if (data === null) {
    body = <Text as="p" tone="muted">This option&rsquo;s change no longer exists.</Text>;
  } else if (data.summary === null || data.summary.description === 'No changes yet') {
    body = (
      <Text as="p" tone="muted">
        Nothing has been drafted in this option yet, so there is no picture to show. <Link to={`${base}/changes/${branchId}`}>Draft the edits →</Link>
      </Text>
    );
  } else {
    body = (
      <>
        <ChangeImpactPreviewBody modelId={modelId} branch={data.branch} affectedCapabilities={data.summary.affectedCapabilities} base={base} />
        <ImpactTierList affectedCapabilities={data.summary.affectedCapabilities} connectedSystems={data.summary.connectedSystems} scopeIds={scopeIds ?? null} base={base} />
        <Text as="p" size="sm"><Link to={`${base}/decisions/${decisionId}/options/${branchId}/landscape`}>Show on the full landscape →</Link></Text>
      </>
    );
  }

  return (
    <li className={styles.preview} data-testid="option-impact-preview">
      <div className={styles.previewHead}>
        <Text as="span" size="md" className={styles.title}>Preview impact <Text as="span" size="sm" tone="muted">— today and this option</Text></Text>
        <Button variant="ghost" type="button" onClick={onClose}>Hide preview</Button>
      </div>
      {body}
    </li>
  );
}
