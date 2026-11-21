import type { Request, Response } from 'express';
import type { CreateReviewRequest, UpdateReviewRequest } from '@bha/shared';
import { getUser } from '../../middleware/session';
import { inputOf } from '../../middleware/validate';
import type { ReviewService } from './review-service';

/** HTTP in/out for the public and customer review endpoints (API.md §5.6, F-18). */
export class ReviewController {
  constructor(private readonly service: ReviewService) {}

  list = (req: Request, res: Response) => {
    const { productId } = inputOf<{ productId: number }>(res, 'params');
    const { page } = inputOf<{ page?: number }>(res, 'query');
    // The viewer's own review depends on the session, so responses are never shared.
    res
      .set('Cache-Control', 'no-store')
      .json(this.service.list(productId, page ?? 1, req.user?.id ?? null));
  };

  create = (req: Request, res: Response) => {
    const { productId } = inputOf<{ productId: number }>(res, 'params');
    const body = inputOf<CreateReviewRequest>(res, 'body');
    res.status(201).json({ data: this.service.create(productId, getUser(req).id, body) });
  };

  update = (req: Request, res: Response) => {
    const { reviewId } = inputOf<{ reviewId: number }>(res, 'params');
    const body = inputOf<UpdateReviewRequest>(res, 'body');
    res.json({ data: this.service.update(reviewId, getUser(req).id, body) });
  };

  remove = (req: Request, res: Response) => {
    const { reviewId } = inputOf<{ reviewId: number }>(res, 'params');
    this.service.delete(reviewId, getUser(req).id);
    res.status(204).end();
  };
}
