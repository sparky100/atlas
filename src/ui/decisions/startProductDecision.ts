import type { UUID } from '../../contracts/delta';
import type { OptionCatalogueSource } from '../../contracts/optionSource';
import type { DecisionLinkRow, DecisionOptionRow, DecisionRow } from '../../db/types';
import type { ProductForOption } from './addProductOption';
import { startDecision, type StartDecisionInput, type StartedDecision } from './startDecision';

/** At most this many products are carried over; more can be added on the new decision. */
export const PRODUCT_DECISION_MAX_PRODUCTS = 8;

/** Pure: "Which product for: Replace with a product?" */
export function productDecisionTitle(optionTitle: string): string {
  const title = optionTitle.trim().replace(/[?.]+$/, '');
  return `Which product for: ${title}?`;
}

/** Pure: the products the new decision starts with, saved sources first, each catalogue entry once. */
export function productsToCarry(saved: readonly OptionCatalogueSource[], listed: readonly ProductForOption[]): ProductForOption[] {
  const out: ProductForOption[] = [];
  const seen = new Set<string>();
  const add = (p: ProductForOption) => {
    const key = `${p.sector}\u0000${String(p.version)}\u0000${p.entryCode}`;
    // The same product from an older catalogue version is still the same product.
    const sameProduct = `${p.sector}\u0000${p.entryCode}`;
    if (seen.has(key) || seen.has(sameProduct) || out.length >= PRODUCT_DECISION_MAX_PRODUCTS) return;
    seen.add(key);
    seen.add(sameProduct);
    out.push(p);
  };
  for (const s of saved) {
    if (s.standing !== 'current') continue;
    add({ product: s.product, vendor: s.vendor, summary: s.summary, sector: s.sector, version: s.version, entryCode: s.entryCode });
  }
  for (const p of listed) add(p);
  return out;
}

export interface StartProductDecisionInput {
  /** Minted by the caller, so a retry does not start a second decision. */
  id: UUID;
  parent: DecisionRow;
  option: DecisionOptionRow;
  /** The parent's element and relationship links: what the new decision is about too. */
  links: readonly DecisionLinkRow[];
  products: readonly ProductForOption[];
  userId: UUID;
}

export type StartedProductDecision = StartedDecision;

/**
 * Pure: what to carry from the Buy option into the product decision — the
 * need, outcome, owner, date and project, the same element and relationship
 * links, and the products. Handed to the one `startDecision` below, so the
 * follow-on saves exactly what every other start saves.
 */
export function productDecisionStart(input: StartProductDecisionInput): StartDecisionInput {
  const { parent, option } = input;
  return {
    id: input.id,
    orgId: parent.org_id,
    modelId: parent.model_id,
    userId: input.userId,
    title: productDecisionTitle(option.title),
    statement: parent.statement,
    outcome: parent.outcome,
    ownerId: parent.owner_id,
    ...(parent.needed_by !== null ? { neededBy: parent.needed_by } : {}),
    projectId: parent.project_id,
    followsOptionId: option.id,
    links: input.links.flatMap((link) =>
      link.linked_type === 'element' || link.linked_type === 'relationship'
        ? [{ linkedType: link.linked_type, linkedId: link.linked_id }]
        : [],
    ),
    products: input.products,
    // The caller shows the problems beside the button, so do not also raise the banner.
    reportProblems: false,
  };
}

/**
 * Starts "Which product for: <option>?" from a chosen Buy option through the
 * one shared `startDecision`: the need, the outcome, the owner, the date and
 * the project are carried over, it is about the same capabilities and
 * systems, it has "Stay as we are", and each product becomes a "Use <product>"
 * candidate with its catalogue source. Nobody retypes anything, and the
 * follow-on no longer has its own idea of what a decision start saves. The
 * database checks the option is the parent's chosen Buy option and that no
 * other product decision is open for it.
 */
export async function startProductDecision(input: StartProductDecisionInput): Promise<StartedProductDecision> {
  return startDecision(productDecisionStart(input));
}
