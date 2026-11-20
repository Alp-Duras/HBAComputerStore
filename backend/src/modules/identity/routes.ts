import { Router, type RequestHandler } from 'express';
import { loginSchema, registerSchema } from '@bha/shared';
import { requireAuth } from '../../middleware/session';
import { validate } from '../../middleware/validate';
import type { IdentityController } from './controller';

export function identityRouter(
  controller: IdentityController,
  limits: { login: RequestHandler; register: RequestHandler },
): Router {
  const router = Router();
  router.get('/auth/session', controller.session);
  router.post(
    '/auth/register',
    limits.register,
    validate({ body: registerSchema }),
    controller.register,
  );
  router.post('/auth/login', validate({ body: loginSchema }), limits.login, controller.login);
  router.post('/auth/logout', requireAuth, controller.logout);
  return router;
}
