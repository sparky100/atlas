import type { OptionApproach } from '../../contracts/optionApproach';
import { readSupporter, uncertaintyText, type EstateSupporter, type SupporterReading } from './estateUncertainty';

/**
 * Starting points for a decision's options, read from what Atlas already holds
 * (Simon, 2026-11-19). No AI. They only narrow where to start: every one is a
 * suggestion the person adds, edits or ignores, and none removes an option
 * (estate checks narrow, they never eliminate). Buying a product and building
 * it ourselves are always offered, so the estate is never the only answer.
 * "Stay as we are" is the decision's own baseline and is not repeated here.
 */
export interface OptionSuggestion {
  title: string;
  /** What kind of option this starting point is, carried into the add-option form. */
  approach: OptionApproach;
  /** Why this one is suggested, in plain words. */
  reason: string;
  /** What the model records and does not record about the system; `null` for Buy and Build, which nothing we run backs. */
  reading: SupporterReading | null;
  /** The reason plus the known and not-recorded lines, saved as the option's text when this starting point is added. */
  text: string;
}

const MAX_SYSTEMS = 5;

/** The title of a "keep this one, move the others onto it" starting point; `consolidationTarget` reads the system back out of it. */
export const CONSOLIDATE_PREFIX = 'Consolidate onto ';

/** The system a "Consolidate onto X" option keeps, or `null` for any other title. */
export function consolidationTarget(title: string): string | null {
  const trimmed = title.trim();
  if (!trimmed.toLowerCase().startsWith(CONSOLIDATE_PREFIX.toLowerCase())) return null;
  const name = trimmed.slice(CONSOLIDATE_PREFIX.length).trim();
  return name === '' ? null : name;
}

export function suggestOptions(capabilityNames: readonly string[], supporters: readonly EstateSupporter[], now: Date = new Date(), namedSystems: readonly string[] = []): OptionSuggestion[] {
  const subject = capabilityNames.length === 1 ? (capabilityNames[0] ?? 'this') : 'these capabilities';
  const out: OptionSuggestion[] = [];
  const byName = new Map<string, EstateSupporter>();
  for (const s of supporters) if (!byName.has(s.name)) byName.set(s.name, s);
  const unique = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  for (const supporter of unique.slice(0, MAX_SYSTEMS)) {
    const reason = `${supporter.name} already supports ${subject}.`;
    const reading = readSupporter(supporter, now);
    out.push({ title: `Configure ${supporter.name}`, approach: 'configure', reason, reading, text: `${uncertaintyText(reason, reading)} Configure means changing its settings only, with no new development.` });
  }
  // The decision names two or more systems that do this job: one more idea is to keep one and move the rest onto it.
  // Only the named systems are considered (a decision about one system, on a capability with other supporters, is not about consolidating).
  // Which one to keep is the person's call, so each is offered; nothing is retired until a change is approved.
  const named = unique.filter((s) => namedSystems.includes(s.name));
  if (named.length >= 2) {
    for (const keep of named.slice(0, MAX_SYSTEMS)) {
      const others = named.filter((s) => s.name !== keep.name).map((s) => s.name);
      const reason = `${String(named.length)} systems support ${subject}. Keep ${keep.name} and move ${others.join(' and ')} onto it.`;
      const reading = readSupporter(keep, now);
      out.push({ title: `${CONSOLIDATE_PREFIX}${keep.name}`, approach: 'use', reason, reading, text: `${uncertaintyText(reason, reading)} Consolidating retires the others only once a change is approved. Cost, effort and whether ${keep.name} can take the extra work are not estimated.` });
    }
  }
  const buy = 'Buy a ready-made product instead of building one. We have not checked any product against this need yet. Search the catalogue or research products to compare real ones.';
  const build = 'Develop it ourselves, from scratch or as a custom app or extension on a platform we already use. Nothing we use has been checked for it yet, and cost, effort and skills are not estimated. Add them when you compare.';
  out.push({ title: 'Buy a product', approach: 'buy', reason: buy, reading: null, text: buy });
  out.push({ title: 'Build ourselves', approach: 'build', reason: build, reading: null, text: build });
  return out;
}

/**
 * One list of suggested options, never two with the same idea (Simon, 2026-12-05:
 * "all options are suggested by the app, some are just a bit smarter"). Once the
 * Designer has drafted options, a starting point it already covers (same
 * approach: Buy, Build or Configure) is dropped and the Designer's version
 * stays, because it is the better-informed one. A reviewed product the Designer
 * found for the model ("Use X") covers Buy. Starting points of an approach the
 * Designer did not draft stay.
 */
export function withoutCoveredStartingPoints(startingPoints: readonly OptionSuggestion[], shown: readonly { approach: OptionApproach | null }[]): OptionSuggestion[] {
  const covered = new Set<OptionApproach>();
  for (const card of shown) {
    if (card.approach === null) continue;
    covered.add(card.approach);
    if (card.approach === 'use') covered.add('buy');
    if (card.approach === 'keep') covered.add('configure');
    if (card.approach === 'configure') covered.add('keep');
  }
  return startingPoints.filter((sp) => !covered.has(sp.approach));
}

interface ExistingOption { title: string; approach: OptionApproach | null }

/**
 * The app's own words for each approach, plus the wording used before this
 * vocabulary was unified. A card with one of these titles is the generic
 * version of the idea, not a system- or product-specific option.
 */
const GENERIC_TITLES: Readonly<Record<string, readonly string[]>> = {
  keep: ['keep and tidy up'],
  use: ['use something we already have'],
  configure: ['configure what we run', 'configure what we already run'],
  buy: ['buy a product', 'buy or adopt a new product'],
  build: ['build ourselves', 'build it ourselves'],
  no_change: ['stay as we are'],
};

/** Keep and tidy up and Configure one of the systems are one idea (Simon, 2026-12-11): the other kinds stand alone. */
const kindOf = (approach: OptionApproach): OptionApproach => (approach === 'keep' ? 'configure' : approach);
const sameKind = (a: OptionApproach, b: OptionApproach): boolean => kindOf(a) === kindOf(b);

const normalizeTitle = (title: string): string => title.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');

/** The generic choice for its approach, rather than a named system or product. */
function isGenericIdea(idea: { title: string; approach?: OptionApproach | null }): boolean {
  if (idea.approach === null || idea.approach === undefined) return false;
  return (GENERIC_TITLES[idea.approach] ?? []).includes(normalizeTitle(idea.title));
}

/** The system a Configure option names, so an old "Extend X …" and a new "Configure X" are one idea. */
function configureSubject(title: string): string {
  return normalizeTitle(title)
    .replace(/^configure\s+/, '')
    .replace(/^extend\s+/, '')
    .replace(/\s+to cover this$/, '')
    .trim();
}

/**
 * The index of the option that already stands for this idea, or -1.
 *
 * The approach is the authority, not the wording: a generic "Configure what
 * we run" covers "Configure Legacy Safety Reporting Spreadsheet", and the old
 * "Extend X to cover this" is the same idea as "Configure X". Two specific
 * Configure options for different systems stay distinct, and a specific
 * product ("Use X") is not hidden by a generic Buy.
 */
function indexOfExistingIdea(idea: { title: string; approach?: OptionApproach | null }, existing: readonly ExistingOption[]): number {
  const title = normalizeTitle(idea.title);
  for (let i = 0; i < existing.length; i += 1) {
    const option = existing[i];
    if (option === undefined) continue;
    if (normalizeTitle(option.title) === title) return i;
    if (idea.approach === null || idea.approach === undefined || option.approach === null) continue;
    const sameApproach = sameKind(idea.approach, option.approach);
    const buyCoversUse = idea.approach === 'buy' && option.approach === 'use';
    if (!sameApproach && !buyCoversUse) continue;
    if (isGenericIdea(idea) || (sameApproach && isGenericIdea(option))) return i;
    // Buy and Build are one idea each; a more specific Configure needs the
    // same system, so two systems' Configure options stay separate.
    if (idea.approach === 'buy' || idea.approach === 'build') return i;
    if (idea.approach === 'configure' && option.approach === 'configure') {
      const subject = configureSubject(idea.title);
      if (subject !== '' && subject === configureSubject(option.title)) return i;
    }
  }
  return -1;
}

/** True when an option (a starting point or a Designer suggestion) is already in the comparison. */
export function sameIdeaAsExisting(idea: { title: string; approach?: OptionApproach | null }, existing: readonly ExistingOption[]): boolean {
  return indexOfExistingIdea(idea, existing) !== -1;
}

/** True when a starting point is already an option: same title, or (Buy and Build are one idea each) any option of that approach. */
export function isExistingOption(sp: OptionSuggestion, existing: readonly ExistingOption[]): boolean {
  return sameIdeaAsExisting(sp, existing);
}

/** The option that stands for this starting point, if there is one (what Undo takes out). */
export function findExistingOption<T extends ExistingOption>(sp: { title: string; approach?: OptionApproach | null }, existing: readonly T[]): T | undefined {
  const index = indexOfExistingIdea(sp, existing);
  return index === -1 ? undefined : existing[index];
}

/** Kept for callers that only want the starting points not yet an option. */
export function withoutExistingOptions(startingPoints: readonly OptionSuggestion[], existing: readonly ExistingOption[]): OptionSuggestion[] {
  return startingPoints.filter((sp) => !isExistingOption(sp, existing));
}

/** A decision title to start from, in the person's own terms; they edit it freely. */
export function suggestDecisionTitle(systemNames: readonly string[], capabilityNames: readonly string[]): string {
  if (systemNames.length === 1) return `What should we do about ${systemNames[0] ?? 'this system'}?`;
  if (capabilityNames.length === 1) return `Options for ${capabilityNames[0] ?? 'this'}`;
  return '';
}
