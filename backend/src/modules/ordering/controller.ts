import type { Request, Response } from 'express';
import type { CheckoutRequest, QuoteRequest } from '@bha/shared';
import { getUser } from '../../middleware/session';
import { inputOf } from '../../middleware/validate';
import type { CheckoutFacade } from './checkout-facade';
import { renderInvoicePdf, sendInvoice } from './invoice-pdf';
import type { OrderService } from './order-service';
import type { QuoteService } from './quote-service';

/** HTTP in/out for checkout and the customer's orders (API.md §5.3, §5.5). */
export class OrderingController {
  constructor(
    private readonly quotes: QuoteService,
    private readonly checkout: CheckoutFacade,
    private readonly orders: OrderService,
  ) {}

  quote = (req: Request, res: Response) => {
    const body = inputOf<QuoteRequest>(res, 'body');
    res.set('Cache-Control', 'no-store').json({
      data: this.quotes.quote(getUser(req).id, body.shippingProvince, body.shippingMethod),
    });
  };

  placeOrder = async (req: Request, res: Response) => {
    const order = await this.checkout.placeOrder(
      getUser(req).id,
      inputOf<CheckoutRequest>(res, 'body'),
    );
    res.status(201).set('Cache-Control', 'no-store').json({ data: { order } });
  };

  listOrders = (req: Request, res: Response) => {
    const { page } = inputOf<{ page?: number }>(res, 'query');
    res.set('Cache-Control', 'no-store').json(this.orders.listForUser(getUser(req).id, page ?? 1));
  };

  getOrder = (req: Request, res: Response) => {
    const { orderNumber } = inputOf<{ orderNumber: string }>(res, 'params');
    res
      .set('Cache-Control', 'no-store')
      .json({ data: this.orders.getForUser(getUser(req).id, orderNumber) });
  };

  /** The customer's own order as a PDF invoice; someone else's order is a 404. */
  invoice = async (req: Request, res: Response) => {
    const { orderNumber } = inputOf<{ orderNumber: string }>(res, 'params');
    const order = this.orders.getForUser(getUser(req).id, orderNumber);
    sendInvoice(res, order.orderNumber, await renderInvoicePdf(order));
  };
}
