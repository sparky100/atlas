import { MAX_CHANGE_BRIEF_CHARS } from '../../contracts/capture';
import type { OptionApproach } from '../../contracts/optionApproach';

/** The Change title box allows this many characters (`DraftWithAi.tsx`). */
export const MAX_CHANGE_TITLE_CHARS = 100;

export interface OptionBriefInput {
  /** What kind of option this is. Keep, No change and "not decided" have no model edits to draft. */
  approach: OptionApproach | null;
  optionTitle: string;
  optionSummary: string;
  /** What the option has going for it and against it ("to weigh"). */
  toWeigh: string;
  /** The decision's outcome sentence; empty until written. */
  outcome: string;
  /** Capabilities the decision concerns (names only: no cost, no ratings). */
  capabilityNames: readonly string[];
  /** Existing systems the decision concerns (names only). Modules are left out: the drafting step never creates or edits modules. */
  systemNames: readonly string[];
  /** The product (Buy, Use) or the new system's name (Build). Empty until known. Only Buy, Use and Build need one. */
  newName: string;
}

export interface OptionBrief {
  title: string;
  brief: string;
  /** True when the text was cut to fit the brief limit, so the form can say so. */
  truncated: boolean;
  /** A plain note when the decision does not say enough for the AI to work from; the person can still write it themselves. */
  hint: string | null;
}

const MAX_NAMES = 3;

/**
 * Whether there may be model edits to draft. Keep and No change change nothing in the model, so there is nothing to ask the AI for.
 * An option whose kind is not decided yet (an option a person added by name) may still be drafted: the person writes the instruction.
 */
export function optionHasDraftableEdits(approach: OptionApproach | null): boolean {
  return approach !== 'keep' && approach !== 'no_change';
}

/** The question for the name the AI needs, or null when the approach needs none. */
export function optionNameLabel(approach: OptionApproach | null): string | null {
  if (approach === 'buy' || approach === 'use') return 'Which product?';
  if (approach === 'build') return 'What will the new system be called?';
  return null;
}

const unique = (names: readonly string[]) => [...new Set(names.map((n) => n.trim()).filter((n) => n !== ''))].slice(0, MAX_NAMES);

/**
 * Turns a decision option into the brief the person starts "Draft the edits with AI" from, so the option is never
 * retyped (rule P6). The drafting step returns only edits that are explicitly asked for, so the brief is written as
 * instructions in the model's own names ("X supports Y", "Add a new system called Z"), not as a description of the
 * option. The option's wording follows as background. The person sees and can change all of it before anything is sent.
 * Only names, the option's own text and the outcome go in: no cost, no ratings (rule A2). Pure text assembly.
 */
export function buildOptionBrief(input: OptionBriefInput, limit: number = MAX_CHANGE_BRIEF_CHARS): OptionBrief {
  const capabilities = unique(input.capabilityNames);
  const systems = unique(input.systemNames);
  const name = input.newName.trim();
  const lines: string[] = [];
  let hint: string | null = null;

  switch (input.approach) {
    case 'configure':
      for (const s of systems) for (const c of capabilities) lines.push(`${s} supports ${c}.`);
      if (lines.length === 0) hint = 'This decision does not name both a system and a capability yet. Say which system should support which capability, for example "Billing Platform supports Customer billing."';
      break;
    case 'use':
      if (name !== '') for (const c of capabilities) lines.push(`${name} supports ${c}.`);
      if (name !== '' && capabilities.length === 0) hint = 'This decision does not name a capability yet. Say what the product should support, for example "Billing Platform supports Customer billing."';
      break;
    case 'buy':
    case 'build':
      if (name !== '') {
        lines.push(`Add a new system called ${name}.`);
        for (const c of capabilities) lines.push(`${name} supports ${c}.`);
        if (systems.length === 1 && systems[0] !== undefined) lines.push(`${name} replaces ${systems[0]}.`);
        if (capabilities.length === 0) hint = 'This decision does not name a capability yet. Add a line saying what it supports, for example "Billing Platform supports Customer billing."';
      }
      break;
    default:
      hint = 'Say which system should support which capability, or which new system to add, for example "Billing Platform supports Customer billing."';
      break;
  }

  const background: string[] = [`Option: ${input.optionTitle.trim()}`];
  if (input.optionSummary.trim() !== '') background.push(input.optionSummary.trim());
  if (input.toWeigh.trim() !== '') background.push(`To weigh: ${input.toWeigh.trim()}`);
  if (input.outcome.trim() !== '') background.push(`Outcome we want: ${input.outcome.trim()}`);
  const full = lines.length > 0 ? `${lines.join('\n')}\n\nBackground (for context, not edits):\n${background.join('\n')}` : background.join('\n\n');
  const truncated = full.length > limit;
  return {
    title: input.optionTitle.trim().slice(0, MAX_CHANGE_TITLE_CHARS),
    brief: truncated ? full.slice(0, limit) : full,
    truncated,
    hint,
  };
}
