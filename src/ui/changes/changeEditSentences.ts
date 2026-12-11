import type { Delta } from '../../contracts/delta';
import type { ChangeSubjectSummary } from '../../db/changeSummary';
import type { SourceRow } from '../../db/types';
import { deltaSentenceRank, describeDeltaSentence } from './changeSummaryFormat';

export interface ChangeEditSentence {
  key: string;
  sentence: string;
  delta: Delta;
}

/** Every edit on a change as one plain sentence, in reading order: things added, connections, edits, then retirements (stable within each group, names A-Z as the subjects already are). */
export function changeEditSentences(subjects: readonly ChangeSubjectSummary[]): ChangeEditSentence[] {
  const all = subjects.flatMap((subject) =>
    subject.deltas.map((delta) => ({
      key: delta.id,
      delta,
      sentence: describeDeltaSentence(delta, { subjectName: subject.name, fromName: subject.fromName, toName: subject.toName }),
    })),
  );
  return all
    .map((edit, index) => ({ edit, index }))
    .sort((a, b) => deltaSentenceRank(a.edit.delta) - deltaSentenceRank(b.edit.delta) || a.index - b.index)
    .map(({ edit }) => edit);
}

/** Where the edits came from, once: "4 edits, all entered by hand", or a count per source when they differ. */
export function editSourceLine(subjects: readonly ChangeSubjectSummary[], sourcesById: ReadonlyMap<string, SourceRow>): string {
  const counts = new Map<string, number>();
  for (const subject of subjects) for (const delta of subject.deltas) counts.set(delta.sourceId, (counts.get(delta.sourceId) ?? 0) + 1);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const noun = total === 1 ? 'edit' : 'edits';
  const label = (id: string): string => {
    const source = sourcesById.get(id);
    return source?.kind === 'manual' ? 'entered by hand' : `from ${source?.name ?? 'another source'}`;
  };
  if (counts.size === 1) {
    const [id] = [...counts.keys()];
    return `${String(total)} ${noun}, all ${label(id ?? '')}`;
  }
  return `${String(total)} ${noun}: ${[...counts].map(([id, n]) => `${String(n)} ${label(id)}`).join(', ')}`;
}
