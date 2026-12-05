import { startDecision } from './startDecision';
import type { OptionSuggestion } from './optionSuggestions';
import type { PendingOption } from './pendingOptions';
import { useCallback, useEffect, useState } from 'react';
import type { UUID } from '../../contracts/delta';
import { listDecisionsForModel } from '../../db/decisions';
import type { DecisionLinkedType, DecisionRow } from '../../db/types';
import { reportError } from '../errors/errorBannerStore';
import { supabase } from '../supabaseClient';

export type DecisionsStatus = 'loading' | 'idle' | 'creating';

export interface CreateDecisionLinkInput {
  linkedType: DecisionLinkedType;
  linkedId: UUID;
}

export interface CreateDecisionInput {
  title: string;
  /** F3's own "context" — written before any option exists. */
  statement: string;
  /** The outcome the business wants; empty when not written yet. */
  outcome?: string;
  ownerId: UUID;
  /** ISO `date` string (`YYYY-MM-DD`), or `''` for none. */
  neededBy: string;
  sourceFindingKey?: string;
  lensMapUrl?: string;
  /** The Designer drafted part of the context: recorded so the decision says so. */
  aiDraft?: { agent: 'designer'; draftedAt: string; edited: boolean };
  /** The capability/system(s) this decision concerns — "context/owner/needed-by/capability+systems" (F3's own creation-form field list). Linked in the same action, after the decision row exists (`decision_links_insert`'s own RLS needs a real `decision_id` to check against). */
  links: CreateDecisionLinkInput[];
  /** Starting points the person ticked, saved as ordinary options. */
  startingPoints?: readonly OptionSuggestion[];
  /** Designer options the person kept, held for the decision page to save. */
  designerOptions?: readonly PendingOption[];
}

export interface UseDecisionsResult {
  status: DecisionsStatus;
  decisions: DecisionRow[];
  error: string | null;
  createDecisionWithLinks: (input: CreateDecisionInput) => Promise<DecisionRow | null>;
  reload: () => void;
}

/**
 * Prompt pack F3 PR4's "Decisions" list: every decision on this model, and
 * the "create decision" action. Mirrors `useChanges.ts`'s own shape
 * (load/error/reload plumbing around one real create call) — `createDecision`
 * (`src/db/decisions.ts`) does the real work (RLS's role + `status='proposed'`
 * check, `decisions_insert`'s WITH CHECK).
 */
export function useDecisions(modelId: UUID, orgId: UUID, userId: UUID | null): UseDecisionsResult {
  const [status, setStatus] = useState<DecisionsStatus>('loading');
  const [decisions, setDecisions] = useState<DecisionRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    listDecisionsForModel(supabase, modelId)
      .then((rows) => {
        if (cancelled) return;
        setDecisions(rows);
        setStatus('idle');
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Couldn't load this model's decisions.");
          setStatus('idle');
          reportError("Couldn't load this model's decisions.", e);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [modelId, reloadToken]);

  const reload = useCallback(() => {
    setReloadToken((t) => t + 1);
  }, []);

  const createDecisionWithLinks = useCallback(
    async (input: CreateDecisionInput): Promise<DecisionRow | null> => {
      if (!userId) {
        setError('You must be signed in to start a decision.');
        return null;
      }
      const trimmedTitle = input.title.trim();
      if (trimmedTitle.length === 0) {
        setError('Title cannot be empty.');
        return null;
      }
      setError(null);
      setStatus('creating');
      try {
        // The same creation every start form uses (`startDecision.ts`): the decision, its links, "Stay as we are", ticked starting points and kept Designer options.
        const { decision } = await startDecision({
          id: crypto.randomUUID(),
          orgId,
          modelId,
          userId,
          title: trimmedTitle,
          statement: input.statement,
          ...(input.outcome !== undefined ? { outcome: input.outcome } : {}),
          ownerId: input.ownerId,
          neededBy: input.neededBy,
          ...(input.sourceFindingKey ? { sourceFindingKey: input.sourceFindingKey } : {}),
          ...(input.lensMapUrl ? { lensMapUrl: input.lensMapUrl } : {}),
          ...(input.aiDraft ? { aiDraft: input.aiDraft } : {}),
          links: input.links,
          ...(input.startingPoints ? { startingPoints: input.startingPoints } : {}),
          ...(input.designerOptions ? { designerOptions: input.designerOptions } : {}),
        });
        setStatus('idle');
        reload();
        return decision;
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Could not start this decision.';
        setStatus('idle');
        setError(message);
        reportError('Could not start this decision.', e);
        return null;
      }
    },
    [modelId, orgId, userId, reload],
  );

  return { status, decisions, error, createDecisionWithLinks, reload };
}
