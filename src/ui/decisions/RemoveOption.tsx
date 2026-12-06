import { useState } from 'react';
import type { UUID } from '../../contracts/delta';
import type { DecisionOptionRow } from '../../db/types';
import { Button } from '../components/Button/Button';
import { Panel } from '../components/Panel/Panel';
import { Text } from '../components/Text/Text';
import { formatDate } from '../time';
import styles from './DecisionView.module.css';

export interface RemoveOptionPanelProps {
  title: string;
  /** What stays with the option, in words (`keptWithOption`). */
  kept: string;
  busy: boolean;
  error: string | null;
  onRemove: (reason: string) => void;
  onCancel: () => void;
}

/** Confirm box: says what is kept and that it can be brought back, asks for an optional reason. */
export function RemoveOptionPanel({ title, kept, busy, error, onRemove, onCancel }: RemoveOptionPanelProps) {
  const [reason, setReason] = useState('');
  return (
    <div id="decision-remove-option" data-testid="remove-option-panel">
      <Panel>
        <Text as="h2" size="lg">Remove “{title}” from the comparison?</Text>
        <Text as="p" size="sm">
          {kept} It stays under “Removed options”, and you can bring it back.
        </Text>
        <div className={styles.field}>
          <label htmlFor="remove-option-reason"><Text as="span" size="sm" tone="muted">Why (optional)</Text></label>
          <input
            id="remove-option-reason"
            className={styles.input}
            maxLength={300}
            placeholder="For example: already ruled out, or a duplicate of another option"
            value={reason}
            onChange={(e) => { setReason(e.target.value); }}
          />
        </div>
        <div className={styles.addOptionForm}>
          <Button variant="primary" disabled={busy} onClick={() => { onRemove(reason); }}>
            {busy ? 'Removing…' : 'Remove option'}
          </Button>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
        {error !== null && <div role="alert"><Text as="p">{error}</Text></div>}
      </Panel>
    </div>
  );
}

export interface RemovedOptionsListProps {
  options: readonly DecisionOptionRow[];
  nameOf: (id: UUID) => string;
  canRestore: (option: DecisionOptionRow) => boolean;
  busy: boolean;
  onRestore: (optionId: UUID) => void;
}

/** Collapsed "Removed options (n)": who removed each, when and why, with Restore. Nothing here is deleted. */
export function RemovedOptionsList({ options, nameOf, canRestore, busy, onRestore }: RemovedOptionsListProps) {
  if (options.length === 0) return null;
  return (
    <details data-testid="removed-options">
      <summary>Removed options ({options.length})</summary>
      <ul className={styles.linkList}>
        {options.map((o) => (
          <li key={o.id} className={styles.textActionRow} data-testid="removed-option">
            <Text as="span" size="sm">
              <strong>{o.title}</strong>
              {o.removed_by != null && o.removed_at != null ? ` — removed by ${nameOf(o.removed_by)} on ${formatDate(o.removed_at)}` : ''}
              {o.removed_reason != null && o.removed_reason !== '' ? `. ${o.removed_reason}` : ''}
            </Text>
            {canRestore(o) && (
              <Button variant="secondary" disabled={busy} onClick={() => { onRestore(o.id); }}>
                Restore
              </Button>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
