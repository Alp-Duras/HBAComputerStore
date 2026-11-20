import type { Request, Response } from 'express';
import type { LoginRequest, RegisterRequest, SessionDto } from '@bha/shared';
import { toUserDto } from '../../dao/user-dao';
import { clearSessionCookie, getUser, setSessionCookie } from '../../middleware/session';
import { inputOf } from '../../middleware/validate';
import { CART_COOKIE, guestTokenOf } from '../cart/controller';
import type { IdentityService, SignedIn } from './identity-service';

/** HTTP in/out for `/api/auth/*` (API.md §5.3). */
export class IdentityController {
  constructor(
    private readonly service: IdentityService,
    private readonly cookies: { secure: boolean; ttlDays: number },
  ) {}

  private context(req: Request) {
    return { guestToken: guestTokenOf(req), currentSessionHash: req.sessionHash };
  }

  private signIn(res: Response, signedIn: SignedIn, status: number): void {
    setSessionCookie(res, signedIn.token, this.cookies);
    // The guest cart has been merged into the account; its cookie is no longer needed.
    res.clearCookie(CART_COOKIE, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: this.cookies.secure,
    });
    res
      .status(status)
      .set('Cache-Control', 'no-store')
      .json({ data: { user: signedIn.user } });
  }

  session = (req: Request, res: Response) => {
    const body: SessionDto = { user: req.user ? toUserDto(req.user) : null };
    res.set('Cache-Control', 'no-store').json({ data: body });
  };

  register = async (req: Request, res: Response) => {
    const input = inputOf<RegisterRequest>(res, 'body');
    this.signIn(res, await this.service.register(input, this.context(req)), 201);
  };

  login = async (req: Request, res: Response) => {
    const input = inputOf<LoginRequest>(res, 'body');
    this.signIn(res, await this.service.login(input, this.context(req)), 200);
  };

  logout = (req: Request, res: Response) => {
    getUser(req);
    this.service.logout(req.sessionHash!);
    clearSessionCookie(res, this.cookies.secure);
    res.status(204).end();
  };
}
