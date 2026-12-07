import type { UUID } from '../../contracts/delta';
import type { FitForPurpose } from '../../contracts/delta';

/**
 * What needs attention on a capability page, in plain sentences, most serious first. Read from what is recorded
 * (the fit rating and fit note on each `supports` link, and the key facts still missing) and stored nowhere.
 * A poor fit is a prompt to decide, never a verdict: the wording never says replace or retire.
 */
export type CapabilityProblemKind = 'support-ended' | 'poor-fit' | 'no-supporter' | 'fit-unrated' | 'missing-facts';

export interface CapabilityProblem {
  kind: CapabilityProblemKind;
  /** One plain sentence. */
  text: string;
  /** The recorded reason (a poor fit's note), when there is one. */
  reason: string | null;
  /** The system a poor-fit or unrated item is about; its name appears in `text`. */
  systemId: UUID | null;
  systemName: string | null;
}

export interface CapabilitySupporter {
  systemId: UUID;
  name: string;
  fit: FitForPurpose | null;
  /** The fit note on the link, `''` when none. */
  note: string;
  /** The vendor support end date (`YYYY-MM-DD`) once it has passed with no replacement recorded; null or omitted otherwise. Callers that do not read support dates leave it out. */
  supportEndedOn?: string | null;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "March 2025" from `YYYY-MM-DD`; the raw value when it is not a date we can read. */
function monthYear(iso: string): string {
  const [year, month] = iso.split('-');
  const index = Number(month) - 1;
  const yearText = year ?? '';
  return /^\d{4}$/.test(yearText) && MONTH_NAMES[index] !== undefined ? `${MONTH_NAMES[index]} ${yearText}` : iso;
}

/**
 * `capabilityName` is given by the capability page, where a poor fit reads as the thing to fix (Simon, 2026-12-06:
 * "<System> is a weak fit for <Capability>. Fix this?"), with the missing reason as a detail rather than the headline.
 * Other callers (the decision's "Where things stand") leave it out and keep the plain sentence.
 */
export function capabilityProblems(args: {
  supporters: readonly CapabilitySupporter[];
  /**
   * How many supporters are recorded in total, including planned or ended ones.
   * Defaults to `supporters.length` for callers that already pass every recorded link.
   * A capability with a planned supporter is not unsupported; it has no active support today.
   */
  recordedSupporters?: number;
  missingFactsText: string;
  capabilityName?: string;
}): CapabilityProblem[] {
  const { supporters, missingFactsText, capabilityName } = args;
  const recordedSupporters = args.recordedSupporters ?? supporters.length;
  const problems: CapabilityProblem[] = [];
  // An unsupported system comes first: it is the fact a person cannot fix by rating or documenting, and it decides the next step.
  for (const s of supporters) {
    if (s.supportEndedOn === undefined || s.supportEndedOn === null) continue;
    problems.push({
      kind: 'support-ended',
      text: `Support for ${s.name} ended in ${monthYear(s.supportEndedOn)}, and no replacement is planned.`,
      reason: null,
      systemId: s.systemId,
      systemName: s.name,
    });
  }
  for (const s of supporters) {
    if (s.fit !== 'poor') continue;
    const note = s.note.trim();
    problems.push({
      kind: 'poor-fit',
      text: capabilityName !== undefined
        ? `${s.name} is a weak fit for ${capabilityName}. Fix this?`
        : note !== '' ? `${s.name} is a poor fit.` : `${s.name} is rated a poor fit, but no reason is recorded. Add it under Relationships.`,
      reason: note !== '' ? note : null,
      systemId: s.systemId,
      systemName: s.name,
    });
  }
  if (supporters.length === 0 && recordedSupporters === 0) {
    problems.push({ kind: 'no-supporter', text: capabilityName !== undefined ? `No system supports ${capabilityName}. Fix this?` : 'No system is recorded as supporting this capability.', reason: null, systemId: null, systemName: null });
  }
  for (const s of supporters) {
    if (s.fit === null) problems.push({ kind: 'fit-unrated', text: `How well ${s.name} fits this capability has not been rated.`, reason: null, systemId: s.systemId, systemName: s.name });
  }
  if (missingFactsText !== '') {
    problems.push({ kind: 'missing-facts', text: `Key facts still missing: ${missingFactsText}.`, reason: null, systemId: null, systemName: null });
  }
  return problems;
}

/**
 * Which action the band offers. Every real problem — an unsupported system, a poor fit, or nothing supporting the
 * capability — starts a project, whose own "What to do next" starts the decision inside it. A missing fit rating or
 * missing key facts is data to fill in, low-level housekeeping (Simon, 2026-12-06), never the headline.
 */
export function bandAction(problems: readonly CapabilityProblem[]): 'project' | 'fill-in' | null {
  if (problems.length === 0) return null;
  return problems.some((p) => p.kind === 'support-ended' || p.kind === 'poor-fit' || p.kind === 'no-supporter') ? 'project' : 'fill-in';
}

/**
 * The project purpose to start from. Each poor-fit reason someone already wrote is kept, one line per system, with
 * where it came from, so nothing is retyped and it can be corrected at the source. A capability with no supporter gets
 * the finding's own project-shaped default instead of an empty box. Empty only when there is nothing project-shaped.
 */
export function purposeFromProblems(problems: readonly CapabilityProblem[], capabilityName = ''): string {
  const unsupported = problems.filter((p) => p.kind === 'support-ended' && p.systemName !== null).map((p) => p.systemName);
  if (unsupported.length > 0) {
    const names = unsupported.join(', ');
    return `Support has ended for ${names}, and no replacement is planned. Work out the replacement options and when the switch must happen.`;
  }
  const noSupporter = problems.some((p) => p.kind === 'no-supporter');
  if (noSupporter) {
    const subject = capabilityName.trim() === '' ? 'this capability' : capabilityName.trim();
    return `No system is recorded as supporting ${subject}. Work out what it needs, who relies on it, and which option to investigate — extend, buy or build.`;
  }
  return problems
    .filter((p) => p.kind === 'poor-fit' && p.reason !== null && p.systemName !== null)
    .map((p) => `${p.systemName ?? ''}: ${p.reason ?? ''} (From the fit note on ${p.systemName ?? ''}.)`)
    .join('\n');
}

/** The poor-fit items on the band, as the systems to link and the reason each has (empty when none was written). */
export function poorFitItems(problems: readonly CapabilityProblem[]): { id: UUID; name: string; reason: string }[] {
  return problems.flatMap((p) => (p.kind === 'poor-fit' && p.systemId !== null && p.systemName !== null ? [{ id: p.systemId, name: p.systemName, reason: p.reason ?? '' }] : []));
}

/** The unsupported systems on the band, as the systems a replacement decision is about. */
export function supportEndedItems(problems: readonly CapabilityProblem[]): { id: UUID; name: string }[] {
  return problems.flatMap((p) => (p.kind === 'support-ended' && p.systemId !== null && p.systemName !== null ? [{ id: p.systemId, name: p.systemName }] : []));
}

/** The stable health-finding key behind the band's project action, when there is one. */
export function bandFindingKey(problems: readonly CapabilityProblem[]): string {
  return problems.some((p) => p.kind === 'no-supporter') ? 'capability-no-supporters' : '';
}
