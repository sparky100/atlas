import { Button } from '../components/Button/Button';
import styles from './DecisionView.module.css';
import { Text } from '../components/Text/Text';
import type { DecisionNextStep } from './decisionNextStep';

export interface DecisionNextStepCardProps {
  step: DecisionNextStep;
  onAction: () => void;
  busy: boolean;
  /** Names of the people the handoff went to, once it has been sent. */
  askedNames: readonly string[] | null;
  error: string | null;
  showSecondOpinion?: boolean;
  /** Starts the Challenger's second opinion (the page also scrolls to it). */
  onSecondOpinion?: () => void;
}

/** "What to do next" at the top of a decision: one sentence, one button, for the role of whoever is looking. */
export function DecisionNextStepCard({ step, onAction, busy, askedNames, error, showSecondOpinion = false, onSecondOpinion }: DecisionNextStepCardProps) {
  const asked = step.action === 'ask-to-choose' && askedNames !== null;
  return (
    <div className={styles.nextStep} data-testid="decision-next-step">
      <Text as="span" size="sm"><strong>What to do next: {step.title}.</strong>{' '}</Text>
      <Text as="span" size="sm" tone="muted">
        {asked ? `Asked ${askedNames.length > 0 ? askedNames.join(', ') : 'the owners and architects'} to choose. Your request is in the comments below.` : step.body}
      </Text>
      {step.actionLabel !== null && !asked && (
        <Button variant="primary" disabled={busy} onClick={onAction}>
          {step.actionLabel}
        </Button>
      )}
      {showSecondOpinion && onSecondOpinion !== undefined && (
        <Button variant="secondary" onClick={onSecondOpinion}>Ask the Challenger for a second opinion (AI)</Button>
      )}
      {error !== null && <Text as="p">{error}</Text>}
    </div>
  );
}
