import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ElementType, UUID } from '../../contracts/delta';
import type { CandidateDecision, CandidateDecisionDetail, CaptureCandidate, CaptureJob } from '../../contracts/capture';
import { buildPromotionEnvelope, BuildPromotionEnvelopeError } from '../../capture/buildPromotionEnvelope';
import { autoMergeCaptureChange } from './autoMergeCaptureChange';
import { explainPromotionError } from './explainPromotionError';
import { loadCaptureDraftHead } from '../../capture/loadCaptureDraftHead';
import { loadTargetBranchHead, type LoadedTargetBranch } from '../../capture/loadTargetBranchHead';
import { computeNotInFile, type NotInFileElement } from '../../capture/notInFile';
import { createChangeBranch, getMainBranch, listChangeBranches } from '../../db/branches';
import { applyCaptureDecisions, listCaptureCandidates, stageCaptureDecisions, type CaptureDecisionInput } from '../../db/captureCandidates';
import { discardCaptureJob, finishCaptureReview, getCaptureJob, invokeCaptureRun } from '../../db/captureJobs';
import { getOrCreateManualSource } from '../../db/sources';
import { envelopeToDeltaRows, type ElementsHeadRow, type RelationshipsHeadRow } from '../../contracts/rows';
import { selectAll } from '../../db/selectAll';
import type { BranchRow, MemberRole } from '../../db/types';
import { reportError } from '../errors/errorBannerStore';
import { queryKeys } from '../query/keys';
import { supabase } from '../supabaseClient';

const ELEMENTS_HEAD_COLUMNS = 'element_id, element_type, name, parent_id, attributes, exists_delta_id';
const RELATIONSHIPS_HEAD_COLUMNS = 'relationship_id, relationship_type, from_element_id, to_element_id, attributes, exists_delta_id';

/** Main's own current elements/relationships, for `update`/`conflict`'s own "main now" column (SPEC §10) — main is the one branch with a real materialised projection to read (a change branch, including the reviewer's own not-yet-chosen target, has none — §3.5), and CLAUDE.md rule 8's reference shape (`elementSearch.ts`'s own `loadSearchPool`): query the model/commit scope once via `selectAll`, never a growing `.in()` keyed on this job's own candidate ids. */
async function loadMainNowMaps(commitId: UUID | null): Promise<{ elements: Map<UUID, ElementsHeadRow>; relationships: Map<UUID, RelationshipsHeadRow> }> {
  if (commitId === null) return { elements: new Map(), relationships: new Map() };
  const [elementRows, relationshipRows] = await Promise.all([
    selectAll<ElementsHeadRow>(supabase.from('elements_head').select(ELEMENTS_HEAD_COLUMNS, { count: 'exact' }).eq('commit_id', commitId).order('element_id')),
    selectAll<RelationshipsHeadRow>(supabase.from('relationships_head').select(RELATIONSHIPS_HEAD_COLUMNS, { count: 'exact' }).eq('commit_id', commitId).order('relationship_id')),
  ]);
  return { elements: new Map(elementRows.map((r) => [r.element_id, r])), relationships: new Map(relationshipRows.map((r) => [r.relationship_id, r])) };
}

export type CaptureReviewStatus = 'loading' | 'idle' | 'error' | 'applying' | 'closing';

export interface UseCaptureReviewQueueResult {
  status: CaptureReviewStatus;
  error: string | null;
  job: CaptureJob | null;
  candidates: CaptureCandidate[];
  /** Draft `change` branches on this model — the only kind/status `apply_capture_decisions` accepts as a target (`loadTargetBranchHead.ts`'s own precondition), so this list is pre-filtered rather than left for the picker to filter. */
  changeBranches: BranchRow[];
  /** Main's own current row for a matched candidate's `draftSubjectId` — the "main now" side of `update`/`conflict`'s two/three-column display (SPEC §10). Empty maps while main has no commits yet. */
  mainElementById: Map<UUID, ElementsHeadRow>;
  mainRelationshipById: Map<UUID, RelationshipsHeadRow>;
  /** This run's own newly-minted element names keyed by `draftSubjectId` — lets a reference to a `new` element (e.g. a relationship's `to` pointing at a just-proposed capability) resolve to its name rather than a raw draft id. */
  draftElementById: Map<UUID, string>;
  targetBranchId: UUID | null;
  setTargetBranchId: (id: UUID | null) => void;
  /** Creates a draft target with the intent appropriate to the capture input. */
  createTargetBranch: (name: string) => Promise<UUID | null>;
  retry: () => Promise<void>;
  /** One `stage_capture_decisions` call per action (SPEC §8.2), never batched behind a flush button — optimistic local update first, reverted via `reload()` if the call fails. */
  decide: (candidateId: UUID, decision: CandidateDecision | null, decisionDetail?: CandidateDecisionDetail | null) => void;
  /** The `confirm` class's own `x` multi-select + `r` exclude (SPEC §10) — one staging call for the whole batch. */
  decideMany: (entries: readonly { candidateId: UUID; decision: CandidateDecision | null; decisionDetail?: CandidateDecisionDetail | null }[]) => void;
  /**
   * Builds and applies the promotion envelope for every decided-but-not-yet-promoted
   * candidate (⌘/Ctrl+Enter, SPEC §8.2) — returns the count actually
   * promoted, or `null` on failure/no target chosen. When the caller is
   * `owner`/`architect` and the target branch is `record`/`correct`
   * intent, also runs `autoMergeCaptureChange.ts`'s own submit → approve →
   * merge sequence immediately after — `merged: true` once that's landed
   * on main, `merged: false` (with `mergeSkippedReason`) whenever it
   * wasn't attempted or didn't succeed; the promotion itself is never
   * affected either way.
   */
  apply: () => Promise<{ appliedCount: number; merged: boolean; mergeSkippedReason?: string; targetBranchId: UUID } | null>;
  /**
   * SPEC-capture.md §8.2 (amended): closes the review as `reviewed` via
   * `atlas.finish_capture_review` — no target change, no commit — when
   * `finishableWithoutApply.ts` says nothing is left to promote (e.g.
   * every candidate rejected). `true` once closed.
   */
  finish: () => Promise<boolean>;
  /** §3.2: throws the whole run away via `atlas.discard_capture_job` (status `discarded`, draft archived, every row kept). `true` once discarded. */
  discard: () => Promise<boolean>;
  /**
   * The `m` picker's own search (SPEC §10: "picker prefilled with `similar`,
   * then search") — a case-insensitive substring match over the *target*
   * branch's own current elements of `elementType`, since a merge target
   * has to exist on `targetHead` at apply time (`buildPromotionEnvelope.ts`'s
   * own check) and a change branch has no materialised `elements_head` row
   * to search the way `src/db/elementSearch.ts` does for main (§3.5) —
   * this instead searches the already-folded `Head` in memory, lazily
   * loaded once per `targetBranchId` and cached. `null` (not `[]`) when no
   * target is chosen yet, so the picker can say so rather than reading as
   * "no matches."
   */
  searchTargetElements: (elementType: ElementType, query: string) => Promise<{ elementId: UUID; name: string; parentName: string | null }[] | null>;
  reload: () => void;
  /**
   * Sprint F2b (SPEC-capture.md §9.4): main's own systems/modules this
   * job's own candidates never touched — always available, unlike §9.2's
   * `gone` class (which needs `reimport_of_job_id` chaining to the same
   * document's previous run). "Touched" means matched by *any* candidate
   * (`draftSubjectId`), independent of the reviewer's own decision so far —
   * this answers "what did the document not even mention," not "what did
   * the reviewer accept."
   */
  notInFile: NotInFileElement[];
}

function tallyDecisions(candidates: readonly CaptureCandidate[]): Record<string, number> {
  const tally: Record<string, number> = { accepted: 0, rejected: 0, merged: 0, edited: 0, split: 0 };
  for (const c of candidates) if (c.decision !== null) tally[c.decision] = (tally[c.decision] ?? 0) + 1;
  return tally;
}

/**
 * F2 (full K1) PR15: the capture review queue's own data + actions for one
 * job — job header, every candidate, the target-branch picker's own
 * options, per-action staging, and the apply pipeline
 * (`loadCaptureDraftHead`/`loadTargetBranchHead`/`getOrCreateManualSource`/
 * `buildPromotionEnvelope`/`envelopeToDeltaRows`/`applyCaptureDecisions` —
 * PR8's own client-side pre-check pipeline, called here for the first time
 * from a real UI rather than only from `applyCaptureDecisions.integration.test.ts`).
 */
/**
 * `intoBranchId`: the change the edits must land on, when the review was opened from a decision option's change ("Draft the edits with AI").
 * That change is an `explore` change, which the AI-brief picker otherwise hides, so it is kept in the list and picked first.
 * Nothing is trusted from the address: it only counts if it is one of this model's draft changes.
 */
export function useCaptureReviewQueue(modelId: UUID, orgId: UUID, jobId: UUID, userId: UUID | null, role: MemberRole | null, intoBranchId: UUID | null = null): UseCaptureReviewQueueResult {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<CaptureReviewStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<CaptureJob | null>(null);
  const [candidates, setCandidates] = useState<CaptureCandidate[]>([]);
  const [changeBranches, setChangeBranches] = useState<BranchRow[]>([]);
  const [mainHeadCommitId, setMainHeadCommitId] = useState<UUID | null>(null);
  const [mainElementById, setMainElementById] = useState<Map<UUID, ElementsHeadRow>>(new Map());
  const [mainRelationshipById, setMainRelationshipById] = useState<Map<UUID, RelationshipsHeadRow>>(new Map());
  const [targetBranchId, setTargetBranchId] = useState<UUID | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const targetSeededRef = useRef(false);
  const applyingBrief = useRef(false);
  const briefDecisionWrites = useRef<Promise<boolean>>(Promise.resolve(true));
  const targetHeadCacheRef = useRef<{ branchId: UUID; promise: Promise<LoadedTargetBranch> } | null>(null);

  const draftElementById = useMemo(() => {
    const map = new Map<UUID, string>();
    for (const c of candidates) {
      if (c.proposal.kind === 'element' && c.draftSubjectId !== null) map.set(c.draftSubjectId, c.proposal.name);
    }
    return map;
  }, [candidates]);

  useEffect(() => {
    let cancelled = false;
    setStatus((s) => (s === 'applying' ? s : 'loading'));
    getMainBranch(supabase, modelId)
      .then((main) =>
        Promise.all([getCaptureJob(supabase, jobId), listCaptureCandidates(supabase, jobId), listChangeBranches(supabase, modelId), loadMainNowMaps(main?.head_commit_id ?? null)]).then(([jobRow, candidateRows, branches, mainNow]) => ({
          jobRow,
          candidateRows,
          branches,
          mainNow,
          mainHeadCommitId: main?.head_commit_id ?? null,
        })),
      )
      .then(({ jobRow, candidateRows, branches, mainNow, mainHeadCommitId: loadedMainHeadCommitId }) => {
        if (cancelled) return;
        const scopedJob = jobRow?.modelId === modelId && jobRow.orgId === orgId ? jobRow : null;
        if (scopedJob?.inputKind === 'change_brief') briefDecisionWrites.current = Promise.resolve(true);
        setJob(scopedJob);
        setCandidates(scopedJob ? candidateRows : []);
        setChangeBranches(branches.filter((b) => b.status === 'draft' && (scopedJob?.inputKind !== 'change_brief' || b.intent === 'propose' || (intoBranchId !== null && b.id === intoBranchId))));
        setMainHeadCommitId(loadedMainHeadCommitId);
        setMainElementById(mainNow.elements);
        setMainRelationshipById(mainNow.relationships);
        // Seeded once, from the job's own "convenience default for the next
        // session" (SPEC §3.2) — never overwritten by a later reload, so a
        // reviewer's own in-progress pick (or a freshly created branch) is
        // never silently reset back to the job's stale default.
        if (!targetSeededRef.current) {
          targetSeededRef.current = true;
          setTargetBranchId(scopedJob?.targetBranchId ?? (scopedJob?.inputKind === 'change_brief' && intoBranchId !== null && branches.some((b) => b.id === intoBranchId && b.status === 'draft') ? intoBranchId : null));
        }
        setStatus('idle');
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load this capture review.');
          setStatus('error');
          reportError("Couldn't load this capture review.", e);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [modelId, orgId, jobId, reloadToken, intoBranchId]);

  const reload = useCallback(() => {
    setReloadToken((t) => t + 1);
  }, []);

  useEffect(() => {
    if (job?.inputKind !== 'change_brief' || job.status !== 'pending' || job.error !== null) return;
    let cancelled = false;
    const interval = setInterval(() => {
      void getCaptureJob(supabase, job.id).then((next) => {
        if (cancelled || !next) return;
        if (next.status !== 'pending' || next.error !== null) reload();
        else if (Date.now() - Date.parse(next.progress?.updatedAt ?? next.createdAt) > 180_000) {
          setError('The draft is taking longer than expected. You can retry this run.');
        }
      }).catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not check the draft status.');
      });
    }, 2500);
    return () => { cancelled = true; clearInterval(interval); };
  }, [job, reload]);

  const retry = useCallback(async () => {
    if (job?.inputKind !== 'change_brief' || job.status !== 'pending') return;
    setError(null);
    try {
      const result = await invokeCaptureRun(supabase, job.id);
      if (result.status === 'error') setError(result.message);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not retry the draft.');
    }
    reload();
  }, [job, reload]);

  const stageMany = useCallback((entries: readonly CaptureDecisionInput[]) => {
    if (entries.length === 0 || applyingBrief.current) return;
    const byId = new Map(entries.map((e) => [e.candidateId, e]));
    setCandidates((prev) =>
      prev.map((c) => {
        const entry = byId.get(c.id);
        return entry ? { ...c, decision: entry.decision, decisionDetail: entry.decisionDetail } : c;
      }),
    );
    const save = () => stageCaptureDecisions(supabase, jobId, entries).then(() => true).catch((e: unknown) => {
      setError(e instanceof Error ? e.message : 'Could not save that decision.');
      reportError("Couldn't save a review decision.", e);
      return false;
    });
    if (job?.inputKind === 'change_brief') {
      const pending = briefDecisionWrites.current.then(async (previousSaved) => {
        const saved = await save();
        return previousSaved && saved;
      });
      briefDecisionWrites.current = pending;
      void pending.then((saved) => {
        if (!saved && briefDecisionWrites.current === pending) reload();
      });
    } else {
      void save().then((saved) => { if (!saved) reload(); });
    }
  }, [job?.inputKind, jobId, reload]);

  const decide = useCallback(
    (candidateId: UUID, decision: CandidateDecision | null, decisionDetail: CandidateDecisionDetail | null = null) => {
      stageMany([{ candidateId, decision, decisionDetail }]);
    },
    [stageMany],
  );

  const decideMany = useCallback(
    (entries: readonly { candidateId: UUID; decision: CandidateDecision | null; decisionDetail?: CandidateDecisionDetail | null }[]) => {
      stageMany(entries.map((e) => ({ candidateId: e.candidateId, decision: e.decision, decisionDetail: e.decisionDetail ?? null })));
    },
    [stageMany],
  );

  const createTargetBranch = useCallback(
    async (name: string): Promise<UUID | null> => {
      if (!userId || !mainHeadCommitId) {
        setError('This model has no commits yet — there is nothing to base a change on.');
        return null;
      }
      const trimmed = name.trim();
      if (trimmed.length === 0) {
        setError('Name cannot be empty.');
        return null;
      }
      try {
        const isChangeBrief = job?.inputKind === 'change_brief';
        const branch = await createChangeBranch(supabase, {
          id: crypto.randomUUID(), orgId, modelId, name: isChangeBrief ? `ai-draft-${job.id}` : trimmed,
          ...(isChangeBrief ? { title: trimmed } : {}),
          createdBy: userId, mainHeadCommitId, intent: isChangeBrief ? 'propose' : 'record',
        });
        setChangeBranches((prev) => [branch, ...prev]);
        setTargetBranchId(branch.id);
        return branch.id;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not create this change.');
        reportError("Couldn't create a target change.", e);
        return null;
      }
    },
    [modelId, orgId, userId, mainHeadCommitId, job],
  );

  const apply = useCallback(async (): Promise<{ appliedCount: number; merged: boolean; mergeSkippedReason?: string; targetBranchId: UUID } | null> => {
    if (!job?.resultingBranchId) {
      setError('This job has no draft to promote from.');
      return null;
    }
    if (!userId) {
      setError('You must be signed in to apply review decisions.');
      return null;
    }
    // No change picked: the review needs somewhere to land, so make one named after the file rather than making the reviewer stop and create it first. Picking an existing change in the selector is still available.
    const isChangeBrief = job.inputKind === 'change_brief';
    if (isChangeBrief && !candidates.some((c) => c.decision !== null && c.decision !== 'rejected' && c.promotedSubjectId === null)) {
      setError('Accept or edit at least one proposed change before applying.');
      return null;
    }
    if (isChangeBrief && applyingBrief.current) return null;
    if (isChangeBrief) {
      applyingBrief.current = true;
      setStatus('applying');
      if (!(await briefDecisionWrites.current)) {
        applyingBrief.current = false;
        setStatus('idle');
        return null;
      }
    }
    const existingDraft = isChangeBrief ? changeBranches.find((branch) => branch.name === `ai-draft-${job.id}`) : undefined;
    const selectedTarget = isChangeBrief && !changeBranches.some((branch) => branch.id === targetBranchId) ? null : targetBranchId;
    const target = (isChangeBrief ? job.targetBranchId : null) ?? selectedTarget ?? existingDraft?.id ?? (await createTargetBranch(isChangeBrief ? job.inputName : `Import: ${job.inputName}`));
    if (!target) {
      applyingBrief.current = false;
      setStatus('idle');
      return null;
    }
    setStatus('applying');
    setError(null);
    try {
      const toPromote = candidates.filter((c) => c.decision !== null && c.promotedSubjectId === null);
      const draftHead = await loadCaptureDraftHead(supabase, modelId, job.resultingBranchId);
      const { head: targetHead, headCommitId } = await loadTargetBranchHead(supabase, modelId, target);
      const reviewerSource = await getOrCreateManualSource(supabase, { id: crypto.randomUUID(), orgId, modelId, userId });
      const { deltas, promotedSubjectIdBySeq, aliasRows, resolvedConflicts } = buildPromotionEnvelope({
        candidates: toPromote,
        draftHead,
        targetHead,
        reviewerSourceId: reviewerSource.id,
        mintId: () => crypto.randomUUID(),
      });
      const commitId = crypto.randomUUID();
      const commitTitle = `Capture review: ${job.inputName}`;
      const deltaRows = envelopeToDeltaRows({ id: commitId, branchId: target, parentCommitId: headCommitId, mergedBranchHeadCommitId: null, kind: 'manual', title: commitTitle, body: null, deltas }, { orgId, modelId, createdBy: userId });
      const candidateOutcomes: { candidateId: UUID; promotedSubjectId: UUID }[] = [];
      for (const c of toPromote) {
        const promotedSubjectId = promotedSubjectIdBySeq.get(c.seq);
        if (promotedSubjectId !== undefined) candidateOutcomes.push({ candidateId: c.id, promotedSubjectId });
      }

      await applyCaptureDecisions(supabase, {
        jobId: job.id,
        targetBranchId: target,
        commitId,
        commitTitle,
        commitBody: null,
        deltas: deltaRows,
        aliasRows: aliasRows.map((a) => ({ id: a.id, elementId: a.elementId, aliasValue: a.aliasValue, aliasType: a.aliasType, sourceId: a.sourceId, confidence: a.confidence })),
        candidateOutcomes,
        resolvedConflicts: resolvedConflicts.map((r) => ({ id: r.id, winningDeltaId: r.winningDeltaId, discardedDeltaId: r.discardedDeltaId, rationale: r.rationale })),
        stats: { decided: tallyDecisions(toPromote) },
      });
      // `autoMergeCaptureChange.ts`'s own doc comment: an owner/architect
      // reviewer already decided every candidate one by one — the
      // follow-up "Submit for review → Approve & merge" on the change
      // page would just be them re-confirming that same decision a second
      // time. Attempted only for them, and only for a record/correct
      // target — never a propose/explore change, which still needs a
      // real, separate reviewer set regardless of who's applying.
      // Best-effort: the promotion commit above has already landed
      // either way, so a failure here never undoes it.
      const mergeResult = isChangeBrief ? { merged: false as const, reason: 'not_eligible_intent' } : await autoMergeCaptureChange(supabase, queryClient, modelId, role, target);
      setStatus('idle');
      if (isChangeBrief) void queryClient.invalidateQueries({ queryKey: queryKeys.reviewQueueCount(modelId) });
      reload();
      return { appliedCount: isChangeBrief ? candidateOutcomes.length : toPromote.length, targetBranchId: target, merged: mergeResult.merged, ...(mergeResult.merged ? {} : { mergeSkippedReason: mergeResult.reason }) };
    } catch (e) {
      setStatus('idle');
      // `explainPromotionError.ts`'s own doc comment: a bare `e.message` here
      // used to read "seq 12: to (d4667dbd-…) was not found on the target
      // branch" — a raw id and a seq number the review list shows nowhere,
      // leaving the reviewer no way to find what actually needs fixing.
      const message = e instanceof BuildPromotionEnvelopeError ? explainPromotionError(e, candidates, mainElementById, draftElementById) : e instanceof Error ? e.message : 'Could not apply these decisions.';
      setError(message);
      reportError("Couldn't apply capture review decisions.", e);
      return null;
    } finally {
      applyingBrief.current = false;
    }
  }, [job, targetBranchId, createTargetBranch, userId, candidates, modelId, orgId, role, reload, mainElementById, draftElementById, changeBranches, queryClient]);

  const closeWith = useCallback(
    async (close: () => Promise<void>, failure: string): Promise<boolean> => {
      setStatus('closing');
      setError(null);
      try {
        await close();
        setStatus('idle');
        // The job just left `parsed` — the Changes nav badge (`useReviewQueueCount.ts`) counts exactly those.
        void queryClient.invalidateQueries({ queryKey: queryKeys.reviewQueueCount(modelId) });
        reload();
        return true;
      } catch (e) {
        setStatus('idle');
        setError(e instanceof Error ? e.message : failure);
        reportError(failure, e);
        return false;
      }
    },
    [reload, queryClient, modelId],
  );

  const finish = useCallback(async () => {
    if (job?.inputKind === 'change_brief' && !(await briefDecisionWrites.current)) return false;
    return closeWith(() => finishCaptureReview(supabase, jobId), "Couldn't finish this capture review.");
  }, [closeWith, job?.inputKind, jobId]);
  const discard = useCallback(() => closeWith(() => discardCaptureJob(supabase, jobId), "Couldn't discard this import draft."), [closeWith, jobId]);

  const searchTargetElements = useCallback(
    async (elementType: ElementType, query: string): Promise<{ elementId: UUID; name: string; parentName: string | null }[] | null> => {
      if (!targetBranchId) return null;
      if (targetHeadCacheRef.current?.branchId !== targetBranchId) {
        targetHeadCacheRef.current = { branchId: targetBranchId, promise: loadTargetBranchHead(supabase, modelId, targetBranchId) };
      }
      const { head } = await targetHeadCacheRef.current.promise;
      const trimmedQuery = query.trim().toLowerCase();
      const matches: { elementId: UUID; name: string; parentName: string | null }[] = [];
      for (const [elementId, element] of head.elements) {
        if (element.elementType !== elementType) continue;
        if (trimmedQuery !== '' && !element.name.toLowerCase().includes(trimmedQuery)) continue;
        const parent = element.parentId !== null ? head.elements.get(element.parentId) : undefined;
        matches.push({ elementId, name: element.name, parentName: parent?.name ?? null });
      }
      matches.sort((a, b) => a.name.localeCompare(b.name));
      return matches.slice(0, 20);
    },
    [modelId, targetBranchId],
  );

  const notInFile = useMemo(() => {
    const touchedElementIds = new Set<UUID>();
    for (const c of candidates) {
      if (c.kind === 'element' && c.draftSubjectId !== null) touchedElementIds.add(c.draftSubjectId);
    }
    const systems: ElementsHeadRow[] = [];
    const containers: ElementsHeadRow[] = [];
    for (const element of mainElementById.values()) {
      // system-only: the not-in-file check takes systems and modules as two separate lists.
      if (element.element_type === 'system') systems.push(element);
      else if (element.element_type === 'container') containers.push(element);
    }
    return computeNotInFile(systems, containers, touchedElementIds);
  }, [candidates, mainElementById]);

  return { status, error, job, candidates, changeBranches, mainElementById, mainRelationshipById, draftElementById, targetBranchId, setTargetBranchId, createTargetBranch, retry, decide, decideMany, apply, finish, discard, searchTargetElements, reload, notInFile };
}
