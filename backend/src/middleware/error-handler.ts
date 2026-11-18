import type { ErrorRequestHandler, RequestHandler } from 'express';
import { INTERNAL_ERROR_MESSAGE, type ApiErrorBody } from '@bha/shared';
import { AppError } from '../errors/app-error';
import type { Logger } from '../logging/logger';

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError('NOT_FOUND', 'There is no API endpoint at this address.'));
};

interface BodyParserError {
  type?: string;
  status?: number;
}

/** Maps every error to the standard envelope (API.md §4). Internals never reach the client. */
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (err: unknown, req, res, _next) => {
    let appError: AppError;
    if (err instanceof AppError) {
      appError = err;
    } else if ((err as BodyParserError)?.type === 'entity.too.large') {
      appError = new AppError('PAYLOAD_TOO_LARGE', 'The request body is too large.');
    } else if ((err as BodyParserError)?.type === 'entity.parse.failed') {
      appError = new AppError('VALIDATION_ERROR', 'The request body is not valid JSON.');
    } else {
      logger.error(
        { err, requestId: req.id, method: req.method, url: req.originalUrl },
        'unexpected error',
      );
      appError = new AppError('INTERNAL_ERROR', INTERNAL_ERROR_MESSAGE);
    }
    const body: ApiErrorBody = {
      error: {
        code: appError.code,
        message: appError.message,
        ...(appError.details ? { details: appError.details } : {}),
        requestId: String(req.id ?? ''),
      },
    };
    res.status(appError.status).json(body);
  };
}
