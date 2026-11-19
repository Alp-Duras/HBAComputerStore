import {
  FACET_REGISTRY,
  type FacetDefinition,
  type FacetDto,
  type ListProductsQuery,
  type ListingFacetsDto,
} from '@bha/shared';
import type { FacetDao } from '../../dao/facet-dao';
import type { FacetCondition, ProductFilter } from '../../dao/product-dao';

function scaled(value: number | null, factor: number): number | null {
  if (value === null) return null;
  // Round away binary noise from the stored-unit conversion (Cache: 0.256 GB → 256 MB).
  return Math.round(value * factor * 1000) / 1000;
}

/**
 * Facet counts and ranges for the filter rail (F-10). Each facet is counted under all the other
 * active filters, so selecting a value never hides the alternatives within the same facet.
 */
export class FacetService {
  constructor(private readonly dao: FacetDao) {}

  /** Filter-rail data for a listing query and its translated DAO filter. */
  facetsFor(query: ListProductsQuery, filter: ProductFilter): ListingFacetsDto {
    this.dao.resetScopes();
    const brandScope = this.dao.scope({ ...filter, brandIds: [] });
    const withoutPrice: ProductFilter = { ...filter };
    delete withoutPrice.minPriceCents;
    delete withoutPrice.maxPriceCents;
    const price = this.dao.priceRange(this.dao.scope(withoutPrice));
    const withoutStock: ProductFilter = { ...filter };
    delete withoutStock.stock;
    const stock = this.dao.stockCounts(this.dao.scope(withoutStock));
    return {
      facets: query.category
        ? FACET_REGISTRY[query.category].map((def) => this.facet(def, filter))
        : [],
      brands: this.dao.brandCounts(brandScope),
      price: { min: price.min, max: price.max },
      stock,
    };
  }

  private facet(def: FacetDefinition, filter: ProductFilter): FacetDto {
    const cond: Pick<FacetCondition, 'source' | 'name'> = {
      source: def.specName ? 'spec' : 'derived',
      name: def.specName ?? def.key,
    };
    const own = filter.facets?.find((f) => f.source === cond.source && f.name === cond.name);
    const scope = this.dao.scope(filter, own);
    if (def.kind === 'multi') {
      let values = this.dao.valueCounts(scope, cond);
      if (def.valueOrder) {
        const order = def.valueOrder;
        const rank = (v: string) => (order.includes(v) ? order.indexOf(v) : order.length);
        values = [...values].sort((a, b) => rank(a.value) - rank(b.value));
      }
      return { key: def.key, label: def.label, kind: 'multi', unit: def.unit, values };
    }
    const range = this.dao.range(scope, cond);
    const factor = def.displayFactor ?? 1;
    return {
      key: def.key,
      label: def.label,
      kind: 'range',
      unit: def.unit,
      min: scaled(range.min, factor),
      max: scaled(range.max, factor),
      coverage: range.coverage,
    };
  }
}
