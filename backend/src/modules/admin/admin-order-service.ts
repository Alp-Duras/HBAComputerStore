import {
  PROVINCE_NAMES,
  type AdminOrderDto,
  type CancelOrderRequest,
  type OrderAddressDto,
  type UpdateOrderAddressRequest,
} from '@bha/shared';
import type { AuditDao } from '../../dao/audit-dao';
import type { InventoryDao } from '../../dao/inventory-dao';
import type { OrderDao } from '../../dao/order-dao';
import { transaction, type Db } from '../../db/database';
import { AppError, notFound } from '../../errors/app-error';
import type { Logger } from '../../logging/logger';
import type { AdminActor } from './admin-customer-service';
import type { AdminSalesService } from './admin-sales-service';

/**
 * Changes to placed orders from the admin order page (F-42, F-43, ADR-034). Stored amounts,
 * lines and tax lines are never recomputed.
 */
export class AdminOrderService {
  constructor(
    private readonly db: Db,
    private readonly orders: OrderDao,
    private readonly inventory: InventoryDao,
    private readonly audit: AuditDao,
    private readonly sales: AdminSalesService,
    private readonly logger: Logger,
  ) {}

  /**
   * Cancels a paid order: status, recorded simulated refund of the stored total, stock back for
   * every line with an `order_cancelled` movement, and an audit row, all in one transaction.
   */
  cancel(actor: AdminActor, orderNumber: string, input: CancelOrderRequest): AdminOrderDto {
    const order = this.orders.findByNumber(orderNumber);
    if (!order) throw notFound('We could not find that order.');
    transaction(this.db, () => {
      // The conditional update is the guard: a second cancel changes nothing and restocks nothing.
      if (!this.orders.markCancelled(order.id, input.reason)) {
        throw new AppError('ORDER_NOT_CANCELLABLE', 'Only paid orders can be cancelled.');
      }
      for (const line of this.orders.items(order.id)) {
        const after = this.inventory.adjust(line.productId, line.quantity);
        if (after === null) throw new Error(`No inventory row for product ${line.productId}.`);
        this.inventory.insertMovement({
          productId: line.productId,
          delta: line.quantity,
          quantityAfter: after,
          reason: 'order_cancelled',
          orderId: order.id,
          actorUserId: actor.userId,
          note: `Order ${order.orderNumber} cancelled`,
        });
      }
      this.audit.insert({
        actorUserId: actor.userId,
        action: 'order.cancel',
        entityType: 'order',
        entityId: order.orderNumber,
        before: { status: order.status },
        after: { status: 'cancelled', reason: input.reason, refundedCents: order.totalCents },
        requestId: actor.requestId,
      });
    });
    this.logger.info(
      { orderNumber: order.orderNumber, refundedCents: order.totalCents, actorId: actor.userId },
      'order cancelled',
    );
    return this.sales.getOrder(orderNumber);
  }

  /**
   * Edits the order's own shipping and/or billing address while it is paid (F-43). The shipping
   * province must stay the same because tax was charged for it (R-74); nothing is recomputed.
   */
  updateAddress(
    actor: AdminActor,
    orderNumber: string,
    input: UpdateOrderAddressRequest,
  ): AdminOrderDto {
    const order = this.orders.findByNumber(orderNumber);
    if (!order) throw notFound('We could not find that order.');
    if (order.status !== 'paid') {
      throw new AppError('ORDER_NOT_EDITABLE', 'Only paid orders can be changed.');
    }
    if (input.shipping && input.shipping.province !== order.shipping.province) {
      const charged = PROVINCE_NAMES[order.shipping.province];
      throw new AppError('VALIDATION_ERROR', 'Some fields need attention.', {
        details: [
          {
            path: 'shipping.province',
            message: `The province can't change after the order is placed: taxes were charged for ${charged}.`,
          },
        ],
      });
    }
    const shipping: OrderAddressDto | undefined = input.shipping && {
      ...input.shipping,
      line2: input.shipping.line2 || null,
      phone: input.shipping.phone || null,
      country: 'CA',
    };
    const billing: OrderAddressDto | undefined = input.billing && {
      ...input.billing,
      line2: input.billing.line2 || null,
      phone: null,
      country: 'CA',
    };
    transaction(this.db, () => {
      if (!this.orders.updateAddresses(order.id, shipping, billing)) {
        throw new AppError('ORDER_NOT_EDITABLE', 'Only paid orders can be changed.');
      }
      this.audit.insert({
        actorUserId: actor.userId,
        action: 'order.address.update',
        entityType: 'order',
        entityId: order.orderNumber,
        before: {
          ...(shipping && { shipping: order.shipping }),
          ...(billing && { billing: order.billing }),
        },
        after: { ...(shipping && { shipping }), ...(billing && { billing }) },
        requestId: actor.requestId,
      });
    });
    return this.sales.getOrder(orderNumber);
  }
}
