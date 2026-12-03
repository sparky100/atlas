import { trialPercentLeft, type TrialUse } from '../../contracts/trialAllowance';
import type { DecisionStatus, MemberRole } from '../../db/types';

export interface ReviewerAvailability {
  available: boolean;
  reason: string | null;
  canFix: boolean;
}

export function reviewerAvailability(args: { role: MemberRole | null; status: DecisionStatus; optionCount: number; assistantEnabled: boolean; agentsEnabled: boolean; keySet: boolean; trial?: TrialUse | null; ownerNames: readonly string[] }): ReviewerAvailability {
  const unavailable = (reason: string, canFix = false): ReviewerAvailability => ({ available: false, reason, canFix });
  if (args.status !== 'proposed') return unavailable('Second opinions are offered while a decision is still being weighed.');
  const owner = args.role === 'owner';
  const owners = args.ownerNames.length ? `an owner (${args.ownerNames.join(', ')})` : 'an owner';
  if (args.role !== 'owner' && args.role !== 'architect' && args.role !== 'contributor') return unavailable(`Second opinions are for contributors and above. Ask ${owners} to review this decision.`);
  if (args.optionCount === 0) return unavailable('Add an option to weigh before asking for a second opinion.');
  if (!args.assistantEnabled) return unavailable(owner ? 'Ask Atlas is off. Turn it on in organisation settings to ask for a second opinion.' : `Ask ${owners} to turn on Ask Atlas in organisation settings.`, owner);
  if (!args.agentsEnabled) return unavailable(owner ? 'AI agents are off. Allow agents in organisation settings to ask for a second opinion.' : `Ask ${owners} to allow AI agents in organisation settings.`, owner);
  if (!args.keySet) {
    // No key of its own: the one free trial, shared with the Designer (Simon, 2026-12-03). Not known yet is treated as none left.
    if ((args.trial?.runsLeft ?? 0) > 0) return { available: true, reason: null, canFix: false };
    if ((args.trial?.runsUsed ?? 0) > 0) return unavailable(owner ? 'The free trial is used up. Save your organisation\'s AI key in organisation settings to ask for a second opinion.' : `The free trial is used up. Ask ${owners} to add the organisation's AI key in organisation settings.`, owner);
    return unavailable(owner ? "Add your organisation's AI key in organisation settings to ask for a second opinion." : `Ask ${owners} to add the organisation's AI key in organisation settings.`, owner);
  }
  return { available: true, reason: null, canFix: false };
}

/** The line beside the second opinion while it runs on the free trial, or `null` with the organisation's own key or when it is not known. */
export function secondOpinionTrialLine(args: { keySet: boolean; trial: TrialUse | null }): string | null {
  if (args.keySet || args.trial === null || args.trial.runsLeft <= 0) return null;
  return `Free trial: ${String(trialPercentLeft(args.trial))}% left, shared by the Designer and second opinions.`;
}
