/**
 * The products list grouped by what a platform admin does next: publish,
 * review, fill a gap, or nothing (published, withdrawn). Pure rules, no I/O.
 * Mirrors the publish rules in `atlas.save_catalogue_product`: every claim
 * reviewed, and at least one capability link and one claim, or components (a
 * platform carries no claims of its own and publishes once a component is).
 */
import type { CatalogueProductSummary } from '../contracts/catalogueAdmin';

export const PRODUCT_GROUPS = ['ready', 'needs_review', 'missing', 'published', 'withdrawn', 'set_aside'] as const;
export type ProductGroup = (typeof PRODUCT_GROUPS)[number];

type GroupInput = Pick<CatalogueProductSummary, 'setAside' | 'publication' | 'claimCount' | 'claimsWaitingForReview' | 'capabilityCount' | 'sharedCapabilityCount' | 'componentCount' | 'publishedComponentCount'>;

export function productGroup(product: GroupInput): ProductGroup {
  // A published product cannot be set aside (the server refuses), so set aside only ever applies to a draft.
  if (product.setAside !== null && product.publication === 'not_published') return 'set_aside';
  if (product.publication === 'published' || product.publication === 'published_with_changes') return 'published';
  if (product.publication === 'withdrawn') return 'withdrawn';
  if (product.claimsWaitingForReview > 0) return 'needs_review';
  return missingParts(product).length === 0 ? 'ready' : 'missing';
}

/** What stops a product being published, in plain words. Empty when nothing does. */
export function missingParts(product: GroupInput): string[] {
  const out: string[] = [];
  if (product.componentCount > 0) {
    // A platform carries no claims of its own: it publishes once one of its components is. If it does carry claims, they count as for any product.
    if (product.claimCount === 0 && product.publishedComponentCount === 0) out.push('publish one of its components first');
    return out;
  }
  if (product.claimCount === 0) out.push('no claim');
  if (product.capabilityCount + product.sharedCapabilityCount === 0) out.push('no capability link');
  return out;
}

/**
 * The step of the Product library a product is waiting on: link it to a
 * capability, review its claims, or publish it. Derived from what is true,
 * never stored. A product with several things open is in the first step that
 * applies (link, then review, then publish). Published, withdrawn and set aside
 * products, and a platform still waiting on its components, are in no step.
 */
export const PRODUCT_STEPS = ['link', 'review', 'publish'] as const;
export type ProductStep = (typeof PRODUCT_STEPS)[number];

export function productStep(product: GroupInput): ProductStep | null {
  const group = productGroup(product);
  if (group === 'published' || group === 'withdrawn' || group === 'set_aside') return null;
  if (product.componentCount > 0) {
    // A platform carries no links of its own; its components do.
    if (product.claimsWaitingForReview > 0) return 'review';
    return missingParts(product).length === 0 ? 'publish' : null;
  }
  if (product.capabilityCount + product.sharedCapabilityCount === 0) return 'link';
  if (product.claimsWaitingForReview > 0 || product.claimCount === 0) return 'review';
  return 'publish';
}

/** What a product is: a platform (has components), a component (part of a platform) or an application (stands alone). */
export type ProductType = 'platform' | 'component' | 'application';

export function productType(product: Pick<CatalogueProductSummary, 'componentCount' | 'partOfProductId'>): ProductType {
  if (product.componentCount > 0) return 'platform';
  return product.partOfProductId === null ? 'application' : 'component';
}

/** Where a product came from: how, who and on which day its first claim was drafted. Products with no claim count from the day they were added. */
export interface CameFrom { origin: 'person' | 'researcher' | 'imported' | 'added'; name: string | null; day: string }

export function cameFromKey(from: CameFrom): string {
  return `${from.origin}|${from.name ?? ''}|${from.day}`;
}

/** The first-drafted claim of each product decides where it came from. */
export function cameFromByProduct(
  claims: readonly { product_id: string; origin: 'person' | 'researcher' | 'imported'; drafted_by_name: string | null; drafted_at: string }[],
): Map<string, CameFrom> {
  const first = new Map<string, (typeof claims)[number]>();
  for (const claim of claims) {
    const current = first.get(claim.product_id);
    if (current === undefined || claim.drafted_at < current.drafted_at) first.set(claim.product_id, claim);
  }
  return new Map([...first].map(([id, claim]) => [id, {
    origin: claim.origin,
    name: claim.origin === 'person' ? claim.drafted_by_name : null,
    day: claim.drafted_at.slice(0, 10),
  }]));
}

/** For a platform: how many of its components are in each group. */
export function componentGroupCounts(
  platformId: string,
  products: readonly (GroupInput & { id: string; partOfProductId: string | null })[],
): Partial<Record<ProductGroup, number>> {
  const out: Partial<Record<ProductGroup, number>> = {};
  for (const product of products) {
    if (product.partOfProductId !== platformId) continue;
    const group = productGroup(product);
    out[group] = (out[group] ?? 0) + 1;
  }
  return out;
}
