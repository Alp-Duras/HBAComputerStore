import {
  formatOrderNumber,
  PAYMENT_DECLINED_MESSAGE,
  type CardMetadataInput,
  type CheckoutQuoteDto,
  type CheckoutRequest,
  type OrderAddressDto,
  type OrderDto,
} from '@bha/shared';
import type { AddressDao } from '../../dao/address-dao';
import type { InventoryDao } from '../../dao/inventory-dao';
import type { OrderDao } from '../../dao/order-dao';
import type { PaymentMethodDao } from '../../dao/payment-method-dao';
import { transaction, type Db } from '../../db/database';
import { AppError } from '../../errors/app-error';
import type { Logger } from '../../logging/logger';
import type { CartService } from '../cart/cart-service';
import { toAddressFields } from '../identity/identity-service';
import { TAX_RATES } from '../pricing/tax-rates';
import type { OrderService } from './order-service';
import type { QuoteService } from './quote-service';
import type { SimulatedPayment } from './simulated-payment';

interface ResolvedCheckout {
  shipping: OrderAddressDto;
  billing: OrderAddressDto;
  card: CardMetadataInput;
  /** The saved card used, or null for a card entered for this order. */
  savedCardBillingAddressId: number | null;
  shippingAddressId: number | null;
}

/** Thrown inside the commit transaction to roll it back; carries the error for the client. */
class CommitAborted extends Error {
  constructor(readonly appError: AppError) {
    super(appError.message);
  }
}

function priceChanged(quote: CheckoutQuoteDto): AppError {
  return new AppError(
    'PRICE_CHANGED',
    'Prices were updated since you reviewed your order. Check the new total, then place your order again.',
    { details: [{ quote }] },
  );
}

function toOrderAddress(a: {
  fullName: string;
  line1: string;
  line2?: string | null | undefined;
  city: string;
  province: OrderAddressDto['province'];
  postalCode: string;
  phone?: string | null | undefined;
}): OrderAddressDto {
  return {
    fullName: a.fullName,
    line1: a.line1,
    line2: a.line2 ?? null,
    city: a.city,
    province: a.province,
    postalCode: a.postalCode,
    phone: a.phone ?? null,
    country: 'CA',
  };
}

/**
 * Places orders: recompute the quote and compare it with the customer's → simulated card
 * authorization (in process; a real store would use a third-party payment platform) → one commit
 * transaction for stock, order, tax lines, movements and the cart. Card numbers and CVVs never
 * reach this code; they are validated in the browser only.
 */
export class CheckoutFacade {
  constructor(
    private readonly db: Db,
    private readonly quotes: QuoteService,
    private readonly carts: CartService,
    private readonly addresses: AddressDao,
    private readonly cards: PaymentMethodDao,
    private readonly orders: OrderDao,
    private readonly orderService: OrderService,
    private readonly inventory: InventoryDao,
    private readonly payment: SimulatedPayment,
    private readonly logger: Logger,
  ) {}

  /** Shipping, billing and card from saved ids (owned by the user) or one-time values. */
  private resolve(userId: number, input: CheckoutRequest): ResolvedCheckout {
    const owned = (addressId: number, field: string) => {
      const a = this.addresses.find(userId, addressId);
      if (!a) {
        throw new AppError('VALIDATION_ERROR', 'Some fields need attention.', {
          details: [{ path: field, message: 'Choose one of your saved addresses.' }],
        });
      }
      return a;
    };
    const shippingSaved =
      'addressId' in input.shipping ? owned(input.shipping.addressId, 'shipping.addressId') : null;
    const shipping = toOrderAddress(
      shippingSaved ??
        (input.shipping as { address: Parameters<typeof toOrderAddress>[0] }).address,
    );
    let billing: OrderAddressDto;
    if ('sameAsShipping' in input.billing) billing = { ...shipping };
    else if ('addressId' in input.billing)
      billing = toOrderAddress(owned(input.billing.addressId, 'billing.addressId'));
    else billing = toOrderAddress(input.billing.address);

    let card: CardMetadataInput;
    let savedCardBillingAddressId: number | null = null;
    if ('paymentMethodId' in input.payment) {
      const saved = this.cards.find(userId, input.payment.paymentMethodId);
      if (!saved) {
        throw new AppError('VALIDATION_ERROR', 'Some fields need attention.', {
          details: [
            { path: 'payment.paymentMethodId', message: 'Choose one of your saved cards.' },
          ],
        });
      }
      card = {
        brand: saved.brand,
        last4: saved.last4,
        expMonth: saved.expMonth,
        expYear: saved.expYear,
        holderName: saved.holderName,
      };
      savedCardBillingAddressId = saved.billingAddressId;
    } else {
      card = input.payment.card;
    }
    return {
      shipping,
      billing,
      card,
      savedCardBillingAddressId,
      shippingAddressId: shippingSaved?.id ?? null,
    };
  }

  /** The quote for the order's shipping province, compared with what the customer reviewed. */
  private freshQuote(
    userId: number,
    resolved: ResolvedCheckout,
    input: CheckoutRequest,
  ): CheckoutQuoteDto {
    const quote = this.quotes.quote(userId, resolved.shipping.province, input.shippingMethod);
    if (
      quote.quoteVersion !== input.quote.quoteVersion ||
      quote.totals.total.cents !== input.quote.expectedTotal.cents
    ) {
      throw priceChanged(quote);
    }
    return quote;
  }

  /** `POST /api/checkout` (R-28, R-31 to R-35, R-74). */
  async placeOrder(userId: number, input: CheckoutRequest): Promise<OrderDto> {
    const resolved = this.resolve(userId, input);
    const quote = this.freshQuote(userId, resolved, input);
    const amount = quote.totals.total;

    const declined = this.payment.authorize(resolved.card);
    if (declined) {
      // Nothing is written; the cart and stock are unchanged (FR-CO-5).
      this.logger.info({ userId, reason: declined }, 'payment declined');
      throw new AppError('PAYMENT_DECLINED', PAYMENT_DECLINED_MESSAGE, {
        details: [{ reason: declined }],
      });
    }

    let orderNumber: string;
    try {
      orderNumber = transaction(this.db, () => this.commit(userId, input, resolved));
    } catch (error) {
      if (error instanceof CommitAborted) throw error.appError;
      throw error;
    }
    this.logger.info({ userId, orderNumber, totalCents: amount.cents }, 'order placed');
    return this.orderService.getForUser(userId, orderNumber);
  }

  /**
   * The commit transaction. The quote is recomputed with the transaction's view of the database
   * (prices and stock may have changed since the first check); stock decrements are conditional
   * as a last guard.
   */
  private commit(
    userId: number,
    input: CheckoutRequest,
    resolved: ResolvedCheckout,
  ): string {
    let quote: CheckoutQuoteDto;
    try {
      quote = this.freshQuote(userId, resolved, input);
    } catch (error) {
      if (error instanceof AppError) throw new CommitAborted(error);
      throw error;
    }
    const orderId = this.orders.nextId();
    const orderNumber = formatOrderNumber(orderId);
    const { totals } = quote;
    this.orders.insert({
      id: orderId,
      orderNumber,
      userId,
      subtotalCents: totals.subtotal.cents,
      discountCents: totals.discount.cents,
      shippingMethod: totals.shippingMethod,
      shippingCents: totals.shipping.cents,
      taxCents: totals.tax.cents,
      totalCents: totals.total.cents,
      taxRatesVersion: totals.taxRatesVersion,
      shipping: resolved.shipping,
      billing: resolved.billing,
      cardBrand: resolved.card.brand,
      cardLast4: resolved.card.last4,
      paymentAttemptId: null,
    });
    for (const line of quote.lines) {
      const unit = line.unitPrice!; // lines with an issue were rejected by the quote
      const after = this.inventory.decrement(line.product.id, line.quantity);
      if (after === null) {
        const available = this.inventory.stockOf(line.product.id) ?? 0;
        throw new CommitAborted(
          new AppError(
            'INSUFFICIENT_STOCK',
            `Only ${available} available. Reduce the quantity to continue.`,
            {
              details: [{ productId: line.product.id, requested: line.quantity, available }],
            },
          ),
        );
      }
      this.orders.insertItem(orderId, {
        productId: line.product.id,
        sku: line.product.sku,
        name: line.product.displayName,
        priceBasis: unit.basis,
        sourceUnitPriceEurCents:
          unit.basis === 'catalog_converted' ? (unit.source?.cents ?? null) : null,
        unitPriceCadCents: unit.amount.cents,
        quantity: line.quantity,
        lineTotalCadCents: unit.amount.cents * line.quantity,
      });
      this.inventory.insertMovement({
        productId: line.product.id,
        delta: -line.quantity,
        quantityAfter: after,
        reason: 'sale',
        orderId,
        actorUserId: userId,
        note: null,
      });
    }
    const components = TAX_RATES[resolved.shipping.province];
    for (const t of totals.taxLines) {
      const ratePpm = components.find((c) => c.code === t.code)?.ratePpm ?? 0;
      this.orders.insertTaxLine(orderId, {
        code: t.code,
        label: t.label,
        ratePpm,
        taxableBaseCents: t.taxableBase.cents,
        amountCents: t.amount.cents,
      });
    }
    this.carts.clearUserCartInTransaction(userId);
    this.saveRequested(userId, input, resolved);
    return orderNumber;
  }

  /** Optional "save as default" choices; temporary details are not saved otherwise (R-31). */
  private saveRequested(userId: number, input: CheckoutRequest, resolved: ResolvedCheckout): void {
    if (input.save?.shippingAsDefault) {
      if (resolved.shippingAddressId !== null) {
        this.addresses.makeDefault(userId, 'shipping', resolved.shippingAddressId);
      } else if ('address' in input.shipping) {
        const id = this.addresses.insert(
          userId,
          'shipping',
          toAddressFields(input.shipping.address),
          false,
        );
        this.addresses.makeDefault(userId, 'shipping', id);
      }
    }
    if (input.save?.card && 'card' in input.payment) {
      // Link a saved billing address when one was chosen; one-time addresses are not saved.
      const billingId = 'addressId' in input.billing ? input.billing.addressId : null;
      const id = this.cards.insert(
        userId,
        { ...input.payment.card, billingAddressId: billingId },
        false,
      );
      if (!this.cards.findDefault(userId)) this.cards.makeDefault(userId, id);
    }
  }

}
