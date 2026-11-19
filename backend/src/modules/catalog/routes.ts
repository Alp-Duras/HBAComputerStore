import { Router } from 'express';
import {
  brandIdParamsSchema,
  brandsQuerySchema,
  listProductsQuerySchema,
  productIdParamsSchema,
} from '@bha/shared';
import { z } from 'zod';
import { validate } from '../../middleware/validate';
import type { CatalogController } from './controller';

const noQuery = z.strictObject({});

export function catalogRouter(controller: CatalogController): Router {
  const router = Router();
  router.get('/categories', validate({ query: noQuery }), controller.categories);
  router.get('/brands', validate({ query: brandsQuerySchema }), controller.brands);
  router.get(
    '/brands/:brandId',
    validate({ params: brandIdParamsSchema, query: noQuery }),
    controller.brand,
  );
  router.get('/products', validate({ query: listProductsQuerySchema }), controller.products);
  router.get(
    '/products/:productId',
    validate({ params: productIdParamsSchema, query: noQuery }),
    controller.product,
  );
  return router;
}
