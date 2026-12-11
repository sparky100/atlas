import { Loading } from '../components/Loading/Loading';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { OutcomeField } from './OutcomeField';
import { DecisionBenefit } from './DecisionBenefit';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { findExistingOption, sameIdeaAsExisting, withoutCoveredStartingPoints, type OptionSuggestion } from './optionSuggestions';
import { findingLabel } from './findingLabels';
import { aiMarkLine } from './aiMarks';
import { useStartingPointsFor } from './useStartingPointsFor';
import { StartingPointCards, type StartingPointState } from './StartingPointCards';
import { DesignerSuggestions, type SuggestionSelection } from './DesignerSuggestions';
import { addSuggestedOption } from './addSuggestedOption';
import { clockNow, pendingKey, savePending } from './pendingOptions';
import { canOfferDesigner, designerBriefText, designerUnavailableReason } from './designerRequest';
import type { UUID } from '../../contracts/delta';
import { UrlField } from '../components/UrlField/UrlField';
import { Button } from '../components/Button/Button';
import { Chip } from '../components/Chip/Chip';
import { decisionOptionState } from '../../engine/decisionOptionState';
import { CommentsSection } from '../components/CommentsSection/CommentsSection';
import { ElementTypeGlyph } from '../components/ElementTypeGlyph/ElementTypeGlyph';
import { Panel } from '../components/Panel/Panel';
import { Text } from '../components/Text/Text';
import { useAuth } from '../auth/useAuth';
import { useMainBranch } from '../branches/useMainBranch';
import { useSelectedRef } from '../branches/useSelectedRef';
import type { DecisionLinkRow, DecisionOptionRow, DecisionRow, MemberRole } from '../../db/types';
import { intentHeaderLine } from '../changes/branchIntent';
import { profileLabel } from '../comments/profileLabel';
import { chooseNote } from './chooseNote';
import { askToChooseComment, decisionNextStep } from './decisionNextStep';
import { DecisionNextStepCard } from './DecisionNextStepCard';
import { concernsSummary, decisionSectionDefault, decisionStage, nextStepSection, optionsSummary, type DecisionSectionId } from './decisionSections';
import { useDecisionSectionsState } from './useDecisionSectionsState';
import { createComment } from '../../db/comments';
import { canAddDecisionConcern, canCancelDecision, canChooseDecisionOption, canCreateChangeBranch, canEditDecision, canRateDecisionOption } from '../orgs/useMembership';
import { useMembers } from '../orgs/useMembers';
import { ownerNames } from '../orgs/ownerNames';
import { reviewerAvailability, secondOpinionTrialLine } from './reviewerAvailability';
import { useDesignerTrial } from './useDesignerTrial';
import { SecondOpinion } from './SecondOpinion';
import { KeptQuestions } from './KeptQuestions';
import { DecisionGaps } from './DecisionGaps';
import { recordDecisionGap } from '../../db/decisionGaps';
import { addProductOption } from './addProductOption';
import type { MakeProductOptionProps } from './MakeProductOption';
import { CapabilityProducts } from '../elements/CapabilityProducts';
import type { OptionApproach } from '../../contracts/optionApproach';
import { OptionApproachPicker } from './OptionApproach';
import { attributesRecord } from '../elements/attributesRecord';
import type { AlsoAffectedElement } from './alsoAffected';
import { DecisionContextPanel } from './DecisionContextPanel';
import { DecisionBaselineCard } from './DecisionBaselineCard';
import { CollapsibleSection } from '../components/CollapsibleSection/CollapsibleSection';
import { DecisionOptionCards } from './DecisionOptionCards';
import { DecisionCriteriaGrid, type DecisionCriteriaOption } from './DecisionCriteriaGrid';
import { DecisionGoLive } from './DecisionGoLive';
import { DecisionPacks } from './DecisionPacks';
import { DecisionLinkPicker } from './DecisionLinkPicker';
import { DecisionPrinciplesPanel } from '../principles/DecisionPrinciplesPanel';
import { adrPrincipleItems } from '../principles/decisionPrinciples';
import { useDecisionPrinciples } from '../principles/useDecisionPrinciples';
import { goalTitlesServedBy } from '../goals/goalModel';
import { useModelGoals } from '../goals/useModelGoals';
import { canLinkDecisionPrinciples, canRemoveDecisionOption } from '../orgs/roleGates';
import { RemoveOptionPanel, RemovedOptionsList } from './RemoveOption';
import { keptWithOption, withoutRemovedOptions } from './removedOptions';
import { decisionStatusLabel, decisionStatusMeaning, decisionStatusTone } from './decisionStatus';
import { cancelDecision, createDecisionLink, getDecision, getDecisionFollowingOption, updateDecision } from '../../db/decisions';
import { getDecisionOption } from '../../db/decisionOptions';
import { citableCatalogueProductsForCapabilityElement } from '../../db/productCatalogue';
import { productsToCarry, startProductDecision } from './startProductDecision';
import { getElementsByIds } from '../../db/elements';
import type { ElementsHeadRow } from '../../contracts/rows';
import { setDecisionProject } from '../../db/projects';
import { reportError } from '../errors/errorBannerStore';
import { queryKeys } from '../query/keys';
import { ProjectAssignment } from '../projects/ProjectAssignment';
import { supabase } from '../supabaseClient';
import { listDecisionAgentNotes } from '../../db/decisionAgentNotes';
import { buildDecisionAdrExportInput, decisionConcernIds } from './decisionAdrInput';
import { exportDecisionAsAdrMarkdown } from './exportDecisionAsAdr';
import type { DecisionPageState } from './useDecision';
import { useDecisionComparison, type DecisionComparisonOption } from './useDecisionComparison';
import { useDecisionOptions } from './useDecisionOptions';
import { usePendingOptions } from './usePendingOptions';
import { optionProvenance, optionRowProvenance } from './optionProvenance';
import { useDecisionRatings } from './useDecisionRatings';
import { suggestedApproach } from './productInModel';
import { useModelElementNames } from './useModelElementNames';
import { useOptionSources } from './useOptionSources';
import type { OptionCatalogueSource, OptionSource } from '../../contracts/optionSource';
import { groupWhatChangesRows, type WhatChangesRow } from './whatChangesRows';
import { optionEffectNote } from '../../engine/decisionDigest/optionEffectNote';
import styles from './DecisionView.module.css';
import layoutStyles from '../styles/layout.module.css';
import { useCompactDecisionLayout } from './useCompactDecisionLayout';
import { WebResearchDialog } from './WebResearchDialog';
import { useDecisionCapabilityConcerns } from './useDecisionCapabilityConcerns';
import { addResearchOption } from './addResearchOption';
import { listEarlierResearchUrls } from '../../db/webResearch';
import { researchOptionTitle } from './researchOptionText';
import { mergeKnownCatalogueProducts, type KnownCatalogueProduct } from './researchCatalogueMatches';
import { useDecisionCatalogueProducts } from './useDecisionCatalogueProducts';
import { ExternalLink } from '../components/ExternalLink/ExternalLink';

export interface DecisionViewProps {
  modelId: UUID;
  decisionId: UUID;
  orgId: UUID;
  orgSlug: string;
  modelSlug: string;
  role: MemberRole | null;
  assistantEnabled: boolean;
  agentsEnabled: boolean;
  keySet: boolean;
  /** The organisation's guarded web research switch (default off). */
  webSearchEnabled: boolean;
  shareCost: boolean;
  /** Lifted from `DecisionPage.tsx`'s own `useDecision` call, not fetched again here — the two used to each run their own independent copy of the same fetch (one for this view, one `DecisionPage.tsx` only ever read `.title` from), so a transient failure of either one alone could post the "Couldn't load this decision" banner even while the other succeeded and rendered full content underneath it (found in a walkthrough, issue-reported). One fetch, shared. */
  state: DecisionPageState;
  /** `useDecision.ts`'s own patches — see that file's doc comments. Passed straight through to `useDecisionOptions` so Add-an-option/Choose never trigger this page's own full `reload()`/loading flash any more. */
  applyCreatedOption: (option: DecisionOptionRow) => void;
  applyNewConcern: (link: DecisionLinkRow, element: ElementsHeadRow) => void;
  applyDecisionUpdate: (decision: DecisionRow) => void;
  refreshOptionsAndArguments: () => Promise<void>;
}

/**
 * A single decision's own page (prompt pack F3). PR4 built context/owner/
 * needed-by, its links, and comments; PR5 added "Add an option" (a fresh
 * `explore`-intent branch, linked), the comparison table
 * (`compareOptions.ts` — each option's own folded state re-run through
 * the existing capability-map metrics and boundary-crossing finding,
 * diffed against main), and "Choose" (`atlas.choose_decision_option` in
 * one call). PR6 adds "Copy as ADR markdown" (`exportDecisionAsAdr.ts` —
 * a pure string-template builder, copied to the clipboard the same way
 * `ElementHeader.tsx`'s own "Copy element ID" already does, since nothing
 * in this app has ever offered a file download to invent a second
 * mechanism for). "Start a decision" from a health finding and "why is
 * this here" (an element's own linked decisions) are also PR6, but live on
 * `DecisionsView.tsx`/`ElementDecisionsSection.tsx` respectively, not here.
 */
export function DecisionView({ modelId, decisionId, orgId, orgSlug, modelSlug, role, assistantEnabled, agentsEnabled, keySet, webSearchEnabled, shareCost, state, applyCreatedOption, applyNewConcern, applyDecisionUpdate, refreshOptionsAndArguments }: DecisionViewProps) {
  const { userId } = useAuth();
  const compact = useCompactDecisionLayout();
  const { branch: main } = useMainBranch(modelId);
  const { members } = useMembers(orgId);
  const optionsState = useDecisionOptions(applyCreatedOption, applyDecisionUpdate, refreshOptionsAndArguments);
  // Options kept from the Designer's suggestions are saved here as the page opens (journey proposal step 2).
  const pendingOptions = usePendingOptions({ orgId, decisionId, userId, canAdd: state.status === 'ready' && state.decision.status === 'proposed' && canCreateChangeBranch(role), applyCreatedOption });
  const navigate = useNavigate();
  // `?edit=1` (from "Start decision" on a project) opens the decision's own edit form straight away.
  const [searchParams] = useSearchParams();
  const startEditing = searchParams.get('edit') === '1';
  // "Add the outcome" on the next-step card opens the edit form at the outcome.
  const [editRequest, setEditRequest] = useState(0);
  const [secondOpinionRequest, setSecondOpinionRequest] = useState(0);
  const trialStatus = useDesignerTrial(orgId);
  // "Suggest options" on a started decision: the Designer's drafts wait here until the person adds them.
  const [savedDesigner, setSavedDesigner] = useState<SuggestionSelection>({ options: [], draftedAt: null, anyEdited: false });
  const [addingDesigner, setAddingDesigner] = useState(false);
  const [designerAdded, setDesignerAdded] = useState<number | null>(null);
  const { setRef } = useSelectedRef();
  // Lifted up from `DecisionCriteriaGrid.tsx` (decision-side-completion
  // item 6) — the ADR export below needs every option's own ratings too,
  // and a second independent `useDecisionRatings` instance there would
  // mean two separate fetches/polling loops for the same table.
  const ratingsState = useDecisionRatings(modelId, decisionId);
  const principlesState = useDecisionPrinciples(modelId, decisionId, userId);
  const principlesFollowed = principlesState.links.filter((l) => l.stance === 'follows').length;
  const principlesDeparted = principlesState.links.filter((l) => l.stance === 'departs').length;
  const { data: keptNotes } = useQuery({ queryKey: ['decisionAgentNotes', decisionId], queryFn: () => listDecisionAgentNotes(supabase, decisionId) });
  const modelGoals = useModelGoals(modelId);
  // Catalogue citations saved with each option, in the saved snapshot. The
  // pack, the grid and (later) the option page all read this same shape.
  const optionSources = useOptionSources(decisionId);
  const modelElements = useModelElementNames(modelId);
  const sourcesByBranch = new Map<string, OptionSource[]>();
  const sourcesByOption = new Map<string, OptionSource[]>();
  for (const source of optionSources.data ?? []) {
    if (source.branchId !== null) {
      const branchList = sourcesByBranch.get(source.branchId) ?? [];
      branchList.push(source);
      sourcesByBranch.set(source.branchId, branchList);
    }
    const optionList = sourcesByOption.get(source.optionId) ?? [];
    optionList.push(source);
    sourcesByOption.set(source.optionId, optionList);
  }

  const [addingOption, setAddingOption] = useState(false);
  const [researchTarget, setResearchTarget] = useState<{ optionId: UUID; branchId: UUID | null; label: string } | null>(null);
  const [optionTitle, setOptionTitle] = useState('');
  /** Set only when a starting point was added: what the model records and does not record. Cleared when the person types their own title. */
  const [optionSummary, setOptionSummary] = useState<string | undefined>(undefined);
  const [optionApproach, setOptionApproach] = useState<OptionApproach | null>(null);
  const [choosing, setChoosing] = useState<{ optionId: UUID | null; branchId: UUID | null } | null>(null);
  const [removing, setRemoving] = useState<UUID | null>(null);
  /** The option just removed, so Undo stays on the page until the person carries on. */
  const [justRemoved, setJustRemoved] = useState<{ optionId: UUID; title: string } | null>(null);
  /** Starting points pressed this visit, by title: only these can be "undone" — an option made earlier is removed on its own card, not here. */
  const [undoableStartingPoints, setUndoableStartingPoints] = useState<ReadonlySet<string>>(new Set());
  /** The option just added from a starting point, so the confirmation and Undo stay visible after the block folds. */
  const [justAddedStartingPoint, setJustAddedStartingPoint] = useState<{ optionId: UUID; title: string } | null>(null);
  const [reasons, setReasons] = useState('');
  const [reconsiderIf, setReconsiderIf] = useState('');
  const [reviewBy, setReviewBy] = useState('');
  const [adrCopied, setAdrCopied] = useState(false);
  const [whatChangesExpanded, setWhatChangesExpanded] = useState(false);
  const [askedNames, setAskedNames] = useState<string[] | null>(null);
  const [askBusy, setAskBusy] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [commentsKey, setCommentsKey] = useState(0);
  const sections = useDecisionSectionsState(decisionId);
  useEffect(() => {
    if (choosing !== null) requestAnimationFrame(() => document.getElementById('decision-confirm-choice')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [choosing]);

  // Only read the decision's egress record while the Researcher is open: it
  // costs nothing on an ordinary page load and shows earlier pages as reuse.
  const { data: earlierResearchUrls = [] } = useQuery({
    queryKey: ['webResearchRequests', decisionId],
    queryFn: () => listEarlierResearchUrls(supabase, decisionId),
    enabled: researchTarget !== null,
  });

  // Every hook above must run unconditionally (rules of hooks) — the
  // comparison hook too, even before `state` has resolved to `ready`;
  // it degrades to its own `'empty'` state on an empty/not-yet-loaded input.
  const fullReadyState = state.status === 'ready' ? state : null;
  // Options someone took out of the comparison are kept, but every list, count and column below works from what is left.
  const removedSplit = fullReadyState !== null ? withoutRemovedOptions(fullReadyState) : null;
  const readyState = removedSplit?.shown ?? null;
  const removedOptions = removedSplit?.removed ?? [];
  // Approach first, then product (Simon, 2026-11-26): the product decision
  // that follows this decision's chosen Buy option, and, on a product
  // decision, the Buy option and decision it picks a product for.
  const chosenForProduct = readyState?.decision.status === 'accepted' ? readyState.decision.chosen_option_id : null;
  const { data: productDecision = null } = useQuery({
    queryKey: ['productDecision', chosenForProduct],
    enabled: chosenForProduct !== null,
    queryFn: async () => {
      if (chosenForProduct === null) return null;
      const found = await getDecisionFollowingOption(supabase, chosenForProduct);
      if (found === null) return null;
      const chosen = found.chosen_option_id !== null ? await getDecisionOption(supabase, found.chosen_option_id) : null;
      return { decision: found, chosenTitle: chosen?.title ?? null };
    },
  });
  const followsOptionId = readyState?.decision.follows_option_id ?? null;
  const { data: follows = null } = useQuery({
    queryKey: ['followsOption', followsOptionId],
    enabled: followsOptionId !== null,
    queryFn: async () => {
      if (followsOptionId === null) return null;
      const option = await getDecisionOption(supabase, followsOptionId);
      const parent = option !== null ? await getDecision(supabase, option.decision_id) : null;
      return option !== null && parent !== null ? { option, parent } : null;
    },
  });
  const productDecisionId = useRef<string | null>(null);
  const elementLinks = readyState ? readyState.links.filter((l) => l.linked_type === 'element' || l.linked_type === 'relationship') : [];
  const branchLinks = readyState ? readyState.links.filter((l) => l.linked_type === 'branch') : [];
  const optionByBranchId = new Map<UUID, DecisionOptionRow>();
  for (const option of readyState?.options ?? []) {
    if (option.branch_id !== null) optionByBranchId.set(option.branch_id, option);
  }
  const baselineOption = readyState === null
    ? undefined
    : readyState.options.find((option) => readyState.decision.baseline_option_id !== null
      ? option.id === readyState.decision.baseline_option_id
      : option.branch_id !== null && option.branch_id === readyState.decision.baseline_branch_id);
  const baselineBranchId = baselineOption?.branch_id ?? readyState?.decision.baseline_branch_id ?? null;
  // Products belong beside a replacement decision, not on the capability page:
  // only when an option is a replace/build one, and only for the capabilities
  // this decision concerns.
  const capabilityConcerns = elementLinks.flatMap((link) => {
    const element = readyState?.linkedElementsById.get(link.linked_id);
    return element?.element_type === 'capability' ? [element] : [];
  });
  const readyOptions = readyState?.options ?? [];
  const hasReplaceOrBuildOption = readyOptions.some((option) => option.approach === 'buy' || option.approach === 'use' || option.approach === 'build');
  const concernedCapabilityIds = readyState ? elementLinks.map((l) => l.linked_id).filter((id) => readyState.linkedElementsById.get(id)?.element_type === 'capability') : [];
  // F6.3 (Part B) rule 5: a system/container concern gets its own outcome
  // row (unchanged/retired/replaced by X) alongside a capability concern's
  // four metric rows — a distinct id list, since the two never share a
  // row shape.
  const otherConcernElementIds = readyState ? elementLinks.map((l) => l.linked_id).filter((id) => { const t = readyState.linkedElementsById.get(id)?.element_type; return t === 'system' || t === 'container'; }) : [];
  const comparisonOptions: DecisionComparisonOption[] = readyState
    ? branchLinks
        .map((l) => readyState.linkedBranchesById.get(l.linked_id))
        .filter((b): b is NonNullable<typeof b> => b !== undefined)
        // The "Stay as we are" baseline records no change, so it is not a column of "What changes": the Current column already is staying as we are.
        .filter((b) => b.id !== baselineBranchId)
        .map((b) => ({ branchId: b.id, baseCommitId: b.base_commit_id, headCommitId: b.head_commit_id, label: optionByBranchId.get(b.id)?.title ?? intentHeaderLine(b) }))
    : [];
  // The same starting points the start form offers: for what the decision is linked to, a system or stage standing for its capabilities.
  const savedStartingPoints = useStartingPointsFor(main?.head_commit_id ?? null, elementLinks.filter((l) => l.linked_type === 'element').map((l) => l.linked_id)) ?? [];
  const comparison = useDecisionComparison(modelId, main?.head_commit_id ?? null, concernedCapabilityIds, otherConcernElementIds, comparisonOptions);
  // The Researcher's safe query chips: capabilities linked to the decision
  // directly, plus those reached through a linked system's `supports` edges.
  const concernedCapabilities = useDecisionCapabilityConcerns({
    commitId: main?.head_commit_id ?? null,
    links: readyState?.links ?? [],
    linkedElementsById: readyState?.linkedElementsById ?? new Map(),
    enabled: researchTarget !== null,
  });
  // Reviewed catalogue products already cited on this decision, used only to
  // mark a web page as "looks like the same product", never to invent a match.
  const savedCatalogueProducts: KnownCatalogueProduct[] = (() => {
    const byProduct = new Map<string, KnownCatalogueProduct>();
    for (const source of optionSources.data ?? []) {
      if (source.kind !== 'catalogue') continue;
      const key = `${source.vendor}\u0000${source.product}`;
      const urls = source.claims.map((claim) => claim.sourceUrl);
      const existing = byProduct.get(key);
      byProduct.set(key, existing === undefined
        ? { product: source.product, vendor: source.vendor, sourceUrls: urls }
        : { ...existing, sourceUrls: [...new Set([...existing.sourceUrls, ...urls])] });
    }
    return [...byProduct.values()];
  })();
  // Products the current published catalogue holds for the decision's direct
  // capability concerns, so a returned page can be recognised even before any
  // option has cited that product.
  const currentCatalogueProducts = useDecisionCatalogueProducts({
    enabled: researchTarget !== null,
    modelId,
    links: readyState?.links ?? [],
    linkedElementsById: readyState?.linkedElementsById ?? new Map(),
  });
  const knownCatalogueProducts = mergeKnownCatalogueProducts(savedCatalogueProducts, currentCatalogueProducts);

  // Choosing or cancelling in place changes how many decisions are proposed — the Decisions nav badge re-reads.
  const queryClient = useQueryClient();
  const decisionStatus = state.status === 'ready' ? state.decision.status : null;
  useEffect(() => {
    if (decisionStatus !== null) void queryClient.invalidateQueries({ queryKey: queryKeys.proposedDecisionCount(modelId) });
  }, [decisionStatus, modelId, queryClient]);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'not_found') return <Text as="p">No decision found for this id.</Text>;
  if (state.status === 'error') return <Text as="p">{state.message}</Text>;

  const { decision, links, linkedElementsById, linkedBranchesById, options, args } = withoutRemovedOptions(state).shown;
  const canAddOption = canCreateChangeBranch(role) && decision.status === 'proposed';
  const canResearch = canAddOption && webSearchEnabled && assistantEnabled && agentsEnabled && keySet;
  // Product and vendor names are safe context only when they are already
  // structured sources on the option, never parsed from its free-text summary.
  const reviewedNamesFor = (targetOptionId: UUID): { productNames: string[]; vendorNames: string[]; optionProducts: { product: string; vendor: string }[] } => {
    const sources = (sourcesByOption.get(targetOptionId) ?? []).filter((source): source is OptionCatalogueSource => source.kind === 'catalogue');
    const byProduct = new Map<string, { product: string; vendor: string }>();
    for (const source of sources) byProduct.set(`${source.vendor}\u0000${source.product}`, { product: source.product, vendor: source.vendor });
    return {
      productNames: [...new Set(sources.map((source) => source.product))],
      vendorNames: [...new Set(sources.map((source) => source.vendor))],
      optionProducts: [...byProduct.values()],
    };
  };
  // A listed product becomes a Buy candidate in one click, with the product saved as its source.
  const makeProductOption: MakeProductOptionProps | undefined = canAddOption && userId !== null
    ? {
        optionTitles: options.map((option) => option.title),
        onMake: async (product, optionId) => {
          const result = await addProductOption({ decisionId, userId, product, optionId, approach: suggestedApproach('buy', [product.product], modelElements) });
          applyCreatedOption(result.option);
          void queryClient.invalidateQueries({ queryKey: ['optionSources', decisionId] });
          return result.sourceError;
        },
      }
    : undefined;
  const canChoose = canChooseDecisionOption(role) && decision.status === 'proposed';
  const canRate = canRateDecisionOption(role, decision);
  const memberName = (id: UUID) => profileLabel(members.find((m) => m.member.user_id === id)?.profile);
  const mayRemove = (o: DecisionOptionRow) => canRemoveDecisionOption(role, decision, { createdBy: o.created_by }, userId, o.id === baselineOption?.id || o.id === decision.chosen_option_id);
  const removingOption = removing !== null ? options.find((o) => o.id === removing) : undefined;
  const removeImpact = (o: DecisionOptionRow) => ({
    ratings: ratingsState.ratings.filter((r) => r.option_id === o.id || (r.option_id == null && o.branch_id !== null && r.branch_id === o.branch_id)).length,
    sources: (sourcesByOption.get(o.id) ?? []).length,
    hasChange: o.branch_id !== null,
  });
  // The decision names its chosen option; that option's change (if delivery has started) is the delivery change.
  const chosenOption = decision.chosen_option_id !== null ? options.find((o) => o.id === decision.chosen_option_id) : (decision.branch_id !== null ? optionByBranchId.get(decision.branch_id) : undefined);
  const chosenBranchId = chosenOption?.branch_id ?? decision.branch_id;
  const chosenBranch = chosenBranchId !== null ? linkedBranchesById.get(chosenBranchId) : undefined;
  const chosenState = chosenOption !== undefined ? decisionOptionState(decision, chosenOption.id, chosenBranch ?? null) : null;
  // A candidate with no branch is still an option; only the baseline is
  // excluded from the comparison columns (the Current column covers it).
  const scoredOptions = options.filter((o) => o.id !== baselineOption?.id && (baselineBranchId === null || o.branch_id !== baselineBranchId));
  // Starting points already in the comparison are not shown again; the
  // confirmation notice above says what was just added, with Undo.
  const shownStartingPoints = withoutCoveredStartingPoints(savedStartingPoints, savedDesigner.shown ?? []);
  const liveCandidates = options.filter((o) => o.id !== baselineOption?.id);
  // Suggestions that repeat an option already in the comparison are shown as
  // "Already an option" (with their evidence) but never counted or added again.
  const addableDesignerOptions = savedDesigner.options.filter((option) => !sameIdeaAsExisting(option, liveCandidates));
  /** The option a starting point's own title stands for. Only an exact title match can be undone: a hand-added Buy option is never removed by the Buy card. */
  const optionForStartingPoint = (suggestion: OptionSuggestion) => liveCandidates.find((o) => o.title.trim().toLowerCase() === suggestion.title.trim().toLowerCase());
  const startingPointState = (suggestion: OptionSuggestion): StartingPointState => {
    if (optionForStartingPoint(suggestion) !== undefined) return 'added';
    return findExistingOption(suggestion, liveCandidates) !== undefined ? 'covered' : 'available';
  };
  const availableStartingPoints = shownStartingPoints.filter((suggestion) => startingPointState(suggestion) === 'available');
  /** Takes back one add made from a starting point; the option stays under Removed options, with why. */
  const undoStartingPointOption = (optionId: UUID, title: string) => {
    if (userId === null) return;
    void optionsState.removeOption(optionId, userId, 'Undone after adding it from a starting point').then((removed) => {
      if (!removed) return;
      setUndoableStartingPoints((previous) => {
        const next = new Set(previous);
        next.delete(title);
        return next;
      });
      setJustAddedStartingPoint((current) => (current?.optionId === optionId ? null : current));
    });
  };
  const secondOpinion = reviewerAvailability({ role, status: decision.status, optionCount: scoredOptions.length, assistantEnabled, agentsEnabled, keySet, trial: trialStatus, ownerNames: ownerNames(members) });
  const designerArgs = { role, assistantEnabled, agentsEnabled, keySet, ...(trialStatus ? { trial: trialStatus } : {}) };
  const designerOffered = canOfferDesigner(designerArgs);
  const designerWhyNot = designerUnavailableReason({ ...designerArgs, ownerNames: ownerNames(members) });
  // The Designer is pointed at the first element this decision is about.
  const firstConcernElementId = elementLinks.find((l) => l.linked_type === 'element')?.linked_id;
  const canEditBaseline = canAddOption && canEditDecision(role, decision, userId);
  const baselineBranch = baselineBranchId !== null ? linkedBranchesById.get(baselineBranchId) : undefined;
  const approvers = members.filter((m) => m.member.role === 'owner' || m.member.role === 'architect');
  const ratedOptionIds = new Set<UUID>();
  for (const rating of ratingsState.ratings) {
    if (rating.option_id != null) {
      ratedOptionIds.add(rating.option_id);
    } else if (rating.branch_id !== null) {
      const option = optionByBranchId.get(rating.branch_id);
      if (option !== undefined) ratedOptionIds.add(option.id);
    }
  }
  const nextStep = decisionNextStep({
    status: decision.status,
    optionCount: scoredOptions.length,
    ratedOptionCount: scoredOptions.filter((o) => ratedOptionIds.has(o.id)).length,
    canAddOption,
    canChoose,
    chosenTitle: chosenOption?.title ?? (chosenBranch ? (chosenBranch.title ?? chosenBranch.name) : null),
    chosenIsBaseline: chosenOption?.id === baselineOption?.id || (decision.branch_id !== null && decision.branch_id === baselineBranchId),
    deliveryStarted: chosenBranch !== undefined,
    canStartDelivery: canCreateChangeBranch(role),
    hasOutcome: decision.outcome.trim() !== '',
    canEditOutcome: canEditDecision(role, decision, userId),
    chosenIsBuy: chosenOption?.approach === 'buy',
    productDecision: productDecision !== null && (productDecision.decision.status === 'proposed' || productDecision.decision.status === 'accepted')
      ? { title: productDecision.decision.title, status: productDecision.decision.status, chosenTitle: productDecision.chosenTitle }
      : null,
  });

  const nameOf = (id: UUID) => profileLabel(members.find((m) => m.member.user_id === id)?.profile);
  const criteriaOptions: DecisionCriteriaOption[] = scoredOptions.map((o) => {
    const b = o.branch_id !== null ? linkedBranchesById.get(o.branch_id) : undefined;
    return {
      optionId: o.id,
      branchId: b?.id ?? null,
      label: o.title,
      status: b?.status ?? 'draft',
      state: decisionOptionState(decision, o.id, b ?? null),
      isChosen: o.id === chosenOption?.id,
      summary: b !== undefined && comparison.status === 'ready' ? (comparison.optionSummaries.get(b.id) ?? null) : null,
      canChoose: canChoose && (b === undefined || b.status === 'draft'),
      description: o.summary.trim() !== '' ? o.summary : (b?.description ?? null),
      provenance: optionRowProvenance(o, nameOf) ?? optionProvenance(b ? pendingOptions.marks.get(b.id) : undefined, nameOf),
      sources: sourcesByOption.get(o.id) ?? (b ? sourcesByBranch.get(b.id) : undefined) ?? [],
      approach: o.approach,
      canRemove: mayRemove(o),
    };
  });

  // "Stay as we are" is chosen in the compare row beside the other options; with no other option yet its own card carries the button.
  const canChooseBaseline = baselineOption !== undefined && canChoose && (baselineBranch === undefined || baselineBranch.status === 'draft');
  const stage = decisionStage({ status: decision.status, hasOutcome: decision.outcome.trim() !== '', optionCount: scoredOptions.length, choosing: choosing !== null });
  const concernCount = elementLinks.length;
  const sectionOpen = (id: DecisionSectionId, forceOpen = false): boolean => sections.isOpen(id, decisionSectionDefault(id, stage, { concernCount }), forceOpen);
  const nextSection = nextStep !== null ? nextStepSection(nextStep.action) : null;
  const nextTag = (id: 'options' | 'compare'): ReactNode => (nextSection === id ? <span className={styles.nextHint} title="This is the step the box at the top, What to do next, is pointing you to.">Your next step is here</span> : null);

  function onNextStepAction() {
    if (!nextStep) return;
    if (nextStep.action === 'add-outcome') {
      setEditRequest((n) => n + 1);
      return;
    }
    if (nextStep.action === 'start-delivery') {
      if (chosenOption !== undefined) workOnOption(chosenOption.id);
      return;
    }
    if (nextStep.action === 'start-product-decision') {
      void startTheProductDecision();
      return;
    }
    if (nextStep.action === 'open-product-decision') {
      if (productDecision !== null) void navigate(`/o/${orgSlug}/m/${modelSlug}/decisions/${productDecision.decision.id}`);
      return;
    }
    if (nextStep.action === 'open-delivery') {
      if (chosenBranchId !== null) void navigate(`/o/${orgSlug}/m/${modelSlug}/changes/${chosenBranchId}`);
      return;
    }
    if (nextStep.action === 'compare' || nextStep.action === 'choose') {
      // The choices come first: open How the options compare if it was closed, then go there.
      sections.setOpen('compare', true);
      requestAnimationFrame(() => document.getElementById('decision-compare-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      return;
    }
    if (nextStep.action === 'ask-to-choose' && userId !== null) {
      setAskBusy(true);
      setAskError(null);
      const handles = approvers.map((m) => m.profile?.handle).filter((h): h is string => h !== undefined && h !== '');
      void createComment(supabase, { id: crypto.randomUUID(), orgId, modelId, anchorType: 'decision', anchorId: decisionId, body: askToChooseComment(handles, decision.title), authorId: userId })
        .then(() => {
          setAskedNames(approvers.map((m) => profileLabel(m.profile)));
          setCommentsKey((k) => k + 1);
        })
        .catch((e: unknown) => {
          setAskError("Couldn't send the request. Try again.");
          reportError("Couldn't ask an owner or architect to choose.", e);
        })
        .finally(() => {
          setAskBusy(false);
        });
    }
  }

  async function startTheProductDecision(): Promise<void> {
    if (chosenOption === undefined || userId === null) return;
    setAskBusy(true);
    setAskError(null);
    try {
      const saved = (sourcesByOption.get(chosenOption.id) ?? []).filter((source): source is OptionCatalogueSource => source.kind === 'catalogue');
      const listed = (await Promise.all(capabilityConcerns.map((capability) => citableCatalogueProductsForCapabilityElement(supabase, modelId, capability.attributes))))
        .flat()
        .map(({ sector, version, entry }) => ({ product: entry.product, vendor: entry.vendor, summary: entry.summary, sector, version, entryCode: entry.code }));
      productDecisionId.current ??= crypto.randomUUID();
      const started = await startProductDecision({
        id: productDecisionId.current,
        parent: decision,
        option: chosenOption,
        links,
        products: productsToCarry(saved, listed),
        userId,
      });
      if (started.problems.length > 0) reportError(`The product decision started, but: ${started.problems.join(' ')}`);
      await queryClient.invalidateQueries({ queryKey: ['productDecision', chosenOption.id] });
      void navigate(`/o/${orgSlug}/m/${modelSlug}/decisions/${started.decision.id}`);
    } catch (e) {
      setAskError(e instanceof Error && e.message !== '' ? `Couldn't start the product decision: ${e.message}` : "Couldn't start the product decision. Try again.");
    } finally {
      setAskBusy(false);
    }
  }

  function workOnOption(optionId: UUID) {
    void optionsState.workOnOption(optionId).then((branch) => {
      if (branch === null) return;
      setRef({ kind: 'branch', branchId: branch.id });
      void navigate(`/o/${orgSlug}/m/${modelSlug}/changes/${branch.id}`);
    });
  }

  // Prompt pack F3 PR6's "Export as ADR markdown" - assembled from data
  // this page has already loaded (no second round trip).
  const ownerName = profileLabel(members.find((m) => m.member.user_id === decision.owner_id)?.profile);

  // Decision-side-completion item 6: "Copy as ADR markdown" also carries
  // the decision's own declared concerns, each option's own ratings/notes
  // (`ratingsState.ratings`, lifted up above so this doesn't need a second
  // fetch), and the What-changes table's own evidence — only the rows it
  // renders visible, never the collapsed "unchanged" group, matching the
  // table's own display exactly. Assembled by `decisionAdrInput.ts`, which
  // the project pack (F13 step 2) shares.
  function buildAdrMarkdown(): string {
    return exportDecisionAsAdrMarkdown(
      buildDecisionAdrExportInput({
        decision,
        links,
        linkedElementsById,
        linkedBranchesById,
        options,
        args,
        ratings: ratingsState.ratings,
        principles: adrPrincipleItems(principlesState.principles, principlesState.links),
        goalsServed: modelGoals ? goalTitlesServedBy(decisionConcernIds(links, linkedElementsById).capabilityIds, modelGoals.goals.filter((g) => g.status === 'active'), modelGoals.links) : [],
        whatChangesRows: comparison.status === 'ready' ? groupWhatChangesRows(comparison.whatChangesRows).visible : [],
        keptQuestions: keptNotes ?? [],
        sourcesByOption,
        sourcesByBranch,
        ownerName,
      }),
    );
  }

  async function copyAdrMarkdown() {
    const markdown = buildAdrMarkdown();
    try {
      await navigator.clipboard.writeText(markdown);
      setAdrCopied(true);
      setTimeout(() => {
        setAdrCopied(false);
      }, 1500);
    } catch {
      // Clipboard access can be denied (permissions, insecure context) —
      // not worth surfacing as an error for a copy-to-clipboard nicety,
      // same call `ElementHeader.tsx`'s own "Copy element ID" makes.
    }
  }

  return (
    <div className={[styles.page, layoutStyles.page].join(' ')}>
      <div className={styles.topBar}>
      <div className={styles.meta}>
        <div className={styles.statusBar} data-testid="decision-status">
          <Chip tone={decisionStatusTone(decision.status)}>{decisionStatusLabel(decision.status)}</Chip>
          <Text as="span" size="md">
            {decisionStatusMeaning(decision.status)}
          </Text>
        </div>
        {decision.needed_by !== null && (
          <Text as="span" tone="muted" size="sm">
            Needed by: {decision.needed_by}
          </Text>
        )}
        {decision.lens_map_url !== null && (
          <ExternalLink href={decision.lens_map_url}>
            <Text as="span" size="sm">
              Lens map →
            </Text>
          </ExternalLink>
        )}
        <Button variant="ghost" onClick={() => void copyAdrMarkdown()}>
          {adrCopied ? 'Copied' : 'Copy as ADR markdown'}
        </Button>
      </div>
      {nextStep !== null && (
        <div className={styles.nextStep}>
          <DecisionNextStepCard step={nextStep} onAction={onNextStepAction} busy={askBusy} askedNames={askedNames} error={askError} showSecondOpinion={secondOpinion.available} onSecondOpinion={() => { setSecondOpinionRequest((n) => n + 1); }} />
        </div>
      )}
      {/* F10 step 4 (ADR-024 P1): moving a proposed decision moves its draft options with it. */}
      <ProjectAssignment
        modelId={modelId}
        orgSlug={orgSlug}
        modelSlug={modelSlug}
        currentProjectId={decision.project_id}
        canMove={decision.status === 'proposed' && (decision.created_by === userId || role === 'owner' || role === 'architect')}
        onMove={async (projectId) => {
          const updated = await setDecisionProject(supabase, decision.id, projectId);
          applyDecisionUpdate(updated);
          await refreshOptionsAndArguments();
        }}
      />

      <div className={styles.decisionActions}>
      {canEditDecision(role, decision, userId) && (
        <DecisionEdit
          decision={decision}
          members={members.map((m) => ({ id: m.member.user_id, label: profileLabel(m.profile) }))}
          onSaved={applyDecisionUpdate}
          startOpen={startEditing}
          openRequest={editRequest}
        />
      )}
      <DecisionCancel
        decision={decision}
        canCancel={canCancelDecision(role, decision, userId)}
        cancelledByName={decision.decided_by !== null ? profileLabel(members.find((m) => m.member.user_id === decision.decided_by)?.profile) : null}
        onCancelled={async (updated) => {
          applyDecisionUpdate(updated);
          // Its draft options were cancelled with it.
          await refreshOptionsAndArguments();
        }}
      />
      </div>
      {follows !== null && (
        <div data-testid="decision-follows">
          <Text as="p" size="sm" tone="muted">
            Picks the product for &ldquo;{follows.option.title}&rdquo;, chosen in{' '}
            <Link to={`/o/${orgSlug}/m/${modelSlug}/decisions/${follows.parent.id}`}>{follows.parent.title}</Link>.
          </Text>
        </div>
      )}
      </div>
      <div className={styles.mainTop}>
      <section className={styles.context} aria-label="Outcome we want" data-testid="decision-outcome">
        <Text as="h2" size="lg">Outcome we want</Text>
        <Text as="p" tone={decision.outcome.trim() !== '' ? 'default' : 'muted'}>
          {decision.outcome.trim() !== '' ? decision.outcome : decision.status === 'proposed' ? 'No outcome recorded yet. Say what will be better, for whom, by when, so the options can be judged against it.' : 'No outcome was recorded for this decision.'}
        </Text>
      </section>
      <section className={styles.context} aria-label="Decision details">
        <Text as="h2" size="lg">Decision details</Text>
        <div className={styles.field}>
          <Text as="p" tone={decision.statement ? 'default' : 'muted'}>
            {decision.statement || 'No context recorded.'}
          </Text>
          {aiMarkLine(decision) !== null && (
            <div data-testid="decision-ai-mark">
              <Text as="p" tone="muted" size="sm">
                AI helped with this: {aiMarkLine(decision)}
              </Text>
            </div>
          )}
          {findingLabel(decision.source_finding_key) !== null && (
            <div data-testid="decision-source-finding">
<Text as="p" tone="muted" size="sm">
              Started from a health finding: {findingLabel(decision.source_finding_key)}.
            </Text>
</div>
          )}
        </div>
      </section>

      {decision.status === 'accepted' && (
        <Panel>
          <Text as="h2" size="lg">
            What we chose, why, and what would make us reconsider
          </Text>
          <div className={styles.field}>
            <Text as="h3" size="sm" tone="muted">
              What we chose
            </Text>
            <Text as="p">{chosenOption?.title ?? (chosenBranch !== undefined ? (chosenBranch.title ?? chosenBranch.name) : 'An option that is no longer linked to this decision.')}</Text>
            {decision.decided_at !== null && (
              <Text as="p" size="sm" tone="muted">
                Chosen by {decision.decided_by !== null ? profileLabel(members.find((m) => m.member.user_id === decision.decided_by)?.profile) : 'a former member'} on {decision.decided_at.slice(0, 10)}
              </Text>
            )}
            {chosenState !== null && (
              <span data-testid="chosen-option-state"><Chip tone={chosenState.tone}>{chosenState.label}</Chip></span>
            )}
          </div>
          <div className={styles.field}>
            <Text as="h3" size="sm" tone="muted">
              Why
            </Text>
            <Text as="p" tone={args.some((a) => a.stance === 'for') ? 'default' : 'muted'}>
              {args.find((a) => a.stance === 'for')?.body ?? 'No reasons recorded.'}
            </Text>
          </div>
          <div className={styles.field}>
            <Text as="h3" size="sm" tone="muted">
              What would make us reconsider
            </Text>
            <Text as="p" tone={decision.reconsider_if ? 'default' : 'muted'}>
              {decision.reconsider_if ?? 'Nothing was recorded when this was chosen.'}
            </Text>
            {decision.review_by !== null && (
              <Text as="p" size="sm" tone="muted">
                To be looked at again by {decision.review_by}
              </Text>
            )}
          </div>
        </Panel>
      )}

      {decision.status === 'accepted' && (
        <DecisionBenefit
          decisionId={decision.id}
          outcome={decision.outcome}
          chosenIsBaseline={chosenOption !== undefined && chosenOption.id === baselineOption?.id}
          inLiveModel={chosenState?.key === 'in_live_model'}
          canRecord={canChooseDecisionOption(role)}
          members={members.map((m) => ({ id: m.member.user_id, label: profileLabel(m.profile) }))}
          defaultConfirmer={decision.owner_id}
          nameOf={(id) => {
            const m = members.find((x) => x.member.user_id === id);
            return m ? profileLabel(m.profile) : 'a former member';
          }}
        />
      )}

      </div>
      <div className={styles.rail}>
      <Panel>
        <CollapsibleSection
          title="Scope"
          meta={concernsSummary(elementLinks.flatMap((l) => { const e = linkedElementsById.get(l.linked_id); return e ? [e.name] : []; }), elementLinks.filter((l) => !linkedElementsById.has(l.linked_id)).length)}
          open={sectionOpen('concerns')}
          onOpenChange={(open) => { sections.setOpen('concerns', open); }}
        >
        {elementLinks.length === 0 ? null : (
          <ul className={styles.linkList}>
            {elementLinks.map((link) => {
              const element = linkedElementsById.get(link.linked_id);
              return (
                <li key={link.linked_id} className={styles.linkRow}>
                  {element ? (
                    <>
                      <ElementTypeGlyph type={element.element_type} />
                      <Link to={`/o/${orgSlug}/m/${modelSlug}/e/${element.element_id}`}>
                        <Text as="span">{element.name}</Text>
                      </Link>
                    </>
                  ) : (
                    <Text as="span" tone="muted" size="sm">
                      A linked element that no longer resolves on main.
                    </Text>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {canAddDecisionConcern(role, decision) && userId !== null && main?.head_commit_id && (
          <DecisionLinkPicker
            commitId={main.head_commit_id}
            modelId={modelId}
            selected={[]}
            placeholder="Add a capability or system to the scope…"
            onAdd={(elementId) => {
              const headCommitId = main.head_commit_id;
              if (!headCommitId || elementLinks.some((l) => l.linked_id === elementId)) return;
              void (async () => {
                try {
                  const link = await createDecisionLink(supabase, { decisionId: decision.id, linkedType: 'element', linkedId: elementId, createdBy: userId });
                  const element = (await getElementsByIds(supabase, headCommitId, [elementId])).get(elementId);
                  if (element) applyNewConcern(link, element);
                } catch (e) {
                  reportError('Could not add this to the scope.', e);
                }
              })();
            }}
            onRemove={() => undefined}
          />
        )}
        </CollapsibleSection>
      </Panel>

      <DecisionContextPanel
        modelId={modelId}
        mainHeadCommitId={main?.head_commit_id ?? null}
        concernIds={elementLinks.map((l) => l.linked_id)}
        base={`/o/${orgSlug}/m/${modelSlug}`}
        open={sectionOpen('context')}
        onOpenChange={(open) => { sections.setOpen('context', open); }}
        decisionId={decision.id}
        projectId={decision.project_id}
        ownBranchIds={branchLinks.map((l) => l.linked_id)}
        goals={modelGoals}
      />
      </div>

      {principlesFollowed + principlesDeparted > 0 && (
        <Text as="p" size="sm" tone="muted">
          Principles in view: {principlesFollowed} followed, {principlesDeparted} departed from.{' '}
          <a href="#decision-principles">Review them</a>.
        </Text>
      )}

      {(options.length > 0 || canAddOption) && (
        <div id="decision-options"><Panel>
          <CollapsibleSection
            title="Options"
            meta={<>{optionsSummary({ total: options.length, compared: scoredOptions.length, rated: scoredOptions.filter((o) => ratedOptionIds.has(o.id)).length })} {nextTag('options')}</>}
            open={sectionOpen('options', pendingOptions.waiting > 0)}
            onOpenChange={(open) => { sections.setOpen('options', open); }}
          >
          {pendingOptions.waiting > 0 && (
            <div role={pendingOptions.status === 'failed' ? 'alert' : 'status'} data-testid="pending-options">
              {pendingOptions.status === 'failed' ? (
                <>
                  <Text as="p">
                    {pendingOptions.waiting === 1 ? 'One suggested option is not saved yet.' : `${String(pendingOptions.waiting)} suggested options are not saved yet.`} {pendingOptions.error} The ones already saved are below. Nothing is lost: you can try again.
                  </Text>
                  <Button variant="secondary" onClick={pendingOptions.retry}>
                    Save them again
                  </Button>{' '}
                  <Button variant="secondary" onClick={pendingOptions.discard}>
                    Leave them out
                  </Button>
                </>
              ) : (
                <Text as="p" size="sm">
                  Saving your suggested options… {String(pendingOptions.waiting)} to go.
                </Text>
              )}
            </div>
          )}
          {baselineOption !== undefined && (
            <DecisionBaselineCard
              key={`${decision.stay_risk}\u0000${decision.stay_reason}`}
              stayRisk={decision.stay_risk}
              stayReason={decision.stay_reason}
              canEdit={canEditBaseline}
              canChoose={canChooseBaseline && scoredOptions.length === 0}
              isChosen={chosenOption?.id === baselineOption.id}
              busy={optionsState.status === 'baseline'}
              onSave={(risk, reason) => {
                void optionsState.saveBaselineText(decisionId, risk, reason);
              }}
              onChoose={() => {
                setChoosing({ optionId: baselineOption.id, branchId: baselineOption.branch_id });
                setReasons('');
              }}
            />
          )}
          {baselineOption === undefined && canEditBaseline && userId !== null && (
            <div className={styles.addOptionForm}>
              <Text as="p" tone="muted" size="sm">
                Every decision compares its options against staying as we are. This one has no baseline yet.
              </Text>
              <Button
                variant="secondary"
                disabled={optionsState.status === 'baseline'}
                onClick={() => {
                  void optionsState.addBaselineOption({ orgId, modelId, decisionId, userId, projectId: decision.project_id });
                }}
              >
                {optionsState.status === 'baseline' ? 'Adding…' : 'Add the "Stay as we are" baseline'}
              </Button>
            </div>
          )}
          {/* The same choices as on the start form, whether or not the decision has options yet. One press adds the option, taking its kind and name from the starting point; the card then says so (Simon, 2026-12-06). Once options exist the block folds to its count, so identifying options gives way to comparing them. */}
          {justAddedStartingPoint !== null && liveCandidates.some((option) => option.id === justAddedStartingPoint.optionId) && (
            <div role="status" className={styles.addOptionForm} data-testid="starting-point-added-notice">
              <Text as="span" size="sm">Added “{justAddedStartingPoint.title}” to the comparison.</Text>
              <Button
                variant="secondary"
                disabled={optionsState.status === 'removing'}
                onClick={() => {
                  undoStartingPointOption(justAddedStartingPoint.optionId, justAddedStartingPoint.title);
                }}
              >
                Undo
              </Button>
              <Button variant="ghost" onClick={() => { setJustAddedStartingPoint(null); }}>Dismiss</Button>
            </div>
          )}
          {canAddOption && availableStartingPoints.length > 0 && (
            <StartingPointCards
              suggestions={availableStartingPoints}
              action={{
                savedWhenAdded: true,
                busy: optionsState.status === 'adding' || optionsState.status === 'removing',
                stateOf: startingPointState,
                onAdd: (suggestion) => {
                  if (userId === null) return;
                  void optionsState.addOption({ decisionId, title: suggestion.title, approach: suggestion.approach, summary: suggestion.text, userId }).then((added) => {
                    if (added === null) return;
                    setUndoableStartingPoints((previous) => new Set(previous).add(suggestion.title));
                    setJustAddedStartingPoint({ optionId: added.id, title: suggestion.title });
                  });
                },
                onAddAll: (all) => {
                  if (userId === null) return;
                  void (async () => {
                    for (const suggestion of all) {
                      const added = await optionsState.addOption({ decisionId, title: suggestion.title, approach: suggestion.approach, summary: suggestion.text, userId });
                      if (added === null) continue;
                      setUndoableStartingPoints((previous) => new Set(previous).add(suggestion.title));
                    }
                  })();
                },
                onUndoAll: (all) => {
                  if (userId === null) return;
                  void (async () => {
                    for (const suggestion of all) {
                      const added = optionForStartingPoint(suggestion);
                      if (added === undefined || !mayRemove(added)) continue;
                      const removed = await optionsState.removeOption(added.id, userId, 'Undone after adding it from a starting point');
                      if (!removed) continue;
                      setUndoableStartingPoints((previous) => {
                        const next = new Set(previous);
                        next.delete(suggestion.title);
                        return next;
                      });
                    }
                  })();
                },
                onUndo: (suggestion) => {
                  const added = optionForStartingPoint(suggestion);
                  if (added === undefined || !mayRemove(added)) return;
                  undoStartingPointOption(added.id, suggestion.title);
                },
                canUndo: (suggestion) => undoableStartingPoints.has(suggestion.title),
              }}
            />
          )}
          {canAddOption && userId !== null && firstConcernElementId !== undefined && (
            designerOffered ? (
              <div data-testid="saved-designer">
                <DesignerSuggestions orgId={orgId} userId={userId} modelId={modelId} elementId={firstConcernElementId} brief={designerBriefText(decision.statement, decision.outcome, decision.title)} scope={`decision-${decisionId}`} mode="add" existing={liveCandidates} onChange={(selection) => { setSavedDesigner(selection); setDesignerAdded(null); }} />
                {designerAdded !== null && (
                  <div role="status" className={styles.addOptionForm} data-testid="designer-added-notice">
                    <Text as="span" size="sm">Added {String(designerAdded)} {designerAdded === 1 ? 'suggestion' : 'suggestions'} to the comparison.</Text>
                    <Button variant="ghost" onClick={() => { setDesignerAdded(null); }}>Dismiss</Button>
                  </div>
                )}
                {addableDesignerOptions.length > 0 && (
                  <Button
                    variant="primary"
                    disabled={addingDesigner}
                    onClick={() => {
                      setAddingDesigner(true);
                      setDesignerAdded(null);
                      void (async () => {
                        let added = 0;
                        for (const option of addableDesignerOptions) {
                          try {
                            applyCreatedOption(await addSuggestedOption({ decisionId, userId, option }));
                            added += 1;
                          } catch (e) {
                            reportError(`Could not add "${option.title}" to the comparison.`, e);
                          }
                        }
                        // What was added is now in the comparison; the held copies are done with.
                        savePending(localStorage, pendingKey(orgId, userId, `designer-decision-${decisionId}`), [], clockNow());
                        setAddingDesigner(false);
                        if (added > 0) setDesignerAdded(added);
                      })();
                    }}
                  >
                    {addingDesigner ? 'Adding…' : `Add ${String(addableDesignerOptions.length)} to comparison`}
                  </Button>
                )}
              </div>
            ) : designerWhyNot !== null && (
              <Text as="p" size="sm" tone="muted" data-testid="saved-designer-unavailable">
                {designerWhyNot.text}{' '}
                {designerWhyNot.canFix && <Link to={`/o/${orgSlug}/settings`}>Open organisation settings</Link>}
              </Text>
            )
          )}
          {canAddOption && firstConcernElementId === undefined && (
            <Text as="p" size="sm" tone="muted" data-testid="saved-options-need-link">
              To get suggested options, add what this decision is about (a capability or a system) under Scope. You can also add an option by hand.
            </Text>
          )}
          {canAddOption && !addingOption && (
            <Button
              variant="secondary"
              onClick={() => {
                setAddingOption(true);
                setOptionTitle('');
                setOptionApproach(null);
                setOptionSummary(undefined);
              }}
            >
              + Add an option
            </Button>
          )}
          {canAddOption && addingOption && (
            <div className={styles.addOptionForm}>
              <OptionApproachPicker value={optionApproach} onChange={setOptionApproach} />
              <input
                className={styles.input}
                type="text"
                aria-label="What's this option?"
                placeholder="What's this option? (e.g. Replace with Workday)"
                value={optionTitle}
                onChange={(e) => {
                  setOptionTitle(e.target.value);
                }}
              />
              <Button
                variant="primary"
                disabled={optionsState.status === 'adding' || optionTitle.trim().length === 0}
                onClick={() => {
                  if (!userId) return;
                  void optionsState.addOption({ decisionId, title: optionTitle, approach: optionApproach, ...(optionSummary !== undefined ? { summary: optionSummary } : {}), userId }).then((added) => {
                    if (added) setAddingOption(false);
                  });
                }}
              >
                {optionsState.status === 'adding' ? 'Adding…' : 'Add option'}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setAddingOption(false);
                }}
              >
                Cancel
              </Button>
            </div>
          )}
          {optionsState.error !== null && <Text as="p">{optionsState.error}</Text>}
          <RemovedOptionsList
            options={removedOptions}
            nameOf={memberName}
            canRestore={(o) => canRemoveDecisionOption(role, decision, { createdBy: o.created_by }, userId, false)}
            busy={optionsState.status === 'removing'}
            onRestore={(optionId) => { if (userId !== null) void optionsState.restoreOption(optionId, userId).then((done) => { if (done && justRemoved?.optionId === optionId) setJustRemoved(null); }); }}
          />
          {branchLinks.some((link) => !linkedBranchesById.get(link.linked_id)) && (
            <Text as="p" tone="muted" size="sm">
              A linked option that no longer resolves.
            </Text>
          )}

          </CollapsibleSection>
        </Panel></div>
      )}

      {hasReplaceOrBuildOption && capabilityConcerns.map((capability) => {
        const templateRef = attributesRecord(capability.attributes).templateRef;
        if (typeof templateRef !== 'string') return null;
        return <CapabilityProducts key={capability.element_id} templateRef={templateRef} title={`Products that can support ${capability.name}`} makeOption={makeProductOption} modelId={modelId} section={{ open: sections.isOpen('products', decisionSectionDefault('products', stage, { concernCount })), onOpenChange: (open) => { sections.setOpen('products', open); } }} />;
      })}

      {(comparisonOptions.length > 0 || scoredOptions.length > 0 || justRemoved !== null) && (
        <div id="decision-effects">
        <Panel>
          <CollapsibleSection
            title="What each option changes"
            meta="per option"
            open={sectionOpen('effects')}
            onOpenChange={(open) => { sections.setOpen('effects', open); }}
          >

          {removingOption !== undefined && userId !== null && (
            <RemoveOptionPanel
              title={removingOption.title}
              kept={keptWithOption(removeImpact(removingOption))}
              busy={optionsState.status === 'removing'}
              error={optionsState.error}
              onCancel={() => { setRemoving(null); }}
              onRemove={(reason) => {
                void optionsState.removeOption(removingOption.id, userId, reason).then((done) => {
                  if (done) {
                    setJustRemoved({ optionId: removingOption.id, title: removingOption.title });
                    setRemoving(null);
                  }
                });
              }}
            />
          )}
          {justRemoved !== null && userId !== null && (
            <div role="status" className={styles.addOptionForm} data-testid="option-removed-notice">
              <Text as="span" size="sm">Removed “{justRemoved.title}” from the comparison.</Text>
              <Button
                variant="secondary"
                disabled={optionsState.status === 'removing'}
                onClick={() => {
                  void optionsState.restoreOption(justRemoved.optionId, userId).then((done) => { if (done) setJustRemoved(null); });
                }}
              >
                Undo
              </Button>
              <Button variant="ghost" onClick={() => { setJustRemoved(null); }}>Dismiss</Button>
            </div>
          )}
          {(comparison.status === 'empty' || comparison.status === 'ready') && scoredOptions.length > 0 && (
            <DecisionOptionCards
              modelId={modelId}
              scopeIds={new Set(elementLinks.map((l) => l.linked_id))}
              cards={criteriaOptions.map((option) => {
                const optionBranchId = option.branchId;
                const recordedRowCount = comparison.status === 'ready' && optionBranchId !== null
                  ? comparison.whatChangesRows.filter((row) => row.options.get(optionBranchId)?.changed === true).length
                  : 0;
                return { option, note: optionEffectNote({ approach: option.approach, hasChange: option.branchId !== null, recordedRowCount }) };
              })}
              orgSlug={orgSlug}
              modelSlug={modelSlug}
              decisionId={decisionId}
              commitId={main?.head_commit_id ?? null}
              makeProductOption={makeProductOption}
              modelElements={modelElements}
              canStart={canCreateChangeBranch(role) && decision.status === 'proposed'}
              startBusy={optionsState.status === 'working'}
              onStart={workOnOption}
              canSetApproach={canAddOption}
              onSetApproach={(optionId, approach) => { if (userId) void optionsState.setOptionApproach(optionId, approach, userId); }}
              canResearch={canResearch}
              onResearch={(optionId, branchId, label) => { setResearchTarget({ optionId, branchId, label }); }}
              onRemove={(optionId) => { setJustRemoved(null); setRemoving(optionId); requestAnimationFrame(() => document.getElementById('decision-remove-option')?.scrollIntoView({ behavior: 'smooth', block: 'center' })); }}
              onOpenChange={(branchId) => {
                setRef({ kind: 'branch', branchId });
                void navigate(`/o/${orgSlug}/m/${modelSlug}/changes/${branchId}`);
              }}
            />
          )}
          {comparison.status === 'loading' && (
            <Text as="p" tone="muted" size="sm">
              Comparing…
            </Text>
          )}
          {comparison.status === 'error' && <Text as="p">{comparison.message}</Text>}

          {comparison.status === 'ready' &&
            (() => {
              const { visible, collapsed } = groupWhatChangesRows(comparison.whatChangesRows);
              const visibleGroups = groupConsecutiveByLabel(visible);
              // `OptionComparisonRow.branchId` is `UUID | null` only because the type is shared with the "Current (main)" row — every row in `comparison.options` always has a real branch id.
              const optionBranchIds = comparison.options.map((o) => o.branchId).filter((id): id is UUID => id !== null);
              return (
                <>
                  {visible.length === 0 ? null : (
                    !compact && <div className={styles.tableWrap}>
                      <table className={styles.comparisonTable}>
                        <thead>
                          <tr>
                            <th>Row</th>
                            <th>{comparison.main.label}</th>
                            {comparison.options.map((o) => (
                              <th key={o.branchId}>
                                {o.label}
                                {o.branchId !== null && comparison.mainDriftedByBranchId.has(o.branchId) && (
                                  <Text as="p" size="sm" tone="muted">
                                    The live model has moved since this option was started
                                  </Text>
                                )}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {visibleGroups.map((group) => (
                            <WhatChangesRowGroup key={group.groupLabel} group={group} optionBranchIds={optionBranchIds} />
                          ))}
                          {/* The unchanged rows join this same table once opened, so their columns line up with the headings above. */}
                          {whatChangesExpanded &&
                            groupConsecutiveByLabel(collapsed).map((group) => (
                              <WhatChangesRowGroup key={`unchanged-${group.groupLabel}`} group={group} optionBranchIds={optionBranchIds} />
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {compact && (visible.length > 0 || whatChangesExpanded) && (
                    <div className={styles.mobileChangeCards} data-testid="what-changes-cards">
                      {comparison.options.map((option) => option.branchId !== null && (
                        <article key={option.branchId} className={styles.changeCard} aria-label={`What this option changes — ${option.label}`}>
                          <Text as="h3" size="md">{option.label}</Text>
                          {comparison.mainDriftedByBranchId.has(option.branchId) && (
                            <Text as="p" size="sm" tone="muted">The live model has moved since this option was started.</Text>
                          )}
                          {groupConsecutiveByLabel(whatChangesExpanded ? [...visible, ...collapsed] : visible).map((group) => (
                            <div key={group.groupLabel} className={styles.changeGroup}>
                              <Text as="h4" size="sm">{group.groupLabel}</Text>
                              {group.rows.map((row) => (
                                <div key={row.id} className={styles.changeRow}>
                                  {row.rowLabel !== group.groupLabel && <Text as="span" size="sm">{row.rowLabel}</Text>}
                                  <div><Text as="span" size="xs" tone="muted">Today</Text><Text as="span" size="sm">{row.main.display}</Text></div>
                                  <div><Text as="span" size="xs" tone="muted">With this option</Text><Text as="span" size="sm">{row.options.get(option.branchId ?? '')?.display ?? '—'}</Text></div>
                                </div>
                              ))}
                            </div>
                          ))}
                        </article>
                      ))}
                    </div>
                  )}

                  {collapsed.length > 0 && (
                    <div className={styles.field}>
                      <button
                        type="button"
                        className={styles.collapsedToggle}
                        onClick={() => {
                          setWhatChangesExpanded((e) => !e);
                        }}
                      >
                        {collapsed.length} row{collapsed.length === 1 ? '' : 's'} unchanged in all options {whatChangesExpanded ? '▲' : '▼'}
                      </button>
                      {!compact && whatChangesExpanded && visible.length === 0 && (
                        <div className={styles.tableWrap}>
                          <table className={styles.comparisonTable}>
                            <tbody>
                              {groupConsecutiveByLabel(collapsed).map((group) => (
                                <WhatChangesRowGroup key={group.groupLabel} group={group} optionBranchIds={optionBranchIds} />
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {comparison.options.map((o) => {
                    if (o.branchId === null) return null;
                    const alsoAffected = comparison.alsoAffectedByBranchId.get(o.branchId) ?? [];
                    if (alsoAffected.length === 0) return null;
                    return (
                      <div key={o.branchId} className={styles.field}>
                        <Text as="h3" size="sm">
                          Also affected — {o.label}
                        </Text>
                        <ul className={styles.linkList}>
                          {alsoAffected.map((a: AlsoAffectedElement) => {
                            const owners = [...a.ownersByRole.entries()].flatMap(([role, list]) => list.map((owner) => `${owner.name} (${role})`));
                            return (
                              <li key={a.element.element_id} className={styles.linkRow}>
                                <ElementTypeGlyph type={a.element.element_type} />
                                <Link to={`/o/${orgSlug}/m/${modelSlug}/e/${a.element.element_id}`}>
                                  <Text as="span">{a.element.name}</Text>
                                </Link>
                                {owners.length > 0 && (
                                  <Text as="span" size="sm" tone="muted">
                                    Owned by {owners.join(', ')}
                                  </Text>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  })}
                </>
              );
            })()}
          </CollapsibleSection>
        </Panel>
        </div>
      )}

      {scoredOptions.length > 0 && (
        <div id="decision-compare-section"><Panel>
          <CollapsibleSection
            title="How the options compare"
            meta={<>{optionsSummary({ total: options.length, compared: scoredOptions.length, rated: scoredOptions.filter((o) => ratedOptionIds.has(o.id)).length })} {nextTag('compare')}</>}
            open={sectionOpen('compare')}
            onOpenChange={(open) => { sections.setOpen('compare', open); }}
          >
          {scoredOptions.length === 0 ? null : (
                <div id="decision-compare">
                <DecisionCriteriaGrid
                  baseline={baselineOption === undefined ? undefined : { isChosen: chosenOption?.id === baselineOption.id, canChoose: canChooseBaseline, onChoose: () => { setChoosing({ optionId: baselineOption.id, branchId: baselineOption.branch_id }); setReasons(''); } }}
                  decisionId={decisionId}
                  options={criteriaOptions}
                  canRate={canRate}
                  userId={userId}
                  neededBy={decision.needed_by}
                  orgSlug={orgSlug}
                  modelSlug={modelSlug}
                  onWorkOnOption={workOnOption}
                  onChoose={(optionId, branchId) => {
                    setChoosing({ optionId, branchId });
                    setReasons('');
                  }}
                  chooseNote={decision.status === 'proposed' && !canChooseDecisionOption(role) ? chooseNote(members.filter((m) => m.member.role === 'owner' || m.member.role === 'architect').map((m) => profileLabel(m.profile))) : null}
                  canWorkOnChange={canCreateChangeBranch(role)}
                  onWorkOnThisChange={(branchId) => {
                    setRef({ kind: 'branch', branchId });
                    void navigate(`/o/${orgSlug}/m/${modelSlug}/changes/${branchId}`);
                  }}
                  ratingsState={ratingsState}
                />
                </div>
          )}
          </CollapsibleSection>
        </Panel></div>
      )}

      {choosing !== null && (
        <div id="decision-confirm-choice"><Panel>
          <Text as="h2" size="lg">Confirm the choice</Text>
            <div className={styles.field}>
              <Text as="label" size="sm" tone="muted">
                Why this option
              </Text>
              <textarea
                className={styles.textarea}
                placeholder="The reasons this option was chosen over the others"
                value={reasons}
                onChange={(e) => {
                  setReasons(e.target.value);
                }}
              />
              <Text as="label" size="sm" tone="muted">
                What would make us reconsider (optional)
              </Text>
              <textarea
                className={styles.textarea}
                placeholder="For example: the vendor price rises, support is extended, or the migration slips past March"
                value={reconsiderIf}
                onChange={(e) => {
                  setReconsiderIf(e.target.value);
                }}
              />
              <label>
                <Text as="span" size="sm" tone="muted">
                  Look at this decision again by (optional)
                </Text>
                <input
                  type="date"
                  value={reviewBy}
                  onChange={(e) => {
                    setReviewBy(e.target.value);
                  }}
                />
              </label>
              <div className={styles.addOptionForm}>
                <Button
                  variant="primary"
                  disabled={optionsState.status === 'choosing' || reasons.trim().length === 0}
                  onClick={() => {
                    void optionsState.chooseOption(decisionId, choosing.optionId, reasons, { reconsiderIf, reviewBy }).then((chosen) => {
                      if (chosen) {
                        setChoosing(null);
                        setReconsiderIf('');
                        setReviewBy('');
                      }
                    });
                  }}
                >
                  {optionsState.status === 'choosing' ? 'Choosing…' : 'Confirm choice'}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setChoosing(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
        </Panel></div>
      )}

      {decision.status === 'proposed' && <SecondOpinion key={`${decisionId}:${userId ?? ''}`} orgId={orgId} userId={userId} decisionId={decisionId} orgSlug={orgSlug} shareCost={shareCost} availability={secondOpinion} trialLine={secondOpinionTrialLine({ keySet, trial: trialStatus })} startRequest={secondOpinionRequest} />}

      <KeptQuestions
        decisionId={decisionId}
        nameOfUser={(id) => {
          const member = members.find((m) => m.member.user_id === id);
          return member ? profileLabel(member.profile) : 'a former member';
        }}
      />

      <DecisionGaps
        decisionId={decisionId}
        userId={userId}
        role={role}
        canRemove={canAddOption}
        nameOfUser={(id) => {
          const member = members.find((m) => m.member.user_id === id);
          return member ? profileLabel(member.profile) : 'a former member';
        }}
        optionNameFor={(gap) => {
          if (gap.branchId === null) return null;
          return optionByBranchId.get(gap.branchId)?.title ?? linkedBranchesById.get(gap.branchId)?.title ?? null;
        }}
      />

      {decision.status === 'accepted' && chosenBranch !== undefined && (
        <DecisionGoLive
          branch={chosenBranch}
          canEdit={canCreateChangeBranch(role)}
          onSaved={refreshOptionsAndArguments}
          onWorkOnChange={(branchId) => {
            setRef({ kind: 'branch', branchId });
            void navigate(`/o/${orgSlug}/m/${modelSlug}/changes/${branchId}`);
          }}
        />
      )}


      <div id="decision-principles">
        <DecisionPrinciplesPanel
          principles={principlesState.principles}
          links={principlesState.links}
          editable={canLinkDecisionPrinciples(role, decision)}
          savingIds={principlesState.savingIds}
          error={principlesState.error}
          principlesHref={`/o/${orgSlug}/m/${modelSlug}/principles`}
          onSetStance={principlesState.setStance}
        />
      </div>


      {args.length > 0 && (
        <Panel>
          <Text as="h2" size="lg">
            Arguments
          </Text>
          {args.length === 0 ? null : (
            <ul className={styles.linkList}>
              {args.map((arg) => (
                <li key={arg.id} className={styles.linkRow}>
                  <Chip tone={arg.stance === 'for' ? 'ok' : arg.stance === 'against' ? 'danger' : 'neutral'}>{arg.stance}</Chip>
                  <Text as="span" size="sm">
                    {arg.body}
                  </Text>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <div className={styles.twoUp}>
      <DecisionPacks decisionId={decision.id} canFreeze={canChooseDecisionOption(role)} freezeBlocked={decision.status === 'proposed' && decision.outcome.trim() === '' ? 'Say what outcome we want before freezing a pack: the pack leads with it. Use Edit decision above.' : null} canSign={canChooseDecisionOption(role)} userId={userId} nameOfUser={(id) => { const m = members.find((x) => x.member.user_id === id); return m ? profileLabel(m.profile) : 'a former member'; }} commitId={main?.head_commit_id ?? null} buildMarkdown={buildAdrMarkdown} />

      <Panel>
        <Text as="h2" size="lg">
          Comments
        </Text>
        <CommentsSection key={commentsKey} orgId={orgId} modelId={modelId} userId={userId} role={role} anchorType="decision" anchorId={decisionId} branchId={null} />
      </Panel>
      </div>

      {researchTarget !== null && userId !== null && (
        <WebResearchDialog
          decisionId={decisionId}
          modelElements={modelElements}
          optionId={researchTarget.optionId}
          branchId={researchTarget.branchId}
          optionLabel={researchTarget.label}
          decisionTitle={decision.title}
          capabilityNames={concernedCapabilities.map((capability) => capability.name)}
          productNames={reviewedNamesFor(researchTarget.optionId).productNames}
          vendorNames={reviewedNamesFor(researchTarget.optionId).vendorNames}
          optionProducts={reviewedNamesFor(researchTarget.optionId).optionProducts}
          catalogueProducts={knownCatalogueProducts}
          userId={userId}
          existingUrls={(sourcesByOption.get(researchTarget.optionId) ?? []).flatMap((source) => (source.kind === 'web' ? [source.url] : []))}
          citedElsewhereUrls={(optionSources.data ?? []).flatMap((source) => (source.kind === 'web' && source.optionId !== researchTarget.optionId ? [source.url] : []))}
          earlierSearchUrls={earlierResearchUrls}
          onClose={() => { setResearchTarget(null); }}
          onSaved={() => {
            setResearchTarget(null);
            void queryClient.invalidateQueries({ queryKey: ['optionSources', decisionId] });
          }}
          onRecordGap={async (body) => {
            await recordDecisionGap(supabase, {
              decisionId,
              branchId: researchTarget.branchId,
              optionId: researchTarget.optionId,
              userId,
              body,
              origin: 'research',
            });
            void queryClient.invalidateQueries({ queryKey: ['decisionGaps', decisionId] });
          }}
          onUseAsOption={async (candidate, optionId) => {
            const title = researchOptionTitle(candidate);
            const already = (readyState?.options ?? []).find((option) => option.title.trim().toLowerCase() === title.toLowerCase());
            if (already !== undefined) return `An option for this page already exists: ${already.title}.`;
            const result = await addResearchOption({ decisionId, userId, candidate, optionId });
            applyCreatedOption(result.option);
            void queryClient.invalidateQueries({ queryKey: ['optionSources', decisionId] });
            return result.sourceError;
          }}
        />
      )}
    </div>
  );
}

interface WhatChangesRowGroupData {
  groupLabel: string;
  rows: WhatChangesRow[];
}

/**
 * F6.3 (Part B) rendering-only grouping — chunks consecutive rows sharing
 * the same `groupLabel` (decision 2: "group visible rows under the
 * capability name") so the table shows the group name once, not once per
 * metric row. `buildWhatChangesRows` already emits same-group rows
 * consecutively; filtering out unchanged rows (`groupWhatChangesRows`)
 * never interleaves two different groups, only shrinks a run, so this
 * stays correct after that filter too. No comparison logic of its own —
 * every row's own `changed`/`display` value was already decided by
 * `whatChangesRows.ts`.
 */
function groupConsecutiveByLabel(rows: readonly WhatChangesRow[]): WhatChangesRowGroupData[] {
  const groups: WhatChangesRowGroupData[] = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last?.groupLabel === row.groupLabel) last.rows.push(row);
    else groups.push({ groupLabel: row.groupLabel, rows: [row] });
  }
  return groups;
}

function WhatChangesRowGroup({ group, optionBranchIds }: { group: WhatChangesRowGroupData; optionBranchIds: readonly UUID[] }) {
  const showGroupHeader = group.rows.length > 1 || group.rows[0]?.rowLabel !== group.groupLabel;
  return (
    <>
      {showGroupHeader && (
        <tr>
          {/* Exactly the table's own column count (Row + main + one per option): a larger colSpan adds phantom columns that the table's width is shared across, collapsing the real ones. */}
          <td colSpan={2 + optionBranchIds.length}>
            <Text as="span" size="sm" tone="muted">
              {group.groupLabel}
            </Text>
          </td>
        </tr>
      )}
      {group.rows.map((row) => (
        <tr key={row.id}>
          <td>{showGroupHeader ? row.rowLabel : row.groupLabel}</td>
          <td>{row.main.display}</td>
          {optionBranchIds.map((branchId) => (
            <td key={branchId}>{row.options.get(branchId)?.display ?? '—'}</td>
          ))}
        </tr>
      ))}
    </>
  );
}

/**
 * Cancel a decision (`atlas.cancel_decision`): for a proposed decision that
 * is no longer needed — closed without choosing, with a reason, its draft
 * options cancelled with it. Once cancelled, says who, when and why.
 */
function DecisionCancel({
  decision,
  canCancel,
  cancelledByName,
  onCancelled,
}: {
  decision: DecisionRow;
  canCancel: boolean;
  cancelledByName: string | null;
  onCancelled: (updated: DecisionRow) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  if (decision.status === 'rejected') {
    return (
      <Panel>
        <Text as="p">
          Cancelled{cancelledByName !== null ? ` by ${cancelledByName}` : ''}
          {decision.decided_at !== null ? ` on ${decision.decided_at.slice(0, 10)}` : ''}
          {decision.cancel_reason !== null ? ` — ${decision.cancel_reason}` : ''}.
        </Text>
      </Panel>
    );
  }
  if (!canCancel) return null;
  if (!open) {
    return (
      <div className={styles.field}>
        <Button
          variant="ghost"
          onClick={() => {
            setOpen(true);
          }}
        >
          Cancel decision…
        </Button>
      </div>
    );
  }
  return (
    <Panel>
      <div className={styles.field}>
        <label htmlFor="cancel-decision-reason">
          <Text as="span" size="sm" tone="muted">
            Why is this decision being cancelled?
          </Text>
        </label>
        <textarea
          id="cancel-decision-reason"
          className={styles.textarea}
          placeholder="Reason (required)"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
          }}
        />
        <Text as="p" size="sm" tone="muted">
          It stays in the decision log, marked cancelled. Any options still in draft are cancelled with it.
        </Text>
        <div className={styles.addOptionForm}>
          <Button
            variant="primary"
            disabled={busy || reason.trim().length === 0}
            onClick={() => {
              setBusy(true);
              void cancelDecision(supabase, decision.id, reason)
                .then(onCancelled)
                .catch((e: unknown) => {
                  reportError('Could not cancel this decision.', e);
                })
                .finally(() => {
                  setBusy(false);
                });
            }}
          >
            {busy ? 'Cancelling…' : 'Confirm cancel'}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setOpen(false);
              setReason('');
            }}
          >
            Keep it
          </Button>
        </div>
      </div>
    </Panel>
  );
}

/**
 * Edit a proposed decision's own fields — title, context, owner, needed-by
 * date and Lens map link (`updateDecision`, a plain RLS-gated update). Its
 * creator or an org owner/architect, while proposed; closed once decided or
 * cancelled, like everything else on the decision.
 */
function DecisionEdit({ decision, members, onSaved, startOpen, openRequest }: { decision: DecisionRow; members: { id: UUID; label: string }[]; onSaved: (updated: DecisionRow) => void; startOpen: boolean; openRequest: number }) {
  const [open, setOpen] = useState(startOpen);
  const [title, setTitle] = useState(decision.title);
  const [statement, setStatement] = useState(decision.statement);
  const [outcome, setOutcome] = useState(decision.outcome);
  const [ownerId, setOwnerId] = useState(decision.owner_id);
  const [neededBy, setNeededBy] = useState(decision.needed_by ?? '');
  const [lensMapUrl, setLensMapUrl] = useState(decision.lens_map_url ?? '');
  const [busy, setBusy] = useState(false);

  function start() {
    setTitle(decision.title);
    setStatement(decision.statement);
    setOutcome(decision.outcome);
    setOwnerId(decision.owner_id);
    setNeededBy(decision.needed_by ?? '');
    setLensMapUrl(decision.lens_map_url ?? '');
    setOpen(true);
  }

  // The next-step card's "Add the outcome": open the form with the cursor in the outcome (state adjusted while rendering, not in an effect).
  const [seenRequest, setSeenRequest] = useState(openRequest);
  const [focusOutcome, setFocusOutcome] = useState(false);
  if (openRequest !== seenRequest) {
    setSeenRequest(openRequest);
    setTitle(decision.title);
    setStatement(decision.statement);
    setOutcome(decision.outcome);
    setOwnerId(decision.owner_id);
    setNeededBy(decision.needed_by ?? '');
    setLensMapUrl(decision.lens_map_url ?? '');
    setOpen(true);
    setFocusOutcome(true);
  }

  if (!open) {
    return (
      <div className={styles.field}>
        <Button variant="secondary" onClick={start}>
          ✎ Edit decision
        </Button>
      </div>
    );
  }

  return (
    <Panel>
      <form
        className={styles.editForm}
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          void updateDecision(supabase, decision.id, {
            title: title.trim(),
            statement: statement.trim(),
            outcome: outcome.trim(),
            ...(decision.ai_draft_agent !== null && statement.trim() !== decision.statement.trim() ? { aiDraftEdited: true } : {}),
            ownerId,
            neededBy: neededBy === '' ? null : neededBy,
            lensMapUrl: lensMapUrl.trim() === '' ? null : lensMapUrl.trim(),
          })
            .then((updated) => {
              onSaved(updated);
              setOpen(false);
            })
            .catch((err: unknown) => {
              reportError('Could not save this decision.', err);
            })
            .finally(() => {
              setBusy(false);
            });
        }}
      >
        <label>
          <Text as="span" size="sm" tone="muted">
            Title
          </Text>
          <input
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
            }}
          />
        </label>
        <label>
          <Text as="span" size="sm" tone="muted">
            Context
          </Text>
          <textarea
            className={styles.textarea}
            placeholder="What needs deciding, and why now"
            value={statement}
            onChange={(e) => {
              setStatement(e.target.value);
            }}
          />
        </label>
        <div data-testid="decision-edit-outcome">
          <OutcomeField className={styles.textarea} value={outcome} onChange={setOutcome} focusOnOpen={focusOutcome} />
        </div>
        <label>
          <Text as="span" size="sm" tone="muted">
            Owner
          </Text>
          <select
            value={ownerId}
            onChange={(e) => {
              setOwnerId(e.target.value);
            }}
          >
            {!members.some((m) => m.id === ownerId) && <option value={ownerId}>A former member</option>}
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <Text as="span" size="sm" tone="muted">
            Needed by
          </Text>
          <input
            type="date"
            value={neededBy}
            onChange={(e) => {
              setNeededBy(e.target.value);
            }}
          />
        </label>
        <UrlField label="Lens map link (optional)" placeholder="https://…" value={lensMapUrl} onChange={setLensMapUrl} />
        <div className={styles.addOptionForm}>
          <Button variant="primary" type="submit" disabled={busy || title.trim().length === 0}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
          <Button
            variant="ghost"
            type="button"
            onClick={() => {
              setOpen(false);
            }}
          >
            Cancel
          </Button>
        </div>
      </form>
    </Panel>
  );
}
