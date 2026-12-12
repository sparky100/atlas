import { useState } from 'react';
import { Button } from '../components/Button/Button';
import { Text } from '../components/Text/Text';

/**
 * "Move the target date" on a submitted change. One date field, saved on its own; nothing else on the
 * change is touched, so a change in review keeps its edits and its request. The move is recorded and
 * appears under Date history, which the panel says before you save. With no date yet the same control reads
 * "Set a target date" (step 5's prompt).
 */
export function MoveChangeDate({ current, saving, onSave, label = 'Move the target date' }: { current: string | null; saving: boolean; onSave: (date: string) => Promise<void>; label?: string }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(current ?? '');
  if (!open) {
    return (
      <Button
        variant="ghost"
        onClick={() => {
          setDate(current ?? '');
          setOpen(true);
        }}
      >
        {label}
      </Button>
    );
  }
  return (
    <form
      data-testid="move-change-date"
      onSubmit={(e) => {
        e.preventDefault();
        if (date === '' || date === current) {
          setOpen(false);
          return;
        }
        void onSave(date).then(() => {
          setOpen(false);
        });
      }}
    >
      <Text as="label" size="sm" tone="muted">
        {current === null ? 'Target date' : 'New target date'}
      </Text>
      <input type="date" required value={date} aria-label={current === null ? 'Target date' : 'New target date'} onChange={(e) => { setDate(e.target.value); }} />
      <Text as="p" size="xs" tone="muted">{current === null ? 'The change stays as it is.' : "The move is recorded under Date history, with your name and today's date. The change stays as it is."}</Text>
      <Button variant="primary" type="submit" disabled={saving}>Save new date</Button>
      <Button variant="ghost" type="button" onClick={() => { setOpen(false); }}>Cancel</Button>
    </form>
  );
}
