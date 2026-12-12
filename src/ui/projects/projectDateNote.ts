/**
 * What a project's dates say, in plain words, read from its current start and target dates every time (nothing is
 * copied or stored, so editing a date changes every place this is shown). Pure.
 *
 * Honest wording only: "Target date has passed" says what is known. It never says late or overdue, because Atlas
 * does not know whether the work is finished or the date is simply stale.
 */
export interface ProjectDatesInput {
  start_date: string | null;
  target_date: string | null;
}

export type ProjectDateState = 'no-dates' | 'start-only' | 'target-only' | 'both' | 'target-passed';

export interface ProjectDateNote {
  state: ProjectDateState;
  text: string;
}

/** `todayIso` is today as YYYY-MM-DD; a target before it has passed. A target of today has not. */
export function projectDateNote(project: ProjectDatesInput, todayIso: string): ProjectDateNote {
  const { start_date: start, target_date: target } = project;
  if (start === null && target === null) return { state: 'no-dates', text: 'No dates set' };
  if (target !== null && target < todayIso) {
    return { state: 'target-passed', text: start === null ? `Target date has passed (${target})` : `From ${start}. Target date has passed (${target})` };
  }
  if (start !== null && target !== null) return { state: 'both', text: `From ${start} to ${target}` };
  if (start !== null) return { state: 'start-only', text: `From ${start}, no target date` };
  return { state: 'target-only', text: `Start date not recorded, target ${target ?? ''}` };
}
