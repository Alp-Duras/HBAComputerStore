import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import type { UserRecord } from '../dao/user-dao';
import { AppError } from '../errors/app-error';
import type { Logger } from '../logging/logger';
import type { SessionService } from '../modules/identity/session-service';

declare module 'express-serve-static-core' {
  interface Request {
    /** The signed-in user, attached by the session middleware. */
    user?: UserRecord;
    /** SHA-256 of the current session token, when signed in. */
    sessionHash?: string;
  }
}

export const SESSION_COOKIE = 'bha_sid';

/** Cookie flags for `bha_sid` (backend/AGENTS.md "Session and cookie security"). */
export function sessionCookieOptions(secure: boolean, ttlDays: number): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure,
    maxAge: ttlDays * 24 * 60 * 60 * 1000,
  };
}

/** Sets the session cookie for a new or renewed session. */
export function setSessionCookie(
  res: Response,
  token: string,
  options: { secure: boolean; ttlDays: number },
): void {
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions(options.secure, options.ttlDays));
}

/** Clears the session cookie with the same flags it was set with. */
export function clearSessionCookie(res: Response, secure: boolean): void {
  const { maxAge: _maxAge, ...flags } = sessionCookieOptions(secure, 0);
  res.clearCookie(SESSION_COOKIE, flags);
}

/**
 * Reads `bha_sid`, loads the active session and its user, and attaches `req.user`. Sliding
 * expiry: a session with less than half its lifetime left is renewed and the cookie re-sent.
 */
export function sessionMiddleware(
  sessions: SessionService,
  options: { secure: boolean; ttlDays: number },
): RequestHandler {
  return (req, res, next) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token !== 'string' || token.length === 0 || token.length > 100) return next();
    const session = sessions.resolve(token);
    if (!session) return next();
    req.user = session.user;
    req.sessionHash = session.sessionHash;
    if (session.renewed) setSessionCookie(res, token, options);
    next();
  };
}

/** The signed-in user, or `401 UNAUTHENTICATED`. */
export function getUser(req: Request): UserRecord {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED', 'Sign in to continue.');
  }
  return req.user;
}

/** `requireAuth`: 401 without a valid session. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  getUser(req);
  next();
};

/** `requireRole('admin')`: 401 without a session, 403 for another role. */
export function requireRole(role: 'admin', logger: Logger): RequestHandler {
  return (req, _res, next) => {
    const user = getUser(req);
    if (user.role !== role) {
      logger.warn({ requestId: req.id, userId: user.id, path: req.path }, 'forbidden admin access');
      throw new AppError('FORBIDDEN', 'You do not have access to this page.');
    }
    next();
  };
}
