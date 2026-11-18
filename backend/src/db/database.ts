import { DatabaseSync, type StatementSync } from 'node:sqlite';

/**
 * The application's single SQLite connection type (ADR-031: Node's built-in `node:sqlite`).
 * `app.db` is `main`; the catalog is attached read-only as `catalog`.
 */
export type Db = DatabaseSync;
export type Statement = StatementSync;
export { DatabaseSync };

/**
 * Runs `fn` inside `BEGIN IMMEDIATE … COMMIT`, rolling back on any error. Synchronous only:
 * never await network I/O inside a transaction (backend/AGENTS.md). Inside an open transaction
 * it simply runs `fn`, so a service write and its audit row can share the caller's transaction;
 * an error still rolls back the whole outer transaction.
 */
export function transaction<T>(db: Db, fn: () => T): T {
  if (db.isTransaction) return fn();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

/** Converts an SQLite `YYYY-MM-DD HH:MM:SS` UTC timestamp to ISO 8601 (`…T…Z`). */
export function sqliteToIso(value: string): string {
  return value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
}
