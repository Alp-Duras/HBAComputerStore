import type { Request, Response } from 'express';
import type {
  CancelOrderRequest,
  UpdateOrderAddressRequest,
  SalesReportQuery,
  AdminReviewStatusRequest,
  AdminCustomersQuery,
  AdminInventoryQuery,
  AdminOrdersQuery,
  AdminUpdateCustomerRequest,
  CreateAddressRequest,
  CreateProductRequest,
  InventoryAdjustmentRequest,
  MovementsQuery,
  UpdateAddressRequest,
  UpdatePaymentMethodRequest,
  UpdateProductRequest,
} from '@bha/shared';
import { getUser } from '../../middleware/session';
import { inputOf } from '../../middleware/validate';
import type { AdminActor, AdminCustomerService } from './admin-customer-service';
import type { AdminInventoryService } from './admin-inventory-service';
import type { AdminProductService } from './admin-product-service';
import type { AdminOrderService } from './admin-order-service';
import type { AdminSalesService } from './admin-sales-service';
import type { ReviewService } from '../reviews/review-service';
import { renderInvoicePdf, sendInvoice } from '../ordering/invoice-pdf';
import { renderSalesReportPdf } from './sales-report-pdf';
import type { SalesReportService } from './sales-report-service';

function actorOf(req: Request): AdminActor {
  return { userId: getUser(req).id, requestId: typeof req.id === 'string' ? req.id : null };
}

function send(res: Response, body: unknown, status = 200): void {
  res.status(status).set('Cache-Control', 'no-store').json(body);
}

/** HTTP in/out for `/api/admin/*` (API.md §5.7). */
export class AdminController {
  constructor(
    private readonly sales: AdminSalesService,
    private readonly customers: AdminCustomerService,
    private readonly inventory: AdminInventoryService,
    private readonly products: AdminProductService,
    private readonly reviews: ReviewService,
    private readonly reports: SalesReportService,
    private readonly orderActions: AdminOrderService,
  ) {}

  listOrders = (_req: Request, res: Response) => {
    send(res, this.sales.listOrders(inputOf<AdminOrdersQuery>(res, 'query')));
  };

  getOrder = (_req: Request, res: Response) => {
    const { orderNumber } = inputOf<{ orderNumber: string }>(res, 'params');
    send(res, { data: this.sales.getOrder(orderNumber) });
  };

  updateOrderAddress = (req: Request, res: Response) => {
    const { orderNumber } = inputOf<{ orderNumber: string }>(res, 'params');
    const body = inputOf<UpdateOrderAddressRequest>(res, 'body');
    send(res, { data: this.orderActions.updateAddress(actorOf(req), orderNumber, body) });
  };

  cancelOrder = (req: Request, res: Response) => {
    const { orderNumber } = inputOf<{ orderNumber: string }>(res, 'params');
    const body = inputOf<CancelOrderRequest>(res, 'body');
    send(res, { data: this.orderActions.cancel(actorOf(req), orderNumber, body) });
  };

  listCustomers = (_req: Request, res: Response) => {
    send(res, this.customers.list(inputOf<AdminCustomersQuery>(res, 'query')));
  };

  getCustomer = (_req: Request, res: Response) => {
    const { userId } = inputOf<{ userId: number }>(res, 'params');
    send(res, { data: this.customers.detail(userId) });
  };

  updateCustomer = (req: Request, res: Response) => {
    const { userId } = inputOf<{ userId: number }>(res, 'params');
    const body = inputOf<AdminUpdateCustomerRequest>(res, 'body');
    send(res, { data: this.customers.update(actorOf(req), userId, body) });
  };

  createAddress = (req: Request, res: Response) => {
    const { userId } = inputOf<{ userId: number }>(res, 'params');
    const body = inputOf<CreateAddressRequest>(res, 'body');
    send(res, { data: this.customers.createAddress(actorOf(req), userId, body) }, 201);
  };

  updateAddress = (req: Request, res: Response) => {
    const { userId, addressId } = inputOf<{ userId: number; addressId: number }>(res, 'params');
    const body = inputOf<UpdateAddressRequest>(res, 'body');
    send(res, { data: this.customers.updateAddress(actorOf(req), userId, addressId, body) });
  };

  deleteAddress = (req: Request, res: Response) => {
    const { userId, addressId } = inputOf<{ userId: number; addressId: number }>(res, 'params');
    this.customers.deleteAddress(actorOf(req), userId, addressId);
    res.status(204).end();
  };

  updateCard = (req: Request, res: Response) => {
    const { userId, id } = inputOf<{ userId: number; id: number }>(res, 'params');
    const body = inputOf<UpdatePaymentMethodRequest>(res, 'body');
    send(res, { data: this.customers.updateCard(actorOf(req), userId, id, body) });
  };

  deleteCard = (req: Request, res: Response) => {
    const { userId, id } = inputOf<{ userId: number; id: number }>(res, 'params');
    this.customers.deleteCard(actorOf(req), userId, id);
    res.status(204).end();
  };

  listInventory = (_req: Request, res: Response) => {
    send(res, this.inventory.list(inputOf<AdminInventoryQuery>(res, 'query')));
  };

  adjustInventory = (req: Request, res: Response) => {
    const { productId } = inputOf<{ productId: number }>(res, 'params');
    const body = inputOf<InventoryAdjustmentRequest>(res, 'body');
    send(res, { data: this.inventory.adjust(actorOf(req), productId, body) }, 201);
  };

  productMovements = (_req: Request, res: Response) => {
    const { productId } = inputOf<{ productId: number }>(res, 'params');
    const { page } = inputOf<{ page?: number }>(res, 'query');
    send(res, this.inventory.productMovements(productId, page ?? 1));
  };

  movements = (_req: Request, res: Response) => {
    send(res, this.inventory.movements(inputOf<MovementsQuery>(res, 'query')));
  };

  getProduct = (_req: Request, res: Response) => {
    const { productId } = inputOf<{ productId: number }>(res, 'params');
    send(res, { data: this.products.get(productId) });
  };

  createProduct = (req: Request, res: Response) => {
    send(
      res,
      { data: this.products.create(actorOf(req), inputOf<CreateProductRequest>(res, 'body')) },
      201,
    );
  };

  updateProduct = (req: Request, res: Response) => {
    const { productId } = inputOf<{ productId: number }>(res, 'params');
    const body = inputOf<UpdateProductRequest>(res, 'body');
    send(res, { data: this.products.update(actorOf(req), productId, body) });
  };

  productReviews = (_req: Request, res: Response) => {
    const { productId } = inputOf<{ productId: number }>(res, 'params');
    send(res, { data: this.reviews.listForAdmin(productId) });
  };

  /** Any order's invoice PDF; the router already requires the admin role. */
  orderInvoice = async (_req: Request, res: Response) => {
    const { orderNumber } = inputOf<{ orderNumber: string }>(res, 'params');
    const order = this.sales.getOrder(orderNumber);
    sendInvoice(res, order.orderNumber, await renderInvoicePdf(order));
  };

  salesReport = async (req: Request, res: Response) => {
    const query = inputOf<SalesReportQuery>(res, 'query');
    const user = getUser(req);
    const data = this.reports.build(query, `${user.firstName} ${user.lastName}`);
    const pdf = await renderSalesReportPdf(data);
    res
      .status(200)
      .set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${data.fileName}"`,
        'Cache-Control': 'no-store',
      })
      .send(pdf);
  };

  setReviewStatus = (req: Request, res: Response) => {
    const { reviewId } = inputOf<{ reviewId: number }>(res, 'params');
    const { status } = inputOf<AdminReviewStatusRequest>(res, 'body');
    send(res, { data: this.reviews.setStatus(reviewId, status, actorOf(req)) });
  };
}
