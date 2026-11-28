import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  adminCustomersQuerySchema,
  adminInventoryQuerySchema,
  adminOrdersQuerySchema,
  adminUpdateCustomerSchema,
  createAddressSchema,
  createProductSchema,
  inventoryAdjustmentSchema,
  movementsQuerySchema,
  orderNumberParamsSchema,
  productIdOnlyParamsSchema,
  updateAddressSchema,
  updatePaymentMethodSchema,
  updateProductSchema,
  adminReviewStatusSchema,
  cancelOrderSchema,
  updateOrderAddressSchema,
  salesReportQuerySchema,
  reviewIdParamsSchema,
  userAddressParamsSchema,
  userCardParamsSchema,
  userIdParamsSchema,
} from '@bha/shared';
import type { Logger } from '../../logging/logger';
import { requireAuth, requireRole } from '../../middleware/session';
import { validate } from '../../middleware/validate';
import type { AdminController } from './controller';

const pageOnly = z.strictObject({ page: z.coerce.number().int().min(1).max(100_000).optional() });

/**
 * `/api/admin/*`. Authentication, the admin role and the rate limit are applied at the router
 * level, before any handler (backend/AGENTS.md), so every admin route is guarded the same way.
 */
export function adminRouter(c: AdminController, logger: Logger, limit: RequestHandler): Router {
  const router = Router();
  router.use(requireAuth, requireRole('admin', logger), limit);

  router.get('/orders', validate({ query: adminOrdersQuerySchema }), c.listOrders);
  router.get('/orders/:orderNumber', validate({ params: orderNumberParamsSchema }), c.getOrder);
  router.get(
    '/orders/:orderNumber/invoice.pdf',
    validate({ params: orderNumberParamsSchema }),
    c.orderInvoice,
  );
  router.patch(
    '/orders/:orderNumber/address',
    validate({ params: orderNumberParamsSchema, body: updateOrderAddressSchema }),
    c.updateOrderAddress,
  );
  router.post(
    '/orders/:orderNumber/cancel',
    validate({ params: orderNumberParamsSchema, body: cancelOrderSchema }),
    c.cancelOrder,
  );

  router.get('/customers', validate({ query: adminCustomersQuerySchema }), c.listCustomers);
  router.get('/customers/:userId', validate({ params: userIdParamsSchema }), c.getCustomer);
  router.patch(
    '/customers/:userId',
    validate({ params: userIdParamsSchema, body: adminUpdateCustomerSchema }),
    c.updateCustomer,
  );
  router.post(
    '/customers/:userId/addresses',
    validate({ params: userIdParamsSchema, body: createAddressSchema }),
    c.createAddress,
  );
  router.patch(
    '/customers/:userId/addresses/:addressId',
    validate({ params: userAddressParamsSchema, body: updateAddressSchema }),
    c.updateAddress,
  );
  router.delete(
    '/customers/:userId/addresses/:addressId',
    validate({ params: userAddressParamsSchema }),
    c.deleteAddress,
  );
  router.patch(
    '/customers/:userId/payment-methods/:id',
    validate({ params: userCardParamsSchema, body: updatePaymentMethodSchema }),
    c.updateCard,
  );
  router.delete(
    '/customers/:userId/payment-methods/:id',
    validate({ params: userCardParamsSchema }),
    c.deleteCard,
  );

  // `/inventory/movements` is registered before `/inventory/:productId/…` routes.
  router.get('/inventory/movements', validate({ query: movementsQuerySchema }), c.movements);
  router.get('/inventory', validate({ query: adminInventoryQuerySchema }), c.listInventory);
  router.post(
    '/inventory/:productId/adjustments',
    validate({ params: productIdOnlyParamsSchema, body: inventoryAdjustmentSchema }),
    c.adjustInventory,
  );
  router.get(
    '/inventory/:productId/movements',
    validate({ params: productIdOnlyParamsSchema, query: pageOnly }),
    c.productMovements,
  );

  router.post('/products', validate({ body: createProductSchema }), c.createProduct);
  router.get('/products/:productId', validate({ params: productIdOnlyParamsSchema }), c.getProduct);
  router.patch(
    '/products/:productId',
    validate({ params: productIdOnlyParamsSchema, body: updateProductSchema }),
    c.updateProduct,
  );
  router.get('/reports/sales.pdf', validate({ query: salesReportQuerySchema }), c.salesReport);
  router.get(
    '/products/:productId/reviews',
    validate({ params: productIdOnlyParamsSchema }),
    c.productReviews,
  );
  router.patch(
    '/reviews/:reviewId',
    validate({ params: reviewIdParamsSchema, body: adminReviewStatusSchema }),
    c.setReviewStatus,
  );
  return router;
}
