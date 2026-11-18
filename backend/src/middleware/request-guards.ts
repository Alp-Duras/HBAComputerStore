import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error';
import type { Logger } from '../logging/logger';

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Bodies must be JSON (ADR-009): a request with a body and another content type gets 415. */
export const requireJsonBody: RequestHandler = (req, _res, next) => {
  const hasBody =
    Number(req.get('content-length') ?? 0) > 0 || req.get('transfer-encoding') !== undefined;
  if (UNSAFE.has(req.method) && hasBody && !req.is('application/json')) {
    next(new AppError('UNSUPPORTED_MEDIA_TYPE', 'Send the request body as JSON.'));
    return;
  }
  next();
};

/**
 * CSRF defence (ADR-009): unsafe methods must carry an Origin, or failing that a Referer, that
 * matches APP_ORIGIN.
 */
export function originCheck(appOrigin: string, logger: Logger): RequestHandler {
  return (req, _res, next) => {
    if (!UNSAFE.has(req.method)) return next();
    const origin = req.get('origin');
    let source = origin;
    if (!source) {
      const referer = req.get('referer');
      try {
        source = referer ? new URL(referer).origin : undefined;
      } catch {
        source = undefined;
      }
    }
    if (source !== appOrigin) {
      logger.warn(
        { requestId: req.id, method: req.method, path: req.path },
        'csrf origin rejected',
      );
      next(
        new AppError(
          'CSRF_REJECTED',
          'This request was blocked because it did not come from the store.',
        ),
      );
      return;
    }
    next();
  };
}
