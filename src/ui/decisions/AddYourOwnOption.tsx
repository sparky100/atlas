import { useState } from 'react';
import { Button } from '../components/Button/Button';
import styles from './DecisionView.module.css';

/**
 * "Add your own": one name box and an Add button, always visible, the same on
 * the start form and a started decision (proposals/options-one-pattern). The
 * caller decides what Add does and says when it is saved.
 */
export function AddYourOwnOption({ onAdd, busy = false }: { onAdd: (title: string) => void; busy?: boolean }) {
  const [title, setTitle] = useState('');
  const submit = () => {
    const trimmed = title.trim();
    if (trimmed.length === 0) return;
    onAdd(trimmed);
    setTitle('');
  };
  return (
    <div className={styles.suggestionAll} data-testid="add-your-own-option">
      <input
        className={styles.suggestionOwnInput}
        type="text"
        aria-label="Add your own option"
        placeholder="Add your own (e.g. Replace with Workday)"
        value={title}
        onChange={(e) => { setTitle(e.target.value); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }}
      />
      <Button variant="secondary" disabled={busy || title.trim().length === 0} onClick={submit}>Add</Button>
    </div>
  );
}
