import type { SearchPoolElement } from '../../db/elementSearch';

/**
 * Reads a problem written in plain words ("Customers wait two days for a
 * connection quote...") and finds the capabilities in the model it most likely
 * concerns, so a person starts from the problem and never has to know which
 * capability to open first (Simon, 2026-12-03). Deterministic: the same words
 * and the same model always give the same list, in the same order. No AI,
 * nothing is written, and it only ever offers capabilities that already exist.
 */

export interface ProblemMatch {
  elementId: string;
  name: string;
  /** The words from the problem that matched, in the order written, for the "because" line. */
  words: string[];
  score: number;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'are', 'was', 'were', 'have', 'has', 'had', 'but', 'not', 'our', 'out', 'can', 'will', 'would', 'should', 'could', 'from', 'into', 'than', 'then', 'them', 'they', 'their', 'there', 'when', 'what', 'which', 'who', 'why', 'how', 'too', 'very', 'all', 'any', 'its', 'you', 'your', 'she', 'him', 'her', 'his', 'about', 'want', 'wants', 'need', 'needs', 'wait', 'waits', 'same', 'two', 'ten', 'one', 'day', 'days', 'week', 'weeks', 'make', 'get', 'gets', 'got', 'take', 'takes', 'long', 'too', 'much', 'many', 'more', 'less', 'also', 'just', 'still', 'because', 'between', 'before', 'after', 'being', 'been', 'does', 'did', 'doing', 'use', 'used', 'using', 'business', 'customers', 'customer',
]);

/** Lower-case words of three or more letters, with a plain plural stripped. */
export function problemStems(text: string): { word: string; stem: string }[] {
  const out: { word: string; stem: string }[] = [];
  for (const raw of text.toLowerCase().match(/[a-z][a-z'-]*/g) ?? []) {
    const word = raw.replace(/['-]/g, '');
    if (word.length < 3 || STOP_WORDS.has(word)) continue;
    out.push({ word, stem: stem(word) });
  }
  return out;
}

function stem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith('es') && /(ss|x|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

/** Two stems agree when they are the same, or share a long start ("quote" and "quotation"). Short words must be identical. */
export function stemsAgree(a: string, b: string): boolean {
  if (a === b) return true;
  const shortest = Math.min(a.length, b.length);
  if (shortest < 5) return false;
  let shared = 0;
  while (shared < shortest && a[shared] === b[shared]) shared += 1;
  return shared >= 4 && shared >= shortest * 0.75;
}

/**
 * The capabilities (best first, at most `limit`) whose name or alias shares a
 * word with the problem. More shared words rank higher; a name every word of
 * which appears in the problem ranks above a longer name that shares one.
 */
export function matchProblemToCapabilities(pool: readonly SearchPoolElement[], problem: string, limit = 5): ProblemMatch[] {
  const wanted = problemStems(problem);
  if (wanted.length === 0) return [];
  const matches: (ProblemMatch & { coverage: number })[] = [];
  for (const { element, aliases } of pool) {
    if (element.element_type !== 'capability') continue;
    let best: { words: string[]; coverage: number } | null = null;
    for (const label of [element.name, ...aliases]) {
      const labelStems = problemStems(label).map((s) => s.stem);
      if (labelStems.length === 0) continue;
      const words: string[] = [];
      const covered = new Set<number>();
      for (const w of wanted) {
        const at = labelStems.findIndex((s, i) => !covered.has(i) && stemsAgree(s, w.stem));
        if (at === -1) continue;
        covered.add(at);
        if (!words.includes(w.word)) words.push(w.word);
      }
      if (words.length === 0) continue;
      const coverage = covered.size / labelStems.length;
      if (best === null || words.length > best.words.length || (words.length === best.words.length && coverage > best.coverage)) best = { words, coverage };
    }
    if (best === null) continue;
    matches.push({ elementId: element.element_id, name: element.name, words: best.words, score: best.words.length, coverage: best.coverage });
  }
  matches.sort((a, b) => b.score - a.score || b.coverage - a.coverage || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.elementId.localeCompare(b.elementId));
  return matches.slice(0, limit).map(({ coverage: _coverage, ...m }) => m);
}
