import type { CookieOptions, Request, Response } from 'express';
import type {
  AddCartItemRequest,
  CartEstimateRequest,
  CartQuery,
  SetCartQuantityRequest,
} from '@bha/shared';
import { inputOf } from '../../middleware/validate';
import type { CartEstimate, CartOwner, CartService } from './cart-service';

export const CART_COOKIE = 'bha_cart';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/** The raw guest cart token from the `bha_cart` cookie, if any. */
export function guestTokenOf(req: Request): string | undefined {
  const token: unknown = req.cookies?.[CART_COOKIE];
  return typeof token === 'string' && token.length > 0 && token.length <= 100 ? token : undefined;
}

function estimateFrom(query: CartQuery): CartEstimate {
  return { province: query.province ?? null, shippingMethod: query.shippingMethod ?? 'regular' };
}

/** HTTP in/out for the cart (API.md §5.4). Every response is the full CartDto. */
export class CartController {
  private readonly cookieOptions: CookieOptions;

  constructor(
    private readonly service: CartService,
    secureCookies: boolean,
  ) {
    this.cookieOptions = {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: secureCookies,
      maxAge: THIRTY_DAYS_MS,
    };
  }

  private owner(req: Request): CartOwner {
    return { userId: req.user?.id, guestToken: guestTokenOf(req) };
  }

  private send(res: Response, cart: unknown, status = 200): void {
    res.status(status).set('Cache-Control', 'no-store').json({ data: cart });
  }

  get = (req: Request, res: Response) => {
    const query = inputOf<CartQuery>(res, 'query');
    this.send(res, this.service.getCart(this.owner(req), estimateFrom(query)));
  };

  addItem = (req: Request, res: Response) => {
    const body = inputOf<AddCartItemRequest>(res, 'body');
    const query = inputOf<CartQuery>(res, 'query');
    const result = this.service.addItem(
      this.owner(req),
      body.productId,
      body.quantity,
      estimateFrom(query),
    );
    if (result.newGuestToken) res.cookie(CART_COOKIE, result.newGuestToken, this.cookieOptions);
    this.send(res, result.cart);
  };

  setQuantity = (req: Request, res: Response) => {
    const { productId } = inputOf<{ productId: number }>(res, 'params');
    const body = inputOf<SetCartQuantityRequest>(res, 'body');
    const query = inputOf<CartQuery>(res, 'query');
    this.send(
      res,
      this.service.setQuantity(this.owner(req), productId, body.quantity, estimateFrom(query)),
    );
  };

  removeItem = (req: Request, res: Response) => {
    const { productId } = inputOf<{ productId: number }>(res, 'params');
    const query = inputOf<CartQuery>(res, 'query');
    this.send(res, this.service.removeItem(this.owner(req), productId, estimateFrom(query)));
  };

  clear = (req: Request, res: Response) => {
    const query = inputOf<CartQuery>(res, 'query');
    this.send(res, this.service.clear(this.owner(req), estimateFrom(query)));
  };

  /** `POST /api/cart/estimate`: only the totals for a province and shipping method. */
  estimate = (req: Request, res: Response) => {
    const body = inputOf<CartEstimateRequest>(res, 'body');
    const cart = this.service.getCart(this.owner(req), {
      province: body.province,
      shippingMethod: body.shippingMethod ?? 'regular',
    });
    res.set('Cache-Control', 'no-store').json({ data: cart.totals });
  };
}
