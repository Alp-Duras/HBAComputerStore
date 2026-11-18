import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Request, RequestHandler } from 'express';
import { AppError } from '../errors/app-error';
import type { Logger } from '../logging/logger';

/** The client IP as a rate-limit key (IPv6 addresses grouped by subnet). */
export function ipKey(req: Request): string {
  return ipKeyGenerator(req.ip ?? 'unknown');
}

/**
 * A rate limit that answers with the standard `429 RATE_LIMITED` envelope (API.md §7). Keys on
 * the client IP unless `key` is given (for example IP plus the normalised login identifier).
 */
export function createRateLimit(options: {
  name: string;
  windowMs: number;
  limit: number;
  logger: Logger;
  key?: (req: Request) => string;
  /** Tests that are not about rate limiting switch limits off (default on). */
  enabled?: boolean;
}): RequestHandler {
  if (options.enabled === false) return (_req, _res, next) => next();
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: options.key ?? ipKey,
    handler: (req, res, next) => {
      options.logger.warn({ requestId: req.id, limiter: options.name }, 'rate limit exceeded');
      res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
      next(new AppError('RATE_LIMITED', 'Too many requests. Wait a moment and try again.'));
    },
  });
}
