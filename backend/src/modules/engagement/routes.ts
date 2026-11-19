import { Router } from 'express';
import { bestSellersQuerySchema } from '@bha/shared';
import { validate } from '../../middleware/validate';
import type { EngagementController } from './controller';

/** Mounted before the catalog router so `/products/best-sellers` is not read as a product id. */
export function engagementRouter(controller: EngagementController): Router {
  const router = Router();
  router.get(
    '/products/best-sellers',
    validate({ query: bestSellersQuerySchema }),
    controller.bestSellersList,
  );
  return router;
}
