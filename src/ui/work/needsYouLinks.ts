import type { NeedsYou } from './useNeedsYou';

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** The links for each kind of waiting item, in the words Home uses. Only kinds with something waiting appear. */
export function needsYouLinks(needs: NeedsYou, modelHref: string): { key: string; to: string; label: string }[] {
  const out: { key: string; to: string; label: string }[] = [];
  if (needs.projects > 0) out.push({ key: 'projects', to: `${modelHref}/projects?who=needs_me`, label: `${String(needs.projects)} ${plural(needs.projects, 'project is waiting for you to accept it', 'projects are waiting for you to accept them')}` });
  if (needs.decisions > 0) out.push({ key: 'decisions', to: `${modelHref}/decisions`, label: `${String(needs.decisions)} ${plural(needs.decisions, 'decision is open and needs a choice', 'decisions are open and need a choice')}` });
  if (needs.reviews > 0) out.push({ key: 'reviews', to: `${modelHref}/review`, label: `${String(needs.reviews)} ${plural(needs.reviews, 'review is waiting', 'reviews are waiting')}` });
  return out;
}

