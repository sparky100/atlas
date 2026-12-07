import { useState, type ReactNode } from 'react';
import type { UUID } from '../../contracts/delta';
import { Button } from '../components/Button/Button';
import { Chip } from '../components/Chip/Chip';
import { CollapsibleSection } from '../components/CollapsibleSection/CollapsibleSection';
import { Panel } from '../components/Panel/Panel';
import { Text } from '../components/Text/Text';
import { SystemFacts } from '../decisions/DecisionContextPanel';
import { otherSupporterWord } from '../decisions/whereThingsStand';
import { usePictureToggle, useWhereThingsStand } from '../decisions/useWhereThingsStand';
import { ProjectDiagram } from '../projects/ProjectDiagram';
import styles from '../decisions/DecisionContextPanel.module.css';

export interface CapabilitySupportPanelProps {
  modelId: UUID;
  mainHeadCommitId: string | null;
  capability: { id: UUID; name: string };
  base: string;
  /** Whether this person can add a link (shows the "Add a supporting system" pointer). */
  canAdd: boolean;
}

/**
 * "Supporting systems" on a capability page: the same picture and facts as "Where things stand today" on a decision
 * page, for this one capability. Sits under "What needs attention", never above it. Read-only, no AI, no cost; what
 * is not recorded is said in words.
 */
export function CapabilitySupportPanel({ modelId, mainHeadCommitId, capability, base, canAdd }: CapabilitySupportPanelProps) {
  const [open, setOpen] = useState(true);
  const { showPicture, toggle } = usePictureToggle();
  const { data, isPending, isError, refetch } = useWhereThingsStand(modelId, mainHeadCommitId, [capability.id], open);
  const now = new Date();
  const entry = data?.capabilities.find((c) => c.id === capability.id);
  const picture = data?.diagram.find((d) => d.id === capability.id);
  const meta = entry === undefined ? undefined : `(${String(entry.systems.length)} active today)`;

  let body: ReactNode;
  if (isError) {
    body = (
      <>
        <Text as="p" tone="muted">We couldn&rsquo;t read the live model just now. The rest of the page is unaffected.</Text>
        <div><Button variant="secondary" type="button" onClick={() => { void refetch(); }}>Try again</Button></div>
      </>
    );
  } else if (isPending || !data || entry === undefined) {
    body = <Text as="p" tone="muted">Reading the live model…</Text>;
  } else if (entry.systems.length === 0 && entry.otherSupporters.length === 0) {
    body = (
      <>
        <div data-testid="support-gap">
          <Text as="p">
            No supporting system is recorded for {capability.name}. <Chip tone="warn">Visible gap</Chip>
          </Text>
        </div>
        <Text as="p" size="sm" tone="muted">Add the system that meets this need, or start a project to find one.</Text>
        {canAdd && <div><a href="#relationships">Add a supporting system under Relationships</a></div>}
      </>
    );
  } else if (entry.systems.length === 0) {
    body = (
      <>
        <Text as="p">No active supporting system today.</Text>
        <Text as="p" size="sm" tone="muted">{entry.otherSupporters.map(otherSupporterWord).join('; ')}.</Text>
        {canAdd && <div><a href="#relationships">Add another supporting system under Relationships</a></div>}
      </>
    );
  } else {
    body = (
      <>
        <Text as="p" size="sm" tone="muted">Read from the live model as it is now. Nothing here is inferred or written by AI.</Text>
        <div className={styles.controls}>
          <Button variant="secondary" type="button" aria-pressed={showPicture} onClick={toggle}>{showPicture ? 'Hide picture' : 'Show picture'}</Button>
        </div>
        {showPicture && picture !== undefined && (
          <ProjectDiagram
            capability={capability}
            column={{ ...picture.today, title: `${capability.name} today` }}
            scopeSystemIds={data.scopeByCapability.get(capability.id) ?? new Set()}
            base={base}
            variant="decision"
          />
        )}
        {entry.systems.filter((s) => s.inScope).map((s) => <SystemFacts key={s.id} system={s} base={base} now={now} />)}
        {entry.otherSupporters.length > 0 && (
          <Text as="p" size="sm" tone="muted">Also recorded: {entry.otherSupporters.map(otherSupporterWord).join('; ')}.</Text>
        )}
        <Text as="p" size="sm" tone="muted">Atlas cannot see capacity or data fit. A person should confirm before relying on this.</Text>
      </>
    );
  }

  return (
    <Panel data-testid="capability-support">
      <CollapsibleSection title="Supporting systems" meta={meta} open={open} onOpenChange={setOpen}>
        <div className={styles.body}>{body}</div>
      </CollapsibleSection>
    </Panel>
  );
}
