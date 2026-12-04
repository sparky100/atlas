import { describe, expect, it } from 'vitest';
import type { ClaimCheckRow, ClaimWaitingForReview } from '../contracts/catalogueAdmin';
import { claimCheckKey } from '../contracts/catalogueAdmin';
import { aiResultOf, filterClaims, selectionByProduct } from './catalogueClaimReviewList';

const claim = (id: string, productId: string, over: Partial<ClaimWaitingForReview> = {}): ClaimWaitingForReview => ({
  claimId: id, productId, productName: `Product ${productId}`, vendor: 'Vendor', position: 1, kind: 'functional',
  statement: `Statement ${id}`, sourceUrl: `https://example.test/${id}`, sourceDate: '2026-11-01', origin: 'imported', draftedByName: null, draftedAt: '2026-11-01T10:00:00Z', ...over,
});
const check = (c: ClaimWaitingForReview, verdict: ClaimCheckRow['verdict']): ClaimCheckRow => ({
  productId: c.productId, sourceUrl: c.sourceUrl, statement: c.statement, verdict, quote: null, note: null, model: null, checkedAt: '2026-11-20T10:00:00Z', checkedByName: null, dismissedAt: null, dismissedByName: null,
});

describe('claim review list rules', () => {
  const a = claim('a', 'p1'); const b = claim('b', 'p1', { origin: 'researcher' }); const c = claim('c', 'p2', { origin: 'person', draftedByName: 'Sam' });
  const checks = new Map([[claimCheckKey(a), check(a, 'supported')], [claimCheckKey(b), check(b, 'changed')]]);

  it('reads the AI check as supported, could not confirm or not checked', () => {
    expect(aiResultOf(check(a, 'supported'))).toBe('supported');
    expect(aiResultOf(check(a, 'changed'))).toBe('could_not_confirm');
    expect(aiResultOf(undefined)).toBe('not_checked');
  });

  it('filters by AI result, origin and text, and treats everything as not checked when no results could be read', () => {
    const all = [a, b, c];
    expect(filterClaims(all, { query: '', origin: '', ai: 'supported' }, checks).map((x) => x.claimId)).toEqual(['a']);
    expect(filterClaims(all, { query: '', origin: '', ai: 'could_not_confirm' }, checks).map((x) => x.claimId)).toEqual(['b']);
    expect(filterClaims(all, { query: '', origin: '', ai: 'not_checked' }, checks).map((x) => x.claimId)).toEqual(['c']);
    expect(filterClaims(all, { query: '', origin: 'person', ai: '' }, checks).map((x) => x.claimId)).toEqual(['c']);
    expect(filterClaims(all, { query: 'product p2', origin: '', ai: '' }, checks).map((x) => x.claimId)).toEqual(['c']);
    expect(filterClaims(all, { query: '', origin: '', ai: 'not_checked' }, null).map((x) => x.claimId)).toEqual(['a', 'b', 'c']);
  });

  it('splits a selection by product and ignores ids that are not listed', () => {
    const groups = selectionByProduct(new Set(['a', 'b', 'c', 'zzz']), [a, b, c]);
    expect(groups).toEqual([{ productId: 'p1', productName: 'Product p1', claimIds: ['a', 'b'] }, { productId: 'p2', productName: 'Product p2', claimIds: ['c'] }]);
    expect(selectionByProduct(new Set(), [a, b, c])).toEqual([]);
  });
});
