import type { CardBrand, PaymentMethodDto } from '@bha/shared';
import type { Db, Statement } from '../db/database';

interface PaymentMethodRow {
  payment_method_id: number;
  user_id: number;
  cardholder_name: string;
  brand: CardBrand;
  last4: string;
  exp_month: number;
  exp_year: number;
  billing_address_id: number | null;
  is_default: number;
}

export interface PaymentMethodRecord extends PaymentMethodDto {
  userId: number;
}

export interface CardFields {
  brand: CardBrand;
  last4: string;
  expMonth: number;
  expYear: number;
  holderName: string;
  billingAddressId: number | null;
}

function toRecord(row: PaymentMethodRow): PaymentMethodRecord {
  return {
    id: row.payment_method_id,
    userId: row.user_id,
    brand: row.brand,
    last4: row.last4,
    expMonth: row.exp_month,
    expYear: row.exp_year,
    holderName: row.cardholder_name,
    billingAddressId: row.billing_address_id,
    isDefault: row.is_default === 1,
  };
}

export function toPaymentMethodDto(record: PaymentMethodRecord): PaymentMethodDto {
  const { userId: _userId, ...dto } = record;
  return dto;
}

const COLUMNS =
  'payment_method_id, user_id, cardholder_name, brand, last4, exp_month, exp_year, billing_address_id, is_default';

/**
 * All SQL for `payment_methods`: card display metadata only (ADR-028). The table has no column
 * that could hold a card number or CVV.
 */
export class PaymentMethodDao {
  private readonly listStmt: Statement;
  private readonly findStmt: Statement;
  private readonly defaultStmt: Statement;
  private readonly insertStmt: Statement;
  private readonly updateStmt: Statement;
  private readonly clearDefaultStmt: Statement;
  private readonly setDefaultStmt: Statement;
  private readonly deleteStmt: Statement;

  constructor(db: Db) {
    this.listStmt = db.prepare(
      `SELECT ${COLUMNS} FROM main.payment_methods WHERE user_id = ?
       ORDER BY is_default DESC, payment_method_id`,
    );
    this.findStmt = db.prepare(
      `SELECT ${COLUMNS} FROM main.payment_methods WHERE payment_method_id = ? AND user_id = ?`,
    );
    this.defaultStmt = db.prepare(
      `SELECT ${COLUMNS} FROM main.payment_methods WHERE user_id = ? AND is_default = 1`,
    );
    this.insertStmt = db.prepare(
      `INSERT INTO main.payment_methods
         (user_id, cardholder_name, brand, last4, exp_month, exp_year, billing_address_id, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    this.updateStmt = db.prepare(
      `UPDATE main.payment_methods
       SET cardholder_name = ?, exp_month = ?, exp_year = ?, billing_address_id = ?,
           updated_at = datetime('now')
       WHERE payment_method_id = ? AND user_id = ?`,
    );
    this.clearDefaultStmt = db.prepare(
      'UPDATE main.payment_methods SET is_default = 0 WHERE user_id = ? AND is_default = 1',
    );
    this.setDefaultStmt = db.prepare(
      "UPDATE main.payment_methods SET is_default = 1, updated_at = datetime('now') WHERE payment_method_id = ? AND user_id = ?",
    );
    this.deleteStmt = db.prepare(
      'DELETE FROM main.payment_methods WHERE payment_method_id = ? AND user_id = ?',
    );
  }

  list(userId: number): PaymentMethodRecord[] {
    return (this.listStmt.all(userId) as unknown as PaymentMethodRow[]).map(toRecord);
  }

  /** A card owned by the user, or undefined. */
  find(userId: number, id: number): PaymentMethodRecord | undefined {
    const row = this.findStmt.get(id, userId) as PaymentMethodRow | undefined;
    return row ? toRecord(row) : undefined;
  }

  findDefault(userId: number): PaymentMethodRecord | undefined {
    const row = this.defaultStmt.get(userId) as PaymentMethodRow | undefined;
    return row ? toRecord(row) : undefined;
  }

  insert(userId: number, card: CardFields, isDefault: boolean): number {
    return Number(
      this.insertStmt.run(
        userId,
        card.holderName,
        card.brand,
        card.last4,
        card.expMonth,
        card.expYear,
        card.billingAddressId,
        isDefault ? 1 : 0,
      ).lastInsertRowid,
    );
  }

  /** Updates holder, expiry and billing address (brand and last 4 never change). */
  update(
    userId: number,
    id: number,
    fields: Pick<CardFields, 'holderName' | 'expMonth' | 'expYear' | 'billingAddressId'>,
  ): void {
    this.updateStmt.run(
      fields.holderName,
      fields.expMonth,
      fields.expYear,
      fields.billingAddressId,
      id,
      userId,
    );
  }

  /** Makes one card the default. Call inside a transaction. */
  makeDefault(userId: number, id: number): void {
    this.clearDefaultStmt.run(userId);
    this.setDefaultStmt.run(id, userId);
  }

  delete(userId: number, id: number): boolean {
    return Number(this.deleteStmt.run(id, userId).changes) === 1;
  }
}
