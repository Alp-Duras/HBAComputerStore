import { z } from 'zod';
import type { CartLineDto } from './cart';
import {
  addressInputSchema,
  cardMetadataSchema,
  type AddressInput,
  type CardBrand,
} from './identity';
import type { CadMoney, EurMoney } from './money';
import type { PriceBasis, TotalsDto } from './pricing';
import { SHIPPING_METHODS } from './pricing';
import { PROVINCE_CODES } from './provinces';

export type OrderStatus = 'paid' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
export const ORDER_STATUSES = ['paid', 'processing', 'shipped', 'delivered', 'cancelled'] as const;

/** `POST /api/checkout/quote` response: the cart priced for a province and shipping method. */
export interface CheckoutQuoteDto {
  lines: CartLineDto[];
  totals: TotalsDto;
  /** `sha256:` + 64 hex: a freshness digest of the whole quote; send it back with the order. */
  quoteVersion: string;
}

export interface OrderLineDto {
  productId: number;
  sku: string;
  name: string;
  priceBasis: PriceBasis;
  /** EUR source unit price for catalog_converted lines; null for store-set prices. */
  sourceUnitPrice: EurMoney | null;
  unitPrice: CadMoney;
  quantity: number;
  lineTotal: CadMoney;
}

export type OrderAddressDto = Omit<AddressInput, 'line2' | 'phone'> & {
  line2: string | null;
  phone: string | null;
  country: 'CA';
};

export interface OrderDto {
  orderNumber: string;
  status: OrderStatus;
  placedAt: string;
  lines: OrderLineDto[];
  /** Final, as charged; never recomputed. */
  totals: TotalsDto;
  shippingAddress: OrderAddressDto;
  billingAddress: OrderAddressDto;
  payment: { brand: CardBrand | null; last4: string | null };
  /** Set when the store cancelled the order (F-42): the refund is recorded, never processed. */
  cancellation: { cancelledAt: string; refund: CadMoney } | null;
}

/** A row of the customer's order history. */
export interface OrderSummaryDto {
  orderNumber: string;
  placedAt: string;
  status: OrderStatus;
  itemCount: number;
  total: CadMoney;
}

export const quoteRequestSchema = z.strictObject({
  shippingProvince: z.enum(PROVINCE_CODES, { error: 'Choose a province or territory.' }),
  shippingMethod: z.enum(SHIPPING_METHODS),
});
export type QuoteRequest = z.infer<typeof quoteRequestSchema>;

const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export const QUOTE_VERSION_PATTERN = /^sha256:[0-9a-f]{64}$/;

/** `POST /api/checkout` body (API.md §5.5). Card numbers and CVVs are unknown keys: 400. */
export const checkoutRequestSchema = z.strictObject({
  shipping: z.union([
    z.strictObject({ addressId: id }),
    z.strictObject({ address: addressInputSchema }),
  ]),
  billing: z.union([
    z.strictObject({ sameAsShipping: z.literal(true) }),
    z.strictObject({ addressId: id }),
    z.strictObject({ address: addressInputSchema }),
  ]),
  shippingMethod: z.enum(SHIPPING_METHODS),
  payment: z.union([
    z.strictObject({ paymentMethodId: id }),
    z.strictObject({ card: cardMetadataSchema }),
  ]),
  quote: z.strictObject({
    quoteVersion: z.string().regex(QUOTE_VERSION_PATTERN, 'The quote version is not valid.'),
    expectedTotal: z.strictObject({
      cents: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
      currency: z.literal('CAD'),
    }),
  }),
  save: z
    .strictObject({
      shippingAsDefault: z.boolean().optional(),
      card: z.boolean().optional(),
    })
    .optional(),
});
export type CheckoutRequest = z.infer<typeof checkoutRequestSchema>;

export const ordersQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100_000).optional(),
});

export const orderNumberParamsSchema = z.strictObject({
  orderNumber: z.string().regex(/^BHA-\d{6,}$/, 'Order numbers look like BHA-000123.'),
});

/** `BHA-` + the zero-padded order id (DATABASE.md §6.4). */
export function formatOrderNumber(orderId: number): string {
  return `BHA-${String(orderId).padStart(6, '0')}`;
}
