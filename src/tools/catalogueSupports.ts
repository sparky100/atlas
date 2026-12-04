/**
 * Catalogue: find what a product supports across every published capability set
 * (proposals/PROPOSAL-catalogue-one-journey.md). Pure rules, no network.
 *
 * Today's Suggest links compares a product with one set that a person picks
 * first. Here the pool is every sector's current published set plus the general
 * capabilities, cut into chunks the link suggester accepts (at most
 * SUGGEST_MAX_CAPABILITIES each), one call per chunk. The suggester is given
 * only the product's own text and capability names and definitions; a suggestion
 * is kept only when its capability is in the chunk and its quote is in the
 * product's own text, exactly as for one set. Capability codes repeat across
 * sets, so the request uses short codes (c0, c1, ...) and the answer is mapped
 * back by position. Nothing is stored: every suggestion is a proposal a person
 * accepts or rejects.
 */
import type { CapabilitySetItem, CapabilitySetOption, GeneralCapabilityOption } from '../contracts/catalogueAdmin';
import { proposalKey, type LinkProposal } from './catalogueLinkProposals';
import { SUGGEST_MAX_CAPABILITIES, SUGGEST_MAX_CLAIMS, type LinkSuggestion, type ProductForSuggestion, type SuggestLinksRequest } from './catalogueSuggestLinks';

/** The set that holds only the general capabilities; they are offered through their shared identity, not as sector items. */
export const GENERAL_SECTOR = 'any_organisation';
const isGeneralCode = (code: string) => /^[1-8](\.|$)/.test(code);

/** A capability the product may support, with where it comes from. */
export interface SupportCapability {
  kind: 'sector' | 'general';
  /** The set it is read from: for a general capability, the general set. */
  mapId: string;
  /** The shared identity of a general capability; null for a sector one. */
  capabilityId: string | null;
  code: string;
  name: string;
  definition: string;
  /** Words a person recognises, such as "Utilities set, version 3". */
  setLabel: string;
}

/** One published set per sector: the highest version. The general set is left out (its capabilities come through `general`). */
export function currentSectorSets(sets: readonly CapabilitySetOption[]): CapabilitySetOption[] {
  const best = new Map<string, CapabilitySetOption>();
  for (const set of sets) {
    if (set.status !== 'published' || set.sector === GENERAL_SECTOR) continue;
    const current = best.get(set.sector);
    if (current === undefined || set.version > current.version) best.set(set.sector, set);
  }
  return [...best.values()].sort((a, b) => a.sector.localeCompare(b.sector));
}

export function setLabelText(set: Pick<CapabilitySetOption, 'sector' | 'title' | 'version'>): string {
  const name = (set.title ?? '').trim() === '' ? set.sector.replaceAll('_', ' ') : (set.title ?? '').trim();
  return `${name}, version ${String(set.version)}`;
}

/** Every capability to compare against: general ones first, then each current sector set in order. */
export function buildPool(input: {
  sectorSets: readonly { set: CapabilitySetOption; items: readonly CapabilitySetItem[] }[];
  general: readonly GeneralCapabilityOption[];
  generalMapId: string | null;
}): SupportCapability[] {
  const pool: SupportCapability[] = [];
  if (input.generalMapId !== null) {
    for (const option of input.general) {
      pool.push({ kind: 'general', mapId: input.generalMapId, capabilityId: option.capabilityId, code: option.code, name: option.name, definition: option.definition, setLabel: 'General capabilities' });
    }
  }
  for (const { set, items } of input.sectorSets) {
    for (const item of items) {
      if (isGeneralCode(item.code)) continue;
      pool.push({ kind: 'sector', mapId: set.id, capabilityId: null, code: item.code, name: item.name, definition: (item.description ?? '').trim(), setLabel: setLabelText(set) });
    }
  }
  return pool;
}

export function chunkPool(pool: readonly SupportCapability[], size: number = SUGGEST_MAX_CAPABILITIES): SupportCapability[][] {
  const chunks: SupportCapability[][] = [];
  for (let at = 0; at < pool.length; at += size) chunks.push(pool.slice(at, at + size));
  return chunks;
}

/** The request for one product against one chunk. The capability codes are positions (c0, c1, ...). */
export function supportRequest(product: ProductForSuggestion, chunk: readonly SupportCapability[]): SuggestLinksRequest {
  return {
    purpose: 'suggest_links',
    // The suggester needs a summary to quote from; the name stands in for a product that has none.
    product: {
      name: product.product.slice(0, 120), vendor: product.vendor.slice(0, 120),
      summary: (product.summary.trim() === '' ? product.product : product.summary).slice(0, 500),
      claims: product.claims.slice(0, SUGGEST_MAX_CLAIMS).map((claim) => claim.slice(0, 400)),
    },
    capabilities: chunk.map((capability, index) => ({ code: `c${String(index)}`, name: capability.name.slice(0, 200), definition: capability.definition.slice(0, 400) })),
  };
}

/** A suggestion that a person can tick, with the capability it points at and where that comes from. */
export interface SupportProposal {
  /** Unique across sets (codes repeat between sets). */
  key: string;
  capability: SupportCapability;
  proposal: LinkProposal;
}

export function supportKey(productId: string, capability: Pick<SupportCapability, 'mapId' | 'code'>): string {
  return `${productId}\u0000${capability.mapId}\u0000${capability.code}`;
}

/** Turns the suggester's answer for one chunk into proposals, mapping the position codes back. Anything pointing outside the chunk is dropped. */
export function suggestionsToSupportProposals(product: ProductForSuggestion, chunk: readonly SupportCapability[], suggestions: readonly LinkSuggestion[]): SupportProposal[] {
  const out: SupportProposal[] = [];
  for (const suggestion of suggestions) {
    const match = /^c(\d+)$/.exec(suggestion.code);
    const capability = match === null ? undefined : chunk[Number(match[1])];
    if (capability === undefined) continue;
    out.push({
      key: supportKey(product.id, capability),
      capability,
      proposal: {
        key: proposalKey(product.id, capability.code), productId: product.id, product: product.product, vendor: product.vendor,
        code: capability.code, name: capability.name, howItSupports: suggestion.howItSupports, origin: 'researcher',
        why: `${suggestion.howItSupports} From the product text: “${suggestion.quote}”`,
      },
    });
  }
  return out;
}

/** True when a person already turned this capability down for this product (by set and code, or by name). */
export function wasTurnedDown(
  productId: string,
  capability: Pick<SupportCapability, 'mapId' | 'code' | 'name'>,
  rejected: readonly { productId: string; mapId: string; code: string; name: string }[],
): boolean {
  const name = capability.name.trim().toLowerCase();
  return rejected.some((row) => row.productId === productId && ((row.mapId === capability.mapId && row.code === capability.code) || row.name.trim().toLowerCase() === name));
}

export function chunkCount(poolSize: number, size: number = SUGGEST_MAX_CAPABILITIES): number {
  return Math.ceil(poolSize / size);
}
