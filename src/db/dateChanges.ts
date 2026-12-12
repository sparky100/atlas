import type { DateChange } from '../contracts/dateChange';
import type { UUID } from '../contracts/delta';
import { assertRealId } from './assertRealId';
import type { Client } from './client';
import type { DateChangeRow } from './types';

/** Row to contract: the only place the column names are known. */
export function dateChangeFromRow(row: DateChangeRow): DateChange {
  return { id: row.id, subjectType: row.subject_type, subjectId: row.subject_id, field: row.field, oldValue: row.old_value, newValue: row.new_value, changedBy: row.changed_by, changedAt: row.changed_at };
}

/** Every recorded date move for one project or change, newest first. Read-only: the database writes them. */
export async function listDateChanges(supabase: Client, subjectId: UUID): Promise<DateChange[]> {
  assertRealId('listDateChanges', 'subject_id', subjectId);
  const { data, error } = await supabase.from('date_changes').select('*').eq('subject_id', subjectId).order('changed_at', { ascending: false });
  if (error) throw new Error(`listDateChanges: ${error.message}`);
  return (data as DateChangeRow[]).map(dateChangeFromRow);
}
