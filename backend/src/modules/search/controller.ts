import type { Request, Response } from 'express';
import { listProductsQuerySchema, type CategorySlug, type SuggestQuery } from '@bha/shared';
import { AppError } from '../../errors/app-error';
import { inputOf } from '../../middleware/validate';
import { toProductFilter } from '../catalog/catalog-service';
import type { FacetService } from './facet-service';
import type { SearchService } from './search-service';

/** HTTP in/out for search suggestions and facet counts (API.md §5.2). */
export class SearchController {
  constructor(
    private readonly search: SearchService,
    private readonly facets: FacetService,
  ) {}

  suggest = (_req: Request, res: Response) => {
    const { q, category } = inputOf<SuggestQuery>(res, 'query');
    res.set('Cache-Control', 'no-cache').json({ data: this.search.suggest(q, category) });
  };

  /** Same query parameters as /products; the category comes from the path. */
  categoryFacets = (req: Request, res: Response) => {
    const { slug } = inputOf<{ slug: CategorySlug }>(res, 'params');
    const raw = { ...(req.query as Record<string, string | string[]>), category: slug };
    const parsed = listProductsQuerySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError('VALIDATION_ERROR', 'Some fields need attention.', {
        details: parsed.error.issues.map((i) => ({
          path: `query.${i.path.join('.')}`,
          message: i.message,
        })),
      });
    }
    const query = parsed.data;
    const match = query.q !== undefined ? this.search.toMatch(query.q) : undefined;
    const filter = toProductFilter(query, match);
    res.set('Cache-Control', 'no-cache').json({ data: this.facets.facetsFor(query, filter) });
  };
}
