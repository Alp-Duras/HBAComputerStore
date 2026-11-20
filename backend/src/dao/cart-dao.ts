import type { Db, Statement } from '../db/database';

export interface CartRow {
  cartId: number;
  userId: number | null;
}

export interface CartItemRow {
  productId: number;
  quantity: number;
}

/** All SQL for carts and cart lines (DATABASE.md §6.2). */
export class CartDao {
  private readonly byGuestStmt: Statement;
  private readonly byUserStmt: Statement;
  private readonly insertGuestStmt: Statement;
  private readonly insertUserStmt: Statement;
  private readonly deleteCartStmt: Statement;
  private readonly itemsStmt: Statement;
  private readonly itemStmt: Statement;
  private readonly upsertStmt: Statement;
  private readonly setQtyStmt: Statement;
  private readonly deleteItemStmt: Statement;
  private readonly clearStmt: Statement;
  private readonly touchStmt: Statement;
  private readonly deleteStaleGuestsStmt: Statement;

  constructor(db: Db) {
    this.byGuestStmt = db.prepare(
      'SELECT cart_id, user_id FROM main.carts WHERE guest_token_hash = ?',
    );
    this.byUserStmt = db.prepare('SELECT cart_id, user_id FROM main.carts WHERE user_id = ?');
    this.insertGuestStmt = db.prepare('INSERT INTO main.carts (guest_token_hash) VALUES (?)');
    this.insertUserStmt = db.prepare('INSERT INTO main.carts (user_id) VALUES (?)');
    this.deleteCartStmt = db.prepare('DELETE FROM main.carts WHERE cart_id = ?');
    this.itemsStmt = db.prepare(
      'SELECT product_id, quantity FROM main.cart_items WHERE cart_id = ? ORDER BY added_at, product_id',
    );
    this.itemStmt = db.prepare(
      'SELECT product_id, quantity FROM main.cart_items WHERE cart_id = ? AND product_id = ?',
    );
    this.upsertStmt = db.prepare(
      `INSERT INTO main.cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?)
       ON CONFLICT (cart_id, product_id) DO UPDATE SET quantity = excluded.quantity`,
    );
    this.setQtyStmt = db.prepare(
      'UPDATE main.cart_items SET quantity = ? WHERE cart_id = ? AND product_id = ?',
    );
    this.deleteItemStmt = db.prepare(
      'DELETE FROM main.cart_items WHERE cart_id = ? AND product_id = ?',
    );
    this.clearStmt = db.prepare('DELETE FROM main.cart_items WHERE cart_id = ?');
    this.touchStmt = db.prepare(
      "UPDATE main.carts SET updated_at = datetime('now') WHERE cart_id = ?",
    );
    this.deleteStaleGuestsStmt = db.prepare(
      `DELETE FROM main.carts WHERE user_id IS NULL AND updated_at < datetime('now', '-30 days')`,
    );
  }

  /** The guest cart for a hashed cookie token. */
  findByGuestHash(tokenHash: string): CartRow | undefined {
    const row = this.byGuestStmt.get(tokenHash) as
      { cart_id: number; user_id: number | null } | undefined;
    return row ? { cartId: row.cart_id, userId: row.user_id } : undefined;
  }

  /** The cart of a signed-in customer. */
  findByUser(userId: number): CartRow | undefined {
    const row = this.byUserStmt.get(userId) as
      { cart_id: number; user_id: number | null } | undefined;
    return row ? { cartId: row.cart_id, userId: row.user_id } : undefined;
  }

  /** Creates a customer's cart and returns its id. */
  createForUser(userId: number): number {
    return Number(this.insertUserStmt.run(userId).lastInsertRowid);
  }

  /** Deletes a cart and its lines (used after merging a guest cart). */
  deleteCart(cartId: number): void {
    this.deleteCartStmt.run(cartId);
  }

  /** Creates a guest cart and returns its id. */
  createGuest(tokenHash: string): number {
    return Number(this.insertGuestStmt.run(tokenHash).lastInsertRowid);
  }

  /** Lines in the order they were added. */
  items(cartId: number): CartItemRow[] {
    return (this.itemsStmt.all(cartId) as { product_id: number; quantity: number }[]).map((r) => ({
      productId: r.product_id,
      quantity: r.quantity,
    }));
  }

  /** One line, or undefined. */
  item(cartId: number, productId: number): CartItemRow | undefined {
    const r = this.itemStmt.get(cartId, productId) as
      { product_id: number; quantity: number } | undefined;
    return r ? { productId: r.product_id, quantity: r.quantity } : undefined;
  }

  /** Inserts a line or replaces its quantity. */
  upsert(cartId: number, productId: number, quantity: number): void {
    this.upsertStmt.run(cartId, productId, quantity);
    this.touchStmt.run(cartId);
  }

  /** Sets the quantity of an existing line; returns false when the line does not exist. */
  setQuantity(cartId: number, productId: number, quantity: number): boolean {
    const changed = Number(this.setQtyStmt.run(quantity, cartId, productId).changes) === 1;
    if (changed) this.touchStmt.run(cartId);
    return changed;
  }

  /** Removes one line; returns false when it did not exist. */
  deleteItem(cartId: number, productId: number): boolean {
    const removed = Number(this.deleteItemStmt.run(cartId, productId).changes) === 1;
    if (removed) this.touchStmt.run(cartId);
    return removed;
  }

  /** Removes every line. */
  clear(cartId: number): void {
    this.clearStmt.run(cartId);
    this.touchStmt.run(cartId);
  }

  /** Opportunistic cleanup of guest carts untouched for 30 days (no background worker). */
  deleteStaleGuestCarts(): number {
    return Number(this.deleteStaleGuestsStmt.run().changes);
  }
}
