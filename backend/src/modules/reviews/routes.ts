import { Router, type RequestHandler } from 'express';
import {
  createReviewSchema,
  productIdParamsSchema,
  reviewIdParamsSchema,
  reviewsQuerySchema,
  updateReviewSchema,
} from '@bha/shared';
import { requireAuth } from '../../middleware/session';
import { validate } from '../../middleware/validate';
import type { ReviewController } from './controller';

/** Review endpoints (F-18). Writes need a session and share one rate limit. */
export function reviewRouter(controller: ReviewController, writeLimit: RequestHandler): Router {
  const router = Router();
  router.get(
    '/products/:productId/reviews',
    validate({ params: productIdParamsSchema, query: reviewsQuerySchema }),
    controller.list,
  );
  router.post(
    '/products/:productId/reviews',
    requireAuth,
    writeLimit,
    validate({ params: productIdParamsSchema, body: createReviewSchema }),
    controller.create,
  );
  router.patch(
    '/reviews/:reviewId',
    requireAuth,
    writeLimit,
    validate({ params: reviewIdParamsSchema, body: updateReviewSchema }),
    controller.update,
  );
  router.delete(
    '/reviews/:reviewId',
    requireAuth,
    writeLimit,
    validate({ params: reviewIdParamsSchema }),
    controller.remove,
  );
  return router;
}
