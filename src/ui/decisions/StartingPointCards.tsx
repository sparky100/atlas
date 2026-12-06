import type { ReactNode } from 'react';
import { Button } from '../components/Button/Button';
import { Chip } from '../components/Chip/Chip';
import { Text } from '../components/Text/Text';
import { EstateReading } from './EstateReading';
import { CANNOT_SEE_LINE } from './estateUncertainty';
import type { OptionSuggestion } from './optionSuggestions';
import styles from './DecisionView.module.css';

/**
 * What a person does with a starting point: one press adds it as an option
 * (its kind and name come from the starting point), and the card then says it
 * is included, with Undo. The same on the start form, the project box and a
 * started decision. They differ only in what is true about saving: on a
 * started decision the option is saved at once; on the start form nothing is
 * saved until the decision starts.
 */
export interface StartingPointAction {
  /** True when this starting point is already an option (or will be, on the start form). */
  isIncluded: (suggestion: OptionSuggestion) => boolean;
  onAdd: (suggestion: OptionSuggestion) => void;
  /** Takes it out again; absent when the person may not remove it, so no Undo is shown. */
  onUndo?: (suggestion: OptionSuggestion) => void;
  /** True on a started decision (saved when added); false on the start form (saved when the decision starts). */
  savedWhenAdded: boolean;
  /** Disables the buttons while a save is under way. */
  busy?: boolean;
}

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
        {action.savedWhenAdded ? 'Press Add to comparison to include one as an option; it is saved at once, and you can change it afterwards.' : 'Press Add to comparison to include one as an option. Nothing is saved until you start the decision, and you can change them afterwards.'} {CANNOT_SEE_LINE}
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
            {action.isIncluded(suggestion) ? (
              <div role="status" className={styles.suggestionIncluded} data-testid="starting-point-included">
                <Chip tone="neutral">Included as an option</Chip>
                <Text as="span" size="sm" tone="muted">
                  {action.savedWhenAdded ? 'Saved on this decision.' : 'Added when you start the decision.'}
                </Text>
                {action.onUndo !== undefined && (
                  <Button
                    variant="ghost"
                    disabled={action.busy === true}
                    onClick={() => {
                      action.onUndo?.(suggestion);
                    }}
                  >
                    Undo
                  </Button>
                )}
              </div>
            ) : (
              <Button
                variant="secondary"
                disabled={action.busy === true}
                onClick={() => {
                  action.onAdd(suggestion);
                }}
              >
                Add to comparison
              </Button>
            )}
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}
