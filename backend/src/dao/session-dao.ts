import type { Db, Statement } from '../db/database';
import { toUserRecord, USER_COLUMNS, type UserRecord, type UserRow } from './user-dao';

export interface SessionLookup {
  user: UserRecord;
  /** SQLite UTC timestamp. */
  expiresAt: string;
}

const userColumns = USER_COLUMNS.split(', ')
  .map((c) => `u.${c}`)
  .join(', ');

/** All SQL for `sessions`. Only SHA-256 hashes of tokens are stored (ADR-008). */
export class SessionDao {
  private readonly insertStmt: Statement;
  private readonly findStmt: Statement;
  private readonly renewStmt: Statement;
  private readonly deleteStmt: Statement;
  private readonly deleteUserStmt: Statement;
  private readonly deleteUserExceptStmt: Statement;
  private readonly deleteExpiredStmt: Statement;

  constructor(db: Db) {
    this.insertStmt = db.prepare(
      `INSERT INTO main.sessions (session_id, user_id, expires_at)
       VALUES (?, ?, datetime('now', printf('+%d days', CAST(? AS INTEGER))))`,
    );
    // Only sessions of active users count; a disabled account cannot keep using a session.
    this.findStmt = db.prepare(
      `SELECT ${userColumns}, s.expires_at
       FROM main.sessions s JOIN main.users u ON u.user_id = s.user_id
       WHERE s.session_id = ? AND s.expires_at > datetime('now') AND u.status = 'active'`,
    );
    this.renewStmt = db.prepare(
      `UPDATE main.sessions
       SET last_seen_at = datetime('now'),
           expires_at = datetime('now', printf('+%d days', CAST(? AS INTEGER)))
       WHERE session_id = ?`,
    );
    this.deleteStmt = db.prepare('DELETE FROM main.sessions WHERE session_id = ?');
    this.deleteUserStmt = db.prepare('DELETE FROM main.sessions WHERE user_id = ?');
    this.deleteUserExceptStmt = db.prepare(
      'DELETE FROM main.sessions WHERE user_id = ? AND session_id <> ?',
    );
    this.deleteExpiredStmt = db.prepare(
      "DELETE FROM main.sessions WHERE expires_at <= datetime('now')",
    );
  }

  insert(sessionHash: string, userId: number, ttlDays: number): void {
    this.insertStmt.run(sessionHash, userId, ttlDays);
  }

  /** The live session and its active user, or undefined. */
  find(sessionHash: string): SessionLookup | undefined {
    const row = this.findStmt.get(sessionHash) as (UserRow & { expires_at: string }) | undefined;
    return row ? { user: toUserRecord(row), expiresAt: row.expires_at } : undefined;
  }

  /** Extends a session to now + ttl (sliding expiry). */
  renew(sessionHash: string, ttlDays: number): void {
    this.renewStmt.run(ttlDays, sessionHash);
  }

  delete(sessionHash: string): void {
    this.deleteStmt.run(sessionHash);
  }

  /** Revokes every session of a user (password change, admin disable), optionally keeping one. */
  deleteForUser(userId: number, exceptHash?: string): void {
    if (exceptHash) this.deleteUserExceptStmt.run(userId, exceptHash);
    else this.deleteUserStmt.run(userId);
  }

  /** Opportunistic cleanup on login; no background worker (ADR-030). */
  deleteExpired(): void {
    this.deleteExpiredStmt.run();
  }
}
