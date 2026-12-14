import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { UUID } from '../../contracts/delta';
import { Button } from '../components/Button/Button';
import { Text } from '../components/Text/Text';
import { useMainBranch } from '../branches/useMainBranch';
import { useMembers } from '../orgs/useMembers';
import { profileLabel } from '../comments/profileLabel';
import { reportError } from '../errors/errorBannerStore';
import { ProblemCapabilitySuggestions } from '../start/ProblemCapabilitySuggestions';
import { useProblemCapabilities } from '../start/useProblemCapabilities';
import { WorkKindHint } from '../start/WorkKindHint';
import { DecisionDraftBanner } from './DecisionDraftBanner';
import { DecisionLinkPicker } from './DecisionLinkPicker';
import { toggleScopeItem } from './decisionScopePick';
import { DesignerSuggestions, type SuggestionSelection } from './DesignerSuggestions';
import { OutcomeField } from './OutcomeField';
import { AddYourOwnOption } from './AddYourOwnOption';
import { StartingPointCards } from './StartingPointCards';
import { designerBriefText } from './designerRequest';
import { sameIdeaAsExisting, withoutCoveredStartingPoints } from './optionSuggestions';
import { startDecision } from './startDecision';
import { useDecisionFormDraft } from './useDecisionFormDraft';
import { useStartingPointsFor } from './useStartingPointsFor';
import styles from './StartDecisionForm.module.css';

/**
 * What the place the person came from already knows. This is all a start
 * point may hand the form: it fills boxes in, it never changes which boxes
 * there are, their order, their wording or what Start does.
 */
export interface StartDecisionPrefill {
  title: string;
  statement: string;
  /** What the decision is about. */
  links: readonly { elementId: UUID; name: string }[];
  /** The health finding behind the start, when there is one. */
  sourceFindingKey?: string;
  /** The project the decision starts inside, when it starts from one. */
  projectId?: UUID;
}

export interface StartDecisionFormProps {
  orgId: UUID;
  modelId: UUID;
  userId: UUID;
  orgSlug: string;
  modelSlug: string;
  prefill: StartDecisionPrefill;
  /** Keeps an unfinished draft apart per starting place, so one place's draft is never offered in another. */
  draftScope: string;
  designerAvailable: boolean;
  designerUnavailable: { text: string; canFix: boolean } | null;
  /** Set when the form sits on the project page itself: the scope is edited higher up this page, so point there instead of linking to the page the person is already on. */
  onEditScopeHere?: () => void;
}

/**
 * The one "Start a decision" form: the Decisions page and a project's box both
 * show it. Order: the problem in the person's own words, what it is about,
 * title, outcome, starting points, the Designer, what it is about (search),
 * then owner and needed-by under "More details" (the owner is the person
 * starting it unless they change it).
 */
export function StartDecisionForm({ orgId, modelId, userId, orgSlug, modelSlug, prefill, draftScope, designerAvailable, designerUnavailable, onEditScopeHere }: StartDecisionFormProps) {
  // On the project page itself the scope is edited higher up the same page; elsewhere it is on the project page.
  const scopeEditor = onEditScopeHere !== undefined
    ? <>in the <button type="button" className={styles.inlineLink} onClick={onEditScopeHere}>Scope section above</button></>
    : <>on the <Link to={`/o/${orgSlug}/m/${modelSlug}/projects/${prefill.projectId ?? ""}`}>project page</Link></>;
  const navigate = useNavigate();
  const { branch: main } = useMainBranch(modelId);
  const { members } = useMembers(orgId);
  // Lazy initializers, not an effect: the prefill is read once, so a person can edit any field without it snapping back.
  const [title, setTitle] = useState(() => prefill.title);
  const [statement, setStatement] = useState(() => prefill.statement);
  const [outcome, setOutcome] = useState('');
  const [ownerId, setOwnerId] = useState<UUID>(userId);
  const [neededBy, setNeededBy] = useState('');
  const [links, setLinks] = useState<{ elementId: UUID; name: string }[]>(() => [...prefill.links]);
  // Set when the Designer's draft is put into the context, so the decision says an agent helped. Editing it afterwards marks it edited.
  const [suggested, setSuggested] = useState<SuggestionSelection>({ options: [], draftedAt: null, anyEdited: false });
  const aiDraft = suggested.draftedAt !== null ? { draftedAt: suggested.draftedAt, edited: suggested.anyEdited } : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The Designer starts from the first thing the decision is about: what the start point linked, or whatever the person has added.
  const designerElementId = links[0]?.elementId;

  // The no-AI starting points for what the form says this is about, whether or not the Designer is available. Ticked ones are saved as ordinary options when the decision starts.
  const startingPoints = useStartingPointsFor(main?.head_commit_id ?? null, links.map((l) => l.elementId));
  const [pickedStarting, setPickedStarting] = useState<ReadonlySet<string>>(new Set());
  // A starting point the person ticked is theirs: it stays, and is saved, whatever the Designer drafts afterwards.
  // Only the ones they have not ticked give way to the Designer's better-informed version, and the page says so.
  const allStarting = startingPoints ?? [];
  const coveredByDesigner = withoutCoveredStartingPoints(allStarting, suggested.shown ?? []);
  const shownStarting = allStarting.filter((p) => pickedStarting.has(p.title) || coveredByDesigner.includes(p));
  const replacedStarting = allStarting.filter((p) => !shownStarting.includes(p));
  const chosenStarting = allStarting.filter((p) => pickedStarting.has(p.title));
  // A Designer suggestion that repeats one the person ticked is shown as "Already an option" and not added twice.
  const tickedAsOptions = chosenStarting.map((p) => ({ title: p.title, approach: p.approach }));
  const designerOptions = suggested.options.filter((o) => !sameIdeaAsExisting({ title: o.title, approach: o.approach ?? null }, tickedAsOptions));
  // Options the person typed: theirs, ticked, saved as ordinary options when the decision starts (no AI mark).
  const [ownOptions, setOwnOptions] = useState<readonly string[]>([]);
  const ownToSave = ownOptions.map((t) => ({ title: t, approach: null, text: '' }));
  const optionCount = designerOptions.length + chosenStarting.length + ownOptions.length;

  // Inside a project the decision is about the project's scope; only a standalone decision looks for capabilities in the words.
  const found = useProblemCapabilities(main?.head_commit_id ?? null, modelId, prefill.projectId === undefined ? statement : '');
  const draft = useDecisionFormDraft(orgId, userId, draftScope, { title, statement, outcome });

  const submit = () => {
    if (!ownerId || title.trim().length === 0) return;
    setBusy(true);
    setError(null);
    startDecision({
      id: crypto.randomUUID(),
      orgId,
      modelId,
      userId,
      title,
      statement,
      outcome,
      ownerId,
      neededBy,
      ...(prefill.sourceFindingKey ? { sourceFindingKey: prefill.sourceFindingKey } : {}),
      ...(prefill.projectId ? { projectId: prefill.projectId } : {}),
      ...(aiDraft !== null ? { aiDraft: { agent: 'designer' as const, draftedAt: aiDraft.draftedAt, edited: aiDraft.edited } } : {}),
      links: links.map((l) => ({ linkedType: 'element' as const, linkedId: l.elementId })),
      startingPoints: [...chosenStarting, ...ownToSave],
      designerOptions,
    })
      .then(({ decision }) => {
        draft.clear();
        void navigate(`/o/${orgSlug}/m/${modelSlug}/decisions/${decision.id}`);
      })
      .catch((e: unknown) => {
        setError('Could not start this decision.');
        reportError('Could not start this decision.', e);
      })
      .finally(() => {
        setBusy(false);
      });
  };

  // The scope control comes before the suggested capabilities: the selected
  // scope is what the person is building, and the suggestions only help fill it.
  const linkPicker = main?.head_commit_id ? (
    <DecisionLinkPicker
      commitId={main.head_commit_id}
      modelId={modelId}
      selected={links}
      onAdd={(elementId, name) => {
        setLinks((prev) => (prev.some((l) => l.elementId === elementId) ? prev : [...prev, { elementId, name }]));
      }}
      onRemove={(elementId) => {
        setLinks((prev) => prev.filter((l) => l.elementId !== elementId));
      }}
    />
  ) : null;

  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {draft.offered !== null && (
        <DecisionDraftBanner
          draft={draft.offered}
          onRestore={(d) => {
            setTitle(d.title);
            setStatement(d.statement);
            setOutcome(d.outcome ?? '');
            draft.accept();
          }}
          onDiscard={draft.discard}
        />
      )}
      <div className={styles.pair}>
      <label>
        <Text as="span" size="sm">
          What is the problem or need?
        </Text>
        <textarea
          className={styles.textarea}
          aria-label="What is the problem or need?"
          placeholder="Say what you need, in your own words"
          value={statement}
          onChange={(e) => {
            setStatement(e.target.value);
            draft.remember({ title, statement: e.target.value, outcome });
          }}
        />
      </label>
        <OutcomeField
          className={styles.textarea}
          value={outcome}
          onChange={(v) => {
            setOutcome(v);
            draft.remember({ title, statement, outcome: v });
          }}
        />
      </div>
      {prefill.projectId === undefined && linkPicker}
      {prefill.projectId === undefined ? (
        <ProblemCapabilitySuggestions
          found={found}
          selectedIds={new Set(links.map((l) => l.elementId))}
          onAdd={(elementId, name) => {
            setLinks((prev) => (prev.some((l) => l.elementId === elementId) ? prev : [...prev, { elementId, name }]));
          }}
        />
      ) : (
        <div data-testid="decision-inherits-project-scope">
          {prefill.links.length === 0 ? (
            <Text as="p" size="sm" tone="muted">About this project&#39;s scope: nothing recorded yet. Add it {scopeEditor}.</Text>
          ) : (
            <fieldset className={styles.scopePick}>
              <legend>What is this decision about?</legend>
              <Text as="p" size="sm" tone="muted">Taken from the project&#39;s scope. Untick anything this decision is not about.</Text>
              {prefill.links.map((l) => (
                <label key={l.elementId} className={styles.scopePickRow}>
                  <input
                    type="checkbox"
                    checked={links.some((x) => x.elementId === l.elementId)}
                    onChange={(e) => {
                      setLinks((prev) => toggleScopeItem(prefill.links, prev, l.elementId, e.target.checked));
                    }}
                  />
                  {l.name}
                </label>
              ))}
              <div data-testid="decision-scope-count"><Text as="p" size="sm" tone="muted">
                {links.length === 0
                  ? <>Nothing is ticked, so this decision is about nothing yet. Tick one above, or add it {scopeEditor}.</>
                  : <>{links.length} of {prefill.links.length} project scope {prefill.links.length === 1 ? 'item' : 'items'}. The project&#39;s own scope is not changed; change it {scopeEditor}.</>}
              </Text></div>
            </fieldset>
          )}
        </div>
      )}
      {/* Inside a project the choice between a project and a decision has already been made. */}
      {prefill.projectId === undefined && <WorkKindHint current="decision" problem={statement} elements={links} base={`/o/${orgSlug}/m/${modelSlug}`} />}
      <input
        className={[styles.input, styles.titleInput].join(' ')}
        type="text"
        aria-label="Decision title"
        placeholder="Title (e.g. What replaces SAP PM?)"
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
          draft.remember({ title: e.target.value, statement, outcome });
        }}
      />
      {!designerAvailable && designerUnavailable !== null && (
        <div data-testid="designer-unavailable">
          <Text as="p" tone="muted" size="sm">
            {designerUnavailable.text} {designerUnavailable.canFix && <Link to={`/o/${orgSlug}/settings`}>Open organisation settings</Link>}
          </Text>
        </div>
      )}
      {designerAvailable && designerElementId !== undefined && (
        <DesignerSuggestions orgId={orgId} userId={userId} modelId={modelId} elementId={designerElementId} brief={designerBriefText(statement, outcome, title)} scope={draftScope} existing={tickedAsOptions} onChange={setSuggested} />
      )}
      {designerAvailable && designerElementId === undefined && (
        <div data-testid="designer-needs-link">
          <Text as="p" tone="muted" size="sm">
            {prefill.projectId === undefined
              ? 'To get suggested options, add what this decision is about above (a system or capability).'
              : onEditScopeHere !== undefined
                ? <>To get suggested options, add the scope {scopeEditor}.</>
                : <>To get suggested options, add the scope {scopeEditor}.</>}
          </Text>
        </div>
      )}
      {designerAvailable && designerElementId !== undefined && (shownStarting.length > 0 || replacedStarting.length > 0) ? (
        <details open className={styles.startingDetails} data-testid="starting-points-details">
          <summary>Or start from these (no AI)</summary>
        {shownStarting.length > 0 && (
          <StartingPointCards
            suggestions={shownStarting}
            action={{
              pick: 'tick',
              savedWhenAdded: false,
              stateOf: (suggestion) => (pickedStarting.has(suggestion.title) ? 'added' : 'available'),
              onAdd: (suggestion) => {
                setPickedStarting((prev) => new Set(prev).add(suggestion.title));
              },
              onAddAll: (all) => {
                setPickedStarting((prev) => new Set([...prev, ...all.map((s) => s.title)]));
              },
              onUndoAll: (all) => {
                setPickedStarting((prev) => {
                  const next = new Set(prev);
                  for (const s of all) next.delete(s.title);
                  return next;
                });
              },
              onUndo: (suggestion) => {
                setPickedStarting((prev) => {
                  const next = new Set(prev);
                  next.delete(suggestion.title);
                  return next;
                });
              },
            }}
          />
        )}
        {replacedStarting.length > 0 && (
          <div role="status" data-testid="starting-points-replaced">
            <Text as="p" size="sm" tone="muted">
              Replaced by the Designer&#39;s version: {replacedStarting.map((p) => p.title).join(', ')}. The Designer&#39;s options use more of what Atlas holds. Anything you added stays.
            </Text>
          </div>
        )}
        </details>
      ) : (
        <>
      {shownStarting.length > 0 && (
        <StartingPointCards
          suggestions={shownStarting}
          action={{
            pick: 'tick',
            savedWhenAdded: false,
            stateOf: (suggestion) => (pickedStarting.has(suggestion.title) ? 'added' : 'available'),
            onAdd: (suggestion) => {
              setPickedStarting((prev) => new Set(prev).add(suggestion.title));
            },
            onAddAll: (all) => {
              setPickedStarting((prev) => new Set([...prev, ...all.map((s) => s.title)]));
            },
            onUndoAll: (all) => {
              setPickedStarting((prev) => {
                const next = new Set(prev);
                for (const s of all) next.delete(s.title);
                return next;
              });
            },
            onUndo: (suggestion) => {
              setPickedStarting((prev) => {
                const next = new Set(prev);
                next.delete(suggestion.title);
                return next;
              });
            },
          }}
        />
      )}
      {replacedStarting.length > 0 && (
        <div role="status" data-testid="starting-points-replaced">
          <Text as="p" size="sm" tone="muted">
            Replaced by the Designer&#39;s version: {replacedStarting.map((p) => p.title).join(', ')}. The Designer&#39;s options use more of what Atlas holds. Anything you added stays.
          </Text>
        </div>
      )}
        </>
      )}
      <div data-testid="start-own-options">
        {ownOptions.length > 0 && (
          <ul className={styles.ownList}>
            {ownOptions.map((t) => (
              <li key={t}>
                <Text as="span" size="sm">{t} (your own, added when you start)</Text>{' '}
                <Button variant="ghost" onClick={() => { setOwnOptions((prev) => prev.filter((x) => x !== t)); }}>Remove</Button>
              </li>
            ))}
          </ul>
        )}
        <AddYourOwnOption onAdd={(t) => { setOwnOptions((prev) => (prev.some((x) => x.toLowerCase() === t.toLowerCase()) ? prev : [...prev, t])); }} />
      </div>
      <details className={styles.moreDetails} data-testid="start-decision-more-details">
        <summary>More details</summary>
        <div className={styles.detailsGrid}>
          <div className={styles.formRow}>
            <label htmlFor={`decision-owner-${draftScope}`}>
              <Text as="span" size="sm" tone="muted">
                Owner (you, unless you choose someone else)
              </Text>
            </label>
            <select
              id={`decision-owner-${draftScope}`}
              className={styles.select}
              value={ownerId}
              onChange={(e) => {
                setOwnerId(e.target.value);
              }}
            >
              {members.map((m) => (
                <option key={m.member.user_id} value={m.member.user_id}>
                  {profileLabel(m.profile)}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.formRow}>
            <label htmlFor={`decision-needed-by-${draftScope}`}>
              <Text as="span" size="sm" tone="muted">
                Needed by
              </Text>
            </label>
            <input
              id={`decision-needed-by-${draftScope}`}
              className={styles.input}
              type="date"
              value={neededBy}
              onChange={(e) => {
                setNeededBy(e.target.value);
              }}
            />
          </div>
        </div>
      </details>
      <Button variant="primary" type="submit" disabled={busy || !ownerId || title.trim().length === 0}>
        {busy ? 'Starting…' : optionCount > 0 ? `Start decision with ${String(optionCount)} ${optionCount === 1 ? 'option' : 'options'}` : 'Start decision'}
      </Button>
      {error !== null && <Text as="p">{error}</Text>}
    </form>
  );
}
