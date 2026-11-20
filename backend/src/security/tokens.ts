import { createHash, randomBytes } from 'node:crypto';

/** A 32-byte random token for cookies (base64url). Only its hash is ever stored. */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

/** SHA-256 hex of a cookie token: the value stored in the database. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
