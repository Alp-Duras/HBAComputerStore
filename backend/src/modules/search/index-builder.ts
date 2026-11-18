import { FacetDao } from '../../dao/facet-dao';
import { SearchDao } from '../../dao/search-dao';
import type { Db } from '../../db/database';
import { FACET_RULES } from './facet-rules';

/** Rebuilds the FTS index from the unified views. Runs inside the caller's transaction. */
export function rebuildSearchIndex(db: Db): number {
  return new SearchDao(db).rebuildAll();
}

export interface FacetCoverage {
  rule: string;
  values: number;
  matched: number;
  unmatched: string[];
}

/**
 * Rebuilds `product_facets` with the derivation rules and reports coverage (DATABASE.md §6.8).
 * Runs inside the caller's transaction.
 */
export function rebuildFacets(db: Db): { rows: number; coverage: FacetCoverage[] } {
  const dao = new FacetDao(db);
  dao.clear();
  let rows = 0;
  const coverage: FacetCoverage[] = [];
  for (const rule of FACET_RULES) {
    const values = dao.specValues(rule.category, rule.specName);
    const unmatched = new Set<string>();
    let matched = 0;
    for (const { productId, valueText } of values) {
      const facets = rule.derive(valueText);
      if (!facets) {
        unmatched.add(valueText);
        continue;
      }
      matched++;
      dao.insert(productId, facets);
      rows += facets.length;
    }
    coverage.push({
      rule: `${rule.category} / ${rule.specName}`,
      values: values.length,
      matched,
      unmatched: [...unmatched].slice(0, 10),
    });
  }
  return { rows, coverage };
}

/** Re-derives the facets of one product (a created or edited store product). */
export function deriveFacetsFor(
  db: Db,
  product: { id: number; categorySlug: string; specs: { specName: string; valueText: string }[] },
): void {
  const dao = new FacetDao(db);
  dao.deleteProduct(product.id);
  for (const rule of FACET_RULES) {
    if (rule.category !== product.categorySlug) continue;
    const spec = product.specs.find((s) => s.specName === rule.specName);
    const facets = spec ? rule.derive(spec.valueText) : null;
    if (facets) dao.insert(product.id, facets);
  }
}
