import { Router } from 'express';
import {
  addCartItemSchema,
  cartEstimateSchema,
  cartQuerySchema,
  productIdParamsSchema,
  setCartQuantitySchema,
} from '@bha/shared';
import { validate } from '../../middleware/validate';
import type { CartController } from './controller';

export function cartRouter(controller: CartController): Router {
  const router = Router();
  router.get('/cart', validate({ query: cartQuerySchema }), controller.get);
  router.delete('/cart', validate({ query: cartQuerySchema }), controller.clear);
  router.post(
    '/cart/items',
    validate({ query: cartQuerySchema, body: addCartItemSchema }),
    controller.addItem,
  );
  router.patch(
    '/cart/items/:productId',
    validate({
      params: productIdParamsSchema,
      query: cartQuerySchema,
      body: setCartQuantitySchema,
    }),
    controller.setQuantity,
  );
  router.delete(
    '/cart/items/:productId',
    validate({ params: productIdParamsSchema, query: cartQuerySchema }),
    controller.removeItem,
  );
  router.post('/cart/estimate', validate({ body: cartEstimateSchema }), controller.estimate);
  return router;
}
