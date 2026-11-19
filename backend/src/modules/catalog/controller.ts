import type { Request, Response } from 'express';
import type { CategorySlug, ListProductsQuery } from '@bha/shared';
import { inputOf } from '../../middleware/validate';
import { NO_FACETS, type CatalogService, type FacetCounter } from './catalog-service';

const TAXONOMY_CACHE = 'public, max-age=300';

/** Optional search and facet hooks wired in by the composition root (M2). */
export interface ListingExtensions {
  toMatch?: (q: string) => string | undefined;
  facetCounter?: FacetCounter;
}

/** HTTP in/out for the catalog endpoints (API.md §5.2). */
export class CatalogController {
  constructor(
    private readonly service: CatalogService,
    private readonly extensions: ListingExtensions = {},
  ) {}

  categories = (_req: Request, res: Response) => {
    res.set('Cache-Control', TAXONOMY_CACHE).json({ data: this.service.listCategories() });
  };

  brands = (_req: Request, res: Response) => {
    const query = inputOf<{ category?: CategorySlug }>(res, 'query');
    res
      .set('Cache-Control', TAXONOMY_CACHE)
      .json({ data: this.service.listBrands(query.category) });
  };

  brand = (_req: Request, res: Response) => {
    const { brandId } = inputOf<{ brandId: number }>(res, 'params');
    res.set('Cache-Control', TAXONOMY_CACHE).json({ data: this.service.getBrand(brandId) });
  };

  products = (_req: Request, res: Response) => {
    const query = inputOf<ListProductsQuery>(res, 'query');
    const match = query.q !== undefined ? this.extensions.toMatch?.(query.q) : undefined;
    if (query.q !== undefined && match === undefined && this.extensions.toMatch) {
      // The term had no searchable tokens (only operators or punctuation): nothing matches.
      res.set('Cache-Control', 'no-cache').json({
        data: [],
        meta: {
          page: query.page,
          pageSize: query.pageSize,
          total: 0,
          totalPages: 0,
          appliedFilters: query,
          ...NO_FACETS,
        },
      });
      return;
    }
    const options: Parameters<CatalogService['listProducts']>[1] = {};
    if (match !== undefined) options.match = match;
    if (this.extensions.facetCounter) options.facetCounter = this.extensions.facetCounter;
    const result = this.service.listProducts(query, options);
    res.set('Cache-Control', 'no-cache').json(result);
  };

  product = (_req: Request, res: Response) => {
    const { productId } = inputOf<{ productId: number }>(res, 'params');
    res.set('Cache-Control', 'no-cache').json({ data: this.service.getProduct(productId) });
  };
}
