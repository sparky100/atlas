/**
 * One move of a date (`date_changes`,
 * `supabase/migrations/20261212090000_date_changes.sql`): a project's start or
 * target date, or a change's target date, from what to what, by whom, when.
 * Written only by a database trigger, never by application code. No I/O.
 */
export const DATE_CHANGE_SUBJECTS = ['project', 'change'] as const;
export type DateChangeSubject = (typeof DATE_CHANGE_SUBJECTS)[number];

export const DATE_CHANGE_FIELDS = ['start_date', 'target_date'] as const;
export type DateChangeField = (typeof DATE_CHANGE_FIELDS)[number];

export interface DateChange {
  id: string;
  subjectType: DateChangeSubject;
  subjectId: string;
  field: DateChangeField;
  /** ISO date, or null when the date was not set before. */
  oldValue: string | null;
  /** ISO date, or null when the date was cleared. */
  newValue: string | null;
  /** Null only for a move made outside a signed-in session. */
  changedBy: string | null;
  changedAt: string;
}

/** Plain words for one move, without the name or day (the caller adds who and when): "Target date moved from 2027-06-30 to 2027-09-30". */
export function describeDateChange(change: Pick<DateChange, 'field' | 'oldValue' | 'newValue'>): string {
  const label = change.field === 'start_date' ? 'Start date' : 'Target date';
  if (change.oldValue === null && change.newValue !== null) return `${label} set to ${change.newValue}`;
  if (change.newValue === null) return `${label} cleared (was ${change.oldValue ?? 'not set'})`;
  return `${label} moved from ${change.oldValue ?? 'not set'} to ${change.newValue}`;
}
