import type { Db, Statement } from '../db/database';

export type MovementReason = 'sale' | 'admin_adjustment' | 'order_cancelled' | 'correction';

export interface NewMovement {
  productId: number;
  delta: number;
  quantityAfter: number;
  reason: MovementReason;
  orderId: number | null;
  actorUserId: number | null;
  note: string | null;
}

/**
 * Live stock in `app.db` `inventory` and its movement log (DATABASE.md §6.4, §10.2). Every stock
 * change and its movement row are written by the caller inside one transaction.
 */
export class InventoryDao {
  private readonly decrementStmt: Statement;
  private readonly adjustStmt: Statement;
  private readonly stockStmt: Statement;
  private readonly insertMovementStmt: Statement;

  constructor(db: Db) {
    // Conditional decrement: never below zero; `changes` tells whether it applied.
    this.decrementStmt = db.prepare(
      `UPDATE main.inventory
       SET stock_quantity = stock_quantity - CAST(? AS INTEGER), updated_at = datetime('now')
       WHERE product_id = ? AND stock_quantity >= CAST(? AS INTEGER)`,
    );
    this.adjustStmt = db.prepare(
      `UPDATE main.inventory
       SET stock_quantity = stock_quantity + CAST(? AS INTEGER), updated_at = datetime('now')
       WHERE product_id = ? AND stock_quantity + CAST(? AS INTEGER) >= 0`,
    );
    this.stockStmt = db.prepare('SELECT stock_quantity FROM main.inventory WHERE product_id = ?');
    this.insertMovementStmt = db.prepare(
      `INSERT INTO main.inventory_movements
         (product_id, delta, quantity_after, reason, order_id, actor_user_id, note)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
  }

  /** Current stock, or undefined when the product has no inventory row. */
  stockOf(productId: number): number | undefined {
    const row = this.stockStmt.get(productId) as { stock_quantity: number } | undefined;
    return row?.stock_quantity;
  }

  /** Removes `quantity` if at least that much is in stock. Returns the new stock, or null. */
  decrement(productId: number, quantity: number): number | null {
    const changed = Number(this.decrementStmt.run(quantity, productId, quantity).changes) === 1;
    return changed ? (this.stockOf(productId) ?? null) : null;
  }

  /** Adds a signed delta unless stock would go below zero. Returns the new stock, or null. */
  adjust(productId: number, delta: number): number | null {
    const changed = Number(this.adjustStmt.run(delta, productId, delta).changes) === 1;
    return changed ? (this.stockOf(productId) ?? null) : null;
  }

  insertMovement(movement: NewMovement): number {
    return Number(
      this.insertMovementStmt.run(
        movement.productId,
        movement.delta,
        movement.quantityAfter,
        movement.reason,
        movement.orderId,
        movement.actorUserId,
        movement.note,
      ).lastInsertRowid,
    );
  }
}
