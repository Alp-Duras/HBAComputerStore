import type { ShippingMethod } from '@bha/shared';

/** Approved shipping rules (ADR-013, R-79). Amounts are CAD cents. */
export const SHIPPING_RULES = {
  /** Merchandise subtotal after discounts at or above this ships free with either method. */
  freeShippingThresholdCents: 10_000,
  feesCents: { regular: 499, express: 999 } satisfies Record<ShippingMethod, number>,
} as const;
