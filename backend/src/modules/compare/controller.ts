import type { Request, Response } from 'express';
import type { CompareQuery } from '@bha/shared';
import { inputOf } from '../../middleware/validate';
import type { CompareService } from './compare-service';

/** HTTP in/out for `GET /api/compare` (F-12). */
export class CompareController {
  constructor(private readonly service: CompareService) {}

  compare = (_req: Request, res: Response) => {
    const { ids } = inputOf<CompareQuery>(res, 'query');
    res.set('Cache-Control', 'no-cache').json({ data: this.service.compare(ids) });
  };
}
