import { Router, type RequestHandler } from 'express';
import { categorySlugParamsSchema, suggestQuerySchema } from '@bha/shared';
import { validate } from '../../middleware/validate';
import type { SearchController } from './controller';

export function searchRouter(controller: SearchController, suggestLimit: RequestHandler): Router {
  const router = Router();
  router.get(
    '/search/suggest',
    suggestLimit,
    validate({ query: suggestQuerySchema }),
    controller.suggest,
  );
  router.get(
    '/categories/:slug/facets',
    validate({ params: categorySlugParamsSchema }),
    controller.categoryFacets,
  );
  return router;
}
