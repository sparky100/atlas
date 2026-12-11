import type { DecisionNextAction } from './decisionNextStep';

/** The sections of the decision page that open and close. Principles, Packs, Comments and Second opinion keep their own defaults. */
export type DecisionSectionId = 'concerns' | 'context' | 'options' | 'products' | 'effects' | 'compare';

/** Where the decision is, for deciding which sections start open. */
export type DecisionStage = 'add' | 'compare' | 'choosing' | 'settled';

export interface DecisionStageInput {
  status: 'proposed' | 'accepted' | 'rejected' | 'superseded';
  /** Whether an outcome is written. Does not change the stage: it only changes what the card asks for. */
  hasOutcome: boolean;
  /** Options other than the "stay as we are" baseline. */
  optionCount: number;
  /** True while the Confirm the choice panel is open. */
  choosing: boolean;
}

export function decisionStage(i: DecisionStageInput): DecisionStage {
  if (i.status !== 'proposed') return 'settled';
  if (i.choosing) return 'choosing';
  // A missing outcome is the card's job to ask for; it must not hide options that already exist.
  if (i.optionCount === 0) return 'add';
  return 'compare';
}

/** Open or closed when the person has not touched the section: the step they are on is open, finished or optional sections are closed. */
export function decisionSectionDefault(id: DecisionSectionId, stage: DecisionStage, input: { concernCount: number }): boolean {
  switch (id) {
    case 'concerns':
      // Open while options are still being added, so adding the first concern does not fold the list away under the person.
      return stage === 'add';
    case 'context':
      // Open while the person is still shaping the decision and something is linked; folded once options exist or it is settled.
      return stage === 'add' && input.concernCount > 0;
    case 'options':
      // Still open once chosen: it holds the chosen option and the ratings read-only.
      return true;
    case 'products':
      // Only shown for a Buy or Replace option, where it is the way to pick the product, so it stays open until the decision is settled.
      return stage !== 'settled';
    case 'compare':
      // Like Options, it stays open once chosen: the ratings are the record of why.
      return true;
    case 'effects':
      // Open while adding too: with no options yet this section holds only "Add more options", which is where adding starts.
      return stage === 'add' || stage === 'compare' || stage === 'choosing';
  }
}

/** The section the "What to do next" card points at, or null when it points at no section. */
export function nextStepSection(action: DecisionNextAction): DecisionSectionId | null {
  if (action === 'add-option') return 'options';
  return action === 'compare' || action === 'choose' || action === 'ask-to-choose' ? 'compare' : null;
}

/** One line of facts for a closed Options header: "(7) 2 rated". */
export function optionsSummary(i: { total: number; compared: number; rated: number }): string {
  const base = `(${String(i.total)})`;
  return i.compared > 0 ? `${base} ${String(i.rated)} rated` : base;
}

/** One line of facts for a closed Scope header: the names, so nothing is hidden behind a bare count. */
export function concernsSummary(names: readonly string[], unresolved: number): string {
  const shown = names.slice(0, 3).join(' · ');
  const more = names.length > 3 ? ` · and ${String(names.length - 3)} more` : '';
  const gone = unresolved > 0 ? ` · ${String(unresolved)} no longer in the live model` : '';
  return `(${String(names.length + unresolved)}) ${shown}${more}${gone}`.trim();
}
