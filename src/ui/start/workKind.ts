import { ELEMENT_TYPES } from '../../contracts/delta';
import type { DecisionPrefill, DecisionPrefillLinkedElement } from '../decisions/decisionPrefill';

/**
 * Whether a problem reads as one choice to settle (a decision) or as several
 * pieces of work (a project). A plain, repeatable rule on the words and on how
 * many capabilities are attached, shown as a suggestion with its reason; the
 * person can always carry on with the form they are in. No AI.
 */
export type WorkKind = 'project' | 'decision';

export interface WorkKindSuggestion {
  kind: WorkKind;
  reason: string;
}

const SEVERAL_PIECES_OF_WORK = /\b(programme|program|phases?|several|multiple|rollouts?|roll[ -]out|migrat\w*|workstreams?|stages?)\b/i;

export function suggestWorkKind(problem: string, capabilityCount: number): WorkKindSuggestion {
  if (capabilityCount >= 2 || SEVERAL_PIECES_OF_WORK.test(problem)) {
    return { kind: 'project', reason: 'This reads as more than one piece of work. A project keeps its decisions and changes together.' };
  }
  return { kind: 'decision', reason: 'This reads as one question to settle. A decision compares the options and records which way you go.' };
}

const PROBLEM_PARAM = 'startProblem';
const ELEMENT_ID_PARAM = 'startElementId';
const ELEMENT_NAME_PARAM = 'startElementName';
const ELEMENT_TYPE_PARAM = 'startElementType';

/** A link to the other form with the problem and the capabilities already attached, so nothing is typed twice. */
export function problemHandoffHref(base: string, to: WorkKind, problem: string, elements: readonly { elementId: string; name: string; elementType?: string }[]): string {
  const params = new URLSearchParams();
  params.set(PROBLEM_PARAM, problem);
  for (const e of elements) {
    params.append(ELEMENT_ID_PARAM, e.elementId);
    params.append(ELEMENT_NAME_PARAM, e.name);
    params.append(ELEMENT_TYPE_PARAM, e.elementType ?? '');
  }
  return `${base}/${to === 'project' ? 'projects' : 'decisions'}?${params.toString()}`;
}

/** The inverse: a form prefill carrying only the problem and any capabilities, with no title and no health finding behind it. `null` when the link has no problem. */
export function parseProblemHandoff(params: URLSearchParams): DecisionPrefill | null {
  const problem = params.get(PROBLEM_PARAM);
  if (problem === null || problem.trim() === '') return null;
  const ids = params.getAll(ELEMENT_ID_PARAM);
  const names = params.getAll(ELEMENT_NAME_PARAM);
  const types = params.getAll(ELEMENT_TYPE_PARAM);
  const linkedElements: DecisionPrefillLinkedElement[] = ids.length === names.length
    ? ids.map((id, i) => {
        const type = ELEMENT_TYPES.find((t) => t === types[i]);
        return type ? { id, name: names[i] ?? '', type } : { id, name: names[i] ?? '' };
      })
    : [];
  return { title: '', statement: problem, sourceFindingKey: '', linkedElements };
}
