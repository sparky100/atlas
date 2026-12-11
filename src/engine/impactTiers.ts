/**
 * The three groups a change's impact is read in (Simon, 2026-12-11): directly affected, also affected (not directly), and possible
 * impact through connections. Pure, shared by the app and by the read-only tools (MCP, Ask Atlas) so they never answer differently.
 */
import type { UUID } from '../contracts/delta';
import type { AffectedCapability } from '../db/changeSummary';

export interface ImpactTiers {
  /** Named in the scope, or edited / re-linked by this change itself. */
  direct: AffectedCapability[];
  /** Reached only because a changed system or module also supports them. Never folded away. */
  alsoAffected: AffectedCapability[];
}

/**
 * Splits a change's affected capabilities in two. A capability is directly affected when the scope names it, or when the change itself
 * edits it or its own support link ('direct' / 'supports' reasons). Any other capability is only reached through a system or module the
 * change touches — it is still listed, never collapsed, but recorded as not a direct impact. `scopeIds` is the project's declared
 * scope (change page) or the decision's concerns (option card); `null` means no scope is known.
 */
export function splitImpactTiers(affectedCapabilities: readonly AffectedCapability[], scopeIds: ReadonlySet<UUID> | null): ImpactTiers {
  const direct: AffectedCapability[] = [];
  const alsoAffected: AffectedCapability[] = [];
  for (const ac of affectedCapabilities) {
    const named = scopeIds?.has(ac.capability.element_id) === true || ac.reasons.some((r) => r.kind === 'direct' || r.kind === 'supports');
    (named ? direct : alsoAffected).push(ac);
  }
  return { direct, alsoAffected };
}

/** One plain line for an option card: how far its edits reach. Zero groups are left out; nothing at all returns null (no reassurance row). */
export function describeReach(directCount: number, alsoAffectedCount: number, possibleSystemCount: number): string | null {
  const parts: string[] = [];
  if (directCount > 0) parts.push(`${String(directCount)} directly affected`);
  if (alsoAffectedCount > 0) parts.push(`${String(alsoAffectedCount)} also affected`);
  if (possibleSystemCount > 0) parts.push(`${String(possibleSystemCount)} possible`);
  return parts.length === 0 ? null : parts.join(' · ');
}
