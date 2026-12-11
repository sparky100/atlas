import { useQuery } from '@tanstack/react-query';
import type { UUID } from '../../contracts/delta';
import { getDecision, getDecisionForOption, listDecisionLinksForDecision } from '../../db/decisions';
import { getDecisionOptionForBranch } from '../../db/decisionOptions';
import { getElementsByIds } from '../../db/elements';
import type { BranchRow } from '../../db/types';
import { reportError } from '../errors/errorBannerStore';
import { supabase } from '../supabaseClient';
import { DraftWithAi } from './DraftWithAi';
import { buildOptionBrief } from './optionBrief';

/** At most this many linked elements are read, so the lookup stays small (CLAUDE.md rule 8). */
const MAX_IDS = 50;

/**
 * On a decision option's change that has no edits yet: "Draft the edits with AI", already filled in from the
 * option and its decision, so nothing is retyped. The edits are drafted by the same capture run as "Draft with AI"
 * and, once a person has accepted them on the review screen, land on this same change, which keeps its decision
 * link and the Designer's mark. Nothing is saved by pressing the button: the form and the review screen come first.
 * Choosing an option turns its change from "explore" into "propose", so this does not look at the intent: it shows for any change that is an option of a decision.
 * Shows nothing for a change that is not an option, or when the organisation has Draft with AI off.
 */
export function DraftOptionEdits({ branch, orgId, modelId, userId, orgSlug, modelSlug, aiEnabled }: { branch: BranchRow; orgId: UUID; modelId: UUID; userId: UUID | null; orgSlug: string; modelSlug: string; aiEnabled: boolean }) {
  const { data } = useQuery({
    queryKey: ['changes', 'optionBrief', branch.id, branch.head_commit_id],
    enabled: aiEnabled && userId !== null && branch.kind === 'change',
    queryFn: async () => {
      try {
        const origin = await getDecisionForOption(supabase, branch.id);
        if (!origin) return null;
        const decision = await getDecision(supabase, origin.id);
        if (!decision) return null;
        const option = await getDecisionOptionForBranch(supabase, decision.id, branch.id);
        if (!option) return null;
        const links = (await listDecisionLinksForDecision(supabase, decision.id)).filter((l) => l.linked_type === 'element').slice(0, MAX_IDS);
        const linked = links.length > 0 ? await getElementsByIds(supabase, branch.head_commit_id, links.map((l) => l.linked_id)) : null;
        const elementNames = linked === null ? [] : [...linked.values()].map((e) => e.name);
        return {
          decisionTitle: decision.title,
          brief: buildOptionBrief({ optionTitle: option.title, optionSummary: option.summary, toWeigh: option.to_weigh, outcome: decision.outcome, elementNames }),
        };
      } catch (e) {
        reportError("Couldn't read this option to start a draft.", e);
        throw e;
      }
    },
  });
  if (!aiEnabled || userId === null || !data) return null;
  return (
    <DraftWithAi
      modelId={modelId}
      orgId={orgId}
      userId={userId}
      basePath={`/o/${orgSlug}/m/${modelSlug}`}
      prefill={{ title: data.brief.title, brief: data.brief.brief, truncated: data.brief.truncated, intoBranchId: branch.id, heading: `${data.brief.title} (option of "${data.decisionTitle}")` }}
    />
  );
}
