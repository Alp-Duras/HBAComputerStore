import type { ErrorCode } from '@bha/shared';

const DEFAULT_STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  FORBIDDEN: 403,
  CSRF_REJECTED: 403,
  ACCOUNT_DISABLED: 403,
  NOT_FOUND: 404,
  EMAIL_TAKEN: 409,
  USERNAME_TAKEN: 409,
  REVIEW_EXISTS: 409,
  ORDER_NOT_CANCELLABLE: 409,
  ORDER_NOT_EDITABLE: 409,
  INSUFFICIENT_STOCK: 409,
  PRODUCT_NOT_PURCHASABLE: 409,
  CART_EMPTY: 409,
  PRICE_CHANGED: 409,
  PAYMENT_DECLINED: 402,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

/** An expected failure with a stable code (API.md §4). Thrown by services, mapped by errorHandler. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: unknown[] | undefined;

  constructor(
    code: ErrorCode,
    message: string,
    options: { status?: number; details?: unknown[]; cause?: unknown } = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'AppError';
    this.code = code;
    this.status = options.status ?? DEFAULT_STATUS[code];
    this.details = options.details;
  }
}

export function notFound(message = 'We could not find that.'): AppError {
  return new AppError('NOT_FOUND', message);
}
