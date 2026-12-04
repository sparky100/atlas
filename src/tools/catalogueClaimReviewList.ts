/**
 * Reviewing many claims from one list: what each row says about the AI check,
 * which rows a filter keeps, and how a selection is split by product (a claim is
 * marked reviewed through its product's guarded save). Pure rules, no I/O.
 * "Supported by the AI" is only a way to sort the work: it never marks a claim
 * reviewed (rule P4).
 */
import type { ClaimCheckRow, ClaimOrigin, ClaimWaitingForReview } from '../contracts/catalogueAdmin';
import { claimCheckKey } from '../contracts/catalogueAdmin';

export type AiResult = 'supported' | 'could_not_confirm' | 'not_checked';

export function aiResultOf(check: ClaimCheckRow | undefined): AiResult {
  if (check === undefined) return 'not_checked';
  return check.verdict === 'supported' ? 'supported' : 'could_not_confirm';
}

export interface ReviewFilters { query: string; origin: '' | ClaimOrigin; ai: '' | AiResult }

export function checkFor(claim: ClaimWaitingForReview, checks: ReadonlyMap<string, ClaimCheckRow> | null): ClaimCheckRow | undefined {
  return checks?.get(claimCheckKey({ productId: claim.productId, sourceUrl: claim.sourceUrl, statement: claim.statement }));
}

/** The claims a filter keeps, in their original order. With no check results at all, every claim counts as not checked. */
export function filterClaims(claims: readonly ClaimWaitingForReview[], filters: ReviewFilters, checks: ReadonlyMap<string, ClaimCheckRow> | null): ClaimWaitingForReview[] {
  const needle = filters.query.trim().toLowerCase();
  return claims.filter((claim) =>
    (filters.origin === '' || claim.origin === filters.origin)
    && (filters.ai === '' || aiResultOf(checkFor(claim, checks)) === filters.ai)
    && (needle === '' || `${claim.productName} ${claim.vendor} ${claim.statement}`.toLowerCase().includes(needle)));
}

/** The chosen claim ids grouped by product, so each product is saved once. Ids not in `claims` are left out. */
export function selectionByProduct(chosen: ReadonlySet<string>, claims: readonly ClaimWaitingForReview[]): { productId: string; productName: string; claimIds: string[] }[] {
  const out = new Map<string, { productId: string; productName: string; claimIds: string[] }>();
  for (const claim of claims) {
    if (!chosen.has(claim.claimId)) continue;
    const group = out.get(claim.productId) ?? { productId: claim.productId, productName: claim.productName, claimIds: [] };
    group.claimIds.push(claim.claimId);
    out.set(claim.productId, group);
  }
  return [...out.values()];
}
