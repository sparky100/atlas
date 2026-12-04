import { describe, expect, it } from 'vitest';
import { cameFromByProduct, cameFromKey, componentGroupCounts, missingParts, productGroup, productStep, productType } from './catalogueProductGroups';

const base = { setAside: null, publication: 'not_published' as const, claimCount: 1, claimsWaitingForReview: 0, capabilityCount: 1, sharedCapabilityCount: 0, componentCount: 0, publishedComponentCount: 0 };

describe('productGroup', () => {
  it('puts each product where its next step is', () => {
    expect(productGroup(base)).toBe('ready');
    expect(productGroup({ ...base, claimsWaitingForReview: 1 })).toBe('needs_review');
    expect(productGroup({ ...base, capabilityCount: 0 })).toBe('missing');
    expect(productGroup({ ...base, capabilityCount: 0, sharedCapabilityCount: 1 })).toBe('ready');
    expect(productGroup({ ...base, publication: 'published_with_changes', claimsWaitingForReview: 2 })).toBe('published');
    expect(productGroup({ ...base, publication: 'withdrawn' })).toBe('withdrawn');
    const setAside = { at: '2026-11-28T10:00:00Z', byName: 'Simon', reason: 'Not needed' };
    expect(productGroup({ ...base, setAside })).toBe('set_aside');
    expect(productGroup({ ...base, setAside, claimsWaitingForReview: 3 })).toBe('set_aside');
  });
  it('treats a platform with no claims as ready once one of its components is published, like the publish rule', () => {
    expect(productGroup({ ...base, claimCount: 0, capabilityCount: 0, componentCount: 3 })).toBe('missing');
    expect(missingParts({ ...base, claimCount: 0, capabilityCount: 0, componentCount: 3 })).toEqual(['publish one of its components first']);
    expect(productGroup({ ...base, claimCount: 0, capabilityCount: 0, componentCount: 3, publishedComponentCount: 1 })).toBe('ready');
  });
  it('names what is missing', () => {
    expect(missingParts({ ...base, claimCount: 0, capabilityCount: 0 })).toEqual(['no claim', 'no capability link']);
  });
});

describe('cameFromByProduct', () => {
  it('uses the first-drafted claim, and names the person only for claims a person entered', () => {
    const map = cameFromByProduct([
      { product_id: 'a', origin: 'person', drafted_by_name: 'Simon', drafted_at: '2026-11-28T10:00:00Z' },
      { product_id: 'a', origin: 'imported', drafted_by_name: 'Loader', drafted_at: '2026-11-26T09:00:00Z' },
      { product_id: 'b', origin: 'researcher', drafted_by_name: 'Simon', drafted_at: '2026-11-28T11:00:00Z' },
    ]);
    expect(map.get('a')).toEqual({ origin: 'imported', name: null, day: '2026-11-26' });
    expect(map.get('b')).toEqual({ origin: 'researcher', name: null, day: '2026-11-28' });
    expect(cameFromKey({ origin: 'person', name: 'Simon', day: '2026-11-28' })).toBe('person|Simon|2026-11-28');
  });
});

describe('componentGroupCounts', () => {
  it('counts only this platform’s components', () => {
    const products = [
      { ...base, id: 'c1', partOfProductId: 'p' },
      { ...base, id: 'c2', partOfProductId: 'p', claimsWaitingForReview: 1 },
      { ...base, id: 'c3', partOfProductId: 'q' },
    ];
    expect(componentGroupCounts('p', products)).toEqual({ ready: 1, needs_review: 1 });
  });
});

describe('productStep', () => {
  it('puts a product in the first step that applies: link, then review, then publish', () => {
    expect(productStep(base)).toBe('publish');
    expect(productStep({ ...base, capabilityCount: 0 })).toBe('link');
    expect(productStep({ ...base, capabilityCount: 0, claimsWaitingForReview: 2 })).toBe('link');
    expect(productStep({ ...base, claimsWaitingForReview: 1 })).toBe('review');
    expect(productStep({ ...base, claimCount: 0 })).toBe('review');
    expect(productStep({ ...base, capabilityCount: 0, sharedCapabilityCount: 1 })).toBe('publish');
  });
  it('is the same set as Ready to publish for the publish step', () => {
    for (const product of [base, { ...base, capabilityCount: 0 }, { ...base, claimsWaitingForReview: 1 }, { ...base, claimCount: 0 }, { ...base, claimCount: 0, capabilityCount: 0, componentCount: 2, publishedComponentCount: 1 }]) {
      expect(productStep(product) === 'publish').toBe(productGroup(product) === 'ready');
    }
  });
  it('leaves published, withdrawn and set aside products, and a platform waiting on its components, in no step', () => {
    expect(productStep({ ...base, publication: 'published' })).toBeNull();
    expect(productStep({ ...base, publication: 'published_with_changes', claimsWaitingForReview: 1 })).toBeNull();
    expect(productStep({ ...base, publication: 'withdrawn' })).toBeNull();
    expect(productStep({ ...base, setAside: { at: '2026-11-28T10:00:00Z', byName: null, reason: 'x' } })).toBeNull();
    expect(productStep({ ...base, claimCount: 0, capabilityCount: 0, componentCount: 3 })).toBeNull();
    expect(productStep({ ...base, claimCount: 0, capabilityCount: 0, componentCount: 3, publishedComponentCount: 1 })).toBe('publish');
    expect(productStep({ ...base, capabilityCount: 0, componentCount: 3, claimsWaitingForReview: 1 })).toBe('review');
  });
});

describe('productType', () => {
  it('says platform, component or application', () => {
    expect(productType({ componentCount: 2, partOfProductId: null })).toBe('platform');
    expect(productType({ componentCount: 0, partOfProductId: 'p' })).toBe('component');
    expect(productType({ componentCount: 0, partOfProductId: null })).toBe('application');
  });
});
