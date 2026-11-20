import {
  cad,
  type CardBrand,
  type OrderDto,
  type OrderSummaryDto,
  type PageMeta,
  type TotalsDto,
} from '@bha/shared';
import type { OrderDao, OrderRecord } from '../../dao/order-dao';
import { notFound } from '../../errors/app-error';

function percent(ratePpm: number): string {
  return String(ratePpm / 10_000);
}

export const ORDERS_PAGE_SIZE = 20;

/** Reads stored orders as they were charged (R-34, R-74). Nothing here recomputes an amount. */
export class OrderService {
  constructor(private readonly orders: OrderDao) {}

  /** Maps a stored order, its lines and tax lines to the API shape. */
  toDto(order: OrderRecord): OrderDto {
    const totals: TotalsDto = {
      subtotal: cad(order.subtotalCents),
      discount: cad(order.discountCents),
      shippingMethod: order.shippingMethod,
      shipping: cad(order.shippingCents),
      province: order.shipping.province,
      taxLines: this.orders.taxLines(order.id).map((t) => ({
        code: t.code,
        label: t.label,
        ratePercent: percent(t.ratePpm),
        taxableBase: cad(t.taxableBaseCents),
        amount: cad(t.amountCents),
      })),
      tax: cad(order.taxCents),
      total: cad(order.totalCents),
      taxRatesVersion: order.taxRatesVersion,
    };
    return {
      orderNumber: order.orderNumber,
      status: order.status,
      placedAt: order.placedAt,
      lines: this.orders.items(order.id).map((i) => ({
        productId: i.productId,
        sku: i.sku,
        name: i.name,
        priceBasis: i.priceBasis,
        sourceUnitPrice:
          i.sourceUnitPriceEurCents === null
            ? null
            : { cents: i.sourceUnitPriceEurCents, currency: 'EUR' },
        unitPrice: cad(i.unitPriceCadCents),
        quantity: i.quantity,
        lineTotal: cad(i.lineTotalCadCents),
      })),
      totals,
      shippingAddress: order.shipping,
      billingAddress: order.billing,
      payment: { brand: order.cardBrand as CardBrand | null, last4: order.cardLast4 },
      cancellation:
        order.status === 'cancelled' && order.cancelledAt !== null
          ? { cancelledAt: order.cancelledAt, refund: cad(order.refundedCents ?? 0) }
          : null,
    };
  }

  /** A customer's own order; someone else's order is a 404 (no existence leak). */
  getForUser(userId: number, orderNumber: string): OrderDto {
    const order = this.orders.findByNumber(orderNumber);
    if (!order || order.userId !== userId) throw notFound('We could not find that order.');
    return this.toDto(order);
  }

  /** Order history, newest first (FR-ACC-5). */
  listForUser(userId: number, page: number): { data: OrderSummaryDto[]; meta: PageMeta } {
    const { rows, total } = this.orders.listByUser(userId, page, ORDERS_PAGE_SIZE);
    return {
      data: rows.map((r) => ({
        orderNumber: r.orderNumber,
        placedAt: r.placedAt,
        status: r.status,
        itemCount: r.itemCount,
        total: cad(r.totalCents),
      })),
      meta: {
        page,
        pageSize: ORDERS_PAGE_SIZE,
        total,
        totalPages: Math.ceil(total / ORDERS_PAGE_SIZE),
      },
    };
  }
}
