import type { UUID } from '../../contracts/delta';
import { createDecisionOption } from '../../db/decisionOptions';
import { reportError } from '../errors/errorBannerStore';
import { supabase } from '../supabaseClient';
import type { OptionApproach } from '../../contracts/optionApproach';

/** What is saved for a ticked starting point or an option the person typed: a name, a kind (or not decided yet) and the text. */
export interface OptionToSave {
  title: string;
  approach: OptionApproach | null;
  text: string;
}

/**
 * Saves the starting points a person ticked on the start form as ordinary
 * options on the new decision, added by them: they are read from the live
 * model with no AI, so they carry no "Drafted by the Designer" mark. One at a
 * time, so a failure on one is reported and the rest still go in; the decision
 * page lets any that failed be added again.
 */
export async function addStartingPoints(decisionId: UUID, userId: UUID, chosen: readonly OptionToSave[]): Promise<void> {
  for (const suggestion of chosen) {
    try {
      await createDecisionOption(supabase, { decisionId, title: suggestion.title, approach: suggestion.approach, summary: suggestion.text, createdBy: userId });
    } catch (e) {
      reportError(`Could not add “${suggestion.title}” to the new decision. You can add it from the decision page.`, e);
    }
  }
}
