import type { UUID } from '../../contracts/delta';

export interface ScopeItem { readonly elementId: UUID; readonly name: string }

/**
 * Ticking or unticking one of the project's scope items on the start-decision form.
 * The result keeps the project's own order and never contains anything outside it
 * (items added elsewhere on the form are kept as they are, after the project's items).
 */
export function toggleScopeItem(projectScope: readonly ScopeItem[], current: readonly ScopeItem[], elementId: UUID, ticked: boolean): ScopeItem[] {
  if (!ticked) return current.filter((x) => x.elementId !== elementId);
  if (current.some((x) => x.elementId === elementId)) return [...current];
  const added = projectScope.find((x) => x.elementId === elementId);
  if (added === undefined) return [...current];
  const keep = new Set([...current.map((x) => x.elementId), elementId]);
  return projectScope.filter((x) => keep.has(x.elementId));
}
