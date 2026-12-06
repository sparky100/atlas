import { Link } from 'react-router';
import { Panel } from '../components/Panel/Panel';
import { Text } from '../components/Text/Text';
import { LinkButton } from '../components/Button/LinkButton';
import { bandAction, type CapabilityProblem } from './capabilityProblems';
import styles from './CapabilityProblemsBand.module.css';

const MAX_SHOWN = 3;

export interface CapabilityProblemsBandProps {
  problems: readonly CapabilityProblem[];
  /** Where a system named in an item opens. */
  systemHref: (systemId: string) => string;
  /** "Start a project" / "Propose a project" link with this capability as scope; `null` when this role may not start one. */
  startProjectHref: string | null;
  startProjectLabel: string;
  /** "Start as a decision instead", for a poor fit; `null` when this role may not start a decision or the band is not about a poor fit. */
  startDecisionHref?: string | null;
  /** The Fill in walk, for a band that is only missing facts; `null` when this role may not edit. */
  fillInHref: string | null;
}

/**
 * "What needs attention": at the top of a capability page, only when there is something to say. One plain sentence per
 * problem, then one visible button whose label follows the problem. A viewer sees the band and who can act.
 */
export function CapabilityProblemsBand({ problems, systemHref, startProjectHref, startProjectLabel, startDecisionHref = null, fillInHref }: CapabilityProblemsBandProps) {
  const action = bandAction(problems);
  if (action === null) return null;
  const shown = problems.slice(0, MAX_SHOWN);
  const more = problems.length - shown.length;
  return (
    <Panel data-testid="capability-problems">
      <Text as="h2" size="lg">
        What needs attention
      </Text>
      <ul className={styles.list}>
        {shown.map((p, i) => (
          <li key={`${p.kind}-${p.systemId ?? 'none'}-${String(i)}`}>
            <Text as="span">
              {p.systemId !== null ? <ProblemText problem={p} systemHref={systemHref} /> : p.text}
            </Text>
            {p.reason !== null && (
              <Text as="span" tone="muted" size="sm">
                {' '}
                &ldquo;{p.reason}&rdquo;
              </Text>
            )}
            {p.kind === 'poor-fit' && p.reason === null && p.text.endsWith('Fix this?') && (
              <Text as="span" tone="muted" size="sm">
                {' '}
                Rated poor. No reason is recorded yet; add it under Relationships.
              </Text>
            )}
          </li>
        ))}
      </ul>
      {more > 0 && (
        <Text as="p" tone="muted" size="sm">
          {more} more
        </Text>
      )}
      {action === 'fill-in' && fillInHref !== null && <LinkButton to={fillInHref}>Fill in what is missing</LinkButton>}
      {action !== 'fill-in' && (() => {
        const primaryIsDecision = action === 'decision';
        const primaryHref = primaryIsDecision ? startDecisionHref : (startProjectHref ?? startDecisionHref);
        const primaryLabel = primaryIsDecision ? 'Decide the replacement' : startProjectHref !== null ? startProjectLabel : 'Start a decision';
        const secondaryHref = primaryIsDecision ? startProjectHref : startDecisionHref;
        const secondaryLabel = primaryIsDecision ? 'Start a project instead' : 'Start as a decision instead';
        const problemCount = problems.filter((p) => p.kind === 'support-ended' || p.kind === 'poor-fit' || p.kind === 'no-supporter').length;
        if (primaryHref === null) {
          return (
            <Text as="p" tone="muted" size="sm">
              A contributor, architect or owner can start work from here.
            </Text>
          );
        }
        return (
          <div className={styles.actions}>
            <LinkButton to={primaryHref}>{primaryLabel}</LinkButton>
            {secondaryHref !== null && <Link to={secondaryHref}>{secondaryLabel}</Link>}
            {problemCount > 1 && (
              <Text as="span" tone="muted" size="sm">
                Covers {problemCount} problems.
              </Text>
            )}
          </div>
        );
      })()}
    </Panel>
  );
}

/** The sentence with the system's name as a link, so the person can open it from the problem. */
function ProblemText({ problem, systemHref }: { problem: CapabilityProblem; systemHref: (systemId: string) => string }) {
  if (problem.systemId === null || problem.systemName === null) return <>{problem.text}</>;
  const at = problem.text.indexOf(problem.systemName);
  if (at < 0) return <>{problem.text}</>;
  return (
    <>
      {problem.text.slice(0, at)}
      <Link to={systemHref(problem.systemId)}>{problem.systemName}</Link>
      {problem.text.slice(at + problem.systemName.length)}
    </>
  );
}
