import { z } from 'zod';
import type { ProductSummary } from './catalog';
import type { CadMoney } from './money';
import type { CartTotalsDto, PriceDto } from './pricing';
import { SHIPPING_METHODS } from './pricing';
import { PROVINCE_CODES } from './provinces';

export const MAX_LINE_QUANTITY = 99;

export type CartLineIssue = {
  code: 'INSUFFICIENT_STOCK' | 'PRODUCT_NOT_PURCHASABLE';
  available: number;
};

export interface CartLineDto {
  product: ProductSummary;
  quantity: number;
  /** Fixed catalog snapshot or store-set CAD price, with the EUR source for converted prices. */
  unitPrice: PriceDto | null;
  lineTotal: CadMoney | null;
  issue: CartLineIssue | null;
}

export interface CartDto {
  lines: CartLineDto[];
  /** Sum of quantities. */
  itemCount: number;
  /** Estimate: Regular shipping by default; taxes once a province is chosen. */
  totals: CartTotalsDto;
  /** false when the cart is empty or any line has an issue. */
  canCheckout: boolean;
}

const quantity = z
  .number({ error: 'Enter a quantity.' })
  .int('Enter a whole number.')
  .min(1, 'The quantity must be at least 1.')
  .max(MAX_LINE_QUANTITY, `The quantity can be at most ${MAX_LINE_QUANTITY}.`);

export const addCartItemSchema = z.strictObject({
  productId: z.number().int().positive(),
  quantity,
});
export type AddCartItemRequest = z.infer<typeof addCartItemSchema>;

export const setCartQuantitySchema = z.strictObject({ quantity });
export type SetCartQuantityRequest = z.infer<typeof setCartQuantitySchema>;

export const cartEstimateSchema = z.strictObject({
  province: z.enum(PROVINCE_CODES).nullable(),
  shippingMethod: z.enum(SHIPPING_METHODS).optional(),
});
export type CartEstimateRequest = z.infer<typeof cartEstimateSchema>;

/** Estimate options passed as query parameters to cart reads and mutations. */
export const cartQuerySchema = z.strictObject({
  province: z.enum(PROVINCE_CODES).optional(),
  shippingMethod: z.enum(SHIPPING_METHODS).optional(),
});
export type CartQuery = z.infer<typeof cartQuerySchema>;
