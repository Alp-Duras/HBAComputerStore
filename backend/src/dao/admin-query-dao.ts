import type {
  AdminOrderSort,
  CategorySlug,
  MovementReason,
  OrderStatus,
  PriceBasis,
  UserStatus,
} from '@bha/shared';
import { sqliteToIso, type Db } from '../db/database';

/** Escapes LIKE wildcards in user text; used with `ESCAPE '\\'`. */
function likeText(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** The day after a YYYY-MM-DD date, so `to` is inclusive. */
function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Allow-listed ORDER BY fragments; never built from input text. */
const ORDER_SORT_SQL: Record<AdminOrderSort, string> = {
  placed_desc: 'o.placed_at DESC, o.order_id DESC',
  placed_asc: 'o.placed_at ASC, o.order_id ASC',
  total_desc: 'o.total_cad_cents DESC, o.order_id DESC',
  total_asc: 'o.total_cad_cents ASC, o.order_id ASC',
};

export interface AdminOrderFilter {
  customer?: string | undefined;
  product?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  status?: OrderStatus | undefined;
}

export interface AdminOrderRowRecord {
  orderNumber: string;
  placedAt: string;
  userId: number;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  itemCount: number;
  totalCents: number;
  status: OrderStatus;
}

export interface CustomerRowRecord {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  status: UserStatus;
  orderCount: number;
  createdAt: string;
}

export interface InventoryRowRecord {
  productId: number;
  sku: string;
  name: string;
  categorySlug: CategorySlug;
  categoryName: string;
  priceCadCents: number | null;
  priceBasis: PriceBasis | null;
  stockQuantity: number;
  isActive: boolean;
  origin: 'catalog' | 'store';
}

export interface MovementRecord {
  id: number;
  productId: number;
  productName: string | null;
  productSku: string | null;
  delta: number;
  quantityAfter: number;
  reason: MovementReason;
  orderNumber: string | null;
  actorId: number | null;
  actorName: string | null;
  note: string | null;
  createdAt: string;
}

/**
 * Read-only queries for the administrator screens (R-40 to R-44). Filters are built from fixed
 * SQL fragments with bound values; sort orders come from an allow-list.
 */
export class AdminQueryDao {
  constructor(private readonly db: Db) {}

  /** Sales history with filters (R-40). */
  listOrders(
    filter: AdminOrderFilter,
    sort: AdminOrderSort,
    page: number,
    pageSize: number,
  ): { rows: AdminOrderRowRecord[]; total: number } {
    const where: string[] = [];
    const params: (string | number)[] = [];
    if (filter.customer) {
      where.push(
        `(u.username LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\'
          OR (u.first_name || ' ' || u.last_name) LIKE ? ESCAPE '\\')`,
      );
      const like = likeText(filter.customer);
      params.push(like, like, like);
    }
    if (filter.product) {
      const asId = /^\d+$/.test(filter.product) ? Number(filter.product) : -1;
      where.push(
        `EXISTS (SELECT 1 FROM main.order_items i WHERE i.order_id = o.order_id
                 AND (i.name_snapshot LIKE ? ESCAPE '\\' OR i.sku_snapshot = ? COLLATE NOCASE
                      OR i.product_id = ?))`,
      );
      params.push(likeText(filter.product), filter.product, asId);
    }
    if (filter.from) {
      where.push('o.placed_at >= ?');
      params.push(`${filter.from} 00:00:00`);
    }
    if (filter.to) {
      where.push('o.placed_at < ?');
      params.push(`${nextDay(filter.to)} 00:00:00`);
    }
    if (filter.status) {
      where.push('o.status = ?');
      params.push(filter.status);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const from = `FROM main.orders o JOIN main.users u ON u.user_id = o.user_id ${whereSql}`;
    const total = (this.db.prepare(`SELECT count(*) AS n ${from}`).get(...params) as { n: number })
      .n;
    const rows = this.db
      .prepare(
        `SELECT o.order_number, o.placed_at, o.status, o.total_cad_cents, u.user_id, u.username,
                u.first_name, u.last_name, u.email,
                (SELECT SUM(quantity) FROM main.order_items i WHERE i.order_id = o.order_id) AS item_count
         ${from} ORDER BY ${ORDER_SORT_SQL[sort]} LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, (page - 1) * pageSize) as {
      order_number: string;
      placed_at: string;
      status: OrderStatus;
      total_cad_cents: number;
      user_id: number;
      username: string;
      first_name: string;
      last_name: string;
      email: string;
      item_count: number | null;
    }[];
    return {
      total,
      rows: rows.map((r) => ({
        orderNumber: r.order_number,
        placedAt: sqliteToIso(r.placed_at),
        userId: r.user_id,
        username: r.username,
        firstName: r.first_name,
        lastName: r.last_name,
        email: r.email,
        itemCount: r.item_count ?? 0,
        totalCents: r.total_cad_cents,
        status: r.status,
      })),
    };
  }

  /** Customer accounts with search on username, email and name (R-42). */
  listCustomers(
    q: string | undefined,
    status: UserStatus | undefined,
    page: number,
    pageSize: number,
  ): { rows: CustomerRowRecord[]; total: number } {
    const where = ["u.role = 'customer'"];
    const params: (string | number)[] = [];
    if (q) {
      where.push(
        `(u.username LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\'
          OR (u.first_name || ' ' || u.last_name) LIKE ? ESCAPE '\\')`,
      );
      const like = likeText(q);
      params.push(like, like, like);
    }
    if (status) {
      where.push('u.status = ?');
      params.push(status);
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const total = (
      this.db.prepare(`SELECT count(*) AS n FROM main.users u ${whereSql}`).get(...params) as {
        n: number;
      }
    ).n;
    const rows = this.db
      .prepare(
        `SELECT u.user_id, u.username, u.email, u.first_name, u.last_name, u.status, u.created_at,
                (SELECT count(*) FROM main.orders o WHERE o.user_id = u.user_id) AS order_count
         FROM main.users u ${whereSql}
         ORDER BY u.created_at DESC, u.user_id DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, (page - 1) * pageSize) as {
      user_id: number;
      username: string;
      email: string;
      first_name: string;
      last_name: string;
      status: UserStatus;
      created_at: string;
      order_count: number;
    }[];
    return {
      total,
      rows: rows.map((r) => ({
        id: r.user_id,
        username: r.username,
        email: r.email,
        firstName: r.first_name,
        lastName: r.last_name,
        status: r.status,
        orderCount: r.order_count,
        createdAt: sqliteToIso(r.created_at),
      })),
    };
  }

  /** The stock table (R-43): search by name, SKU or id, category, low/out filters. */
  listInventory(
    filter: {
      q?: string | undefined;
      category?: CategorySlug | undefined;
      stock?: 'all' | 'low' | 'out' | undefined;
    },
    lowThreshold: number,
    page: number,
    pageSize: number,
  ): { rows: InventoryRowRecord[]; total: number } {
    const where: string[] = [];
    const params: (string | number)[] = [];
    if (filter.q) {
      if (/^\d+$/.test(filter.q)) {
        where.push('v.product_id = ?');
        params.push(Number(filter.q));
      } else {
        where.push(`(v.name LIKE ? ESCAPE '\\' OR v.sku = ? COLLATE NOCASE)`);
        params.push(likeText(filter.q), filter.q);
      }
    }
    if (filter.category) {
      where.push('v.category_slug = ?');
      params.push(filter.category);
    }
    if (filter.stock === 'out') where.push('v.stock_quantity = 0');
    if (filter.stock === 'low') {
      where.push('v.stock_quantity BETWEEN 1 AND ?');
      params.push(lowThreshold);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const total = (
      this.db.prepare(`SELECT count(*) AS n FROM v_catalog_items v ${whereSql}`).get(...params) as {
        n: number;
      }
    ).n;
    const rows = this.db
      .prepare(
        `SELECT v.product_id, v.sku, v.name, v.category_slug, v.category_name, v.price_cad_cents,
                v.price_basis, v.stock_quantity, v.is_active, v.origin
         FROM v_catalog_items v ${whereSql}
         ORDER BY v.stock_quantity ASC, v.product_id ASC LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, (page - 1) * pageSize) as {
      product_id: number;
      sku: string;
      name: string;
      category_slug: CategorySlug;
      category_name: string;
      price_cad_cents: number | null;
      price_basis: PriceBasis | null;
      stock_quantity: number;
      is_active: number;
      origin: 'catalog' | 'store';
    }[];
    return {
      total,
      rows: rows.map((r) => ({
        productId: r.product_id,
        sku: r.sku,
        name: r.name,
        categorySlug: r.category_slug,
        categoryName: r.category_name,
        priceCadCents: r.price_cad_cents,
        priceBasis: r.price_basis,
        stockQuantity: r.stock_quantity,
        isActive: r.is_active === 1,
        origin: r.origin,
      })),
    };
  }

  /** Movement history, for one product or globally with date and reason filters (R-44). */
  listMovements(
    filter: {
      productId?: number | undefined;
      from?: string | undefined;
      to?: string | undefined;
      reason?: MovementReason | undefined;
    },
    page: number,
    pageSize: number,
  ): { rows: MovementRecord[]; total: number } {
    const where: string[] = [];
    const params: (string | number)[] = [];
    if (filter.productId !== undefined) {
      where.push('m.product_id = ?');
      params.push(filter.productId);
    }
    if (filter.from) {
      where.push('m.created_at >= ?');
      params.push(`${filter.from} 00:00:00`);
    }
    if (filter.to) {
      where.push('m.created_at < ?');
      params.push(`${nextDay(filter.to)} 00:00:00`);
    }
    if (filter.reason) {
      where.push('m.reason = ?');
      params.push(filter.reason);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const total = (
      this.db
        .prepare(`SELECT count(*) AS n FROM main.inventory_movements m ${whereSql}`)
        .get(...params) as { n: number }
    ).n;
    const rows = this.db
      .prepare(
        `SELECT m.movement_id, m.product_id, m.delta, m.quantity_after, m.reason, m.note, m.created_at,
                o.order_number, u.user_id AS actor_id,
                CASE WHEN u.user_id IS NULL THEN NULL ELSE u.first_name || ' ' || u.last_name END AS actor_name,
                (SELECT v.name FROM v_catalog_items v WHERE v.product_id = m.product_id) AS product_name,
                (SELECT v.sku FROM v_catalog_items v WHERE v.product_id = m.product_id) AS product_sku
         FROM main.inventory_movements m
         LEFT JOIN main.orders o ON o.order_id = m.order_id
         LEFT JOIN main.users u ON u.user_id = m.actor_user_id
         ${whereSql}
         ORDER BY m.created_at DESC, m.movement_id DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, (page - 1) * pageSize) as {
      movement_id: number;
      product_id: number;
      delta: number;
      quantity_after: number;
      reason: MovementReason;
      note: string | null;
      created_at: string;
      order_number: string | null;
      actor_id: number | null;
      actor_name: string | null;
      product_name: string | null;
      product_sku: string | null;
    }[];
    return {
      total,
      rows: rows.map((r) => ({
        id: r.movement_id,
        productId: r.product_id,
        productName: r.product_name,
        productSku: r.product_sku,
        delta: r.delta,
        quantityAfter: r.quantity_after,
        reason: r.reason,
        orderNumber: r.order_number,
        actorId: r.actor_id,
        actorName: r.actor_name,
        note: r.note,
        createdAt: sqliteToIso(r.created_at),
      })),
    };
  }
}
