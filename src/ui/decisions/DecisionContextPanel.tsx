import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { UUID } from '../../contracts/delta';
import type { GoalCapabilityRow, GoalRow } from '../../contracts/goals';
import { goalTitlesServedBy } from '../../engine/decisionDigest/relatedContext';
import { Button } from '../components/Button/Button';
import { Chip } from '../components/Chip/Chip';
import { CollapsibleSection } from '../components/CollapsibleSection/CollapsibleSection';
import { Panel } from '../components/Panel/Panel';
import { Text } from '../components/Text/Text';
import { ProjectDiagram } from '../projects/ProjectDiagram';
import { openWorkKindWord, openWorkStatusLabel, withoutShownWork } from './openWorkTouching';
import { useOpenWork, type WorkState } from './useOpenWork';
import { usePictureToggle, useWhereThingsStand } from './useWhereThingsStand';
import { fitWord, otherSupporterWord, standMonthYear, type StandCapability, type StandSystem } from './whereThingsStand';
import styles from './DecisionContextPanel.module.css';

export interface DecisionContextPanelProps {
  modelId: UUID;
  mainHeadCommitId: string | null;
  /** The capabilities and systems the decision concerns (element ids). */
  concernIds: readonly UUID[];
  base: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** This decision, the project it sits in, and the changes that are its own options: not listed as "already under way". */
  decisionId: UUID;
  projectId: UUID | null;
  ownBranchIds: readonly UUID[];
  /** The model's goals, read once by the page; `null` while they load. */
  goals: { goals: readonly GoalRow[]; links: readonly GoalCapabilityRow[] } | null;
}

function Row({ label, children, missing = false }: { label: string; children: ReactNode; missing?: boolean }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className={missing ? styles.notRecorded : undefined}>{children}</dd>
    </>
  );
}

function WorkList({ work, base, emptyText = 'None found' }: { work: WorkState; base: string; emptyText?: string }) {
  if (work === 'loading') return <>Checking…</>;
  if (work === 'failed') return <>Could not check just now.</>;
  if (work.length === 0) return <>{emptyText}</>;
  const segment = { project: 'projects', decision: 'decisions', change: 'changes' } as const;
  const list = (
    <>
      {work.map((w) => {
        const status = openWorkStatusLabel(w.kind, w.status);
        return (
          <div key={`${w.kind}:${w.id}`}>
            {openWorkKindWord(w.kind)}: <Link to={`${base}/${segment[w.kind]}/${w.id}`}>{w.title}</Link>
            {status !== '' && (
              <Text as="span" tone="muted" size="sm">{` · ${status}`}</Text>
            )}
          </div>
        );
      })}
    </>
  );
  // A long list is one line with the full list a press away, so it never pushes the options down the page.
  if (work.length <= 3) return list;
  const count = (kind: 'project' | 'decision' | 'change') => work.filter((w) => w.kind === kind).length;
  const parts = ([['project', 'project', 'projects'], ['decision', 'decision', 'decisions'], ['change', 'change', 'changes']] as const).flatMap(([kind, one, many]) => count(kind) === 0 ? [] : [`${String(count(kind))} ${count(kind) === 1 ? one : many}`]);
  return (
    <details>
      <summary><b>{work.length} items</b> touch this: {parts.join(', ')}</summary>
      {list}
    </details>
  );
}

/** Work already named on the capability above is not repeated under each system. */

/** `work` is given only by the decision page; the capability page shows the same facts without it. */
export function SystemFacts({ system, base, now, work, alreadyShown }: { system: StandSystem; base: string; now: Date; work?: WorkState; alreadyShown?: WorkState }) {
  const ended = system.plannedEnd !== null && system.plannedEnd.getTime() <= now.getTime();
  const shownWork = work === undefined ? undefined : withoutShownWork(work, alreadyShown);
  const onlyAbove = shownWork !== undefined && work !== undefined && Array.isArray(work) && Array.isArray(shownWork) && work.length > 0 && shownWork.length === 0;
  return (
    <div className={styles.system} data-testid="stand-system">
      <Text as="h4" size="md">
        <Link to={`${base}/e/${system.id}`}>{system.name}</Link>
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
        {shownWork !== undefined && <Row label="Other open work"><WorkList work={shownWork} base={base} emptyText={onlyAbove ? 'None besides the work above' : 'None found'} /></Row>}
      </dl>
    </div>
  );
}

function CapabilityBlock({ capability, base, now, showOthers, workOf, goalsServed, children }: { capability: StandCapability; base: string; now: Date; showOthers: boolean; workOf: (id: UUID) => WorkState; goalsServed: string[] | null; children?: ReactNode }) {
  const shown = capability.systems.filter((s) => s.inScope || showOthers);
  // Work named here is not repeated under each system below.
  const capabilityWork = workOf(capability.id);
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
        <Row label="Supported by" missing={shown.length === 0 && capability.otherSupporters.length === 0}>
          {shown.length > 0
            ? shown.map((s) => s.name).join(', ')
            : capability.otherSupporters.length > 0
              ? `No active system today; ${capability.otherSupporters.map(otherSupporterWord).join('; ')}`
              : 'No system recorded'}
        </Row>
        {capability.otherSupporters.length > 0 && shown.length > 0 && (
          <Row label="Planned or ended">{capability.otherSupporters.map(otherSupporterWord).join('; ')}</Row>
        )}
        <Row label="Goals served" missing={goalsServed !== null && goalsServed.length === 0}>
          {goalsServed === null ? 'Checking…' : goalsServed.length === 0 ? 'No goal is linked to this capability' : goalsServed.join('; ')}
        </Row>
        <Row label="Already open"><WorkList work={capabilityWork} base={base} /></Row>
        <Row label="Not recorded" missing>{capability.notRecorded.length === 0 ? 'Nothing important is missing' : capability.notRecorded.join('; ')}</Row>
      </dl>
      {shown.map((s) => <SystemFacts key={s.id} system={s} base={base} now={now} work={workOf(s.id)} alreadyShown={capabilityWork} />)}
    </section>
  );
}

/**
 * Where things stand today: what the live model already records about what this decision concerns,
 * as a picture and plain facts, so nobody leaves the page to find it. Read-only, no AI, no cost.
 * "Not recorded" is said in words, never left blank.
 */
export function DecisionContextPanel({ modelId, mainHeadCommitId, concernIds, base, open, onOpenChange, decisionId, projectId, ownBranchIds, goals }: DecisionContextPanelProps) {
  const { showPicture, toggle } = usePictureToggle();
  const [showAllOthers, setShowAllOthers] = useState(false);
  const { data, isPending, isError, refetch } = useWhereThingsStand(modelId, mainHeadCommitId, concernIds, open);
  const shownIds = data === undefined || data === null ? [] : [...new Set([...data.capabilities.map((c) => c.id), ...data.capabilities.flatMap((c) => c.systems.map((x) => x.id))])].sort();
  const workOf = useOpenWork({ modelId, mainHeadCommitId, decisionId, projectId, ownBranchIds, shownIds, enabled: open });
  const now = new Date();
  const meta = concernIds.length === 0 ? undefined : data ? `(${String(data.capabilities.length)} ${data.capabilities.length === 1 ? 'capability' : 'capabilities'}, ${String(new Set(data.capabilities.flatMap((c) => c.systems.filter((s) => s.inScope).map((s) => s.id))).size)} in scope)` : undefined;

  let body: ReactNode;
  if (concernIds.length === 0) {
    body = <Text as="p" tone="muted">No capability or system is linked to this decision, so there is nothing to show yet. Add one under Scope; this panel and the estate check both read it.</Text>;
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
    body = <Text as="p" tone="muted">{data.unresolved > 0 ? 'Something in the scope is no longer in the live model.' : 'Nothing to show.'}</Text>;
  } else {
    const othersCount = data.capabilities.reduce((n, c) => n + c.systems.filter((s) => !s.inScope).length, 0);
    body = (
      <>
        <Text as="p" size="sm" tone="muted">Read from the live model as it is now. Nothing here is inferred or written by AI.</Text>
        <div className={styles.controls}>
          <Button variant="secondary" type="button" aria-pressed={showPicture} onClick={toggle}>
            {showPicture ? 'Hide picture' : 'Show picture'}
          </Button>
          {othersCount > 0 && (
            <Button variant="secondary" type="button" aria-pressed={showAllOthers} onClick={() => { setShowAllOthers((v) => !v); }}>
              {showAllOthers ? 'Only systems this decision names' : `Show other systems for these capabilities (${String(othersCount)})`}
            </Button>
          )}
        </div>
        {data.systemsWithoutCapability.map((s) => (
          <div key={s.id} data-testid="stand-gap">
            <Text as="p">
              <Link to={`${base}/e/${s.id}`}>{s.name}</Link> is linked, but it supports no capability, so Atlas cannot say what it is for. <Chip tone="warn">Visible gap</Chip>
            </Text>
          </div>
        ))}
        {data.capabilities.map((capability) => {
          const picture = data.diagram.find((d) => d.id === capability.id);
          return (
            <CapabilityBlock key={capability.id} capability={capability} base={base} now={now} showOthers={showAllOthers} workOf={workOf} goalsServed={goals === null ? null : goalTitlesServedBy([capability.id], goals.goals.filter((g) => g.status === 'active'), goals.links)}>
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
