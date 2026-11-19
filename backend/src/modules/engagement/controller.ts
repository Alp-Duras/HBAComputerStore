import type { Request, Response } from 'express';
import type { BestSellersQuery } from '@bha/shared';
import { inputOf } from '../../middleware/validate';
import type { BestSellerService } from './best-seller-service';

/** HTTP in/out for engagement endpoints (best sellers, F-19). */
export class EngagementController {
  constructor(private readonly bestSellers: BestSellerService) {}

  bestSellersList = (_req: Request, res: Response) => {
    const { category, limit } = inputOf<BestSellersQuery>(res, 'query');
    res
      .set('Cache-Control', 'no-cache')
      .json({ data: this.bestSellers.bestSellers(category, limit) });
  };
}
