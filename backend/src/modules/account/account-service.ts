import {
  passwordMatchesIdentity,
  type AccountDto,
  type AddressDto,
  type ChangeEmailRequest,
  type ChangePasswordRequest,
  type CreateAddressRequest,
  type CreatePaymentMethodRequest,
  type PaymentMethodDto,
  type UpdateAddressRequest,
  type UpdatePaymentMethodRequest,
  type UpdateProfileRequest,
  type UserDto,
} from '@bha/shared';
import { toAddressDto, type AddressDao, type AddressFields } from '../../dao/address-dao';
import { toPaymentMethodDto, type PaymentMethodDao } from '../../dao/payment-method-dao';
import { toUserDto, type UserDao, type UserRecord, type UserUpdate } from '../../dao/user-dao';
import { transaction, type Db } from '../../db/database';
import { AppError, notFound } from '../../errors/app-error';
import type { PasswordService } from '../../security/password';
import { emailTaken, mapUniqueViolation, toAddressFields } from '../identity/identity-service';
import type { SessionService } from '../identity/session-service';

function wrongPassword(): AppError {
  return new AppError('VALIDATION_ERROR', 'Some fields need attention.', {
    details: [{ path: 'currentPassword', message: 'The current password is incorrect.' }],
  });
}

/**
 * Profile, address book and saved-card metadata (R-13, R-14, FR-ACC-2 to FR-ACC-4). Every
 * method takes the user id from the session; a resource owned by someone else is a 404.
 * Admins reuse the address and card methods for a customer's account (R-42).
 */
export class AccountService {
  constructor(
    private readonly db: Db,
    private readonly users: UserDao,
    private readonly addresses: AddressDao,
    private readonly cards: PaymentMethodDao,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
  ) {}

  private userOrThrow(userId: number): UserRecord {
    const user = this.users.findById(userId);
    if (!user) throw notFound('This account does not exist.');
    return user;
  }

  /** Profile plus default address and card summaries. */
  getAccount(userId: number): AccountDto {
    const user = this.userOrThrow(userId);
    const shipping = this.addresses.findDefault(userId, 'shipping');
    const billing = this.addresses.findDefault(userId, 'billing');
    const card = this.cards.findDefault(userId);
    return {
      user: toUserDto(user),
      defaultShippingAddress: shipping ? toAddressDto(shipping) : null,
      defaultBillingAddress: billing ? toAddressDto(billing) : null,
      defaultPaymentMethod: card ? toPaymentMethodDto(card) : null,
    };
  }

  /** Name and phone (FR-ACC-2). */
  updateProfile(userId: number, input: UpdateProfileRequest): UserDto {
    const fields: UserUpdate = {};
    if (input.firstName !== undefined) fields.firstName = input.firstName;
    if (input.lastName !== undefined) fields.lastName = input.lastName;
    if (input.phone !== undefined) fields.phone = input.phone;
    transaction(this.db, () => this.users.update(userId, fields));
    return toUserDto(this.userOrThrow(userId));
  }

  /** Email change; requires the current password. */
  async changeEmail(userId: number, input: ChangeEmailRequest): Promise<UserDto> {
    const user = this.userOrThrow(userId);
    if (!(await this.passwords.verify(user.passwordHash, input.currentPassword))) {
      throw wrongPassword();
    }
    const other = this.users.findByEmail(input.email);
    if (other && other.id !== userId) throw emailTaken();
    try {
      transaction(this.db, () => this.users.update(userId, { email: input.email }));
    } catch (error) {
      mapUniqueViolation(error);
    }
    return toUserDto(this.userOrThrow(userId));
  }

  /**
   * Password change; requires the current password. Every session is revoked and a new one is
   * started for this browser (session rotation). Returns the new session token.
   */
  async changePassword(userId: number, input: ChangePasswordRequest): Promise<string> {
    const user = this.userOrThrow(userId);
    if (!(await this.passwords.verify(user.passwordHash, input.currentPassword))) {
      throw wrongPassword();
    }
    if (passwordMatchesIdentity(input.newPassword, user)) {
      throw new AppError('VALIDATION_ERROR', 'Some fields need attention.', {
        details: [
          { path: 'newPassword', message: 'The password must not be your username or email.' },
        ],
      });
    }
    const hash = await this.passwords.hash(input.newPassword);
    let token = '';
    transaction(this.db, () => {
      this.users.setPasswordHash(userId, hash);
      this.sessions.revokeAll(userId);
      token = this.sessions.start(userId);
    });
    return token;
  }

  // --- addresses ------------------------------------------------------------------------------

  listAddresses(userId: number): AddressDto[] {
    return this.addresses.list(userId).map(toAddressDto);
  }

  private addressOrThrow(userId: number, addressId: number) {
    const address = this.addresses.find(userId, addressId);
    if (!address) throw notFound('This address does not exist.');
    return address;
  }

  /** Creates an address; the first of its kind becomes the default. */
  createAddress(userId: number, input: CreateAddressRequest): AddressDto {
    this.userOrThrow(userId);
    const id = transaction(this.db, () => {
      const makeDefault =
        input.isDefault === true || !this.addresses.findDefault(userId, input.kind);
      const newId = this.addresses.insert(userId, input.kind, toAddressFields(input), false);
      if (makeDefault) this.addresses.makeDefault(userId, input.kind, newId);
      return newId;
    });
    return toAddressDto(this.addressOrThrow(userId, id));
  }

  /** Updates fields and/or makes the address the default of its kind. */
  updateAddress(userId: number, addressId: number, input: UpdateAddressRequest): AddressDto {
    const current = this.addressOrThrow(userId, addressId);
    const merged: AddressFields = {
      fullName: input.fullName ?? current.fullName,
      line1: input.line1 ?? current.line1,
      line2: input.line2 !== undefined ? input.line2 : current.line2,
      city: input.city ?? current.city,
      province: input.province ?? current.province,
      postalCode: input.postalCode ?? current.postalCode,
      phone: input.phone !== undefined ? input.phone : current.phone,
    };
    transaction(this.db, () => {
      this.addresses.update(userId, addressId, merged);
      if (input.isDefault) this.addresses.makeDefault(userId, current.kind, addressId);
    });
    return toAddressDto(this.addressOrThrow(userId, addressId));
  }

  /** Deletes an address (orders keep their snapshots); another becomes the default. */
  deleteAddress(userId: number, addressId: number): void {
    const current = this.addressOrThrow(userId, addressId);
    transaction(this.db, () => {
      this.addresses.delete(userId, addressId);
      if (current.isDefault) {
        const next = this.addresses.list(userId).find((a) => a.kind === current.kind);
        if (next) this.addresses.makeDefault(userId, current.kind, next.id);
      }
    });
  }

  // --- saved cards (metadata only, ADR-028) ----------------------------------------------------

  listPaymentMethods(userId: number): PaymentMethodDto[] {
    return this.cards.list(userId).map(toPaymentMethodDto);
  }

  private cardOrThrow(userId: number, id: number) {
    const card = this.cards.find(userId, id);
    if (!card) throw notFound('This card does not exist.');
    return card;
  }

  private assertBillingAddress(userId: number, billingAddressId: number | null | undefined): void {
    if (billingAddressId == null) return;
    if (!this.addresses.find(userId, billingAddressId)) {
      throw new AppError('VALIDATION_ERROR', 'Some fields need attention.', {
        details: [{ path: 'billingAddressId', message: 'Choose one of your saved addresses.' }],
      });
    }
  }

  /** Saves card metadata; the first card becomes the default. */
  createPaymentMethod(userId: number, input: CreatePaymentMethodRequest): PaymentMethodDto {
    this.userOrThrow(userId);
    this.assertBillingAddress(userId, input.billingAddressId);
    const id = transaction(this.db, () => {
      const makeDefault = input.isDefault === true || !this.cards.findDefault(userId);
      const newId = this.cards.insert(
        userId,
        {
          brand: input.brand,
          last4: input.last4,
          expMonth: input.expMonth,
          expYear: input.expYear,
          holderName: input.holderName,
          billingAddressId: input.billingAddressId ?? null,
        },
        false,
      );
      if (makeDefault) this.cards.makeDefault(userId, newId);
      return newId;
    });
    return toPaymentMethodDto(this.cardOrThrow(userId, id));
  }

  /** Edits holder, expiry or billing address, or makes the card the default. */
  updatePaymentMethod(
    userId: number,
    id: number,
    input: UpdatePaymentMethodRequest,
  ): PaymentMethodDto {
    const current = this.cardOrThrow(userId, id);
    this.assertBillingAddress(userId, input.billingAddressId);
    transaction(this.db, () => {
      this.cards.update(userId, id, {
        holderName: input.holderName ?? current.holderName,
        expMonth: input.expMonth ?? current.expMonth,
        expYear: input.expYear ?? current.expYear,
        billingAddressId:
          input.billingAddressId !== undefined ? input.billingAddressId : current.billingAddressId,
      });
      if (input.isDefault) this.cards.makeDefault(userId, id);
    });
    return toPaymentMethodDto(this.cardOrThrow(userId, id));
  }

  /** Removes a saved card; another becomes the default. */
  deletePaymentMethod(userId: number, id: number): void {
    const current = this.cardOrThrow(userId, id);
    transaction(this.db, () => {
      this.cards.delete(userId, id);
      if (current.isDefault) {
        const next = this.cards.list(userId)[0];
        if (next) this.cards.makeDefault(userId, next.id);
      }
    });
  }
}
