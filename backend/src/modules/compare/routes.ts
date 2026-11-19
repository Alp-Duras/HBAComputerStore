import { Router } from 'express';
import { compareQuerySchema } from '@bha/shared';
import { validate } from '../../middleware/validate';
import type { CompareController } from './controller';

export function compareRouter(controller: CompareController): Router {
  const router = Router();
  router.get('/compare', validate({ query: compareQuerySchema }), controller.compare);
  return router;
}
