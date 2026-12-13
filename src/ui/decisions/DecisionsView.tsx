import { useState } from 'react';
import { Loading } from '../components/Loading/Loading';
import type { UUID } from '../../contracts/delta';
import { Chip } from '../components/Chip/Chip';
import { CollapsibleSection } from '../components/CollapsibleSection/CollapsibleSection';
import { EmptyState } from '../components/EmptyState/EmptyState';
import { LinkButton } from '../components/Button/LinkButton';
import { StartPanel } from '../components/StartPanel/StartPanel';
import { Text } from '../components/Text/Text';
import type { DecisionRow } from '../../db/types';
import type { DecisionPrefill } from './decisionPrefill';
import { decisionFormDraftKey, loadDecisionFormDraft } from './decisionFormDraft';
import { clockNow } from './pendingOptions';
import { StartDecisionForm } from './StartDecisionForm';
import { groupDecisionsList } from './decisionsListGroups';
import { decisionStatusLabel, decisionStatusTone } from './decisionStatus';
import { MineToggle, useWhoFilter } from '../work/MineToggle';
import { useDecisions } from './useDecisions';
import styles from './DecisionsView.module.css';
import layoutStyles from '../styles/layout.module.css';

export interface DecisionsViewProps {
  modelId: UUID;
  orgId: UUID;
  userId: UUID | null;
  orgSlug: string;
  modelSlug: string;
  /** Same floor as `canCreateChangeBranch` (F3's own resolved decision — see `docs/ADR-022-decisions-schema.md`) — omitted entirely, not shown disabled, when false. */
  canCreate: boolean;
  /** Prompt pack F3 PR6: "Start a decision" from a health finding or a weak-capability tile — `null` for the ordinary bare `/decisions` visit, which opens the form blank exactly as before this PR. */
  prefill: DecisionPrefill | null;
  /** Phase D: true only for an owner or architect in an organisation with Ask Atlas on, agents on and an AI key saved. Absent means the Designer is not offered. */
  designerAvailable?: boolean;
  /** Why the Designer is not offered, shown only when a finding is behind the form and it could have been. */
  designerUnavailable?: { text: string; canFix: boolean } | null;
}

/**
 * Prompt pack F3's "Decisions" list — create + list (PR4), reads a
 * `prefill` (PR6's "Start a decision" from a health finding or a weak-
 * capability tile) to open the form already filled in rather than blank.
 * Mirrors `ChangesView.tsx`'s own shape: a create form gated by role,
 * loading/empty states, a list of rows linking onward.
 */
export function DecisionsView({ modelId, orgId, userId, orgSlug, modelSlug, canCreate, prefill, designerAvailable = false, designerUnavailable = null }: DecisionsViewProps) {
  const { status, decisions } = useDecisions(modelId);
  // An unfinished decision kept on this device opens the form, so typed work is never hidden behind the button.
  const [hasKeptDraft] = useState(() => userId !== null && loadDecisionFormDraft(localStorage, decisionFormDraftKey(orgId, userId, `decisions-${modelId}`), clockNow()) !== null);
  const { mine, setMine } = useWhoFilter();
  // Mine: decisions this person owns (the same meaning My work used).
  const standalone = decisions.filter((d) => d.project_id === null && (!mine || (userId !== null && d.owner_id === userId)));

  return (
    <div className={layoutStyles.page}>
      {canCreate && userId !== null && (
        <StartPanel title="Start a decision" defaultOpen={prefill != null || hasKeptDraft}>
          <StartDecisionForm
            orgId={orgId}
            modelId={modelId}
            userId={userId}
            orgSlug={orgSlug}
            modelSlug={modelSlug}
            draftScope={`decisions-${modelId}`}
            designerAvailable={designerAvailable}
            designerUnavailable={designerUnavailable}
            prefill={{
              title: prefill?.title ?? '',
              statement: prefill?.statement ?? '',
              links: prefill ? prefill.linkedElements.map((el) => ({ elementId: el.id, name: el.name })) : [],
              ...(prefill && prefill.sourceFindingKey !== '' ? { sourceFindingKey: prefill.sourceFindingKey } : {}),
            }}
          />
        </StartPanel>
      )}

      <Text as="h2" size="lg">
        Decisions not part of a project
      </Text>
      <Text as="p" tone="muted" size="sm">
        A decision that belongs to a project is shown on that project, not here.
      </Text>
      {userId !== null && <MineToggle mine={mine} onChange={setMine} what="decisions" />}
      {status === 'loading' && <Loading />}
      {standalone.length === 0 && status !== 'loading' && <EmptyState>{mine ? 'None of these decisions are yours.' : `No decisions yet. ${canCreate ? 'Start one above.' : 'Nobody has started one.'}`}</EmptyState>}
      {groupDecisionsList(standalone).map((section) => (
        <CollapsibleSection key={section.key} title={section.title} meta={`(${String(section.decisions.length)})`} defaultOpen={section.defaultOpen}>
          <ul className={styles.list}>
            {section.decisions.map((decision) => (
              <DecisionRowItem key={decision.id} decision={decision} orgSlug={orgSlug} modelSlug={modelSlug} />
            ))}
          </ul>
        </CollapsibleSection>
      ))}
    </div>
  );
}

function DecisionRowItem({ decision, orgSlug, modelSlug }: { decision: DecisionRow; orgSlug: string; modelSlug: string }) {
  return (
    <li className={styles.row}>
      <div className={styles.rowText}>
        <Text as="span" size="lg">
          {decision.title}
        </Text>
        {decision.statement !== '' && (
          <Text as="p" tone="muted" size="sm">
            {decision.statement}
          </Text>
        )}
        <div className={styles.rowMeta}>
          <Chip tone={decisionStatusTone(decision.status)}>{decisionStatusLabel(decision.status)}</Chip>
          {decision.needed_by !== null && (
            <Text as="span" tone="faint" size="xs">
              Needed by: {decision.needed_by}
            </Text>
          )}
        </div>
      </div>
      <LinkButton to={`/o/${orgSlug}/m/${modelSlug}/decisions/${decision.id}`} variant="secondary" className={styles.rowAction}>
        Open →
      </LinkButton>
    </li>
  );
}
