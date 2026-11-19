import {
  KEY_SPECS,
  getFacet,
  type BrandDetailDto,
  type BrandDto,
  type CategoryDto,
  type CategorySlug,
  type ListingFacetsDto,
  type ListProductsQuery,
  type ProductListMeta,
  type ProductDetail,
  type ProductSummary,
  type ReviewStats,
} from '@bha/shared';
import type { CatalogItem, FacetCondition, ProductDao, ProductFilter } from '../../dao/product-dao';
import type { TaxonomyDao } from '../../dao/taxonomy-dao';
import { notFound } from '../../errors/app-error';
import { sqliteToIso } from '../../db/database';
import type { PricingService } from '../pricing/pricing-service';
import { fullSpecsOf, specSummaryOf, type ProductMapper } from './product-mapper';

export interface ProductListResult {
  data: ProductSummary[];
  meta: ProductListMeta;
}

/** Hook for the facet-count step added in M2 (FacetService). */
export type FacetCounter = (query: ListProductsQuery, filter: ProductFilter) => ListingFacetsDto;

export const NO_FACETS: ListingFacetsDto = {
  facets: [],
  brands: [],
  price: { min: null, max: null },
  stock: { in: 0, out: 0 },
};

/**
 * Turns a validated listing query into DAO filter conditions. Facet keys are translated through
 * the shared registry, so only allow-listed spec names or derived keys reach SQL.
 */
export function toProductFilter(query: ListProductsQuery, match?: string): ProductFilter {
  const facets: FacetCondition[] = [];
  if (query.category) {
    for (const [key, values] of Object.entries(query.facets)) {
      const def = getFacet(query.category, key);
      if (!def) continue; // already rejected by the schema
      facets.push({
        source: def.specName ? 'spec' : 'derived',
        name: def.specName ?? def.key,
        values,
      });
    }
    for (const [key, range] of Object.entries(query.ranges)) {
      const def = getFacet(query.category, key);
      if (!def) continue;
      const factor = def.displayFactor ?? 1;
      const condition: FacetCondition = {
        source: def.specName ? 'spec' : 'derived',
        name: def.specName ?? def.key,
      };
      if (range.min !== undefined) condition.min = range.min / factor;
      if (range.max !== undefined) condition.max = range.max / factor;
      facets.push(condition);
    }
  }
  const filter: ProductFilter = { brandIds: query.brand, facets };
  if (query.category) filter.category = query.category;
  if (query.stock && query.stock.length > 0) filter.stock = query.stock;
  if (query.ids) filter.productIds = query.ids;
  if (query.minPrice !== undefined) filter.minPriceCents = query.minPrice;
  if (query.maxPrice !== undefined) filter.maxPriceCents = query.maxPrice;
  if (match) filter.match = match;
  return filter;
}

/** Published review stars per product (F-18), wired in by the composition root. */
export type ReviewStatsSource = (productIds: number[]) => Map<number, ReviewStats>;

export class CatalogService {
  constructor(
    private readonly products: ProductDao,
    private readonly taxonomy: TaxonomyDao,
    private readonly pricing: PricingService,
    private readonly mapper: ProductMapper,
    private readonly reviewStats: ReviewStatsSource = () => new Map(),
  ) {}

  /** The 8 categories with live counts (R-21). */
  listCategories(): CategoryDto[] {
    return this.taxonomy.categories();
  }

  /** Brands with counts, optionally within a category (R-16, R-21). */
  listBrands(category?: CategorySlug): BrandDto[] {
    return this.taxonomy.brands(category);
  }

  /** One brand with per-category counts; NOT_FOUND for unknown ids. */
  getBrand(id: number): BrandDetailDto {
    const brand = this.taxonomy.brand(id);
    if (!brand || brand.categories.length === 0)
      throw notFound('This brand is not in the catalog.');
    return { ...brand, productCount: brand.categories.reduce((sum, c) => sum + c.productCount, 0) };
  }

  /** A page of products with stable sorting (R-15 to R-19). */
  listProducts(
    query: ListProductsQuery,
    options: { match?: string; facetCounter?: FacetCounter } = {},
  ): ProductListResult {
    const filter = toProductFilter(query, options.match);
    const { items, total } = this.products.list(filter, query.sort, query.page, query.pageSize);
    return {
      data: this.summaries(items),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
        appliedFilters: query,
        ...(options.facetCounter ? options.facetCounter(query, filter) : NO_FACETS),
      },
    };
  }

  /** Summaries with key specs, preserving the order of `items`. */
  summaries(items: CatalogItem[]): ProductSummary[] {
    const specNames = [
      ...new Set(Object.values(KEY_SPECS).flatMap((defs) => defs.map((d) => d.specName))),
    ];
    const specs = this.products.specsForMany(
      items.map((i) => i.id),
      [...specNames, 'Chipset', 'Memory'],
    );
    const stars = this.reviewStats(items.map((i) => i.id));
    return items.map((item) => ({
      ...this.mapper.toSummary(
        item,
        specs.filter((s) => s.productId === item.id),
      ),
      reviewSummary: stars.get(item.id) ?? null,
    }));
  }

  /** Products by id for other modules (cart); unknown ids are omitted. */
  itemsByIds(ids: number[]): CatalogItem[] {
    return this.products.findByIds(ids);
  }

  /** A product summary by id, for other modules (cart). NOT_FOUND when unknown. */
  findItem(id: number): CatalogItem {
    const item = this.products.findById(id);
    if (!item) throw notFound('This part is not in the catalog.');
    return item;
  }

  /** Product detail with all specs and stock (R-20). Inactive products are not shown. */
  getProduct(id: number): ProductDetail {
    const item = this.products.findById(id);
    if (!item || !item.isActive) throw notFound("This part isn't in the catalog.");
    const specs = this.products.specsFor(id);
    const summary = {
      ...this.mapper.toSummary(item, specs),
      reviewSummary: this.reviewStats([id]).get(id) ?? null,
    };
    const full = fullSpecsOf(item, specs);
    return {
      ...summary,
      price: this.pricing.priceOf(item, { includeSource: true }),
      description: item.description,
      specSummary: specSummaryOf(item, specs),
      specs: full.specs,
      missingSpecs: full.missing,
      conversionSnapshot: this.pricing.conversionSnapshotFor(item),
      sourceUrl: item.sourceUrl,
      isActive: item.isActive,
      createdAt: sqliteToIso(item.createdAt),
      updatedAt: sqliteToIso(item.updatedAt),
    };
  }
}
