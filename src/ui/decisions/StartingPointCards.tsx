import type { ReactNode } from 'react';
import { Button } from '../components/Button/Button';
import { Chip } from '../components/Chip/Chip';
import { Text } from '../components/Text/Text';
import { EstateReading } from './EstateReading';
import type { OptionSuggestion } from './optionSuggestions';
import styles from './DecisionView.module.css';

/** What one starting point's card is showing right now. */
export type StartingPointState =
  /** Nothing stands for it yet: one press adds it as an option. */
  | 'available'
  /** This visit pressed Add, and the option is in the comparison: Undo can take it out again. */
  | 'added'
  /** An option of the same idea already exists (an exact name, or Buy/Build which are one idea each): nothing to add. */
  | 'covered';

/**
 * What a person does with a starting point: one press adds it as an option
 * (its kind and name come from the starting point) and says so, with Undo
 * while it is still this visit's press. The same on the start form, the
 * project box and a started decision; they differ only in what is true about
 * saving — on a started decision the option is saved at once, on the start
 * form nothing is saved until the decision starts.
 */
export interface StartingPointAction {
  stateOf: (suggestion: OptionSuggestion) => StartingPointState;
  onAdd: (suggestion: OptionSuggestion) => void;
  /** Takes it out again; shown only when `canUndo` says this press can still be undone. */
  onUndo?: (suggestion: OptionSuggestion) => void;
  canUndo?: (suggestion: OptionSuggestion) => boolean;
  /** Adds every one of these (those still available) in one press. Offered only when two or more are available. */
  onAddAll?: (suggestions: readonly OptionSuggestion[]) => void;
  /** Takes back every one of these (those this visit added). Offered only when two or more can be undone. */
  onUndoAll?: (suggestions: readonly OptionSuggestion[]) => void;
  /** True on a started decision (saved when added); false on the start form (saved when the decision starts). */
  savedWhenAdded: boolean;
  /** Disables the buttons while a save is under way. */
  busy?: boolean;
  /** `tick`: each card is a tick box and the group has Select all / Clear, nothing is saved by ticking. Default `button`: one press adds. */
  pick?: 'button' | 'tick';
}

/**
 * The no-AI starting points, laid out as columns like the Designer's options,
 * with their source said on each (the "cannot see capacity or data fit" caveat
 * is kept on each saved option) (the one place for the start form, the project
 * box and the decision page). A person adds one, or ignores them; adding never
 * removes an option.
 */
export function StartingPointCards({ suggestions, action, children }: { suggestions: readonly OptionSuggestion[]; action: StartingPointAction; children?: ReactNode }) {
  const available = suggestions.filter((s) => action.stateOf(s) === 'available');
  const undoable = suggestions.filter((s) => action.stateOf(s) === 'added' && action.onUndo !== undefined && (action.canUndo?.(s) ?? true));
  if (action.pick === 'tick') {
    const ticked = suggestions.filter((s) => action.stateOf(s) === 'added');
    return (
      <div data-testid="option-suggestions">
        <Text as="p" size="sm" tone="muted">
          {action.savedWhenAdded ? 'Tick the ones to compare, then add them. Adding saves at once.' : 'Tick the ones worth comparing. Nothing is saved until you start the decision.'}
        </Text>
        <div className={styles.suggestionAll}>
          {available.length > 0 && (
            <Button variant="ghost" data-testid="select-all-starting-points" onClick={() => { action.onAddAll?.(available); }}>
              {`Select all ${String(available.length)}`}
            </Button>
          )}
          {ticked.length > 0 && (
            <Button variant="ghost" data-testid="clear-starting-points" onClick={() => { action.onUndoAll?.(ticked); }}>
              Clear
            </Button>
          )}
        </div>
        <ul className={styles.suggestionList}>
          {suggestions.map((suggestion) => {
            const state = action.stateOf(suggestion);
            return (
              <li key={suggestion.title} className={styles.suggestionCard}>
                <Chip tone="neutral">Starting point</Chip>
                {state === 'covered' ? (
                  <Text as="span" size="md" className={styles.suggestionTitle}>{suggestion.title}</Text>
                ) : (
                  <label className={styles.suggestionTick}>
                    <input
                      type="checkbox"
                      checked={state === 'added'}
                      disabled={action.busy === true}
                      onChange={(e) => { if (e.target.checked) action.onAdd(suggestion); else action.onUndo?.(suggestion); }}
                    />
                    <Text as="span" size="md" className={styles.suggestionTitle}>{suggestion.title}</Text>
                  </label>
                )}
                <Text as="span" size="sm">{suggestion.reason}</Text>
                <EstateReading reading={suggestion.reading} standingLine={false} />
                {state === 'covered' && <Chip tone="neutral">In the comparison</Chip>}
              </li>
            );
          })}
        </ul>
        {children}
      </div>
    );
  }
  return (
    <div data-testid="option-suggestions">
      <Text as="p" size="sm" tone="muted">
        {action.savedWhenAdded
          ? 'One press adds it to the comparison; it is saved at once. You can remove it again while the decision is open.'
          : 'One press picks it to add when you start the decision. Nothing is saved until then.'}
      </Text>
      {(available.length > 1 && action.onAddAll !== undefined) || (undoable.length > 1 && action.onUndoAll !== undefined) ? (
        <div className={styles.suggestionAll}>
          {available.length > 1 && action.onAddAll !== undefined && (
            <Button
              variant="secondary"
              disabled={action.busy === true}
              data-testid="add-all-starting-points"
              onClick={() => {
                action.onAddAll?.(available);
              }}
            >
              {action.busy === true ? 'Adding…' : `Add all ${String(available.length)} to comparison`}
            </Button>
          )}
          {undoable.length > 1 && action.onUndoAll !== undefined && (
            <Button
              variant="ghost"
              disabled={action.busy === true}
              data-testid="undo-all-starting-points"
              onClick={() => {
                action.onUndoAll?.(undoable);
              }}
            >
              Undo all
            </Button>
          )}
        </div>
      ) : null}
      <ul className={styles.suggestionList}>
        {suggestions.map((suggestion) => {
          const state = action.stateOf(suggestion);
          const canUndoOne = state === 'added' && action.onUndo !== undefined && (action.canUndo?.(suggestion) ?? true);
          return (
            <li key={suggestion.title} className={styles.suggestionCard}>
              <Chip tone="neutral">Starting point</Chip>
              <Text as="span" size="md" className={styles.suggestionTitle}>
                {suggestion.title}
              </Text>
              <Text as="span" size="sm">
                {suggestion.reason}
              </Text>
              <EstateReading reading={suggestion.reading} standingLine={false} />
              {state === 'available' ? (
                <Button
                  variant="secondary"
                  disabled={action.busy === true}
                  onClick={() => {
                    action.onAdd(suggestion);
                  }}
                >
                  Add to comparison
                </Button>
              ) : (
                <div role="status" className={styles.suggestionIncluded} data-testid="starting-point-included">
                  <Chip tone="neutral">{state === 'added' ? 'Added to the comparison' : 'Already an option'}</Chip>
                  <Text as="span" size="sm" tone="muted">
                    {state === 'added' ? (action.savedWhenAdded ? 'Saved on this decision.' : 'Added when you start the decision.') : 'Another option of this kind is in the comparison.'}
                  </Text>
                  {canUndoOne && (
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
              )}
            </li>
          );
        })}
      </ul>
      {children}
    </div>
  );
}
