import {
  MAX_LINE_QUANTITY,
  type CartDto,
  type CartLineDto,
  type CartLineIssue,
  type ProvinceCode,
  type ShippingMethod,
} from '@bha/shared';
import type { CartDao } from '../../dao/cart-dao';
import type { CatalogItem } from '../../dao/product-dao';
import { transaction, type Db } from '../../db/database';
import { AppError, notFound } from '../../errors/app-error';
import { hashToken, newToken } from '../../security/tokens';
import type { CatalogService } from '../catalog/catalog-service';
import type { PricingService } from '../pricing/pricing-service';
import type { TotalsService } from '../pricing/totals-service';

/** Who owns the cart for this request: the signed-in customer, otherwise the guest cookie. */
export interface CartOwner {
  /** The signed-in customer; when set, the guest cookie is ignored. */
  userId?: number | undefined;
  /** Raw guest token from the `bha_cart` cookie, if any. */
  guestToken: string | undefined;
}

export interface CartEstimate {
  province: ProvinceCode | null;
  shippingMethod: ShippingMethod;
}

export interface CartResult {
  cart: CartDto;
  /** A new guest token to set as the `bha_cart` cookie (first add only). */
  newGuestToken?: string;
}

type PurchaseProblem = 'price_unavailable' | 'out_of_stock' | 'inactive';

/** Why a product cannot be bought right now, or null when it can. */
export function purchaseProblem(item: CatalogItem): PurchaseProblem | null {
  if (!item.isActive) return 'inactive';
  if (item.priceCadCents === null) return 'price_unavailable';
  if (item.stockQuantity <= 0) return 'out_of_stock';
  return null;
}

/**
 * Cart rules (DATABASE.md §6.2, FR-CART-1 to FR-CART-4): only purchasable products, quantity from
 * 1 to min(stock, 99), no stored prices; every response is the full cart with server totals.
 */
export class CartService {
  constructor(
    private readonly db: Db,
    private readonly carts: CartDao,
    private readonly catalog: CatalogService,
    private readonly pricing: PricingService,
    private readonly totals: TotalsService,
  ) {}

  private findCartId(owner: CartOwner): number | undefined {
    if (owner.userId !== undefined) return this.carts.findByUser(owner.userId)?.cartId;
    if (!owner.guestToken) return undefined;
    return this.carts.findByGuestHash(hashToken(owner.guestToken))?.cartId;
  }

  /** The cart id for this owner, creating the cart when needed. Call inside a transaction. */
  private ensureCart(owner: CartOwner): { cartId: number; newGuestToken?: string } {
    const existing = this.findCartId(owner);
    if (existing !== undefined) return { cartId: existing };
    if (owner.userId !== undefined) return { cartId: this.carts.createForUser(owner.userId) };
    this.carts.deleteStaleGuestCarts();
    const newGuestToken = newToken();
    return { cartId: this.carts.createGuest(hashToken(newGuestToken)), newGuestToken };
  }

  /**
   * Merges the guest cart into the customer's cart on sign-in or registration (F-01, TS-CART-7):
   * quantities are summed and capped at stock and 99, then the guest cart is deleted. Call inside
   * the sign-in transaction.
   */
  mergeGuestCart(userId: number, guestToken: string | undefined): void {
    if (!guestToken) return;
    const guest = this.carts.findByGuestHash(hashToken(guestToken));
    if (!guest) return;
    const guestLines = this.carts.items(guest.cartId);
    if (guestLines.length > 0) {
      const { cartId } = this.ensureCart({ userId, guestToken: undefined });
      const items = new Map(
        this.catalog.itemsByIds(guestLines.map((l) => l.productId)).map((i) => [i.id, i]),
      );
      for (const line of guestLines) {
        const item = items.get(line.productId);
        if (!item) continue;
        const sum = (this.carts.item(cartId, line.productId)?.quantity ?? 0) + line.quantity;
        // Unpurchasable lines keep their quantity so the cart shows the issue instead of hiding it.
        const cap = purchaseProblem(item)
          ? MAX_LINE_QUANTITY
          : Math.min(item.stockQuantity, MAX_LINE_QUANTITY);
        this.carts.upsert(cartId, line.productId, Math.max(1, Math.min(sum, cap)));
      }
    }
    this.carts.deleteCart(guest.cartId);
  }

  /** The current cart (an empty one when none exists; no cookie is set by reading). */
  getCart(owner: CartOwner, estimate: CartEstimate): CartDto {
    return this.build(this.findCartId(owner), estimate);
  }

  /** Adds to a line (R-22), creating the guest cart on the first add. */
  addItem(
    owner: CartOwner,
    productId: number,
    quantity: number,
    estimate: CartEstimate,
  ): CartResult {
    const item = this.catalog.findItem(productId); // 404 before any write (DATABASE.md §7)
    this.assertPurchasable(item);
    let newGuestToken: string | undefined;
    transaction(this.db, () => {
      const ensured = this.ensureCart(owner);
      const cartId = ensured.cartId;
      newGuestToken = ensured.newGuestToken;
      const next = (this.carts.item(cartId, productId)?.quantity ?? 0) + quantity;
      this.assertQuantity(item, next);
      this.carts.upsert(cartId, productId, next);
    });
    const result: CartResult = {
      cart: this.getCart(newGuestToken ? { guestToken: newGuestToken } : owner, estimate),
    };
    if (newGuestToken) result.newGuestToken = newGuestToken;
    return result;
  }

  /** Sets a line's absolute quantity (R-23, R-27). */
  setQuantity(
    owner: CartOwner,
    productId: number,
    quantity: number,
    estimate: CartEstimate,
  ): CartDto {
    const cartId = this.findCartId(owner);
    if (cartId === undefined || !this.carts.item(cartId, productId)) {
      throw notFound('This part is not in your cart.');
    }
    const item = this.catalog.findItem(productId);
    this.assertPurchasable(item);
    this.assertQuantity(item, quantity);
    transaction(this.db, () => this.carts.setQuantity(cartId, productId, quantity));
    return this.build(cartId, estimate);
  }

  /** Removes a line (R-23). */
  removeItem(owner: CartOwner, productId: number, estimate: CartEstimate): CartDto {
    const cartId = this.findCartId(owner);
    if (
      cartId === undefined ||
      !transaction(this.db, () => this.carts.deleteItem(cartId, productId))
    ) {
      throw notFound('This part is not in your cart.');
    }
    return this.build(cartId, estimate);
  }

  /** Empties a customer's cart without its own transaction: only for the checkout commit. */
  clearUserCartInTransaction(userId: number): void {
    const cart = this.carts.findByUser(userId);
    if (cart) this.carts.clear(cart.cartId);
  }

  /** Empties the cart. */
  clear(owner: CartOwner, estimate: CartEstimate): CartDto {
    const cartId = this.findCartId(owner);
    if (cartId !== undefined) transaction(this.db, () => this.carts.clear(cartId));
    return this.build(cartId, estimate);
  }

  private assertPurchasable(item: CatalogItem): void {
    const problem = purchaseProblem(item);
    if (!problem) return;
    const messages: Record<PurchaseProblem, string> = {
      price_unavailable: 'This part has no price, so it cannot be added to the cart.',
      out_of_stock: 'This part is out of stock.',
      inactive: 'This part is not available to buy right now.',
    };
    throw new AppError('PRODUCT_NOT_PURCHASABLE', messages[problem], {
      details: [{ productId: item.id, reason: problem }],
    });
  }

  private assertQuantity(item: CatalogItem, requested: number): void {
    if (requested > item.stockQuantity) {
      throw new AppError(
        'INSUFFICIENT_STOCK',
        `Only ${item.stockQuantity} available. Reduce the quantity to continue.`,
        { details: [{ productId: item.id, requested, available: item.stockQuantity }] },
      );
    }
    if (requested > MAX_LINE_QUANTITY) {
      throw new AppError(
        'VALIDATION_ERROR',
        `You can buy at most ${MAX_LINE_QUANTITY} of one part.`,
        {
          details: [
            { path: 'quantity', message: `The quantity can be at most ${MAX_LINE_QUANTITY}.` },
          ],
        },
      );
    }
  }

  /** Builds the full cart DTO with current prices, line issues and estimated totals. */
  private build(cartId: number | undefined, estimate: CartEstimate): CartDto {
    const rows = cartId === undefined ? [] : this.carts.items(cartId);
    const items = new Map(
      this.catalog.itemsByIds(rows.map((r) => r.productId)).map((i) => [i.id, i]),
    );
    const present = rows.filter((r) => items.has(r.productId));
    const summaries = new Map(
      this.catalog.summaries(present.map((r) => items.get(r.productId)!)).map((s) => [s.id, s]),
    );

    let subtotal = 0;
    const lines: CartLineDto[] = present.map((row) => {
      const item = items.get(row.productId)!;
      const unitPrice = this.pricing.priceOf(item, { includeSource: true });
      let issue: CartLineIssue | null = null;
      if (purchaseProblem(item))
        issue = { code: 'PRODUCT_NOT_PURCHASABLE', available: item.stockQuantity };
      else if (row.quantity > item.stockQuantity)
        issue = { code: 'INSUFFICIENT_STOCK', available: item.stockQuantity };
      const lineTotal = unitPrice ? unitPrice.amount.cents * row.quantity : null;
      if (lineTotal !== null && !issue) subtotal += lineTotal;
      return {
        product: summaries.get(row.productId)!,
        quantity: row.quantity,
        unitPrice,
        lineTotal: lineTotal === null ? null : { cents: lineTotal, currency: 'CAD' },
        issue,
      };
    });

    const purchasableLines = lines.filter((l) => !l.issue);
    return {
      lines,
      itemCount: lines.reduce((sum, l) => sum + l.quantity, 0),
      totals: this.totals.cartTotals({
        subtotalCents: subtotal,
        hasItems: purchasableLines.length > 0,
        province: estimate.province,
        shippingMethod: estimate.shippingMethod,
      }),
      canCheckout: lines.length > 0 && purchasableLines.length === lines.length,
    };
  }
}
