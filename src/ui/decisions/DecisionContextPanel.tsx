import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { UUID } from '../../contracts/delta';
import { loadProjectHeads } from '../../db/projectHeads';
import { Button } from '../components/Button/Button';
import { Chip } from '../components/Chip/Chip';
import { CollapsibleSection } from '../components/CollapsibleSection/CollapsibleSection';
import { Panel } from '../components/Panel/Panel';
import { Text } from '../components/Text/Text';
import { useIsNarrowViewport } from '../landscape/useIsNarrowViewport';
import { ProjectDiagram } from '../projects/ProjectDiagram';
import { supabase } from '../supabaseClient';
import { buildWhereThingsStand, fitWord, standMonthYear, type StandCapability, type StandSystem } from './whereThingsStand';
import styles from './DecisionContextPanel.module.css';

export interface DecisionContextPanelProps {
  modelId: UUID;
  mainHeadCommitId: string | null;
  /** The capabilities and systems the decision concerns (element ids). */
  concernIds: readonly UUID[];
  base: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const NARROW_PX = 600;

function Row({ label, children, missing = false }: { label: string; children: ReactNode; missing?: boolean }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className={missing ? styles.notRecorded : undefined}>{children}</dd>
    </>
  );
}

function SystemFacts({ system, base, now }: { system: StandSystem; base: string; now: Date }) {
  const ended = system.plannedEnd !== null && system.plannedEnd.getTime() <= now.getTime();
  return (
    <div className={styles.system} data-testid="stand-system">
      <Text as="h4" size="md">
        <Link to={`${base}/e/${system.id}`}>{system.name}</Link> {system.check && <Chip tone="warn">Check before relying on it</Chip>}
        {!system.inScope && <Text as="span" size="sm" tone="muted"> (not named by this decision)</Text>}
      </Text>
      <dl className={styles.facts}>
        <Row label="Fit for this capability" missing={system.fit === null}>
          {system.fit === null ? 'Not rated' : `${fitWord(system.fit)}${system.fitNote !== '' ? `: ${system.fitNote}` : ''}`}
        </Row>
        <Row label="Criticality" missing={system.criticality === null}>{system.criticality === null ? 'Not set' : system.criticality.charAt(0).toUpperCase() + system.criticality.slice(1)}</Row>
        <Row label="Support" missing={system.plannedEnd === null}>
          {system.plannedEnd === null ? 'No end of support recorded' : `${ended ? 'Ended' : 'Ends'} ${standMonthYear(system.plannedEnd)}`}
        </Row>
        <Row label="Owner" missing={system.owners.length === 0}>{system.owners.length === 0 ? 'No owner recorded' : system.owners.join(', ')}</Row>
        <Row label="Also supports">
          {system.alsoSupports.length === 0 ? 'Nothing else' : system.alsoSupports.map((c, i) => <span key={c.id}>{i > 0 ? ', ' : ''}<Link to={`${base}/e/${c.id}`}>{c.name}</Link></span>)}
        </Row>
      </dl>
    </div>
  );
}

function CapabilityBlock({ capability, base, now, showOthers, children }: { capability: StandCapability; base: string; now: Date; showOthers: boolean; children?: ReactNode }) {
  const shown = capability.systems.filter((s) => s.inScope || showOthers);
  return (
    <section className={styles.capability} aria-label={capability.name} data-testid="stand-capability">
      <Text as="h3" size="md">
        <Link to={`${base}/e/${capability.id}`}>{capability.name}</Link> <Chip tone="neutral">Capability</Chip>
      </Text>
      {children}
      <dl className={styles.facts}>
        <Row label="Problems recorded" missing={capability.problems.length === 0}>
          {capability.problems.length === 0 ? 'None recorded' : capability.problems.map((p) => <div key={`${p.kind}:${p.systemId ?? ''}`}>{p.text}{p.reason !== null ? ` “${p.reason}”` : ''}</div>)}
        </Row>
        <Row label="Supported by" missing={shown.length === 0}>{shown.length === 0 ? 'No system recorded' : shown.map((s) => s.name).join(', ')}</Row>
        <Row label="Not recorded" missing>{capability.notRecorded.length === 0 ? 'Nothing important is missing' : capability.notRecorded.join('; ')}</Row>
      </dl>
      {shown.map((s) => <SystemFacts key={s.id} system={s} base={base} now={now} />)}
    </section>
  );
}

/**
 * Where things stand today: what the live model already records about what this decision concerns,
 * as a picture and plain facts, so nobody leaves the page to find it. Read-only, no AI, no cost.
 * "Not recorded" is said in words, never left blank.
 */
export function DecisionContextPanel({ modelId, mainHeadCommitId, concernIds, base, open, onOpenChange }: DecisionContextPanelProps) {
  const narrow = useIsNarrowViewport(NARROW_PX);
  const [pictureChoice, setPictureChoice] = useState<boolean | null>(null);
  const [showAllOthers, setShowAllOthers] = useState(false);
  const showPicture = pictureChoice ?? !narrow;
  const key = concernIds.join(',');
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['decisionContext', modelId, mainHeadCommitId, key],
    enabled: open && mainHeadCommitId !== null && concernIds.length > 0,
    queryFn: async () => {
      if (mainHeadCommitId === null) return null;
      const heads = await loadProjectHeads(supabase, modelId, mainHeadCommitId, []);
      return buildWhereThingsStand(heads.today, concernIds, new Date());
    },
  });
  const now = new Date();
  const meta = concernIds.length === 0 ? undefined : data ? `(${String(data.capabilities.length)} ${data.capabilities.length === 1 ? 'capability' : 'capabilities'}, ${String(new Set(data.capabilities.flatMap((c) => c.systems.filter((s) => s.inScope).map((s) => s.id))).size)} in scope)` : undefined;

  let body: ReactNode;
  if (concernIds.length === 0) {
    body = <Text as="p" tone="muted">No capability or system is linked to this decision, so there is nothing to show yet. Add one under Concerns; this panel and the estate check both read it.</Text>;
  } else if (isError) {
    body = (
      <>
        <Text as="p" tone="muted">We couldn&rsquo;t read the live model just now. The decision itself is unaffected.</Text>
        <div><Button variant="secondary" type="button" onClick={() => { void refetch(); }}>Try again</Button></div>
      </>
    );
  } else if (isPending || !data) {
    body = <Text as="p" tone="muted">Reading the live model…</Text>;
  } else if (data.capabilities.length === 0 && data.systemsWithoutCapability.length === 0) {
    body = <Text as="p" tone="muted">{data.unresolved > 0 ? 'What this decision concerns is no longer in the live model.' : 'Nothing to show.'}</Text>;
  } else {
    const othersCount = data.capabilities.reduce((n, c) => n + c.systems.filter((s) => !s.inScope).length, 0);
    body = (
      <>
        <Text as="p" size="sm" tone="muted">Read from the live model as it is now. Nothing here is inferred or written by AI.</Text>
        <div className={styles.controls}>
          <Button variant="secondary" type="button" aria-pressed={showPicture} onClick={() => { setPictureChoice(!showPicture); }}>
            {showPicture ? 'Hide picture' : 'Show picture'}
          </Button>
          {othersCount > 0 && (
            <Button variant="secondary" type="button" aria-pressed={showAllOthers} onClick={() => { setShowAllOthers((v) => !v); }}>
              {showAllOthers ? 'Only systems this decision names' : `Show other systems for these capabilities (${String(othersCount)})`}
            </Button>
          )}
        </div>
        {data.systemsWithoutCapability.map((s) => (
          <Text as="p" key={s.id} data-testid="stand-gap">
            <Link to={`${base}/e/${s.id}`}>{s.name}</Link> is linked, but it supports no capability, so Atlas cannot say what it is for. <Chip tone="warn">Visible gap</Chip>
          </Text>
        ))}
        {data.capabilities.map((capability) => {
          const picture = data.diagram.find((d) => d.id === capability.id);
          return (
            <CapabilityBlock key={capability.id} capability={capability} base={base} now={now} showOthers={showAllOthers}>
              {showPicture && picture !== undefined && (
                <ProjectDiagram
                  capability={{ id: capability.id, name: capability.name }}
                  column={{ ...picture.today, title: `${capability.name} today` }}
                  scopeSystemIds={data.scopeByCapability.get(capability.id) ?? new Set()}
                  base={base}
                  variant="decision"
                  includeOthers={showAllOthers}
                />
              )}
            </CapabilityBlock>
          );
        })}
        <Text as="p" size="sm" tone="muted">Atlas cannot see capacity or data fit. A person should confirm before choosing an option.</Text>
      </>
    );
  }

  return (
    <Panel data-testid="decision-context">
      <CollapsibleSection title="Where things stand today" meta={meta} open={open} onOpenChange={onOpenChange}>
        <div className={styles.body}>{body}</div>
      </CollapsibleSection>
    </Panel>
  );
}
