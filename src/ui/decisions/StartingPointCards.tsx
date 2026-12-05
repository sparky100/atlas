import type { ReactNode } from 'react';
import { Button } from '../components/Button/Button';
import { Chip } from '../components/Chip/Chip';
import { Text } from '../components/Text/Text';
import { EstateReading } from './EstateReading';
import { CANNOT_SEE_LINE } from './estateUncertainty';
import type { OptionSuggestion } from './optionSuggestions';
import styles from './DecisionView.module.css';

/**
 * What a person does with a starting point. On a decision already started it
 * is added to the comparison with one button. On the start form nothing exists
 * yet, so it is ticked to be added when the decision starts.
 */
export type StartingPointAction =
  | { kind: 'add'; onAdd: (suggestion: OptionSuggestion) => void }
  | { kind: 'include'; included: ReadonlySet<string>; onToggle: (suggestion: OptionSuggestion) => void };

/**
 * The no-AI starting points, laid out as columns like the Designer's options,
 * with their source said on each and the standing caveat said once above
 * (the one place for the start form, the project box and the decision page).
 * A person adds, edits or ignores them; none removes an option.
 */
export function StartingPointCards({ suggestions, action, children }: { suggestions: readonly OptionSuggestion[]; action: StartingPointAction; children?: ReactNode }) {
  return (
    <div data-testid="option-suggestions">
      <Text as="p" size="sm" tone="muted">
        <strong>Starting points</strong>, read from what Atlas holds (no AI).{' '}
        {action.kind === 'add' ? 'Nothing here is saved until you add it, and you can change it or ignore it.' : 'Tick the ones to add when you start the decision. Nothing is saved until then, and you can change them afterwards.'} {CANNOT_SEE_LINE}
      </Text>
      <ul className={styles.suggestionList}>
        {suggestions.map((suggestion) => (
          <li key={suggestion.title} className={styles.suggestionCard}>
            <Chip tone="neutral">Starting point</Chip>
            <Text as="span" size="md" className={styles.suggestionTitle}>
              {suggestion.title}
            </Text>
            <Text as="span" size="sm">
              {suggestion.reason}
            </Text>
            <EstateReading reading={suggestion.reading} standingLine={false} />
            {action.kind === 'add' ? (
              <Button
                variant="secondary"
                onClick={() => {
                  action.onAdd(suggestion);
                }}
              >
                Add to comparison
              </Button>
            ) : (
              <label>
                <input
                  type="checkbox"
                  checked={action.included.has(suggestion.title)}
                  onChange={() => {
                    action.onToggle(suggestion);
                  }}
                />{' '}
                <Text as="span" size="sm">Add when I start</Text>
              </label>
            )}
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}
