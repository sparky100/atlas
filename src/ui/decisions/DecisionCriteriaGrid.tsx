import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import type { UUID } from '../../contracts/delta';
import type { OptionApproach } from '../../contracts/optionApproach';
import { DECISION_CRITERIA, DECISION_RATING_LEVELS, decisionRatingLevelTone, type DecisionCriterionKey, type DecisionRatingLevel } from '../../contracts/decisionCriteria';
import type { BranchStatus, DecisionOptionRatingRow } from '../../db/types';
import type { OptionState } from '../../engine/decisionOptionState';
import { Button } from '../components/Button/Button';
import { Chip } from '../components/Chip/Chip';
import { Text } from '../components/Text/Text';
import { stripIntentPrefix } from './optionLabel';
import type { OptionSource } from '../../contracts/optionSource';
import type { UseDecisionRatingsResult } from './useDecisionRatings';
import styles from './DecisionCriteriaGrid.module.css';
import { useCompactDecisionLayout } from './useCompactDecisionLayout';

export interface DecisionCriteriaOption {
  /** The stable candidate identity. Ratings and sources now resolve through this. */
  optionId: UUID;
  /** The delivery change, when this candidate has one. A candidate with no branch renders read-only, with no change-page link. */
  branchId: UUID | null;
  /**
   * The option's own name, not a branch intent line. Older branch labels may
   * still carry "Exploring: "/"Proposing: " prefixes, so the grid strips them.
   */
  label: string;
  status: BranchStatus;
  /** The option's one truthful state (`src/engine/decisionOptionState.ts`). */
  state: OptionState;
  isChosen: boolean;
  /** One-line derived summary of what this option does vs main ("Retires PM, adds Hana equivalent, re-points 4 flows"), or `null` for an empty-delta option — this header column renders muted and shows "No changes recorded yet" instead (decision 3, the sprint's own go-ahead). */
  summary: string | null;
  canChoose: boolean;
  /** The option's own plain description (what the person or the Designer wrote about it), shown under its name. */
  description?: string | null;
  /** Catalogue citations saved when this option was added. Absent or empty prints no sources block. */
  sources?: readonly OptionSource[];
  /** Where the option came from when an agent suggested it, e.g. "Suggested by the Designer, edited by Priya". `null` for an option someone added by hand. */
  provenance?: string | null;
  /** What kind of option this is (`decision_options.approach`); `null` = not decided yet. */
  approach: OptionApproach | null;
  /** The viewer may take this option out of the comparison (`canRemoveDecisionOption`); false for the baseline, the chosen option and a decided decision. */
  canRemove?: boolean;
}

/** "Stay as we are" in the compare step: not scored, but chosen in the same row as every other option. */
export interface DecisionCriteriaBaseline {
  isChosen: boolean;
  /** `true` when it can be chosen right now (proposed, owner or architect). */
  canChoose: boolean;
  onChoose: () => void;
}

export interface DecisionCriteriaGridProps {
  /** The always-present baseline, shown first. Absent when the decision has none yet. */
  baseline?: DecisionCriteriaBaseline | undefined;
  decisionId: UUID;
  options: DecisionCriteriaOption[];
  /** `canRateDecisionOption` at the call site — decision-status-and-role gated, same as `canAddOption`/`canChoose`. `false` renders every cell read-only, with no tap affordance at all (the grid at time-of-choosing still needs to render, just never editable). */
  canRate: boolean;
  userId: UUID | null;
  /** The decision's own needed-by date, shown beside the Timing row (rule 5) — `null` when the decision never recorded one. */
  neededBy: string | null;
  orgSlug: string;
  modelSlug: string;
  onChoose: (optionId: UUID, branchId: UUID | null) => void;
  /** Shown above the grid when this person cannot choose (not an owner or architect), so a missing Choose button is explained. `null` when they can, or the decision is no longer open. */
  chooseNote?: string | null;
  /** `canCreateChangeBranch(role)` at the call site, ungated by `decision.status` (unlike `canAddOption`/`canChoose`) - this action is only ever offered on the *chosen* option, which by definition means the decision has already moved past `proposed`. */
  canWorkOnChange: boolean;
  /** Opens the Researcher for this option; the label is the person-facing option name shown in the dialog. */
  /** Selects this branch as the session's editing ref and navigates to its change page - the exact "Edit in this change" mechanism `ChangePage.tsx` already offers, reused rather than reinvented (item 5: "using the existing 'Work in this change' flow"). */
  onWorkOnThisChange: (branchId: UUID) => void;
  /** Creates the delivery branch for a candidate that has none yet, then opens it. */
  onWorkOnOption: (optionId: UUID) => void;
  /**
   * Lifted from `DecisionView.tsx` (decision-side-completion item 6) rather
   * than this component calling `useDecisionRatings` itself — the ADR
   * export needs every option's own ratings too, and a second independent
   * `useDecisionRatings` instance there would mean two separate fetches
   * plus two separate 45s quiet-refetch polling loops for the same table.
   * One hook instance, owned by the page, passed down here unchanged.
   */
  ratingsState: UseDecisionRatingsResult;
}

interface EditingCell {
  optionId: UUID;
  branchId: UUID | null;
  branchLabel: string;
  criterion: DecisionCriterionKey;
  criterionLabel: string;
}

/**
 * The judgement-criteria grid above the structural "What changes" table
 * (the decision-criteria-ratings brief's own rule 1/5) — one row per
 * `DECISION_CRITERIA` entry, one column per linked option. F6.3 (Part B)
 * folded the old separate "Options" list into this grid's own column
 * headers: name (prefix stripped), status, "View diagram", "Choose", a
 * compact rated-count fraction, and the option's own one-line change
 * summary — options no longer appear twice on the page. Editing still
 * happens in one shared panel below the grid (mirroring `DecisionView.tsx`'s
 * own "Choose" confirm form, not a per-cell popover) so the editor never
 * has to fit inside a narrow table cell at the ~380px width this sprint's
 * own constraint names.
 *
 * Decision-side-completion item 5: once an option is chosen (and still a
 * `draft` branch — the only status a change branch is ever committable
 * to, same guard `ChangePage.tsx`'s own "Edit in this change" uses), its
 * header also offers "Work on this option" — no new mechanism, just
 * `onWorkOnThisChange` selecting the branch as the session's editing ref
 * and navigating to its change page, the exact same thing `ChangePage.tsx`'s
 * own button does. `atlas.choose_decision_option` already flips the chosen
 * branch's `intent` to `propose` server-side at Choose time — this action
 * only ever gets the person *into* the change workspace, never repeats
 * that flip.
 */
export function DecisionCriteriaGrid({ baseline, decisionId, options, canRate, userId, neededBy, orgSlug, modelSlug, onChoose, chooseNote, canWorkOnChange, onWorkOnThisChange, onWorkOnOption, ratingsState }: DecisionCriteriaGridProps) {
  const ratings = ratingsState.ratings;
  const compact = useCompactDecisionLayout();
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const [levelDraft, setLevelDraft] = useState<DecisionRatingLevel | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  if (options.length === 0) return null;

  /** Read through the stable option id; fall back to the legacy branch key only for a row not yet backfilled. */
  function ratingFor(o: DecisionCriteriaOption, criterion: DecisionCriterionKey): DecisionOptionRatingRow | undefined {
    return ratings.find((r) => (r.option_id === o.optionId || (r.option_id == null && o.branchId !== null && r.branch_id === o.branchId)) && r.criterion === criterion);
  }

  function ratedCount(o: DecisionCriteriaOption): number {
    return ratings.filter((r) => r.option_id === o.optionId || (r.option_id == null && o.branchId !== null && r.branch_id === o.branchId)).length;
  }

  function openEditor(o: DecisionCriteriaOption, criterion: DecisionCriterionKey, criterionLabel: string) {
    if (!canRate) return;
    const existing = ratingFor(o, criterion);
    setEditing({ optionId: o.optionId, branchId: o.branchId, branchLabel: stripIntentPrefix(o.label), criterion, criterionLabel });
    setLevelDraft(existing?.level ?? null);
    setNoteDraft(existing?.note ?? '');
  }

  async function saveRating() {
    if (!editing || !levelDraft || !userId) return;
    const saved = await ratingsState.rateOption({ decisionId, branchId: editing.branchId, optionId: editing.optionId, criterion: editing.criterion, level: levelDraft, note: noteDraft, userId });
    if (saved) setEditing(null);
  }

  function renderRatingEditor() {
    if (!editing) return null;
    return (
        <div className={styles.editor} data-testid="decision-rating-editor">
          <Text as="h3" size="sm">
            {editing.criterionLabel} — {editing.branchLabel}
          </Text>
          <div className={styles.levelPicker}>
            {DECISION_RATING_LEVELS.map((level) => {
              const label = DECISION_CRITERIA.find((c) => c.key === editing.criterion)?.levelLabels[level] ?? level;
              const selected = levelDraft === level;
              return (
                <button
                  key={level}
                  type="button"
                  className={[styles.levelOption, selected ? styles.levelOptionSelected : ''].filter(Boolean).join(' ')}
                  aria-pressed={selected}
                  onClick={() => {
                    setLevelDraft(level);
                  }}
                >
                  <Chip tone={decisionRatingLevelTone(level)}>{label}</Chip>
                </button>
              );
            })}
          </div>
          <Text as="label" size="sm" tone="muted">
            Note (optional)
          </Text>
          <textarea
            className={styles.noteInput}
            maxLength={200}
            placeholder="A short reason for this rating"
            value={noteDraft}
            onChange={(e) => {
              setNoteDraft(e.target.value);
            }}
          />
          <div className={styles.editorActions}>
            <Button variant="primary" disabled={!levelDraft || ratingsState.status === 'saving'} onClick={() => void saveRating()}>
              {ratingsState.status === 'saving' ? 'Saving…' : 'Save rating'}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setEditing(null);
              }}
            >
              Cancel
            </Button>
          </div>
          {ratingsState.error !== null && <Text as="p">{ratingsState.error}</Text>}
        </div>
    );
  }

  return (
    <div className={styles.wrap} data-testid="decision-criteria-grid">
      {chooseNote !== undefined && chooseNote !== null && (
        <Text as="p" size="sm" tone="muted" data-testid="choose-note">
          {chooseNote}
        </Text>
      )}
      {!compact && <div className={styles.tableWrap}>
        <table className={styles.grid} style={{ '--option-columns': options.length + (baseline === undefined ? 0 : 1) } as CSSProperties}>
          <thead>
            <tr>
              <th className={styles.criterionHeaderCell}>
                <Text as="span" size="sm" tone="muted">
                  Criteria
                </Text>
              </th>
              {baseline !== undefined && (
                <th>
                  <div className={styles.optionHeader}>
                    <div className={styles.optionHeaderTop}>
                      <span data-testid="option-state"><Chip tone={baseline.isChosen ? 'ok' : 'neutral'}>{baseline.isChosen ? 'Chosen' : 'Baseline'}</Chip></span>
                    </div>
                    <Text as="span" size="md" className={styles.optionTitle}>Stay as we are</Text>
                  </div>
                </th>
              )}
              {options.map((o) => (
                <th key={o.optionId}>
                  <div className={styles.optionHeader}>
                    <div className={styles.optionHeaderTop}>
                      <span data-testid="option-state"><Chip tone={o.state.tone}>{o.state.label}</Chip></span>
                    </div>
                    {o.branchId !== null ? (
                      <Link to={`/o/${orgSlug}/m/${modelSlug}/changes/${o.branchId}`}>
                        <Text as="span" size="md" className={styles.optionTitle}>
                          {stripIntentPrefix(o.label)}
                        </Text>
                      </Link>
                    ) : (
                      <Text as="span" size="md" className={styles.optionTitle}>
                        {stripIntentPrefix(o.label)}
                      </Text>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DECISION_CRITERIA.map((criterion) => (
              <tr key={criterion.key}>
                <td className={styles.criterionLabel}>
                  {criterion.label}
                  {criterion.key === 'timing' && neededBy !== null && (
                    <Text as="span" size="sm" tone="muted">
                      {' '}
                      (needed by {neededBy})
                    </Text>
                  )}
                </td>
                {baseline !== undefined && (
                  <td><Text as="span" size="sm" tone="muted">Not scored</Text></td>
                )}
                {options.map((o) => {
                  const rating = ratingFor(o, criterion.key);
                  return (
                    <td key={o.optionId}>
                      <button
                        type="button"
                        className={styles.cell}
                        disabled={!canRate}
                        onClick={() => {
                          openEditor(o, criterion.key, criterion.label);
                        }}
                      >
                        {rating ? <Chip tone={decisionRatingLevelTone(rating.level)}>{criterion.levelLabels[rating.level]}</Chip> : <span className={styles.notRated}>Not rated</span>}
                        {rating?.note && (
                          <span className={styles.noteDot} aria-label="Has a note" title={rating.note}>
                            •
                          </span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr data-testid="rated-row">
              <td className={styles.criterionLabel}><Text as="span" size="sm" tone="muted">Rated</Text></td>
              {baseline !== undefined && <td />}
              {options.map((o) => (
                <td key={o.optionId}><Text as="span" size="sm" tone="muted">{ratedCount(o)}/{DECISION_CRITERIA.length}</Text></td>
              ))}
            </tr>
            <tr data-testid="choose-row">
              <td className={styles.criterionLabel} />
              {baseline !== undefined && (
                <td>
                  <div className={styles.optionHeaderActions}>
                    {baseline.canChoose && <Button variant="secondary" onClick={baseline.onChoose}>Choose</Button>}
                  </div>
                </td>
              )}
              {options.map((o) => {
                const branchId = o.branchId;
                return (
                  <td key={o.optionId}>
                    <div className={styles.optionHeaderActions}>
                      {o.canChoose && <Button variant="secondary" onClick={() => { onChoose(o.optionId, branchId); }}>Choose</Button>}
                      {o.isChosen && canWorkOnChange && branchId === null && <Button variant="primary" onClick={() => { onWorkOnOption(o.optionId); }}>Start delivery</Button>}
                      {o.isChosen && canWorkOnChange && o.status === 'draft' && branchId !== null && <Button variant="primary" onClick={() => { onWorkOnThisChange(branchId); }}>Open the delivery change</Button>}
                    </div>
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>}

      {compact && <div className={styles.mobileCards} data-testid="decision-option-cards">
        {baseline !== undefined && (
          <article className={styles.optionCard} data-testid="decision-option-card" aria-label="Stay as we are">
            <div className={styles.optionHeaderTop}>
              <span data-testid="option-state"><Chip tone={baseline.isChosen ? 'ok' : 'neutral'}>{baseline.isChosen ? 'Chosen' : 'Baseline'}</Chip></span>
            </div>
            <Text as="span" size="md" className={styles.optionTitle}>Stay as we are</Text>
            <Text as="p" size="sm" tone="muted">Not scored: the other options are compared against it.</Text>
            {baseline.canChoose && (
              <div className={styles.optionHeaderActions}>
                <Button variant="secondary" onClick={baseline.onChoose}>Choose</Button>
              </div>
            )}
          </article>
        )}
        {options.map((o) => {
          const branchId = o.branchId;
          return (
          <article key={o.optionId} className={styles.optionCard} data-testid="decision-option-card" aria-label={stripIntentPrefix(o.label)}>
            <div className={styles.optionHeaderTop}>
              <span data-testid="option-state"><Chip tone={o.state.tone}>{o.state.label}</Chip></span>
              <Text as="span" size="sm" tone="muted">{ratedCount(o)}/{DECISION_CRITERIA.length} rated</Text>
            </div>
            {branchId !== null ? (
              <Link to={`/o/${orgSlug}/m/${modelSlug}/changes/${branchId}`}>
                <Text as="span" size="md" className={styles.optionTitle}>{stripIntentPrefix(o.label)}</Text>
              </Link>
            ) : (
              <Text as="span" size="md" className={styles.optionTitle}>{stripIntentPrefix(o.label)}</Text>
            )}
            <div className={styles.ratingList}>
              {DECISION_CRITERIA.map((criterion) => {
                const rating = ratingFor(o, criterion.key);
                return (
                  <div key={criterion.key} className={styles.ratingRow} data-testid={`decision-rating-${criterion.key}`}>
                    <Text as="span" size="sm">{criterion.label}{criterion.key === 'timing' && neededBy !== null ? ` (needed by ${neededBy})` : ''}</Text>
                    <button type="button" className={styles.cell} disabled={!canRate} onClick={() => { openEditor(o, criterion.key, criterion.label); }}>
                      {rating ? <Chip tone={decisionRatingLevelTone(rating.level)}>{criterion.levelLabels[rating.level]}</Chip> : <span className={styles.notRated}>Not rated</span>}
                      {rating?.note && <span className={styles.noteDot} aria-label="Has a note" title={rating.note}>•</span>}
                    </button>
                    {editing?.optionId === o.optionId && editing.criterion === criterion.key && renderRatingEditor()}
                  </div>
                );
              })}
            </div>
            <div className={styles.optionHeaderActions}>
              {o.canChoose && <Button variant="secondary" onClick={() => { onChoose(o.optionId, branchId); }}>Choose</Button>}
              {o.isChosen && canWorkOnChange && branchId === null && <Button variant="primary" onClick={() => { onWorkOnOption(o.optionId); }}>Start delivery</Button>}
              {o.isChosen && canWorkOnChange && o.status === 'draft' && branchId !== null && <Button variant="primary" onClick={() => { onWorkOnThisChange(branchId); }}>Open the delivery change</Button>}
            </div>
          </article>
          );
        })}
      </div>}
      {!compact && editing && <div className={styles.desktopEditor}>{renderRatingEditor()}</div>}
    </div>
  );
}
