import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { BranchRow } from '../../db/types';
import { hasAppliedBriefJobForBranch } from '../../db/captureJobs';
import { getDecisionForOption } from '../../db/decisions';
import { reportError } from '../errors/errorBannerStore';
import { supabase } from '../supabaseClient';
import { isAiDraftChange } from './aiDraftChange';
import { isImportChange } from './importChange';
import { Chip } from '../components/Chip/Chip';
import { Text } from '../components/Text/Text';

/**
 * "From decision: …" / "From an import" on a change page, so a change always says where it came from — the decision it is an option of links straight to it. A change with neither origin shows nothing. The project it belongs to is shown separately by `ChangeProjectAssignment`.
 */
export function ChangeOrigin({ branch, orgSlug, modelSlug }: { branch: BranchRow; orgSlug: string; modelSlug: string }) {
  const { data: decision } = useQuery({
    queryKey: ['changes', 'originDecision', branch.id],
    queryFn: async () => {
      try {
        return await getDecisionForOption(supabase, branch.id);
      } catch (e) {
        reportError("Couldn't check whether this change came from a decision.", e);
        throw e;
      }
    },
    enabled: branch.kind === 'change',
  });
  const { data: aiEdits } = useQuery({
    queryKey: ['changes', 'aiEditsApplied', branch.id, branch.head_commit_id],
    queryFn: async () => {
      try {
        return await hasAppliedBriefJobForBranch(supabase, branch.id);
      } catch (e) {
        reportError("Couldn't check whether AI drafted edits on this change.", e);
        throw e;
      }
    },
    enabled: branch.kind === 'change',
  });
  if (decision) {
    return (
      <div>
        <Text as="p" size="sm" tone="muted">
          From decision: <Link to={`/o/${orgSlug}/m/${modelSlug}/decisions/${decision.id}`}>{decision.title}</Link>
        </Text>
        {aiEdits === true && (
          <div data-testid="change-ai-edits-mark">
            <Chip tone="info">Edits drafted by AI from the option's description</Chip>
            <Text as="p" size="sm" tone="muted">
              A person accepted each edit on the review screen. The change still needs reviewers before it goes live.
            </Text>
          </div>
        )}
      </div>
    );
  }
  if (isAiDraftChange(branch)) {
    return (
      <div data-testid="change-ai-draft-origin">
        <Chip tone="info">Drafted by AI from a written description</Chip>
        <Text as="p" size="sm" tone="muted">
          Not from a decision, so it has no options, evidence or outcome behind it. Each edit was accepted by a person on the review screen, and the change still needs reviewers before it goes live.
        </Text>
      </div>
    );
  }
  if (isImportChange(branch)) {
    return (
      <Text as="p" size="sm" tone="muted">
        From an import
      </Text>
    );
  }
  return null;
}
