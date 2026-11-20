import type { AddressDto, AddressKind, ProvinceCode } from '@bha/shared';
import type { Db, Statement } from '../db/database';

interface AddressRow {
  address_id: number;
  user_id: number;
  kind: AddressKind;
  is_default: number;
  full_name: string;
  line1: string;
  line2: string | null;
  city: string;
  province: ProvinceCode;
  postal_code: string;
  phone: string | null;
}

export interface AddressFields {
  fullName: string;
  line1: string;
  line2: string | null;
  city: string;
  province: ProvinceCode;
  postalCode: string;
  phone: string | null;
}

export interface AddressRecord extends AddressDto {
  userId: number;
}

function toRecord(row: AddressRow): AddressRecord {
  return {
    id: row.address_id,
    userId: row.user_id,
    kind: row.kind,
    isDefault: row.is_default === 1,
    fullName: row.full_name,
    line1: row.line1,
    line2: row.line2,
    city: row.city,
    province: row.province,
    postalCode: row.postal_code,
    phone: row.phone,
    country: 'CA',
  };
}

export function toAddressDto(record: AddressRecord): AddressDto {
  const { userId: _userId, ...dto } = record;
  return dto;
}

const COLUMNS =
  'address_id, user_id, kind, is_default, full_name, line1, line2, city, province, postal_code, phone';

/** All SQL for `addresses` (DATABASE.md §6.1). One default per user and kind (unique index). */
export class AddressDao {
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
      `SELECT ${COLUMNS} FROM main.addresses WHERE user_id = ?
       ORDER BY kind DESC, is_default DESC, address_id`,
    );
    this.findStmt = db.prepare(
      `SELECT ${COLUMNS} FROM main.addresses WHERE address_id = ? AND user_id = ?`,
    );
    this.defaultStmt = db.prepare(
      `SELECT ${COLUMNS} FROM main.addresses WHERE user_id = ? AND kind = ? AND is_default = 1`,
    );
    this.insertStmt = db.prepare(
      `INSERT INTO main.addresses
         (user_id, kind, is_default, full_name, line1, line2, city, province, postal_code, phone)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    this.updateStmt = db.prepare(
      `UPDATE main.addresses
       SET full_name = ?, line1 = ?, line2 = ?, city = ?, province = ?, postal_code = ?, phone = ?,
           updated_at = datetime('now')
       WHERE address_id = ? AND user_id = ?`,
    );
    this.clearDefaultStmt = db.prepare(
      'UPDATE main.addresses SET is_default = 0 WHERE user_id = ? AND kind = ? AND is_default = 1',
    );
    this.setDefaultStmt = db.prepare(
      "UPDATE main.addresses SET is_default = 1, updated_at = datetime('now') WHERE address_id = ? AND user_id = ?",
    );
    this.deleteStmt = db.prepare('DELETE FROM main.addresses WHERE address_id = ? AND user_id = ?');
  }

  /** Shipping first, defaults first. */
  list(userId: number): AddressRecord[] {
    return (this.listStmt.all(userId) as unknown as AddressRow[]).map(toRecord);
  }

  /** An address owned by the user, or undefined (ownership is part of the query). */
  find(userId: number, addressId: number): AddressRecord | undefined {
    const row = this.findStmt.get(addressId, userId) as AddressRow | undefined;
    return row ? toRecord(row) : undefined;
  }

  findDefault(userId: number, kind: AddressKind): AddressRecord | undefined {
    const row = this.defaultStmt.get(userId, kind) as AddressRow | undefined;
    return row ? toRecord(row) : undefined;
  }

  insert(userId: number, kind: AddressKind, fields: AddressFields, isDefault: boolean): number {
    return Number(
      this.insertStmt.run(
        userId,
        kind,
        isDefault ? 1 : 0,
        fields.fullName,
        fields.line1,
        fields.line2,
        fields.city,
        fields.province,
        fields.postalCode,
        fields.phone,
      ).lastInsertRowid,
    );
  }

  update(userId: number, addressId: number, fields: AddressFields): void {
    this.updateStmt.run(
      fields.fullName,
      fields.line1,
      fields.line2,
      fields.city,
      fields.province,
      fields.postalCode,
      fields.phone,
      addressId,
      userId,
    );
  }

  /** Makes one address the default of its kind. Call inside a transaction. */
  makeDefault(userId: number, kind: AddressKind, addressId: number): void {
    this.clearDefaultStmt.run(userId, kind);
    this.setDefaultStmt.run(addressId, userId);
  }

  delete(userId: number, addressId: number): boolean {
    return Number(this.deleteStmt.run(addressId, userId).changes) === 1;
  }
}
