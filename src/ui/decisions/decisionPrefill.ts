import { ELEMENT_TYPES, type ElementType, type UUID } from '../../contracts/delta';

/**
 * Prompt pack F3 PR6's "Start a decision" — what a click from a health
 * finding row (`ArchitectHome.tsx`'s Assurance panel) or a weak-capability
 * tile (`DirectorHome.tsx`'s door) hands to the Decisions list's own
 * creation form (`DecisionsView.tsx`), so the form opens already filled in
 * rather than blank. Carried as URL search params, not router state —
 * `?startFrom=...` is a real, shareable/bookmarkable link (the same
 * "prefer a URL over ephemeral navigation state" convention
 * `landscapeFilterParams.ts`/`zoomParams.ts` already establish elsewhere in
 * this app), not just a same-click handoff.
 *
 * `sourceFindingKey` is `decisions.source_finding_key` verbatim (ADR-022:
 * "a stable string key... matching ArchitectHome.tsx's own check keys") —
 * never a frozen snapshot of the finding's own computed text, since
 * findings are always recomputed live. The one entry point that isn't a
 * literal `ArchitectHome` check key (a weak-capability tile) still gets
 * its own stable key here, `'weak-capability'` — the column itself is a
 * bare `text`, not an enum, so this is a legitimate, deliberately
 * consistent extension of the same idea rather than a special case.
 */
export interface DecisionPrefillLinkedElement {
  id: UUID;
  name: string;
  /**
   * The element's type, carried so a prefill that starts a project
   * (plan A1) can tell whether a capability is already named. Optional:
   * the decision form never reads it, and a link hand-built without it
   * still parses. When present it round-trips through the URL params.
   */
  type?: ElementType;
}

export interface DecisionPrefill {
  title: string;
  statement: string;
  /**
   * Project-facing title, when a project should be named for the work rather
   * than for the decision question. `projectPrefillFromDecisionPrefill` falls
   * back to `title` with a trailing question mark removed.
   */
  projectTitle?: string;
  /**
   * Project-facing purpose, when a project should say what work will be done
   * rather than "a decision is needed". Falls back to `statement`.
   */
  projectStatement?: string;
  sourceFindingKey: string;
  /**
   * F6.1 ("make capability fit-for-purpose visible to directors"):
   * widened from a single element to a non-empty array — every prefill
   * still names at least one concern, but the director door's own
   * "poor fit" pill (`prefillFromWeakFitCapabilities` below) needs to
   * link every individual poor-fit capability under a tile, not just the
   * tile's own level-1 capability. Backward compatible: every existing
   * `prefillFrom*` function still wraps a single element in a one-item
   * array, and `DecisionsView.tsx`'s own `links` form state already
   * accepted a list before this change — only this prefill's own shape
   * was singular.
   */
  linkedElements: readonly DecisionPrefillLinkedElement[];
}

/**
 * The same finding, written for a project rather than a decision. The project
 * form reads this, so it never opens with "a decision is needed" when the
 * person chose to start the work first.
 */
export function projectPrefillFromDecisionPrefill(prefill: DecisionPrefill): DecisionPrefill {
  return {
    title: prefill.projectTitle ?? prefill.title.replace(/\?\s*$/, ''),
    statement: prefill.projectStatement ?? prefill.statement,
    sourceFindingKey: prefill.sourceFindingKey,
    linkedElements: prefill.linkedElements,
  };
}

/** `findCriticalSystemsPastOrNearSupportEnd`'s own finding (`ArchitectHome.tsx`'s `critical-support-end` check) — F3's own named "SAP PM" golden path. */
export function prefillFromCriticalSupportEndFinding(system: { id: UUID; name: string }): DecisionPrefill {
  return {
    title: `Replace ${system.name}?`,
    statement: `${system.name} is critical and past or near its vendor support end — a decision is needed on what replaces it.`,
    projectTitle: `Replace ${system.name}`,
    projectStatement: `${system.name} is critical and past or near its vendor support end. Work out the replacement options and when the switch must happen.`,
    sourceFindingKey: 'critical-support-end',
    linkedElements: [{ id: system.id, name: system.name, type: 'system' }],
  };
}

/** A capability resting on one or more systems whose vendor support has ended, with no replacement planned — the capability page's own support-ended problem. The decision is about the systems; the capability is linked so the scope is clear. */
export function prefillFromUnsupportedSystems(capability: { id: UUID; name: string }, systems: readonly { id: UUID; name: string }[]): DecisionPrefill {
  const names = systems.map((s) => s.name);
  const list = names.length === 1 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`;
  const one = names.length === 1;
  return {
    title: one ? `Replace ${list}?` : `Replace the unsupported systems behind ${capability.name}?`,
    statement: `${list} ${one ? 'is' : 'are'} no longer supported and ${one ? 'supports' : 'support'} ${capability.name}, with no replacement planned — a decision is needed on what replaces ${one ? 'it' : 'them'}.`,
    projectTitle: `Replace ${list}`,
    projectStatement: `Support has ended for ${list}, with no replacement planned. Work out the replacement options and when the switch must happen.`,
    sourceFindingKey: 'support-ended',
    linkedElements: [{ id: capability.id, name: capability.name, type: 'capability' }, ...systems.map((s) => ({ id: s.id, name: s.name, type: 'system' as const }))],
  };
}

/** The director door's own weak-capability tile (`DirectorHome.tsx`) — F3's second named golden path. `toneLabel` is the same word the tile's own chip already shows next to it (never colour-only), reused here so the pre-filled context names the exact same weakness the tile did. */
export function prefillFromWeakCapability(capability: { id: UUID; name: string }, toneLabel: string): DecisionPrefill {
  return {
    title: `What improves ${capability.name}?`,
    statement: `${capability.name} shows ${toneLabel} — a decision is needed on how to strengthen it.`,
    projectTitle: `Strengthen ${capability.name}`,
    projectStatement: `${capability.name} shows ${toneLabel}. Work out what would improve it and which option to investigate.`,
    sourceFindingKey: 'weak-capability',
    linkedElements: [{ id: capability.id, name: capability.name, type: 'capability' }],
  };
}

/** The director door's tile row for one system at end of life with no replacement recorded: the decision is about that system (and names the capability it supports), not the whole top-level capability. */
export function prefillFromSystemAtEndOfLife(system: { id: UUID; name: string }, capability: { id: UUID; name: string }, replacementPlanned: boolean): DecisionPrefill {
  return {
    title: `Replace ${system.name}?`,
    statement: replacementPlanned
      ? `${system.name} is at end of life and supports ${capability.name}; a replacement is planned — a decision is needed to confirm it.`
      : `${system.name} is at end of life and supports ${capability.name}, with no replacement recorded — a decision is needed on what replaces it.`,
    projectTitle: `Replace ${system.name}`,
    projectStatement: replacementPlanned
      ? `${system.name} is at end of life and supports ${capability.name}; a replacement is planned. Work out whether to confirm it and when to switch.`
      : `${system.name} is at end of life and supports ${capability.name}, with no replacement recorded. Work out the replacement options and when to switch.`,
    sourceFindingKey: 'weak-capability',
    linkedElements: [
      { id: system.id, name: system.name, type: 'system' },
      { id: capability.id, name: capability.name, type: 'capability' },
    ],
  };
}

/**
 * F6.1: the director door's own "poor fit" pill (`DirectorHome.tsx`) —
 * distinct from `prefillFromPoorFitCapabilityFinding` above (the Architect
 * door's own finding: primary supporters only, `poor` or `adequate`, one
 * capability at a time). This one names every individual capability in a
 * level-1 tile's own subtree whose `worstFitForPurpose` is `poor` across
 * *any* supports edge (`CapabilityTileData.weakFitCapabilities`,
 * `src/db/modelHome.ts`) — never the level-1 tile itself, and never
 * folded together with the Architect finding's own, separate check.
 * `tileCapabilityName` names the level-1 tile the pill lives on, for the
 * title/statement text only — it is not itself linked unless it also
 * appears in `capabilities`. Requires at least one capability; an empty
 * list is a caller bug (nothing to start a decision about).
 */
export function prefillFromWeakFitCapabilities(tileCapabilityName: string, capabilities: readonly { id: UUID; name: string }[]): DecisionPrefill {
  const names = capabilities.map((c) => c.name).join(', ');
  const isPlural = capabilities.length !== 1;
  return {
    title: isPlural ? `What improves ${String(capabilities.length)} capabilities in ${tileCapabilityName}?` : `What improves ${names}?`,
    statement: `${isPlural ? `${String(capabilities.length)} capabilities under ${tileCapabilityName}` : `${names}, under ${tileCapabilityName},`} rated a poor or adequate fit${isPlural ? ` (${names})` : ''} — a decision is needed on how to improve ${isPlural ? 'them' : 'it'}.`,
    projectTitle: isPlural ? `Improve ${String(capabilities.length)} capabilities in ${tileCapabilityName}` : `Improve ${names}`,
    projectStatement: `${isPlural ? `${String(capabilities.length)} capabilities under ${tileCapabilityName}` : `${names}, under ${tileCapabilityName},`} rated a poor or adequate fit${isPlural ? ` (${names})` : ''}. Work out what would improve fit and which option to investigate.`,
    sourceFindingKey: 'poor-fit-director',
    linkedElements: capabilities.map((c) => ({ id: c.id, name: c.name, type: 'capability' as const })),
  };
}

/**
 * The capability page's "<System> is a weak fit for <Capability>. Fix this?": the weakness itself is the stated need,
 * with the reason written on the fit note, or a plain "no reason recorded yet". The poor-fit systems and the capability are
 * all linked, so starting points are read for the capability. Several poor-fit systems on one capability are one need.
 * `projectPrefillFromDecisionPrefill` turns it into the project voice.
 */
export function prefillFromPoorFitSystems(capability: { id: UUID; name: string }, systems: readonly { id: UUID; name: string; reason: string }[]): DecisionPrefill {
  const names = systems.map((s) => s.name).join(' and ');
  const lines = systems.map((s) => `${s.name} is rated a poor fit for ${capability.name}. ${s.reason.trim() !== '' ? `Reason: ${s.reason.trim()}` : 'No reason is recorded yet.'}`);
  const statement = lines.join('\n');
  return {
    title: `What should we do about ${names}?`,
    statement,
    projectTitle: `Fix the fit of ${names} for ${capability.name}`,
    projectStatement: `${statement}\nWork out what would fix it and which option to investigate.`,
    sourceFindingKey: 'poor-fit-system',
    linkedElements: [...systems.map((s) => ({ id: s.id, name: s.name, type: 'system' as const })), { id: capability.id, name: capability.name, type: 'capability' as const }],
  };
}

/** `findCriticalExposedSystems`'s own finding (`ArchitectHome.tsx`'s `critical-exposed` check) — the architect door's three named decision-shaped findings' first member. */
export function prefillFromCriticalExposedFinding(system: { id: UUID; name: string }): DecisionPrefill {
  return {
    title: `Replace ${system.name}?`,
    statement: `${system.name} is critical and exposed with no planned replacement — a decision is needed on what replaces it.`,
    projectTitle: `Replace ${system.name}`,
    projectStatement: `${system.name} is critical with no planned replacement. Work out what should replace it and how exposure is reduced.`,
    sourceFindingKey: 'critical-exposed',
    linkedElements: [{ id: system.id, name: system.name, type: 'system' }],
  };
}

/**
 * `findCapabilitiesWithSeveralSupporters`'s own finding. Several supporters are often deliberate, so the need says
 * only that more than one system does the job and asks whether that is intended — keeping more than one, or
 * consolidating, are both options, and staying as we are is always there. The capability and every supporter are
 * linked, so starting points are read for the capability.
 */
export function prefillFromSeveralSupporters(capability: { id: UUID; name: string }, supporters: readonly { id: UUID; name: string }[]): DecisionPrefill {
  const names = supporters.map((s) => s.name).join(', ');
  const statement = `${String(supporters.length)} systems support ${capability.name}: ${names}. Work out whether it is right to keep more than one, or whether to bring them together.`;
  return {
    title: `Do we need ${String(supporters.length)} systems for ${capability.name}?`,
    statement,
    projectTitle: `Review the systems behind ${capability.name}`,
    projectStatement: `${statement} Nothing is assumed: keeping them as they are is a fair outcome.`,
    sourceFindingKey: 'several-supporters',
    linkedElements: [...supporters.map((s) => ({ id: s.id, name: s.name, type: 'system' as const })), { id: capability.id, name: capability.name, type: 'capability' as const }],
  };
}

/** `findCapabilitiesWithNoSupporters`'s own finding — read from Overview's "nothing recorded" tile (`DirectorHome.tsx`, its one home since 2026-10-03, UI-principles §3) and the Elements browse table's `capability-no-supporters` filter. */
export function prefillFromCapabilityNoSupportersFinding(capability: { id: UUID; name: string }): DecisionPrefill {
  return {
    title: `Who supports ${capability.name}?`,
    statement: `${capability.name} has no known supporting system — a decision is needed on how it should be supported.`,
    projectTitle: `Find support for ${capability.name}`,
    projectStatement: `No system is recorded as supporting ${capability.name}. Work out what the capability needs, who relies on it, and which option to investigate — extend, buy or build.`,
    sourceFindingKey: 'capability-no-supporters',
    linkedElements: [{ id: capability.id, name: capability.name, type: 'capability' }],
  };
}

/** F6's own "tap a weak stage" entry point (the Value streams page's inspector, and the element page for a stage) — same shape and reasoning as `prefillFromWeakCapability` above, `toneLabel` being the same word the stage tile's own tone-as-text already shows. */
export function prefillFromWeakStage(stage: { id: UUID; name: string }, toneLabel: string): DecisionPrefill {
  return {
    title: `What improves ${stage.name}?`,
    statement: `${stage.name} shows ${toneLabel} — a decision is needed on how to strengthen the capabilities that enable it.`,
    projectTitle: `Strengthen ${stage.name}`,
    projectStatement: `${stage.name} shows ${toneLabel}. Work out what would strengthen the capabilities that enable it.`,
    sourceFindingKey: 'weak-stage',
    linkedElements: [{ id: stage.id, name: stage.name, type: 'value_stream' }],
  };
}

/**
 * F11's own finding (`findOutgoingWithoutRetiringChange`, the architect
 * door's `outgoing-no-retiring-change` check): a system or module marked
 * Migrate or Eliminate with no open change retiring it. Phrased for its
 * one entry point, "Start a project" — the work, not a question.
 */
/**
 * A2: the "system not linked to a capability" finding. Retirement is an
 * option to investigate, not a conclusion — the statement says only that no
 * capability link is recorded, not that the system has no business use.
 */
export function prefillFromSystemWithoutCapability(system: { id: UUID; name: string }): DecisionPrefill {
  return {
    title: `Keep, link or retire ${system.name}?`,
    statement: `${system.name} has no capability link recorded. A decision is needed on whether it supports a capability that should be linked, or whether retiring it should be investigated. No business use has been ruled in or out.`,
    projectTitle: `Review ${system.name}`,
    projectStatement: `${system.name} has no capability link recorded. Work out whether it supports a capability, and whether to link, retire or leave it. No business use has been ruled in or out.`,
    sourceFindingKey: 'unlinked-systems',
    linkedElements: [{ id: system.id, name: system.name, type: 'system' }],
  };
}

export function prefillFromOutgoingDisposition(element: { id: UUID; name: string }, disposition: 'migrate' | 'eliminate'): DecisionPrefill {
  return {
    title: disposition === 'migrate' ? `Move ${element.name} to another system` : `Switch off ${element.name}`,
    statement: `${element.name} is planned to ${disposition === 'migrate' ? 'move to another system' : 'be switched off'}, with no open change retiring it yet.`,
    projectTitle: disposition === 'migrate' ? `Move ${element.name} to another system` : `Switch off ${element.name}`,
    projectStatement: `${element.name} is planned to ${disposition === 'migrate' ? 'move to another system' : 'be switched off'}, with no open change retiring it yet. Work out the steps and when the switch happens.`,
    sourceFindingKey: 'outgoing-no-retiring-change',
    linkedElements: [{ id: element.id, name: element.name }],
  };
}

const TITLE_PARAM = 'startTitle';
const STATEMENT_PARAM = 'startStatement';
const FINDING_KEY_PARAM = 'startFindingKey';
const ELEMENT_ID_PARAM = 'startElementId';
const ELEMENT_NAME_PARAM = 'startElementName';
const ELEMENT_TYPE_PARAM = 'startElementType';

/** Appended to a `/decisions` href — `URLSearchParams` handles the encoding, so callers never need to. `linkedElements` is carried as repeated `startElementId`/`startElementName` params, same index order, so an array of any length (including the common one-element case) round-trips through `parseDecisionPrefillFromSearchParams` unchanged. */
export function decisionPrefillToSearchParams(prefill: DecisionPrefill): URLSearchParams {
  const params = new URLSearchParams();
  params.set(TITLE_PARAM, prefill.title);
  params.set(STATEMENT_PARAM, prefill.statement);
  params.set(FINDING_KEY_PARAM, prefill.sourceFindingKey);
  for (const element of prefill.linkedElements) {
    params.append(ELEMENT_ID_PARAM, element.id);
    params.append(ELEMENT_NAME_PARAM, element.name);
    // One type param per element keeps the lists index-aligned; '' stands
    // for "type not known", so the count always matches the id list.
    params.append(ELEMENT_TYPE_PARAM, element.type ?? '');
  }
  return params;
}

/** The inverse of `decisionPrefillToSearchParams` — `null` unless every field the form needs is actually present (a bare `/decisions?ref=...` link, or one of these params stripped by hand, opens the form blank rather than half-filled), and the id/name lists are non-empty and the same length as each other. */
export function parseDecisionPrefillFromSearchParams(params: URLSearchParams): DecisionPrefill | null {
  const title = params.get(TITLE_PARAM);
  const statement = params.get(STATEMENT_PARAM);
  const sourceFindingKey = params.get(FINDING_KEY_PARAM);
  const ids = params.getAll(ELEMENT_ID_PARAM);
  const names = params.getAll(ELEMENT_NAME_PARAM);
  if (title === null || statement === null || sourceFindingKey === null || ids.length === 0 || ids.length !== names.length) return null;
  // Types are optional and only used when the whole list is present and
  // aligned (an older link, or one stripped by hand, carries none).
  const types = params.getAll(ELEMENT_TYPE_PARAM);
  const typesAligned = types.length === ids.length;
  const linkedElements: DecisionPrefillLinkedElement[] = ids.map((id, index) => {
    const raw = typesAligned ? types[index] : '';
    const type = ELEMENT_TYPES.find((t) => t === raw);
    return type ? { id, name: names[index] ?? '', type } : { id, name: names[index] ?? '' };
  });
  return { title, statement, sourceFindingKey, linkedElements };
}

/** The element page's own "Start a decision…": that element linked, its name in a question as the starting title, no finding key (empty — no finding is behind it). */
export function startDecisionFromElementHref(decisionsHref: string, element: { id: UUID; name: string }): string {
  const params = decisionPrefillToSearchParams({ title: `What should we do about ${element.name}?`, statement: '', sourceFindingKey: '', linkedElements: [{ id: element.id, name: element.name }] });
  return `${decisionsHref}?${params.toString()}`;
}
