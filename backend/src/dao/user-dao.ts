import type { Role, UserDto, UserStatus } from '@bha/shared';
import { sqliteToIso, type Db, type Statement } from '../db/database';

export interface UserRecord {
  id: number;
  username: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
  status: UserStatus;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface UserRow {
  user_id: number;
  username: string;
  email: string;
  password_hash: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  role: Role;
  status: UserStatus;
  created_at: string;
  last_login_at: string | null;
}

export interface NewUser {
  username: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
}

export type UserUpdate = Partial<
  Pick<UserRecord, 'firstName' | 'lastName' | 'phone' | 'email' | 'status'>
>;

export const USER_COLUMNS =
  'user_id, username, email, password_hash, first_name, last_name, phone, role, status, created_at, last_login_at';

export function toUserRecord(row: UserRow): UserRecord {
  return {
    id: row.user_id,
    username: row.username,
    email: row.email,
    passwordHash: row.password_hash,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    role: row.role,
    status: row.status,
    createdAt: sqliteToIso(row.created_at),
    lastLoginAt: row.last_login_at ? sqliteToIso(row.last_login_at) : null,
  };
}

/** The public view of a user; never includes the password hash. */
export function toUserDto(user: UserRecord): UserDto {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    role: user.role,
  };
}

/** Fixed column map for partial updates; keys never come from user input. */
const UPDATE_COLUMNS: Record<keyof UserUpdate, string> = {
  firstName: 'first_name',
  lastName: 'last_name',
  phone: 'phone',
  email: 'email',
  status: 'status',
};

/** All SQL for `users` (DATABASE.md §6.1). Username and email compare with COLLATE NOCASE. */
export class UserDao {
  private readonly byIdStmt: Statement;
  private readonly byEmailStmt: Statement;
  private readonly byUsernameStmt: Statement;
  private readonly insertStmt: Statement;
  private readonly lastLoginStmt: Statement;
  private readonly passwordStmt: Statement;

  constructor(private readonly db: Db) {
    this.byIdStmt = db.prepare(`SELECT ${USER_COLUMNS} FROM main.users WHERE user_id = ?`);
    this.byEmailStmt = db.prepare(`SELECT ${USER_COLUMNS} FROM main.users WHERE email = ?`);
    this.byUsernameStmt = db.prepare(`SELECT ${USER_COLUMNS} FROM main.users WHERE username = ?`);
    this.insertStmt = db.prepare(
      `INSERT INTO main.users (username, email, password_hash, first_name, last_name, phone, role)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    this.lastLoginStmt = db.prepare(
      "UPDATE main.users SET last_login_at = datetime('now') WHERE user_id = ?",
    );
    this.passwordStmt = db.prepare(
      "UPDATE main.users SET password_hash = ?, updated_at = datetime('now') WHERE user_id = ?",
    );
  }

  findById(id: number): UserRecord | undefined {
    const row = this.byIdStmt.get(id) as UserRow | undefined;
    return row ? toUserRecord(row) : undefined;
  }

  /** Case-insensitive email lookup (emails are stored lowercased). */
  findByEmail(email: string): UserRecord | undefined {
    const row = this.byEmailStmt.get(email.toLowerCase()) as UserRow | undefined;
    return row ? toUserRecord(row) : undefined;
  }

  /** Case-insensitive username lookup. */
  findByUsername(username: string): UserRecord | undefined {
    const row = this.byUsernameStmt.get(username) as UserRow | undefined;
    return row ? toUserRecord(row) : undefined;
  }

  /** Inserts a user and returns its id. */
  insert(user: NewUser): number {
    return Number(
      this.insertStmt.run(
        user.username,
        user.email.toLowerCase(),
        user.passwordHash,
        user.firstName,
        user.lastName,
        user.phone,
        user.role,
      ).lastInsertRowid,
    );
  }

  /** Updates only the given fields. */
  update(id: number, fields: UserUpdate): void {
    const sets: string[] = [];
    const params: (string | null)[] = [];
    for (const [key, column] of Object.entries(UPDATE_COLUMNS)) {
      const value = fields[key as keyof UserUpdate];
      if (value === undefined) continue;
      sets.push(`${column} = ?`);
      params.push(key === 'email' && value ? value.toLowerCase() : value);
    }
    if (sets.length === 0) return;
    this.db
      .prepare(
        `UPDATE main.users SET ${sets.join(', ')}, updated_at = datetime('now') WHERE user_id = ?`,
      )
      .run(...params, id);
  }

  setPasswordHash(id: number, hash: string): void {
    this.passwordStmt.run(hash, id);
  }

  recordLogin(id: number): void {
    this.lastLoginStmt.run(id);
  }
}
