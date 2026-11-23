import { Router, type Request, type Response } from 'express';
import type { HealthService } from './health-service';

export function healthRouter(service: HealthService): Router {
  const router = Router();
  router.get('/health', async (_req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store').json({ data: await service.check() });
  });
  return router;
}
