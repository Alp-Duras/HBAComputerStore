import { createHash } from 'node:crypto';
import type {
  CartLineDto,
  CheckoutQuoteDto,
  ProvinceCode,
  ShippingMethod,
  TotalsDto,
} from '@bha/shared';
import { AppError } from '../../errors/app-error';
import type { CartService } from '../cart/cart-service';

/**
 * The SHA-256 freshness digest over a canonical snapshot of the quote (API.md §5.5): lines sorted
 * by product id with quantity, unit CAD price, basis, available stock and active status, plus the
 * province, shipping method, tax-rates version and every total. Key order is fixed here.
 */
export function quoteVersionOf(lines: CartLineDto[], totals: TotalsDto): string {
  const snapshot = {
    lines: [...lines]
      .sort((a, b) => a.product.id - b.product.id)
      .map((l) => ({
        productId: l.product.id,
        quantity: l.quantity,
        unitPriceCents: l.unitPrice?.amount.cents ?? null,
        priceBasis: l.unitPrice?.basis ?? null,
        stock: l.product.stockQuantity,
        active: l.issue === null,
      })),
    province: totals.province,
    shippingMethod: totals.shippingMethod,
    taxRatesVersion: totals.taxRatesVersion,
    totals: {
      subtotal: totals.subtotal.cents,
      discount: totals.discount.cents,
      shipping: totals.shipping.cents,
      taxLines: totals.taxLines.map((t) => [t.code, t.taxableBase.cents, t.amount.cents]),
      tax: totals.tax.cents,
      total: totals.total.cents,
    },
  };
  return `sha256:${createHash('sha256').update(JSON.stringify(snapshot)).digest('hex')}`;
}

/**
 * Checkout quotes (T-5.1, R-74, R-78 to R-80). Built from the customer's cart with the single
 * TotalsService used by the cart estimate; there is no second totals implementation.
 */
export class QuoteService {
  constructor(private readonly carts: CartService) {}

  /** The itemized quote, or the cart error that blocks checkout (R-27). */
  quote(userId: number, province: ProvinceCode, shippingMethod: ShippingMethod): CheckoutQuoteDto {
    const cart = this.carts.getCart(
      { userId, guestToken: undefined },
      { province, shippingMethod },
    );
    if (cart.lines.length === 0) {
      throw new AppError('CART_EMPTY', 'Your cart is empty. Add a part before checking out.');
    }
    for (const line of cart.lines) {
      if (line.issue?.code === 'INSUFFICIENT_STOCK') {
        throw new AppError(
          'INSUFFICIENT_STOCK',
          `Only ${line.issue.available} of ${line.product.displayName} available. Reduce the quantity to continue.`,
          {
            details: [
              {
                productId: line.product.id,
                requested: line.quantity,
                available: line.issue.available,
              },
            ],
          },
        );
      }
      if (line.issue) {
        throw new AppError(
          'PRODUCT_NOT_PURCHASABLE',
          `${line.product.displayName} is not available to buy right now. Remove it to continue.`,
          {
            details: [
              {
                productId: line.product.id,
                reason:
                  line.product.availability === 'price_unavailable'
                    ? 'price_unavailable'
                    : line.product.stockQuantity <= 0
                      ? 'out_of_stock'
                      : 'inactive',
              },
            ],
          },
        );
      }
    }
    const { freeShippingThreshold: _t, amountToFreeShipping: _a, ...totals } = cart.totals;
    return { lines: cart.lines, totals, quoteVersion: quoteVersionOf(cart.lines, totals) };
  }
}
