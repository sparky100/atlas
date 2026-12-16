import { useState, type ReactNode } from 'react';
import type { BranchIntent, BranchRow } from '../../db/types';
import { Button } from '../components/Button/Button';
import { Text } from '../components/Text/Text';
import { dateFieldLabelForIntent, NEW_CHANGE_INTENT_OPTIONS } from './branchIntent';
import type { CreateChangeInput } from './useChanges';
import styles from './StartChangeForm.module.css';

/** What an entry point already knows, so the person changes nothing they did not have to. */
export interface StartChangePrefill {
  title?: string;
  description?: string;
  intent?: BranchIntent;
  targetDate?: string;
}

export interface StartChangeFormProps {
  createChange: (input: CreateChangeInput) => Promise<BranchRow | null>;
  busy: boolean;
  error: string | null;
  /** Called once the change exists; the caller selects it and moves on. */
  onCreated: (branch: BranchRow) => void;
  /** Read once, so a person can edit a field without it snapping back. Change the key to start from a new prefill. */
  prefill?: StartChangePrefill;
  submitLabel?: string;
  onCancel?: () => void;
  /** Nothing on main to base a change on: the fields and submit are disabled. */
  disabled?: boolean;
  /**
   * Extra ways to start (the Changes page's standard changes and Draft with AI), shown under the change's own fields
   * and above its submit. Kept mounted while `fieldsVisible` is false so an open AI draft is not lost.
   */
  startOptions?: ReactNode;
  /** False while Draft with AI's own form replaces the fields and Create change. */
  fieldsVisible?: boolean;
}

/**
 * The one form that starts a change, wherever a person starts one: the
 * Changes page, an element's "Propose a change" and the search/create picker.
 * Fields, order and wording are the same in all three; where the person came
 * from only fills them in. The intent is always visible — a change of a
 * different kind is a different change, and a person should see what they are
 * starting rather than having it decided by the entry point. Every field has
 * a visible label, the same way round as the rest of the product's forms.
 */
export function StartChangeForm({ createChange, busy, error, onCreated, prefill = {}, submitLabel = 'Create change', onCancel, disabled = false, startOptions, fieldsVisible = true }: StartChangeFormProps) {
  const [title, setTitle] = useState(prefill.title ?? '');
  const [description, setDescription] = useState(prefill.description ?? '');
  // Prompt pack F0: every entry point has a real default; the person can always change it here.
  const [intent, setIntent] = useState<BranchIntent>(prefill.intent ?? 'propose');
  const [targetDate, setTargetDate] = useState(prefill.targetDate ?? '');
  const dateFieldLabel = dateFieldLabelForIntent(intent);

  const submit = () => {
    if (!fieldsVisible || title.trim().length === 0 || busy || disabled) return;
    void createChange({ title, description, targetDate, intent }).then((branch) => {
      if (branch) onCreated(branch);
    });
  };

  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {fieldsVisible && (
        <>
          <label className={styles.field}>
            <Text as="span" size="sm" tone="muted">
              Title
            </Text>
            <input
              className={styles.input}
              type="text"
              placeholder="What's this change? (e.g. Retire the legacy CRM)"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
              }}
              disabled={disabled}
            />
          </label>
          <label className={styles.field}>
            <Text as="span" size="sm" tone="muted">
              Description
            </Text>
            <textarea
              className={styles.textarea}
              placeholder="Description (optional)"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
              }}
              disabled={disabled}
            />
          </label>
          <label className={styles.field}>
            <Text as="span" size="sm" tone="muted">
              Why
            </Text>
            <select
              className={styles.input}
              value={intent}
              onChange={(e) => {
                const nextIntent = e.target.value as BranchIntent;
                setIntent(nextIntent);
                // A hidden field's stale value should never be submitted once the
                // intent has hidden it: correct and explore need no date at all.
                if (dateFieldLabelForIntent(nextIntent) === null) setTargetDate('');
              }}
              disabled={disabled}
            >
              {NEW_CHANGE_INTENT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {dateFieldLabel !== null && (
            <label className={styles.field}>
              <Text as="span" size="sm" tone="muted">
                {dateFieldLabel}
              </Text>
              <input
                className={styles.input}
                type="date"
                value={targetDate}
                onChange={(e) => {
                  setTargetDate(e.target.value);
                }}
                disabled={disabled}
              />
            </label>
          )}
        </>
      )}
      {startOptions !== undefined && (
        <div className={styles.startOptions} data-testid="change-start-options">
          {startOptions}
        </div>
      )}
      {fieldsVisible && (
        <>
          {/* `explore` isn't offered above: a candidate future is an option on a decision, not a free-standing change. */}
          <Text as="p" tone="muted" size="xs" className={styles.hint}>
            Exploring candidate futures? Start a decision and add options there.
          </Text>
          <div className={styles.row}>
            <Button variant="primary" type="submit" disabled={busy || disabled || title.trim().length === 0}>
              {busy ? 'Creating…' : submitLabel}
            </Button>
            {onCancel !== undefined && (
              <Button variant="ghost" type="button" onClick={onCancel}>
                Cancel
              </Button>
            )}
          </div>
          {error !== null && (
            <Text as="p" size="sm" className={styles.hint}>
              {error}
            </Text>
          )}
        </>
      )}
    </form>
  );
}
