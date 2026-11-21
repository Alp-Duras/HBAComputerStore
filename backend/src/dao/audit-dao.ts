import type { Db, Statement } from '../db/database';

export interface AuditEntry {
  actorUserId: number;
  action: string;
  entityType: string;
  entityId: string | number;
  before: unknown;
  after: unknown;
  requestId: string | null;
}

/** Keys that must never reach the audit trail (backend/AGENTS.md). */
const REDACTED_KEYS = new Set([
  'passwordHash',
  'password_hash',
  'password',
  'token',
  'sessionHash',
]);

function redact(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  return JSON.stringify(value, (key, v: unknown) => (REDACTED_KEYS.has(key) ? undefined : v));
}

/** Writes `audit_log` rows; callers insert them in the same transaction as the change. */
export class AuditDao {
  private readonly insertStmt: Statement;

  constructor(db: Db) {
    this.insertStmt = db.prepare(
      `INSERT INTO main.audit_log
         (actor_user_id, action, entity_type, entity_id, before_json, after_json, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
  }

  insert(entry: AuditEntry): void {
    this.insertStmt.run(
      entry.actorUserId,
      entry.action,
      entry.entityType,
      String(entry.entityId),
      redact(entry.before),
      redact(entry.after),
      entry.requestId,
    );
  }
}
