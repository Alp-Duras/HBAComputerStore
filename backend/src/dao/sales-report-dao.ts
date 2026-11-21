import type { CategorySlug } from '@bha/shared';
import type { Db } from '../db/database';

/** The report window and line filters, already validated and translated by the service. */
export interface SalesReportFilter {
  /** Inclusive SQLite datetime ("2026-10-01 00:00:00"). */
  from: string;
  /** Exclusive SQLite datetime. */
  to: string;
  category?: CategorySlug | undefined;
  brandId?: number | undefined;
}

export interface ReportOrderRow {
  orderId: number;
  orderNumber: string;
  placedAt: string;
  customer: string;
  totalCents: number;
  subtotalCents: number;
  /** Units on lines that match the line filters. */
  matchingUnits: number;
  /** Line totals of matching lines. */
  matchingMerchandiseCents: number;
}

export interface ReportGroupRow {
  label: string;
  units: number;
  merchandiseCents: number;
}

export interface ReportProductRow {
  productId: number;
  name: string;
  sku: string;
  units: number;
  merchandiseCents: number;
}

/**
 * Sales report SQL (F-35). Figures are the stored order amounts (`orders`, `order_items`), never
 * recomputed. Cancelled orders are excluded. Category and brand come from the merged catalog view
 * and filter order lines; an order counts when at least one of its lines matches.
 */
export class SalesReportDao {
  constructor(private readonly db: Db) {}

  private lineWhere(filter: SalesReportFilter): { sql: string; params: (string | number)[] } {
    const clauses = ["o.status <> 'cancelled'", 'o.placed_at >= ?', 'o.placed_at < ?'];
    const params: (string | number)[] = [filter.from, filter.to];
    if (filter.category) {
      clauses.push('v.category_slug = ?');
      params.push(filter.category);
    }
    if (filter.brandId !== undefined) {
      clauses.push('v.brand_id = ?');
      params.push(filter.brandId);
    }
    return { sql: clauses.join(' AND '), params };
  }

  /** Orders with at least one matching line, oldest first, with their matching units. */
  orders(filter: SalesReportFilter): ReportOrderRow[] {
    const where = this.lineWhere(filter);
    const rows = this.db
      .prepare(
        `SELECT o.order_id, o.order_number, o.placed_at, o.total_cad_cents, o.subtotal_cad_cents,
                u.first_name || ' ' || u.last_name AS customer,
                sum(oi.quantity) AS units, sum(oi.line_total_cad_cents) AS merchandise
         FROM orders o
         JOIN users u ON u.user_id = o.user_id
         JOIN order_items oi ON oi.order_id = o.order_id
         LEFT JOIN v_catalog_items v ON v.product_id = oi.product_id
         WHERE ${where.sql}
         GROUP BY o.order_id
         ORDER BY o.placed_at, o.order_id`,
      )
      .all(...where.params) as {
      order_id: number;
      order_number: string;
      placed_at: string;
      total_cad_cents: number;
      subtotal_cad_cents: number;
      customer: string;
      units: number;
      merchandise: number;
    }[];
    return rows.map((r) => ({
      orderId: r.order_id,
      orderNumber: r.order_number,
      placedAt: r.placed_at,
      customer: r.customer,
      totalCents: r.total_cad_cents,
      subtotalCents: r.subtotal_cad_cents,
      matchingUnits: r.units,
      matchingMerchandiseCents: r.merchandise,
    }));
  }

  /** Matching units and line totals grouped by category or by brand. */
  breakdown(filter: SalesReportFilter, by: 'category' | 'brand'): ReportGroupRow[] {
    const where = this.lineWhere(filter);
    const label = by === 'category' ? 'v.category_name' : 'v.brand_name';
    return (
      this.db
        .prepare(
          `SELECT coalesce(${label}, 'Unknown') AS label, sum(oi.quantity) AS units,
                  sum(oi.line_total_cad_cents) AS merchandise
           FROM orders o
           JOIN order_items oi ON oi.order_id = o.order_id
           LEFT JOIN v_catalog_items v ON v.product_id = oi.product_id
           WHERE ${where.sql}
           GROUP BY label
           ORDER BY merchandise DESC, label`,
        )
        .all(...where.params) as { label: string; units: number; merchandise: number }[]
    ).map((r) => ({ label: r.label, units: r.units, merchandiseCents: r.merchandise }));
  }

  /** The best-selling matching products by units, ties by line totals then product id. */
  topProducts(filter: SalesReportFilter, limit: number): ReportProductRow[] {
    const where = this.lineWhere(filter);
    return (
      this.db
        .prepare(
          `SELECT oi.product_id, max(oi.name_snapshot) AS name, max(oi.sku_snapshot) AS sku,
                  sum(oi.quantity) AS units, sum(oi.line_total_cad_cents) AS merchandise
           FROM orders o
           JOIN order_items oi ON oi.order_id = o.order_id
           LEFT JOIN v_catalog_items v ON v.product_id = oi.product_id
           WHERE ${where.sql}
           GROUP BY oi.product_id
           ORDER BY units DESC, merchandise DESC, oi.product_id
           LIMIT ?`,
        )
        .all(...where.params, limit) as {
        product_id: number;
        name: string;
        sku: string;
        units: number;
        merchandise: number;
      }[]
    ).map((r) => ({
      productId: r.product_id,
      name: r.name,
      sku: r.sku,
      units: r.units,
      merchandiseCents: r.merchandise,
    }));
  }

  /** Brand name by id (catalog or store brand), for the report header. */
  brandName(brandId: number): string | undefined {
    const row = this.db.prepare('SELECT name FROM v_brands WHERE brand_id = ?').get(brandId) as
      { name: string } | undefined;
    return row?.name;
  }
}
