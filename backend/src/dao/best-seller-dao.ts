import type { CategorySlug } from '@bha/shared';
import type { Db } from '../db/database';

export interface RankedProduct {
  productId: number;
  units: number;
}

/**
 * Sales ranking for best sellers (F-19). Reads `orders`/`order_items` in app.db and the merged
 * catalog view; cancelled orders never count. The window is relative to SQLite's clock, the same
 * clock that stamps `orders.placed_at`.
 */
export class BestSellerDao {
  constructor(private readonly db: Db) {}

  /** Distinct non-cancelled orders in the window with at least one active product of the scope. */
  qualifyingOrders(windowDays: number, category?: CategorySlug): number {
    return (
      this.db
        .prepare(
          `SELECT count(DISTINCT o.order_id) AS n
           FROM orders o
           JOIN order_items oi ON oi.order_id = o.order_id
           JOIN v_catalog_items v ON v.product_id = oi.product_id
           WHERE o.status <> 'cancelled' AND o.placed_at >= datetime('now', ?)
             AND v.is_active = 1 AND (? IS NULL OR v.category_slug = ?)`,
        )
        .get(`-${windowDays} days`, category ?? null, category ?? null) as { n: number }
    ).n;
  }

  /** Active products by units sold in the window, ties by product id. */
  topSelling(windowDays: number, limit: number, category?: CategorySlug): RankedProduct[] {
    return (
      this.db
        .prepare(
          `SELECT oi.product_id, sum(oi.quantity) AS units
           FROM orders o
           JOIN order_items oi ON oi.order_id = o.order_id
           JOIN v_catalog_items v ON v.product_id = oi.product_id
           WHERE o.status <> 'cancelled' AND o.placed_at >= datetime('now', ?)
             AND v.is_active = 1 AND (? IS NULL OR v.category_slug = ?)
           GROUP BY oi.product_id
           ORDER BY units DESC, oi.product_id
           LIMIT ?`,
        )
        .all(`-${windowDays} days`, category ?? null, category ?? null, limit) as {
        product_id: number;
        units: number;
      }[]
    ).map((r) => ({ productId: r.product_id, units: r.units }));
  }

  /** Active products by the source dataset's rating count (the honest fallback), ties by id. */
  mostRated(limit: number, category?: CategorySlug): number[] {
    return (
      this.db
        .prepare(
          `SELECT v.product_id FROM v_catalog_items v
           WHERE v.is_active = 1 AND (? IS NULL OR v.category_slug = ?)
           ORDER BY v.rating_count DESC, v.product_id
           LIMIT ?`,
        )
        .all(category ?? null, category ?? null, limit) as { product_id: number }[]
    ).map((r) => r.product_id);
  }
}
