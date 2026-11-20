import type {
  OrderAddressDto,
  OrderStatus,
  PriceBasis,
  ProvinceCode,
  ShippingMethod,
  TaxCode,
} from '@bha/shared';
import { sqliteToIso, type Db, type Statement } from '../db/database';

export interface OrderRecord {
  id: number;
  orderNumber: string;
  userId: number;
  status: OrderStatus;
  subtotalCents: number;
  discountCents: number;
  shippingMethod: ShippingMethod;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  taxRatesVersion: string;
  shipping: OrderAddressDto;
  billing: OrderAddressDto;
  cardBrand: string | null;
  cardLast4: string | null;
  placedAt: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  refundedCents: number | null;
}

export interface OrderItemRecord {
  productId: number;
  sku: string;
  name: string;
  priceBasis: PriceBasis;
  sourceUnitPriceEurCents: number | null;
  unitPriceCadCents: number;
  quantity: number;
  lineTotalCadCents: number;
}

export interface OrderTaxLineRecord {
  code: TaxCode;
  label: string;
  ratePpm: number;
  taxableBaseCents: number;
  amountCents: number;
}

export type NewOrder = Omit<
  OrderRecord,
  'status' | 'placedAt' | 'cancelledAt' | 'cancelReason' | 'refundedCents'
> & { paymentAttemptId: number | null };

export interface OrderSummaryRecord {
  orderNumber: string;
  placedAt: string;
  status: OrderStatus;
  itemCount: number;
  totalCents: number;
}

interface OrderRow {
  order_id: number;
  order_number: string;
  user_id: number;
  status: OrderStatus;
  subtotal_cad_cents: number;
  discount_cad_cents: number;
  shipping_method: ShippingMethod;
  shipping_cad_cents: number;
  tax_cad_cents: number;
  total_cad_cents: number;
  tax_rates_version: string;
  ship_full_name: string;
  ship_line1: string;
  ship_line2: string | null;
  ship_city: string;
  ship_province: ProvinceCode;
  ship_postal_code: string;
  ship_phone: string | null;
  bill_full_name: string;
  bill_line1: string;
  bill_line2: string | null;
  bill_city: string;
  bill_province: ProvinceCode;
  bill_postal_code: string;
  card_brand: string | null;
  card_last4: string | null;
  placed_at: string;
  cancelled_at: string | null;
  cancel_reason: string | null;
  refunded_cad_cents: number | null;
}

export function toOrderRecord(r: OrderRow): OrderRecord {
  return {
    id: r.order_id,
    orderNumber: r.order_number,
    userId: r.user_id,
    status: r.status,
    subtotalCents: r.subtotal_cad_cents,
    discountCents: r.discount_cad_cents,
    shippingMethod: r.shipping_method,
    shippingCents: r.shipping_cad_cents,
    taxCents: r.tax_cad_cents,
    totalCents: r.total_cad_cents,
    taxRatesVersion: r.tax_rates_version,
    shipping: {
      fullName: r.ship_full_name,
      line1: r.ship_line1,
      line2: r.ship_line2,
      city: r.ship_city,
      province: r.ship_province,
      postalCode: r.ship_postal_code,
      phone: r.ship_phone,
      country: 'CA',
    },
    billing: {
      fullName: r.bill_full_name,
      line1: r.bill_line1,
      line2: r.bill_line2,
      city: r.bill_city,
      province: r.bill_province,
      postalCode: r.bill_postal_code,
      phone: null,
      country: 'CA',
    },
    cardBrand: r.card_brand,
    cardLast4: r.card_last4,
    placedAt: sqliteToIso(r.placed_at),
    cancelledAt: r.cancelled_at === null ? null : sqliteToIso(r.cancelled_at),
    cancelReason: r.cancel_reason,
    refundedCents: r.refunded_cad_cents,
  };
}

/** All SQL for orders, order lines and order tax lines (DATABASE.md §6.4). Orders are immutable. */
export class OrderDao {
  private readonly nextIdStmt: Statement;
  private readonly insertStmt: Statement;
  private readonly insertItemStmt: Statement;
  private readonly insertTaxStmt: Statement;
  private readonly byNumberStmt: Statement;
  private readonly itemsStmt: Statement;
  private readonly taxStmt: Statement;
  private readonly listByUserStmt: Statement;
  private readonly countByUserStmt: Statement;

  constructor(private readonly db: Db) {
    this.nextIdStmt = db.prepare('SELECT COALESCE(MAX(order_id), 0) + 1 AS id FROM main.orders');
    this.insertStmt = db.prepare(
      `INSERT INTO main.orders (
         order_id, order_number, user_id, subtotal_cad_cents, discount_cad_cents, shipping_method,
         shipping_cad_cents, tax_cad_cents, total_cad_cents, tax_rates_version,
         ship_full_name, ship_line1, ship_line2, ship_city, ship_province, ship_postal_code, ship_phone,
         bill_full_name, bill_line1, bill_line2, bill_city, bill_province, bill_postal_code,
         card_brand, card_last4, payment_attempt_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    this.insertItemStmt = db.prepare(
      `INSERT INTO main.order_items (
         order_id, product_id, sku_snapshot, name_snapshot, price_basis,
         source_unit_price_eur_cents, unit_price_cad_cents, quantity, line_total_cad_cents)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    this.insertTaxStmt = db.prepare(
      `INSERT INTO main.order_tax_lines
         (order_id, tax_code, label, rate_ppm, taxable_base_cad_cents, amount_cad_cents)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    this.byNumberStmt = db.prepare('SELECT * FROM main.orders WHERE order_number = ?');
    this.itemsStmt = db.prepare(
      `SELECT product_id, sku_snapshot, name_snapshot, price_basis, source_unit_price_eur_cents,
              unit_price_cad_cents, quantity, line_total_cad_cents
       FROM main.order_items WHERE order_id = ? ORDER BY order_item_id`,
    );
    this.taxStmt = db.prepare(
      `SELECT tax_code, label, rate_ppm, taxable_base_cad_cents, amount_cad_cents
       FROM main.order_tax_lines WHERE order_id = ?
       ORDER BY CASE tax_code WHEN 'GST' THEN 0 WHEN 'HST' THEN 1 ELSE 2 END, tax_code`,
    );
    this.listByUserStmt = db.prepare(
      `SELECT o.order_number, o.placed_at, o.status, o.total_cad_cents,
              (SELECT SUM(quantity) FROM main.order_items i WHERE i.order_id = o.order_id) AS item_count
       FROM main.orders o WHERE o.user_id = ?
       ORDER BY o.placed_at DESC, o.order_id DESC LIMIT ? OFFSET ?`,
    );
    this.countByUserStmt = db.prepare('SELECT count(*) AS n FROM main.orders WHERE user_id = ?');
  }

  /**
   * Cancels a paid order and records the simulated refund of its stored total (F-42). The status
   * condition makes it a no-op for any other status; returns false when nothing changed.
   */
  markCancelled(orderId: number, reason: string): boolean {
    return (
      this.db
        .prepare(
          `UPDATE main.orders SET status = 'cancelled', cancelled_at = datetime('now'),
             cancel_reason = ?, refunded_cad_cents = total_cad_cents, updated_at = datetime('now')
           WHERE order_id = ? AND status = 'paid'`,
        )
        .run(reason, orderId).changes === 1
    );
  }

  /**
   * Replaces the order's own copy of its shipping and/or billing address while it is paid
   * (F-43). Amounts are never touched. Returns false when the order is no longer paid.
   */
  updateAddresses(
    orderId: number,
    shipping: OrderAddressDto | undefined,
    billing: OrderAddressDto | undefined,
  ): boolean {
    const sets: string[] = [];
    const params: (string | null)[] = [];
    if (shipping) {
      sets.push(
        'ship_full_name = ?, ship_line1 = ?, ship_line2 = ?, ship_city = ?, ship_province = ?, ship_postal_code = ?, ship_phone = ?',
      );
      params.push(
        shipping.fullName,
        shipping.line1,
        shipping.line2,
        shipping.city,
        shipping.province,
        shipping.postalCode,
        shipping.phone,
      );
    }
    if (billing) {
      sets.push(
        'bill_full_name = ?, bill_line1 = ?, bill_line2 = ?, bill_city = ?, bill_province = ?, bill_postal_code = ?',
      );
      params.push(
        billing.fullName,
        billing.line1,
        billing.line2,
        billing.city,
        billing.province,
        billing.postalCode,
      );
    }
    if (sets.length === 0) return false;
    return (
      this.db
        .prepare(
          `UPDATE main.orders SET ${sets.join(', ')}, updated_at = datetime('now')
           WHERE order_id = ? AND status = 'paid'`,
        )
        .run(...params, orderId).changes === 1
    );
  }

  /** The next order id (single process, called inside the commit transaction). */
  nextId(): number {
    return (this.nextIdStmt.get() as { id: number }).id;
  }

  insert(order: NewOrder): void {
    const s = order.shipping;
    const b = order.billing;
    this.insertStmt.run(
      order.id,
      order.orderNumber,
      order.userId,
      order.subtotalCents,
      order.discountCents,
      order.shippingMethod,
      order.shippingCents,
      order.taxCents,
      order.totalCents,
      order.taxRatesVersion,
      s.fullName,
      s.line1,
      s.line2,
      s.city,
      s.province,
      s.postalCode,
      s.phone,
      b.fullName,
      b.line1,
      b.line2,
      b.city,
      b.province,
      b.postalCode,
      order.cardBrand,
      order.cardLast4,
      order.paymentAttemptId,
    );
  }

  insertItem(orderId: number, item: OrderItemRecord): void {
    this.insertItemStmt.run(
      orderId,
      item.productId,
      item.sku,
      item.name,
      item.priceBasis,
      item.sourceUnitPriceEurCents,
      item.unitPriceCadCents,
      item.quantity,
      item.lineTotalCadCents,
    );
  }

  insertTaxLine(orderId: number, line: OrderTaxLineRecord): void {
    this.insertTaxStmt.run(
      orderId,
      line.code,
      line.label,
      line.ratePpm,
      line.taxableBaseCents,
      line.amountCents,
    );
  }

  findByNumber(orderNumber: string): OrderRecord | undefined {
    const row = this.byNumberStmt.get(orderNumber) as OrderRow | undefined;
    return row ? toOrderRecord(row) : undefined;
  }

  items(orderId: number): OrderItemRecord[] {
    return (
      this.itemsStmt.all(orderId) as {
        product_id: number;
        sku_snapshot: string;
        name_snapshot: string;
        price_basis: PriceBasis;
        source_unit_price_eur_cents: number | null;
        unit_price_cad_cents: number;
        quantity: number;
        line_total_cad_cents: number;
      }[]
    ).map((r) => ({
      productId: r.product_id,
      sku: r.sku_snapshot,
      name: r.name_snapshot,
      priceBasis: r.price_basis,
      sourceUnitPriceEurCents: r.source_unit_price_eur_cents,
      unitPriceCadCents: r.unit_price_cad_cents,
      quantity: r.quantity,
      lineTotalCadCents: r.line_total_cad_cents,
    }));
  }

  taxLines(orderId: number): OrderTaxLineRecord[] {
    return (
      this.taxStmt.all(orderId) as {
        tax_code: TaxCode;
        label: string;
        rate_ppm: number;
        taxable_base_cad_cents: number;
        amount_cad_cents: number;
      }[]
    ).map((r) => ({
      code: r.tax_code,
      label: r.label,
      ratePpm: r.rate_ppm,
      taxableBaseCents: r.taxable_base_cad_cents,
      amountCents: r.amount_cad_cents,
    }));
  }

  /** A customer's orders, newest first. */
  listByUser(
    userId: number,
    page: number,
    pageSize: number,
  ): { rows: OrderSummaryRecord[]; total: number } {
    const rows = (
      this.listByUserStmt.all(userId, pageSize, (page - 1) * pageSize) as {
        order_number: string;
        placed_at: string;
        status: OrderStatus;
        total_cad_cents: number;
        item_count: number | null;
      }[]
    ).map((r) => ({
      orderNumber: r.order_number,
      placedAt: sqliteToIso(r.placed_at),
      status: r.status,
      itemCount: r.item_count ?? 0,
      totalCents: r.total_cad_cents,
    }));
    const total = (this.countByUserStmt.get(userId) as { n: number }).n;
    return { rows, total };
  }
}
