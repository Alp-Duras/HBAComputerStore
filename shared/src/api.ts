export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'INVALID_CREDENTIALS'
  | 'FORBIDDEN'
  | 'CSRF_REJECTED'
  | 'ACCOUNT_DISABLED'
  | 'NOT_FOUND'
  | 'EMAIL_TAKEN'
  | 'USERNAME_TAKEN'
  | 'REVIEW_EXISTS'
  | 'ORDER_NOT_CANCELLABLE'
  | 'ORDER_NOT_EDITABLE'
  | 'INSUFFICIENT_STOCK'
  | 'PRODUCT_NOT_PURCHASABLE'
  | 'CART_EMPTY'
  | 'PRICE_CHANGED'
  | 'PAYMENT_DECLINED'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown[];
    requestId: string;
  };
}

/** R-35: the exact payment-decline message. */
export const PAYMENT_DECLINED_MESSAGE = 'Credit Card Authorization Failed.';

export const INTERNAL_ERROR_MESSAGE = 'Something went wrong on our side. Try again.';

export interface HealthDto {
  status: 'ok';
  db: 'ok';
  catalog: 'ok';
  pricingSnapshot: 'ok';
}
