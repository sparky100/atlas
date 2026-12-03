import { Link } from 'react-router';
import { Text } from '../components/Text/Text';
import { MIN_PROBLEM_CHARS } from './useProblemCapabilities';
import { problemHandoffHref, suggestWorkKind, type WorkKind } from './workKind';

export interface WorkKindHintProps {
  /** The form the person is in. Nothing is shown when the suggestion agrees with it. */
  current: WorkKind;
  problem: string;
  elements: readonly { elementId: string; name: string; elementType?: string }[];
  /** `/o/<org>/m/<model>` */
  base: string;
}

/** Under the problem box: only when the words point to the other kind of work, say so and offer to carry the problem over. Never blocks the form. */
export function WorkKindHint({ current, problem, elements, base }: WorkKindHintProps) {
  if (problem.trim().length < MIN_PROBLEM_CHARS) return null;
  const suggestion = suggestWorkKind(problem, elements.filter((e) => e.elementType === 'capability').length);
  if (suggestion.kind === current) return null;
  const label = suggestion.kind === 'decision' ? 'Start a decision with this problem' : 'Start a project with this problem';
  return (
    <div data-testid="work-kind-hint">
      <Text as="p" size="sm" tone="muted">
        Suggested: {suggestion.kind === 'decision' ? 'a decision' : 'a project'}. {suggestion.reason}{' '}
        <Link to={problemHandoffHref(base, suggestion.kind, problem, elements)}>{label}</Link>
      </Text>
    </div>
  );
}
