import { Router, type RequestHandler } from 'express';
import {
  checkoutRequestSchema,
  orderNumberParamsSchema,
  ordersQuerySchema,
  quoteRequestSchema,
} from '@bha/shared';
import { requireAuth } from '../../middleware/session';
import { validate } from '../../middleware/validate';
import type { OrderingController } from './controller';

/** Checkout and order history: signed-in customers only (R-29). */
export function orderingRouter(
  controller: OrderingController,
  checkoutLimit: RequestHandler,
): Router {
  const router = Router();
  router.use('/checkout', requireAuth);
  router.post('/checkout/quote', validate({ body: quoteRequestSchema }), controller.quote);
  router.post(
    '/checkout',
    checkoutLimit,
    validate({ body: checkoutRequestSchema }),
    controller.placeOrder,
  );
  router.get(
    '/account/orders',
    requireAuth,
    validate({ query: ordersQuerySchema }),
    controller.listOrders,
  );
  router.get(
    '/account/orders/:orderNumber',
    requireAuth,
    validate({ params: orderNumberParamsSchema }),
    controller.getOrder,
  );
  router.get(
    '/account/orders/:orderNumber/invoice.pdf',
    requireAuth,
    validate({ params: orderNumberParamsSchema }),
    controller.invoice,
  );
  return router;
}
