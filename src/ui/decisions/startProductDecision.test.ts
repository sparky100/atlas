import { describe, expect, it } from 'vitest';
import type { OptionCatalogueSource } from '../../contracts/optionSource';
import type { DecisionLinkRow, DecisionOptionRow, DecisionRow } from '../../db/types';
import { PRODUCT_DECISION_MAX_PRODUCTS, productDecisionStart, productDecisionTitle, productsToCarry } from './startProductDecision';

const saved = (over: Partial<OptionCatalogueSource>): OptionCatalogueSource => ({
  kind: 'catalogue', id: 'x', optionId: 'o', branchId: null, citedBy: 'u', citedAt: '', sector: 'electricity_network', version: 1, entryCode: 'esri-un',
  product: 'Esri ArcGIS Utility Network', vendor: 'Esri', summary: 'GIS.', licence: 'CC BY 4.0', standing: 'current', claims: [], ...over,
});
const listed = (entryCode: string, version = 2) => ({ product: entryCode, vendor: 'V', summary: '', sector: 'electricity_network', version, entryCode });

describe('starting the product decision', () => {
  it('names the decision after the Buy option', () => {
    expect(productDecisionTitle('Replace with a product')).toBe('Which product for: Replace with a product?');
    expect(productDecisionTitle('Buy a GIS?')).toBe('Which product for: Buy a GIS?');
  });

  it('carries saved products first, then listed ones, each product once, current citations only', () => {
    const out = productsToCarry(
      [saved({}), saved({ entryCode: 'old', standing: 'withdrawn' })],
      [listed('esri-un'), listed('ge-smallworld')],
    );
    expect(out.map((p) => [p.entryCode, p.version])).toEqual([['esri-un', 1], ['ge-smallworld', 2]]);
  });

  it('stops at the limit; more can be added on the new decision', () => {
    const many = Array.from({ length: PRODUCT_DECISION_MAX_PRODUCTS + 3 }, (_, i) => listed(`p${String(i)}`));
    expect(productsToCarry([], many)).toHaveLength(PRODUCT_DECISION_MAX_PRODUCTS);
  });

  it('hands the follow-on to the one shared start: same need, owner, date, project, links and products', () => {
    const parent = { org_id: 'o1', model_id: 'm1', statement: 'Need', outcome: 'Out', owner_id: 'u1', needed_by: '2027-01-01', project_id: 'p1' } as DecisionRow;
    const option = { id: 'opt-1', title: 'Replace with a product' } as DecisionOptionRow;
    const links = [
      { linked_type: 'element', linked_id: 'e1' },
      { linked_type: 'relationship', linked_id: 'r1' },
      { linked_type: 'decision', linked_id: 'd9' },
    ] as DecisionLinkRow[];
    const products = [listed('esri-un')];

    const start = productDecisionStart({ id: 'new-1', parent, option, links, products, userId: 'u1' });

    expect(start).toMatchObject({
      id: 'new-1',
      orgId: 'o1',
      modelId: 'm1',
      userId: 'u1',
      title: 'Which product for: Replace with a product?',
      statement: 'Need',
      outcome: 'Out',
      ownerId: 'u1',
      neededBy: '2027-01-01',
      projectId: 'p1',
      followsOptionId: 'opt-1',
      products,
      reportProblems: false,
    });
    // Only element and relationship links are carried; a link to a decision is not part of the model.
    expect(start.links).toEqual([
      { linkedType: 'element', linkedId: 'e1' },
      { linkedType: 'relationship', linkedId: 'r1' },
    ]);
  });
});
