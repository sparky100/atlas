import type { FindingCardAction } from '../components/HealthFinding/FindingCard';
import type { HealthFindingItem } from '../components/HealthFinding/healthFindingFormat';
import { describeLifecycleMismatch } from '../../engine/elementRead/lifecycleDateMismatch';
import type { ElementsHeadRow } from '../../contracts/rows';
import type { MemberRole } from '../../db/types';
import type { BoundaryCrossing, ExternalInterfaceCrossing, ExternalOrganisationAccess, PlatformFlowEndpoint, UnlabeledVerbRelationship } from '../../db/healthFindings';
import { decisionPrefillToSearchParams, prefillFromCriticalExposedFinding, prefillFromSystemWithoutCapability, prefillFromCriticalSupportEndFinding, prefillFromSeveralSupporters, prefillFromPoorFitSystems, prefillFromOutgoingDisposition, projectPrefillFromDecisionPrefill, type DecisionPrefill } from '../decisions/decisionPrefill';
import { canStartDecision } from '../orgs/useMembership';
import { attributesRecord } from '../elements/attributesRecord';
import { canStartProject } from '../orgs/roleGates';
import { partitionHealthChecks, type HealthCheck } from './healthChecks';
import type { ArchitectHomeInsightsData } from './useArchitectHomeInsights';


export function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm;
}

/** `ElementsHeadRow[]` → `HealthFindingItem[]` — every element-shaped finding's items are just names (the browse-table/decision link is the actionable part, per-item actions having moved to the browse table's own rows). */
function elementItems(elements: readonly ElementsHeadRow[]): HealthFindingItem[] {
  return elements.map((el) => ({ id: el.element_id, label: el.name, elementId: el.element_id }));
}

/** Sprint U4-1 B5's own finding is relationship pairs, not elements — its own `HealthFindingItem[]` builder. */
function unlabeledRelationshipItems(edges: readonly UnlabeledVerbRelationship[]): HealthFindingItem[] {
  return edges.map((edge) => ({ id: edge.relationshipId, label: `${edge.fromName} → ${edge.toName}` }));
}

/** Prompt 7k item 3: boundary crossings are relationship pairs too, same shape as `unlabeledRelationshipItems` above. */
function boundaryCrossingItems(crossings: readonly BoundaryCrossing[]): HealthFindingItem[] {
  return crossings.map((crossing) => ({ id: crossing.relationshipId, label: `${crossing.fromName} → ${crossing.toName}` }));
}

/** S1 item 11a: the enterprise/external boundary's own crossings — same shape again, a different boundary. */
function externalInterfaceItems(crossings: readonly ExternalInterfaceCrossing[]): HealthFindingItem[] {
  return crossings.map((crossing) => ({ id: crossing.relationshipId, label: `${crossing.fromName} → ${crossing.toName}` }));
}

/** S1 item 11a's own second Assurance row — one row per external actor's own `uses` edge, naming the organisation and what it reaches. */
function externalOrganisationAccessItems(access: readonly ExternalOrganisationAccess[]): HealthFindingItem[] {
  return access.map((a) => ({ id: a.relationshipId, label: `${a.organisation} uses ${a.systemName}` }));
}

/** S1 item 20's own nudge — relationship pairs again, same shape as `boundaryCrossingItems`. */
function platformFlowEndpointItems(endpoints: readonly PlatformFlowEndpoint[]): HealthFindingItem[] {
  return endpoints.map((endpoint) => ({ id: endpoint.relationshipId, label: `${endpoint.fromName} → ${endpoint.toName}` }));
}

/** Item 4's own "titles truncated at ~60 chars" — an ellipsis, not a hard cut, and only ever applied to the display string (diff links/subjects below are built from the untruncated title). */
export function truncateTitle(title: string, max = 60): string {
  return title.length > max ? `${title.slice(0, max - 1).trimEnd()}…` : title;
}

/**
 * Architect-door layout prompt: a check's one inline action — its own
 * `singleItemAction` when there's exactly one item to act on directly
 * (a decision-shaped finding's "Start a decision", or
 * `unused-integration-platform`'s "View context →" — see that field's own
 * doc comment, `healthChecks.ts`), otherwise `browseHref` (housekeeping
 * findings, and a *multi*-item single-item-actionable finding's own
 * filtered list — where a decision-shaped finding's rows each carry their
 * own pre-filled "Start a decision", `ElementBrowseTable.tsx`'s
 * `decisionRowAction`). `null` when a check has neither (a
 * relationship-shaped finding with no browse-table home, e.g.
 * `flows-to-platform-instead-of-module`).
 */
export function resolveCardAction(check: HealthCheck): FindingCardAction | null {
  const firstItem = check.items[0];
  if (check.singleItemAction && check.count === 1 && firstItem) return check.singleItemAction(firstItem);
  if (check.browseHref !== undefined) return { href: check.browseHref, label: check.browseLabel ?? 'Review →' };
  return null;
}

export interface HealthFindingsGroups {
  gridHealthChecks: HealthCheck[];
  infoHealthChecks: HealthCheck[];
  clearHealthChecks: HealthCheck[];
  gridAssuranceChecks: HealthCheck[];
  infoAssuranceChecks: HealthCheck[];
  clearAssuranceChecks: HealthCheck[];
}

/**
 * The health and assurance checks for a model, built from the insights the Home hook loads: one definition, used by My work today and by Portfolio's Health view (proposals/home-three-lenses, step 2). Empty lists until the insights are ready.
 */
export function buildHealthFindings(insightsData: ArchitectHomeInsightsData | null, role: MemberRole | null, orgSlug: string, modelSlug: string): HealthFindingsGroups & { activeAssuranceChecks: HealthCheck[] } {
  // Sprint U4-1 B3: each element-shaped finding's own pre-filter into the
  // browse table (src/ui/elements/useElementBrowse.ts's `filter` param) —
  // the relationship-shaped finding (unlabeledVerbRelationships) has no
  // browse-table home at all, so it gets no href.
  const browseHref = (filter: string) => `/o/${orgSlug}/m/${modelSlug}/elements?filter=${filter}`;
  // S1 item 11a: both new Assurance rows share the one "View all" page —
  // see `useExternalInterfaces.ts`'s own doc comment for why.
  const externalInterfacesHref = `/o/${orgSlug}/m/${modelSlug}/external-interfaces`;
  // Integration platform context prompt: "health finding 'integration
  // platform with nothing via it' links here" — a single unused platform's
  // own `singleItemAction` below sends someone straight to its (empty)
  // Context diagram rather than the browse table.
  const contextHref = (elementId: string) => `/o/${orgSlug}/m/${modelSlug}/context/${elementId}`;
  const startDecisionAction = (prefill: DecisionPrefill): FindingCardAction => ({
    href: `/o/${orgSlug}/m/${modelSlug}/decisions?${decisionPrefillToSearchParams(prefill).toString()}`,
    label: 'Start a decision →',
    // F10 step 7 (ADR-024 §6.4): the same finding can start a project
    // instead — the project gets its own voice, not "a decision is needed".
    ...(canStartProject(role) ? { also: { href: `/o/${orgSlug}/m/${modelSlug}/projects?${decisionPrefillToSearchParams(projectPrefillFromDecisionPrefill(prefill)).toString()}`, label: 'Start a project →' } } : {}),
  });

  // F4 (ADR-019 "Amended (F4, ...)"): `duplicatesCount` is real now — the
  // standing duplicates report's own open-candidate count. Still left out
  // of this list (it isn't a `HealthCheck` — no browse-table home, no
  // severity) and rendered as its own stat/link below instead.
  const healthChecks: HealthCheck[] = !insightsData
    ? []
    : [
    {
      key: 'unlinked-systems',
      count: insightsData.systemsWithoutCapability.length,
      summary: `${String(insightsData.systemsWithoutCapability.length)} ${plural(insightsData.systemsWithoutCapability.length, 'system', 'systems')} not linked to a capability`,
      items: elementItems(insightsData.systemsWithoutCapability),
      severity: 'medium',
      browseHref: browseHref('unlinked-systems'),
      browseLabel: 'Review and link →',
      // A2: one system → straight to a decision on keep / link / retire
      // (retirement as an option to investigate). Several → the browse list.
      ...(canStartDecision(role) ? { singleItemAction: (item: HealthFindingItem) => ({ ...startDecisionAction(prefillFromSystemWithoutCapability({ id: item.id, name: item.label })), label: 'Keep, link or retire? →' }) } : {}),
    },
    {
      // S1 item 19: purely informational (see this finding's own doc
      // comment, healthFindings.ts) — the platform already counts as
      // linked either way (findSystemsWithoutCapability above already
      // credits a module's own supports edge), this only nudges that the
      // edge's likely home is one level down.
      key: 'platform-supports-move-to-module',
      count: insightsData.platformSupportsThatShouldMoveToModule.length,
      summary: `${String(insightsData.platformSupportsThatShouldMoveToModule.length)} platform ${insightsData.platformSupportsThatShouldMoveToModule.length === 1 ? 'link' : 'links'} that could move to a module`,
      items: elementItems(insightsData.platformSupportsThatShouldMoveToModule),
      severity: 'medium',
      browseHref: browseHref('platform-supports-move-to-module'),
      browseLabel: 'Review and move →',
    },
    {
      // S1 item 20: the uses/flows_to sibling of the nudge above — same
      // "informational, not a problem" shape; no browse-table home
      // (relationship-shaped, like unlabeledVerbRelationships below), so no
      // browseHref, same as that finding.
      key: 'flows-to-platform-instead-of-module',
      count: insightsData.flowsToPlatformInsteadOfModule.length,
      summary: `${String(insightsData.flowsToPlatformInsteadOfModule.length)} flow${insightsData.flowsToPlatformInsteadOfModule.length === 1 ? '' : 's'} that could point at a module instead of the platform`,
      items: platformFlowEndpointItems(insightsData.flowsToPlatformInsteadOfModule),
      severity: 'medium',
    },
    {
      key: 'unowned-capabilities',
      count: insightsData.capabilitiesWithoutOwner.length,
      summary: `${String(insightsData.capabilitiesWithoutOwner.length)} ${plural(insightsData.capabilitiesWithoutOwner.length, 'capability', 'capabilities')} with no owner`,
      items: elementItems(insightsData.capabilitiesWithoutOwner),
      // Informational: every capability without an owner, not just a
      // critical/essential one — that stricter, higher-stakes case is
      // Assurance's own `essential-no-technical-owner` finding below.
      severity: 'informational',
      browseHref: browseHref('unowned-capabilities'),
    },
    {
      key: 'stale-attributes',
      count: insightsData.staleAttributes.staleElements.length,
      summary: `${String(insightsData.staleAttributes.staleElements.length)} ${plural(insightsData.staleAttributes.staleElements.length, 'item', 'items')} not checked for over ${String(insightsData.staleAfterMonths)} months`,
      items: elementItems(insightsData.staleAttributes.staleElements),
      severity: 'medium',
      browseHref: browseHref('stale-attributes'),
      browseLabel: 'Check them →',
    },
    {
      // Status and dates must tell the same story. The one-click fix sits on each row of the filtered list the card opens.
      key: 'lifecycle-date-mismatch',
      count: insightsData.lifecycleDateMismatches.length,
      summary: `${String(insightsData.lifecycleDateMismatches.length)} ${plural(insightsData.lifecycleDateMismatches.length, 'system or module has', 'systems or modules have')} a status that doesn't match ${insightsData.lifecycleDateMismatches.length === 1 ? 'its' : 'their'} dates`,
      items: insightsData.lifecycleDateMismatches.map((m) => ({ id: m.element.element_id, label: `${m.element.name}: ${describeLifecycleMismatch(m).replace(/^M/, 'm')}`, elementId: m.element.element_id })),
      severity: 'medium',
      browseHref: browseHref('lifecycle-date-mismatch'),
      browseLabel: 'Review and fix →',
    },
    {
      key: 'unlabeled-relationships',
      count: insightsData.unlabeledVerbRelationships.length,
      summary: `${String(insightsData.unlabeledVerbRelationships.length)} ${plural(insightsData.unlabeledVerbRelationships.length, 'relationship', 'relationships')} missing a label`,
      items: unlabeledRelationshipItems(insightsData.unlabeledVerbRelationships),
      severity: 'medium',
    },
    {
      key: 'no-technical-owner',
      count: insightsData.systemsWithoutTechnicalOwner.length,
      summary: `${String(insightsData.systemsWithoutTechnicalOwner.length)} ${plural(insightsData.systemsWithoutTechnicalOwner.length, 'system', 'systems')} with no technical owner`,
      items: elementItems(insightsData.systemsWithoutTechnicalOwner),
      // Informational: every system, not just one supporting an essential
      // function — that stricter case is `essential-no-technical-owner`
      // below (Assurance), which is high-severity.
      severity: 'informational',
      browseHref: browseHref('no-technical-owner'),
    },
    {
      key: 'ai-agent-no-technical-owner',
      count: insightsData.aiAgentsWithoutTechnicalOwner.length,
      summary: `${String(insightsData.aiAgentsWithoutTechnicalOwner.length)} AI ${plural(insightsData.aiAgentsWithoutTechnicalOwner.length, 'agent', 'agents')} that act alone with no technical owner`,
      items: elementItems(insightsData.aiAgentsWithoutTechnicalOwner),
      severity: 'high',
      browseHref: browseHref('ai-agent-no-technical-owner'),
    },
    {
      key: 'critical-no-business-owner',
      count: insightsData.criticalSystemsWithoutBusinessOwner.length,
      summary: `${String(insightsData.criticalSystemsWithoutBusinessOwner.length)} critical ${plural(insightsData.criticalSystemsWithoutBusinessOwner.length, 'system', 'systems')} with no business owner`,
      items: elementItems(insightsData.criticalSystemsWithoutBusinessOwner),
      severity: 'high',
      browseHref: browseHref('critical-no-business-owner'),
    },
    {
      // One of the architect door's three decision-shaped findings
      // (per-item-actions prompt) — a single exposed system gets a direct
      // "Start a decision" on its own card; more than one opens this
      // filtered list instead, where each row carries its own pre-filled
      // action (`resolveCardAction`'s own doc comment).
      key: 'critical-exposed',
      count: insightsData.criticalExposedSystems.length,
      summary: `${String(insightsData.criticalExposedSystems.length)} critical ${plural(insightsData.criticalExposedSystems.length, 'system', 'systems')} exposed with no planned replacement`,
      items: elementItems(insightsData.criticalExposedSystems),
      severity: 'high',
      browseHref: browseHref('critical-exposed'),
      ...(canStartDecision(role) ? { singleItemAction: (item: HealthFindingItem) => startDecisionAction(prefillFromCriticalExposedFinding({ id: item.id, name: item.label })) } : {}),
    },
    {
      // Labelling only — a crossing missing its *data classification* is
      // Assurance's own finding below, not this one too (found during a
      // walkthrough: the same crossing showed up twice, once in each
      // section, with near-identical wording — see
      // `findBoundaryCrossingsMissingVerb`'s own doc comment). A missing
      // verb label is a lesser gap than a missing classification, so this
      // stays medium even though both concern the same boundary.
      key: 'boundary-crossings-missing-verb',
      count: insightsData.boundaryCrossingsMissingVerb.length,
      summary: `${String(insightsData.boundaryCrossingsMissingVerb.length)} boundary crossing${insightsData.boundaryCrossingsMissingVerb.length === 1 ? '' : 's'} with no verb label`,
      items: boundaryCrossingItems(insightsData.boundaryCrossingsMissingVerb),
      severity: 'medium',
    },
    {
      key: 'unused-integration-platform',
      count: insightsData.unusedIntegrationPlatforms.length,
      summary: `${String(insightsData.unusedIntegrationPlatforms.length)} unused integration ${plural(insightsData.unusedIntegrationPlatforms.length, 'platform', 'platforms')} (nothing flows via it)`,
      items: elementItems(insightsData.unusedIntegrationPlatforms),
      severity: 'medium',
      browseHref: browseHref('unused-integration-platform'),
      // Integration platform context prompt: "health finding 'integration
      // platform with nothing via it' links here" — a single unused
      // platform's own card goes straight to its (empty) Context diagram
      // rather than the browse table; more than one still falls through to
      // `browseHref` above, since a single link can only point at one page.
      singleItemAction: (item: HealthFindingItem) => ({ href: contextHref(item.id), label: 'View context →' }),
    },
    {
      // ADR-026: the interface-level twin of the finding above.
      key: 'unused-integration-interface',
      count: insightsData.unusedIntegrationInterfaces.length,
      summary: `${String(insightsData.unusedIntegrationInterfaces.length)} integration ${plural(insightsData.unusedIntegrationInterfaces.length, 'interface', 'interfaces')} with nothing flowing via ${plural(insightsData.unusedIntegrationInterfaces.length, 'it', 'them')}`,
      items: elementItems(insightsData.unusedIntegrationInterfaces),
      severity: 'medium',
      browseHref: browseHref('unused-integration-interface'),
      singleItemAction: (item: HealthFindingItem) => ({ href: contextHref(item.id), label: 'View context →' }),
    },
    {
      // Several systems doing one job is often deliberate, so this is a quiet worth-a-look list (informational), never a verdict.
      key: 'several-supporters',
      count: insightsData.capabilitiesWithSeveralSupporters.length,
      summary: `${String(insightsData.capabilitiesWithSeveralSupporters.length)} ${plural(insightsData.capabilitiesWithSeveralSupporters.length, 'capability is', 'capabilities are')} supported by more than one system`,
      items: insightsData.capabilitiesWithSeveralSupporters.map((f) => ({
        id: f.capability.element_id,
        label: `${f.capability.name}: ${String(f.supporters.length)} systems (${f.supporters.map((s) => s.name).join(', ')})`,
        elementId: f.capability.element_id,
      })),
      severity: 'informational',
      browseHref: browseHref('several-supporters'),
      ...(canStartDecision(role)
        ? {
            singleItemAction: (item: HealthFindingItem) => {
              const found = insightsData.capabilitiesWithSeveralSupporters.find((f) => f.capability.element_id === item.id);
              return found === undefined ? { href: browseHref('several-supporters'), label: 'View all →' } : { ...startDecisionAction(prefillFromSeveralSupporters({ id: found.capability.element_id, name: found.capability.name }, found.supporters)), label: 'Review this →' };
            },
          }
        : {}),
    },
    {
      // A business action: a poor fit means the system is not doing its job for a capability.
      key: 'poor-fit-systems',
      count: insightsData.poorFitLinks.length,
      summary: `${String(insightsData.poorFitLinks.length)} ${plural(insightsData.poorFitLinks.length, 'system is', 'systems are')} rated a poor fit for a capability (${plural(insightsData.poorFitLinks.length, 'one link', 'link by link')})`,
      items: insightsData.poorFitLinks.map((l) => ({ id: `${l.systemId}|${l.capabilityId}`, label: `${l.systemName} is a poor fit for ${l.capabilityName}`, elementId: l.systemId })),
      severity: 'high',
      browseHref: browseHref('poor-fit-systems'),
      // Fix this: the capability page's own pre-fill (the app, the capability and the recorded reason), so nothing is retyped.
      ...(canStartDecision(role)
        ? {
            singleItemAction: (item: HealthFindingItem) => {
              const link = insightsData.poorFitLinks.find((l) => `${l.systemId}|${l.capabilityId}` === item.id);
              return link === undefined ? { href: browseHref('poor-fit-systems'), label: 'View all →' } : { ...startDecisionAction(prefillFromPoorFitSystems({ id: link.capabilityId, name: link.capabilityName }, [{ id: link.systemId, name: link.systemName, reason: link.reason }])), label: 'Fix this →' };
            },
          }
        : {}),
    },
    {
      // F11: a recorded Migrate/Eliminate with no open change retiring it.
      // Each item names the open project already scoped to it, and its one
      // action opens that project — or starts one when there is none.
      key: 'outgoing-no-retiring-change',
      count: insightsData.outgoingWithoutRetiringChange.length,
      summary: `${String(insightsData.outgoingWithoutRetiringChange.length)} ${plural(insightsData.outgoingWithoutRetiringChange.length, 'system', 'systems')} planned to move or switch off with no open change retiring ${insightsData.outgoingWithoutRetiringChange.length === 1 ? 'it' : 'them'}`,
      items: insightsData.outgoingWithoutRetiringChange.map((el) => {
        const project = insightsData.projectByElementId.get(el.element_id);
        return { id: el.element_id, label: project ? `${el.name} (project: ${project.projectTitle})` : el.name };
      }),
      severity: 'medium',
      browseHref: browseHref('outgoing-no-retiring-change'),
      singleItemAction: (item: HealthFindingItem): FindingCardAction => {
        const project = insightsData.projectByElementId.get(item.id);
        if (project) return { href: `/o/${orgSlug}/m/${modelSlug}/projects/${project.projectId}`, label: `Open ${project.projectTitle} →` };
        const element = insightsData.outgoingWithoutRetiringChange.find((el) => el.element_id === item.id);
        const disposition = element ? attributesRecord(element.attributes).disposition : undefined;
        const prefill = prefillFromOutgoingDisposition({ id: item.id, name: element?.name ?? item.label }, disposition === 'eliminate' ? 'eliminate' : 'migrate');
        return canStartProject(role)
          ? { href: `/o/${orgSlug}/m/${modelSlug}/projects?${decisionPrefillToSearchParams(projectPrefillFromDecisionPrefill(prefill)).toString()}`, label: 'Start a project →' }
          : { href: `/o/${orgSlug}/m/${modelSlug}/e/${item.id}`, label: 'View →' };
      },
    },
    {
      // A1b: an open project whose declared scope names no capability — the
      // gap A1a's form guard prevents at creation, surfaced for projects
      // made before it. Each item is the project itself (its id, not an
      // element id, so the names line stays plain text); the one action
      // opens the project, where the derived capabilities can be added in
      // one click.
      key: 'project-no-capability',
      count: insightsData.projectsWithoutCapability.length,
      summary: `${String(insightsData.projectsWithoutCapability.length)} ${plural(insightsData.projectsWithoutCapability.length, 'project', 'projects')} not tied to a capability`,
      items: insightsData.projectsWithoutCapability.map((p) => ({ id: p.projectId, label: p.projectTitle })),
      severity: 'medium',
      // No elements-browse home — a project isn't an element; for more than
      // one, the card's action opens the Projects list instead.
      browseHref: `/o/${orgSlug}/m/${modelSlug}/projects`,
      browseLabel: 'Review projects →',
      singleItemAction: (item: HealthFindingItem): FindingCardAction => ({ href: `/o/${orgSlug}/m/${modelSlug}/projects/${item.id}`, label: `Open ${item.label} →` }),
    },
    {
      // Phase B: a decision recorded a date to look at it again, and that date has come. The reconsider-if statements sit on the decision itself.
      key: 'decisions-due-for-review',
      count: insightsData.decisionsDueForReview.length,
      summary: `${String(insightsData.decisionsDueForReview.length)} ${plural(insightsData.decisionsDueForReview.length, 'decision', 'decisions')} due to be looked at again`,
      items: insightsData.decisionsDueForReview.map((d) => ({ id: d.decisionId, label: d.title })),
      severity: 'medium',
      browseHref: `/o/${orgSlug}/m/${modelSlug}/decisions`,
      browseLabel: 'Review decisions →',
      singleItemAction: (item: HealthFindingItem): FindingCardAction => ({ href: `/o/${orgSlug}/m/${modelSlug}/decisions/${item.id}`, label: `Open ${item.label} →` }),
    },
      ];
  const { active: activeHealthChecks, clear: clearHealthChecks } = partitionHealthChecks(healthChecks);
  // Item 3: informational findings never sit in the grid — they render as
  // single-line rows beneath it instead (`infoRows` below).
  const gridHealthChecks = activeHealthChecks.filter((c) => c.severity !== 'informational');
  const infoHealthChecks = activeHealthChecks.filter((c) => c.severity === 'informational');

  // Prompt 7k item 5's own three regulatory-alignment checks, plus S1
  // item 11a's own two external-boundary checks — five in all, grouped
  // under "Assurance" (S1 item 6), partitioned the same way as the group
  // above but kept independent of it (a clean Health findings group says
  // nothing about whether Assurance is also clean, and vice versa).
  const assuranceChecks: HealthCheck[] = !insightsData
    ? []
    : [
    {
      key: 'essential-no-technical-owner',
      count: insightsData.systemsSupportingEssentialFunctionWithoutTechnicalOwner.length,
      summary: `${String(insightsData.systemsSupportingEssentialFunctionWithoutTechnicalOwner.length)} ${plural(insightsData.systemsSupportingEssentialFunctionWithoutTechnicalOwner.length, 'system', 'systems')} supporting an essential function with no technical owner`,
      items: elementItems(insightsData.systemsSupportingEssentialFunctionWithoutTechnicalOwner),
      severity: 'high',
      browseHref: browseHref('essential-no-technical-owner'),
    },
    {
      key: 'boundary-crossings-missing-classification',
      count: insightsData.boundaryCrossingsMissingClassification.length,
      summary: `${String(insightsData.boundaryCrossingsMissingClassification.length)} boundary crossing${insightsData.boundaryCrossingsMissingClassification.length === 1 ? '' : 's'} with no data classification`,
      items: boundaryCrossingItems(insightsData.boundaryCrossingsMissingClassification),
      severity: 'high',
    },
    {
      // One of the architect door's three decision-shaped findings — F3's
      // own named "SAP PM" golden path.
      key: 'critical-support-end',
      count: insightsData.criticalSystemsPastOrNearSupportEnd.length,
      summary: `${String(insightsData.criticalSystemsPastOrNearSupportEnd.length)} critical ${plural(insightsData.criticalSystemsPastOrNearSupportEnd.length, 'system', 'systems')} past or near vendor support end`,
      items: elementItems(insightsData.criticalSystemsPastOrNearSupportEnd),
      severity: 'high',
      browseHref: browseHref('critical-support-end'),
      ...(canStartDecision(role) ? { singleItemAction: (item: HealthFindingItem) => startDecisionAction(prefillFromCriticalSupportEndFinding({ id: item.id, name: item.label })) } : {}),
    },
    {
      key: 'external-interfaces-missing-classification',
      count: insightsData.externalInterfacesMissingClassification.length,
      summary: `${String(insightsData.externalInterfacesMissingClassification.length)} external interface${insightsData.externalInterfacesMissingClassification.length === 1 ? '' : 's'} with no data classification`,
      items: externalInterfaceItems(insightsData.externalInterfacesMissingClassification),
      severity: 'high',
      browseHref: externalInterfacesHref,
      browseLabel: 'View all →',
    },
    {
      // S1 item 11a: purely informational (see this finding's own doc
      // comment, healthFindings.ts) — still one of the checks for "N
      // checks clear" purposes when nothing external has access at all.
      key: 'external-organisation-access',
      count: insightsData.externalOrganisationAccess.length,
      summary: `${String(insightsData.externalOrganisationAccess.length)} external ${plural(insightsData.externalOrganisationAccess.length, 'organisation', 'organisations')} with access`,
      items: externalOrganisationAccessItems(insightsData.externalOrganisationAccess),
      severity: 'informational',
      browseHref: externalInterfacesHref,
      browseLabel: 'View all →',
        },
      ];
  const { active: activeAssuranceChecks, clear: clearAssuranceChecks } = partitionHealthChecks(assuranceChecks);
  const gridAssuranceChecks = activeAssuranceChecks.filter((c) => c.severity !== 'informational');
  const infoAssuranceChecks = activeAssuranceChecks.filter((c) => c.severity === 'informational');
  return { gridHealthChecks, infoHealthChecks, clearHealthChecks, gridAssuranceChecks, infoAssuranceChecks, clearAssuranceChecks, activeAssuranceChecks };
}

