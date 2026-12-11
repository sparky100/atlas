import { MAX_CHANGE_BRIEF_CHARS } from '../../contracts/capture';

/** The Change title box allows this many characters (`DraftWithAi.tsx`). */
export const MAX_CHANGE_TITLE_CHARS = 100;

export interface OptionBriefInput {
  optionTitle: string;
  optionSummary: string;
  /** What the option has going for it and against it ("to weigh"). */
  toWeigh: string;
  /** The decision's outcome sentence; empty until written. */
  outcome: string;
  /** Names of the systems, modules and capabilities the decision concerns. Names only: no cost, no ratings. */
  elementNames: readonly string[];
}

export interface OptionBrief {
  title: string;
  brief: string;
  /** True when the text was cut to fit the brief limit, so the form can say so. */
  truncated: boolean;
}

const MAX_NAMES = 30;

/**
 * Turns a decision option into the brief the person starts "Draft the edits with AI" from, so the chosen
 * option's wording is never retyped (rule P6). Pure text assembly. The person sees and can change all of it
 * before anything is sent. Only the option's own text, the decision's outcome and element names go in: no cost, no ratings (rule A2).
 */
export function buildOptionBrief(input: OptionBriefInput, limit: number = MAX_CHANGE_BRIEF_CHARS): OptionBrief {
  const parts: string[] = [`Option: ${input.optionTitle.trim()}`];
  if (input.optionSummary.trim() !== '') parts.push(input.optionSummary.trim());
  if (input.toWeigh.trim() !== '') parts.push(`To weigh: ${input.toWeigh.trim()}`);
  if (input.outcome.trim() !== '') parts.push(`Outcome we want: ${input.outcome.trim()}`);
  const names = [...new Set(input.elementNames.map((n) => n.trim()).filter((n) => n !== ''))].slice(0, MAX_NAMES);
  if (names.length > 0) parts.push(`This decision concerns: ${names.join(', ')}.`);
  const full = parts.join('\n\n');
  const truncated = full.length > limit;
  return {
    title: input.optionTitle.trim().slice(0, MAX_CHANGE_TITLE_CHARS),
    brief: truncated ? full.slice(0, limit) : full,
    truncated,
  };
}
