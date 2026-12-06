import type { UUID } from '../../contracts/delta';
import { createDecision, createDecisionLink } from '../../db/decisions';
import type { DecisionLinkedType, DecisionRow } from '../../db/types';
import { reportError } from '../errors/errorBannerStore';
import { supabase } from '../supabaseClient';
import { addBaseline } from './addBaseline';
import { addProductOption, type ProductForOption } from './addProductOption';
import { addStartingPoints } from './addStartingPoints';
import type { OptionSuggestion } from './optionSuggestions';
import { clockNow, pendingKey, savePending, type PendingOption, type StorageLike } from './pendingOptions';

export interface StartDecisionInput {
  /** Minted by the caller, so a retry does not start a second decision. */
  id: UUID;
  orgId: UUID;
  modelId: UUID;
  userId: UUID;
  title: string;
  statement: string;
  outcome?: string;
  ownerId: UUID;
  /** `YYYY-MM-DD`, or empty for none. */
  neededBy?: string;
  sourceFindingKey?: string;
  lensMapUrl?: string;
  /** The project the decision starts inside, when it starts from one. */
  projectId?: UUID | null;
  /** The chosen option this decision follows, when it is the "which product" follow-on. */
  followsOptionId?: UUID;
  /** The Designer drafted part of the context: recorded so the decision says so. */
  aiDraft?: { agent: 'designer'; draftedAt: string; edited: boolean };
  /** What the decision is about. */
  links: readonly { linkedType: DecisionLinkedType; linkedId: UUID }[];
  /** Starting points the person ticked: saved as ordinary options added by them, not marked as the Designer's. */
  startingPoints?: readonly OptionSuggestion[];
  /** Products carried into a product decision: each becomes a "Use <product>" candidate with its catalogue source. */
  products?: readonly ProductForOption[];
  /** Designer options the person kept: held and saved one by one as the decision page opens, so a failure there can be retried. */
  designerOptions?: readonly PendingOption[];
  /** Where held Designer options are kept. Defaults to the browser's local storage. */
  storage?: StorageLike;
  /** Report failed steps to the global error banner as well as returning them (default true). The product follow-on shows them itself, so it passes false. */
  reportProblems?: boolean;
}

export interface StartedDecision {
  decision: DecisionRow;
  /** Steps after the decision itself that did not complete. The decision still exists; each one is also reported on screen. */
  problems: string[];
}

/**
 * The one way a decision is started, whatever page the person started it
 * from: the decision, the things it is about, "Stay as we are", the starting
 * points they ticked, the Designer options they kept, and (for the product
 * follow-on) the products carried over. Where they came from only decides what
 * was already filled in (the project, the finding, the links, the products);
 * it never changes what gets saved. A step after the decision itself that
 * fails is reported and does not undo the rest, because the decision page
 * lets each be added again.
 */
export async function startDecision(input: StartDecisionInput): Promise<StartedDecision> {
  const neededBy = (input.neededBy ?? '').trim();
  const decision = await createDecision(supabase, {
    id: input.id,
    orgId: input.orgId,
    modelId: input.modelId,
    title: input.title.trim(),
    statement: input.statement.trim(),
    outcome: (input.outcome ?? '').trim(),
    ownerId: input.ownerId,
    ...(neededBy.length > 0 ? { neededBy } : {}),
    ...(input.sourceFindingKey ? { sourceFindingKey: input.sourceFindingKey } : {}),
    ...(input.lensMapUrl && input.lensMapUrl.trim().length > 0 ? { lensMapUrl: input.lensMapUrl.trim() } : {}),
    ...(input.projectId ? { projectId: input.projectId } : {}),
    ...(input.followsOptionId ? { followsOptionId: input.followsOptionId } : {}),
    ...(input.aiDraft ? { aiDraft: input.aiDraft } : {}),
    createdBy: input.userId,
  });
  const problems: string[] = [];
  const fail = (message: string, e: unknown) => {
    problems.push(message);
    if (input.reportProblems !== false) reportError(message, e);
  };
  // A link needs the decision to exist already (its row-level rule checks the decision), so these are separate inserts.
  for (const link of input.links) {
    await createDecisionLink(supabase, { decisionId: decision.id, linkedType: link.linkedType, linkedId: link.linkedId, createdBy: input.userId }).catch((e: unknown) => {
      fail('Could not link something to the new decision. You can add it from the decision page.', e);
    });
  }
  await addBaseline({ orgId: input.orgId, modelId: input.modelId, decisionId: decision.id, userId: input.userId, projectId: decision.project_id }).catch((e: unknown) => {
    fail('Could not add the baseline to the new decision.', e);
  });
  if (input.startingPoints && input.startingPoints.length > 0) await addStartingPoints(decision.id, input.userId, input.startingPoints);
  if (input.designerOptions && input.designerOptions.length > 0) {
    savePending(input.storage ?? localStorage, pendingKey(input.orgId, input.userId, decision.id), input.designerOptions, clockNow());
  }
  if (input.products && input.products.length > 0) {
    for (const product of input.products) {
      try {
        const result = await addProductOption({ decisionId: decision.id, userId: input.userId, product, optionId: crypto.randomUUID() });
        if (result.sourceError !== null) problems.push(result.sourceError);
      } catch (e) {
        problems.push(e instanceof Error ? e.message : `${product.product} could not be added.`);
      }
    }
  }
  return { decision, problems };
}
