import { createHash } from 'node:crypto';
import type { AddressInputParsed, LoginRequest, RegisterRequest, UserDto } from '@bha/shared';
import type { AddressDao, AddressFields } from '../../dao/address-dao';
import type { PaymentMethodDao } from '../../dao/payment-method-dao';
import { toUserDto, type UserDao, type UserRecord } from '../../dao/user-dao';
import { transaction, type Db } from '../../db/database';
import { AppError } from '../../errors/app-error';
import type { Logger } from '../../logging/logger';
import type { PasswordService } from '../../security/password';
import type { CartService } from '../cart/cart-service';
import type { SessionService } from './session-service';

export interface SignedIn {
  user: UserDto;
  /** Raw session token for the `bha_sid` cookie. */
  token: string;
}

export const INVALID_CREDENTIALS_MESSAGE = 'The username, email or password is incorrect.';

export function toAddressFields(a: AddressInputParsed): AddressFields {
  return {
    fullName: a.fullName,
    line1: a.line1,
    line2: a.line2 ?? null,
    city: a.city,
    province: a.province,
    postalCode: a.postalCode,
    phone: a.phone ?? null,
  };
}

/** Maps a UNIQUE violation on users to the documented 409 codes; rethrows anything else. */
export function mapUniqueViolation(error: unknown): never {
  const message = (error as Error).message ?? '';
  if (message.includes('users.username')) throw usernameTaken();
  if (message.includes('users.email')) throw emailTaken();
  throw error;
}

export function usernameTaken(): AppError {
  return new AppError('USERNAME_TAKEN', 'This username is taken.', {
    details: [{ path: 'username', message: 'This username is taken.' }],
  });
}

export function emailTaken(): AppError {
  return new AppError('EMAIL_TAKEN', 'An account with this email already exists.', {
    details: [{ path: 'email', message: 'An account with this email already exists.' }],
  });
}

/** For logs: the identifier's email domain or a short hash, never the identifier itself. */
function identifierHint(identifier: string): string {
  const at = identifier.lastIndexOf('@');
  if (at >= 0) return `email@${identifier.slice(at + 1).toLowerCase()}`;
  return `user#${createHash('sha256').update(identifier.toLowerCase()).digest('hex').slice(0, 12)}`;
}

/**
 * Registration, sign-in and sign-out (R-10 to R-12, R-75, ADR-008, ADR-029). Sign-in and
 * registration rotate the session and merge the guest cart in the same transaction.
 */
export class IdentityService {
  constructor(
    private readonly db: Db,
    private readonly users: UserDao,
    private readonly addresses: AddressDao,
    private readonly cards: PaymentMethodDao,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly carts: CartService,
    private readonly logger: Logger,
  ) {}

  /** Creates a customer with optional default addresses and card metadata, then signs them in. */
  async register(
    input: RegisterRequest,
    context: { guestToken: string | undefined; currentSessionHash: string | undefined },
  ): Promise<SignedIn> {
    if (this.users.findByUsername(input.username)) throw usernameTaken();
    if (this.users.findByEmail(input.email)) throw emailTaken();
    const passwordHash = await this.passwords.hash(input.password);

    let token = '';
    let userId = 0;
    try {
      transaction(this.db, () => {
        userId = this.users.insert({
          username: input.username,
          email: input.email,
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          phone: input.phone ?? null,
          role: 'customer',
        });
        let billingId: number | null = null;
        if (input.shippingAddress) {
          const shipping = toAddressFields(input.shippingAddress);
          this.addresses.insert(userId, 'shipping', shipping, true);
          if (input.billingSameAsShipping !== false && !input.billingAddress) {
            billingId = this.addresses.insert(userId, 'billing', shipping, true);
          }
        }
        if (input.billingAddress) {
          billingId = this.addresses.insert(
            userId,
            'billing',
            toAddressFields(input.billingAddress),
            true,
          );
        }
        if (input.card) {
          this.cards.insert(userId, { ...input.card, billingAddressId: billingId }, true);
        }
        if (context.currentSessionHash) this.sessions.end(context.currentSessionHash);
        token = this.sessions.start(userId);
        this.carts.mergeGuestCart(userId, context.guestToken);
      });
    } catch (error) {
      mapUniqueViolation(error);
    }
    this.logger.info({ userId }, 'customer registered');
    return { user: toUserDto(this.users.findById(userId)!), token };
  }

  /**
   * Signs in with a username or email (an identifier containing `@` is an email). Unknown
   * identifiers and wrong passwords give the identical 401 after the same hashing work.
   */
  async login(
    input: LoginRequest,
    context: { guestToken: string | undefined; currentSessionHash: string | undefined },
  ): Promise<SignedIn> {
    const user: UserRecord | undefined = input.identifier.includes('@')
      ? this.users.findByEmail(input.identifier)
      : this.users.findByUsername(input.identifier);
    const ok = user
      ? await this.passwords.verify(user.passwordHash, input.password)
      : await this.passwords.verifyDummy(input.password);
    if (!user || !ok) {
      this.logger.warn({ identifier: identifierHint(input.identifier) }, 'failed sign-in');
      throw new AppError('INVALID_CREDENTIALS', INVALID_CREDENTIALS_MESSAGE);
    }
    if (user.status !== 'active') {
      this.logger.warn({ userId: user.id }, 'sign-in to a disabled account');
      throw new AppError(
        'ACCOUNT_DISABLED',
        'This account has been disabled. Contact the store for help.',
      );
    }
    let token = '';
    transaction(this.db, () => {
      this.sessions.cleanupExpired();
      if (context.currentSessionHash) this.sessions.end(context.currentSessionHash);
      token = this.sessions.start(user.id);
      this.users.recordLogin(user.id);
      this.carts.mergeGuestCart(user.id, context.guestToken);
    });
    return { user: toUserDto(user), token };
  }

  /** Ends the current session (R-12). */
  logout(sessionHash: string): void {
    this.sessions.end(sessionHash);
  }
}
