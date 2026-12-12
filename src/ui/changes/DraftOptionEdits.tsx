import { Text } from '../components/Text/Text';
import { useQuery } from '@tanstack/react-query';
import type { UUID } from '../../contracts/delta';
import { getDecision, getDecisionForOption, listDecisionLinksForDecision } from '../../db/decisions';
import { getDecisionOptionForBranch, getOptionApproachForBranch } from '../../db/decisionOptions';
import { getElementsByIds } from '../../db/elements';
import { listCatalogueSources } from '../../db/productCatalogue';
import type { BranchRow } from '../../db/types';
import { reportError } from '../errors/errorBannerStore';
import { supabase } from '../supabaseClient';
import { DraftWithAi } from './DraftWithAi';
import { buildOptionBrief, optionHasDraftableEdits, optionNameLabel, type OptionBriefInput } from './optionBrief';

/** At most this many linked elements are read, so the lookup stays small (CLAUDE.md rule 8). */
const MAX_IDS = 50;

/**
 * On a decision option's change that has no edits yet: "Draft the edits with AI", already filled in from the
 * option and its decision, so nothing is retyped. The brief is written as instructions in the model's own names (see `optionBrief.ts`),
 * because the drafting step only returns edits that are asked for. Keep and No change show no button: they have no edits to draft. The edits are drafted by the same capture run as "Draft with AI"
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
        const all = linked === null ? [] : [...linked.values()];
        const approach = await getOptionApproachForBranch(supabase, branch.id);
        // A "Use <product>" or "Buy <product>" option may carry its product as a saved source: that is the name to start from.
        let initialName = '';
        if (approach === 'buy' || approach === 'use') {
          const sources = (await listCatalogueSources(supabase, decision.id)).filter((r) => r.option_id === option.id);
          initialName = sources.length === 1 ? (sources[0]?.snapshot.product ?? '') : '';
        }
        const input: Omit<OptionBriefInput, 'newName'> = {
          approach,
          optionTitle: option.title,
          optionSummary: option.summary,
          toWeigh: option.to_weigh,
          outcome: decision.outcome,
          capabilityNames: all.filter((e) => e.element_type === 'capability').map((e) => e.name),
          // system-only: modules are never drafted by the AI step, so only whole systems are named.
          systemNames: all.filter((e) => e.element_type === 'system').map((e) => e.name),
        };
        return { decisionTitle: decision.title, input, initialName };
      } catch (e) {
        reportError("Couldn't read this option to start a draft.", e);
        throw e;
      }
    },
  });
  // Keep and No change change nothing in the model, so there are no edits to ask the AI for.
  if (!aiEnabled || userId === null || !data || !optionHasDraftableEdits(data.input.approach)) return null;
  const { input, initialName, decisionTitle } = data;
  const build = (name: string) => buildOptionBrief({ ...input, newName: name });
  return (
    <div data-testid="draft-with-ai-route">
      <Text as="h2" size="md">
        Or have the Designer draft them
      </Text>
      <Text as="p" tone="muted" size="sm">
        Marked as drafted by the Designer. Filled in from this option; you review and edit before anything is saved.
      </Text>
    <DraftWithAi
      modelId={modelId}
      orgId={orgId}
      userId={userId}
      basePath={`/o/${orgSlug}/m/${modelSlug}`}
      prefill={{ title: input.optionTitle.trim().slice(0, 100), build, nameLabel: optionNameLabel(input.approach), initialName, intoBranchId: branch.id, heading: `${input.optionTitle.trim()} (option of "${decisionTitle}")` }}
    />
    </div>
  );
}
