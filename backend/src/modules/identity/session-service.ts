import type { SessionDao } from '../../dao/session-dao';
import type { UserRecord } from '../../dao/user-dao';
import { hashToken, newToken } from '../../security/tokens';

export interface ResolvedSession {
  user: UserRecord;
  sessionHash: string;
  /** True when the expiry was extended on this request (the cookie should be re-sent). */
  renewed: boolean;
}

/** Server-side sessions (ADR-008): random tokens in the cookie, SHA-256 hashes in the database. */
export class SessionService {
  constructor(
    private readonly sessions: SessionDao,
    private readonly ttlDays: number,
  ) {}

  /** Starts a session for a user and returns the raw token for the cookie. Call in a transaction. */
  start(userId: number): string {
    const token = newToken();
    this.sessions.insert(hashToken(token), userId, this.ttlDays);
    return token;
  }

  /** The live session for a cookie token, renewed when less than half its lifetime remains. */
  resolve(token: string): ResolvedSession | undefined {
    const sessionHash = hashToken(token);
    const found = this.sessions.find(sessionHash);
    if (!found) return undefined;
    const expiresMs = Date.parse(`${found.expiresAt.replace(' ', 'T')}Z`);
    const halfLife = (this.ttlDays * 24 * 60 * 60 * 1000) / 2;
    const renewed = expiresMs - Date.now() < halfLife;
    if (renewed) this.sessions.renew(sessionHash, this.ttlDays);
    return { user: found.user, sessionHash, renewed };
  }

  end(sessionHash: string): void {
    this.sessions.delete(sessionHash);
  }

  /** Revokes all of a user's sessions, optionally keeping the current one. */
  revokeAll(userId: number, exceptHash?: string): void {
    this.sessions.deleteForUser(userId, exceptHash);
  }

  cleanupExpired(): void {
    this.sessions.deleteExpired();
  }
}
