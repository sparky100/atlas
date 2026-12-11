import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import type { UUID } from '../../contracts/delta';
import type { OptionApproach } from '../../contracts/optionApproach';
import type { OptionEffectNote } from '../../engine/decisionDigest/optionEffectNote';
import { ElementNamedText } from '../changes/ElementNamedText';
import { Button } from '../components/Button/Button';
import { Chip } from '../components/Chip/Chip';
import { ClampedText } from '../components/ClampedText/ClampedText';
import { Text } from '../components/Text/Text';
import type { DecisionCriteriaOption } from './DecisionCriteriaGrid';
import type { MakeProductOptionProps } from './MakeProductOption';
import { OptionApproachLabel } from './OptionApproach';
import { useOptionReach } from './useOptionReach';
import { OptionImpactPreview } from './OptionImpactPreview';
import { OptionSources } from './OptionSources';
import { stripIntentPrefix } from './optionLabel';
import type { ModelElementName } from './productInModel';
import styles from './DecisionOptionCards.module.css';

export interface DecisionOptionCard {
  option: DecisionCriteriaOption;
  /** What the option changes today, in one plain sentence, and the one next action it offers. */
  note: OptionEffectNote;
}

export interface DecisionOptionCardsProps {
  cards: readonly DecisionOptionCard[];
  modelId: UUID;
  orgSlug: string;
  modelSlug: string;
  decisionId: UUID;
  /** The elements the decision names in scope: what counts as directly affected in an option's impact. */
  scopeIds?: ReadonlySet<UUID> | undefined;
  commitId: UUID | null;
  makeProductOption?: MakeProductOptionProps | undefined;
  modelElements?: readonly ModelElementName[] | undefined;
  /** The viewer may make a change for a candidate that has none (contributor or above, decision still open). */
  canStart: boolean;
  startBusy: boolean;
  onStart: (optionId: UUID) => void;
  canSetApproach: boolean;
  onSetApproach: (optionId: UUID, approach: OptionApproach | null) => void;
  canResearch: boolean;
  onResearch: (optionId: UUID, branchId: UUID | null, label: string) => void;
  onRemove: (optionId: UUID) => void;
  onOpenChange: (branchId: UUID) => void;
}

/**
 * Step 2 of the options on a decision: see what each option does. One card per
 * option, all the same shape, in the shared card grid. What the option is and
 * changes sits on top; its actions sit along the bottom (Work on this option,
 * Research the web, Preview impact, Remove option), so they line up whatever
 * the text length. Ratings and Choose stay in How the options compare.
 */
export function DecisionOptionCards({ cards, modelId, orgSlug, modelSlug, decisionId, scopeIds, commitId, makeProductOption, modelElements, canStart, startBusy, onStart, canSetApproach, onSetApproach, canResearch, onResearch, onRemove, onOpenChange }: DecisionOptionCardsProps) {
  // Options whose Today / After preview is open; each opens under its own card.
  const [previewing, setPreviewing] = useState<ReadonlySet<UUID>>(new Set());
  const setPreview = (optionId: UUID, open: boolean) => {
    setPreviewing((current) => {
      const next = new Set(current);
      if (open) next.add(optionId);
      else next.delete(optionId);
      return next;
    });
  };
  const reach = useOptionReach(modelId, cards.flatMap((c) => (c.option.branchId === null ? [] : [c.option.branchId])), scopeIds);
  return (
    <ul className={styles.list} data-testid="option-effect-notes">
      {cards.map(({ option: o, note }) => {
        const title = stripIntentPrefix(o.label);
        const branchId = o.branchId;
        const description = o.description?.trim() ?? '';
        return (
          <Fragment key={o.optionId}>
          <li className={styles.card} data-testid="option-effect-note" data-state={note.state}>
            <div className={styles.body}>
              <div className={styles.tags}>
                <span data-testid="option-state"><Chip tone={o.state.tone}>{o.state.label}</Chip></span>
                <OptionApproachLabel approach={o.approach} optionTitle={title} canEdit={canSetApproach} onChange={(approach) => { onSetApproach(o.optionId, approach); }} />
              </div>
              {o.branchId !== null ? (
                <Link to={`/o/${orgSlug}/m/${modelSlug}/changes/${o.branchId}`}><Text as="span" size="md" className={styles.title}>{title}</Text></Link>
              ) : (
                <Text as="span" size="md" className={styles.title}>{title}</Text>
              )}
              {o.provenance != null && <span className={styles.provenance}><Chip tone="info">{o.provenance}</Chip></span>}
              {description !== '' && (
                <Text as="div" size="sm"><ClampedText text={description}><ElementNamedText text={description} commitId={commitId} /></ClampedText></Text>
              )}
              <Text as="p" size="sm" tone={note.state === 'recorded' ? 'default' : 'muted'}>{note.text}</Text>
              {o.summary !== null && <Text as="p" size="sm">{o.summary}</Text>}
              {branchId !== null && reach.has(branchId) && <Text as="p" size="sm" tone="muted" data-testid="option-reach">Reaches: {reach.get(branchId)}</Text>}
              <OptionSources sources={o.sources ?? []} makeOption={makeProductOption} modelElements={modelElements} />
            </div>
            <div className={styles.actions}>
              {note.action === 'start' && canStart && (
                <Button variant="secondary" disabled={startBusy} onClick={() => { onStart(o.optionId); }}>{note.actionLabel}</Button>
              )}
              {note.action === 'open' && branchId !== null && (
                <Button variant="secondary" onClick={() => { onOpenChange(branchId); }}>{note.actionLabel}</Button>
              )}
              {canResearch && (
                <Button variant="secondary" onClick={() => { onResearch(o.optionId, o.branchId, title); }}>Research the web</Button>
              )}
              {branchId !== null && (
                <Button variant="secondary" aria-expanded={previewing.has(o.optionId)} onClick={() => { setPreview(o.optionId, !previewing.has(o.optionId)); }}>
                  {previewing.has(o.optionId) ? 'Hide preview' : 'Preview impact'}
                </Button>
              )}
              {o.canRemove === true && (
                <Button variant="ghost" onClick={() => { onRemove(o.optionId); }}>Remove option</Button>
              )}
            </div>
          </li>
          {branchId !== null && previewing.has(o.optionId) && (
            <OptionImpactPreview modelId={modelId} branchId={branchId} base={`/o/${orgSlug}/m/${modelSlug}`} decisionId={decisionId} scopeIds={scopeIds} onClose={() => { setPreview(o.optionId, false); }} />
          )}
          </Fragment>
        );
      })}
    </ul>
  );
}
