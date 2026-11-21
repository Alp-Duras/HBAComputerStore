import {
  cad,
  type AdminOrderDto,
  type AdminOrderRow,
  type AdminOrdersQuery,
  type PageMeta,
} from '@bha/shared';
import type { AdminQueryDao } from '../../dao/admin-query-dao';
import type { OrderDao } from '../../dao/order-dao';
import type { UserDao } from '../../dao/user-dao';
import { notFound } from '../../errors/app-error';
import type { OrderService } from '../ordering/order-service';

export const ADMIN_PAGE_SIZE = 25;

export function pageMeta(page: number, pageSize: number, total: number): PageMeta {
  return { page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
}

/** Sales history and order details for administrators (R-40, R-41). Read-only. */
export class AdminSalesService {
  constructor(
    private readonly queries: AdminQueryDao,
    private readonly orders: OrderDao,
    private readonly orderService: OrderService,
    private readonly users: UserDao,
  ) {}

  listOrders(query: AdminOrdersQuery): { data: AdminOrderRow[]; meta: PageMeta } {
    const page = query.page ?? 1;
    const { rows, total } = this.queries.listOrders(
      {
        customer: query.customer,
        product: query.product,
        from: query.from,
        to: query.to,
        status: query.status,
      },
      query.sort ?? 'placed_desc',
      page,
      ADMIN_PAGE_SIZE,
    );
    return {
      data: rows.map((r) => ({
        orderNumber: r.orderNumber,
        placedAt: r.placedAt,
        customer: {
          id: r.userId,
          username: r.username,
          name: `${r.firstName} ${r.lastName}`,
          email: r.email,
        },
        itemCount: r.itemCount,
        total: cad(r.totalCents),
        status: r.status,
      })),
      meta: pageMeta(page, ADMIN_PAGE_SIZE, total),
    };
  }

  getOrder(orderNumber: string): AdminOrderDto {
    const order = this.orders.findByNumber(orderNumber);
    if (!order) throw notFound('We could not find that order.');
    const user = this.users.findById(order.userId);
    return {
      ...this.orderService.toDto(order),
      customer: {
        id: order.userId,
        username: user?.username ?? 'unknown',
        name: user ? `${user.firstName} ${user.lastName}` : 'unknown',
        email: user?.email ?? '',
      },
      cancelReason: order.cancelReason,
    };
  }
}
