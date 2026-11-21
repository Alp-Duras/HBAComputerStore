import type {
  AddressDto,
  AdminCustomerDetail,
  AdminCustomerRow,
  AdminCustomersQuery,
  AdminUpdateCustomerRequest,
  CreateAddressRequest,
  PageMeta,
  PaymentMethodDto,
  UpdateAddressRequest,
  UpdatePaymentMethodRequest,
} from '@bha/shared';
import type { AdminQueryDao } from '../../dao/admin-query-dao';
import type { AuditDao } from '../../dao/audit-dao';
import { toUserDto, type UserDao, type UserRecord, type UserUpdate } from '../../dao/user-dao';
import { transaction, type Db } from '../../db/database';
import { notFound } from '../../errors/app-error';
import type { AccountService } from '../account/account-service';
import { emailTaken, mapUniqueViolation } from '../identity/identity-service';
import type { SessionService } from '../identity/session-service';
import type { OrderService } from '../ordering/order-service';
import { ADMIN_PAGE_SIZE, pageMeta } from './admin-sales-service';

/** Who did it and which request, for the audit row. */
export interface AdminActor {
  userId: number;
  requestId: string | null;
}

/** Customer fields safe for the audit trail (no password hash). */
function auditView(user: UserRecord) {
  return {
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    email: user.email,
    status: user.status,
  };
}

/**
 * Customer maintenance for administrators (R-42, FR-ADM-2). Address and card edits reuse the
 * account rules; every change and its audit row share one transaction (F-06). Card maintenance is
 * metadata only, because no card numbers exist (ADR-028).
 */
export class AdminCustomerService {
  constructor(
    private readonly db: Db,
    private readonly queries: AdminQueryDao,
    private readonly users: UserDao,
    private readonly accounts: AccountService,
    private readonly sessions: SessionService,
    private readonly orders: OrderService,
    private readonly audit: AuditDao,
  ) {}

  private customerOrThrow(userId: number): UserRecord {
    const user = this.users.findById(userId);
    if (!user || user.role !== 'customer') throw notFound('This customer does not exist.');
    return user;
  }

  list(query: AdminCustomersQuery): { data: AdminCustomerRow[]; meta: PageMeta } {
    const page = query.page ?? 1;
    const { rows, total } = this.queries.listCustomers(
      query.q,
      query.status,
      page,
      ADMIN_PAGE_SIZE,
    );
    return {
      data: rows.map((r) => ({
        id: r.id,
        username: r.username,
        email: r.email,
        name: `${r.firstName} ${r.lastName}`,
        status: r.status,
        orderCount: r.orderCount,
        createdAt: r.createdAt,
      })),
      meta: pageMeta(page, ADMIN_PAGE_SIZE, total),
    };
  }

  detail(userId: number): AdminCustomerDetail {
    const user = this.customerOrThrow(userId);
    return {
      user: {
        ...toUserDto(user),
        status: user.status,
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
      },
      addresses: this.accounts.listAddresses(userId),
      paymentMethods: this.accounts.listPaymentMethods(userId),
      orders: this.orders.listForUser(userId, 1).data,
    };
  }

  /** Name, phone, email and status. Disabling revokes every session of the customer. */
  update(
    actor: AdminActor,
    userId: number,
    input: AdminUpdateCustomerRequest,
  ): AdminCustomerDetail {
    const before = this.customerOrThrow(userId);
    if (input.email) {
      const other = this.users.findByEmail(input.email);
      if (other && other.id !== userId) throw emailTaken();
    }
    const fields: UserUpdate = {};
    if (input.firstName !== undefined) fields.firstName = input.firstName;
    if (input.lastName !== undefined) fields.lastName = input.lastName;
    if (input.phone !== undefined) fields.phone = input.phone;
    if (input.email !== undefined) fields.email = input.email;
    if (input.status !== undefined) fields.status = input.status;
    try {
      transaction(this.db, () => {
        this.users.update(userId, fields);
        if (input.status === 'disabled') this.sessions.revokeAll(userId);
        this.audit.insert({
          actorUserId: actor.userId,
          action:
            input.status && input.status !== before.status
              ? `customer.${input.status === 'disabled' ? 'disable' : 'enable'}`
              : 'customer.update',
          entityType: 'user',
          entityId: userId,
          before: auditView(before),
          after: auditView(this.users.findById(userId)!),
          requestId: actor.requestId,
        });
      });
    } catch (error) {
      mapUniqueViolation(error);
    }
    return this.detail(userId);
  }

  createAddress(actor: AdminActor, userId: number, input: CreateAddressRequest): AddressDto {
    this.customerOrThrow(userId);
    return transaction(this.db, () => {
      const created = this.accounts.createAddress(userId, input);
      this.audit.insert({
        actorUserId: actor.userId,
        action: 'customer.address.create',
        entityType: 'address',
        entityId: created.id,
        before: null,
        after: created,
        requestId: actor.requestId,
      });
      return created;
    });
  }

  updateAddress(
    actor: AdminActor,
    userId: number,
    addressId: number,
    input: UpdateAddressRequest,
  ): AddressDto {
    this.customerOrThrow(userId);
    return transaction(this.db, () => {
      const before = this.accounts.listAddresses(userId).find((a) => a.id === addressId) ?? null;
      const after = this.accounts.updateAddress(userId, addressId, input);
      this.audit.insert({
        actorUserId: actor.userId,
        action: 'customer.address.update',
        entityType: 'address',
        entityId: addressId,
        before,
        after,
        requestId: actor.requestId,
      });
      return after;
    });
  }

  deleteAddress(actor: AdminActor, userId: number, addressId: number): void {
    this.customerOrThrow(userId);
    transaction(this.db, () => {
      const before = this.accounts.listAddresses(userId).find((a) => a.id === addressId) ?? null;
      this.accounts.deleteAddress(userId, addressId);
      this.audit.insert({
        actorUserId: actor.userId,
        action: 'customer.address.delete',
        entityType: 'address',
        entityId: addressId,
        before,
        after: null,
        requestId: actor.requestId,
      });
    });
  }

  updateCard(
    actor: AdminActor,
    userId: number,
    id: number,
    input: UpdatePaymentMethodRequest,
  ): PaymentMethodDto {
    this.customerOrThrow(userId);
    return transaction(this.db, () => {
      const before = this.accounts.listPaymentMethods(userId).find((c) => c.id === id) ?? null;
      const after = this.accounts.updatePaymentMethod(userId, id, input);
      this.audit.insert({
        actorUserId: actor.userId,
        action: 'customer.card.update',
        entityType: 'payment_method',
        entityId: id,
        before,
        after,
        requestId: actor.requestId,
      });
      return after;
    });
  }

  deleteCard(actor: AdminActor, userId: number, id: number): void {
    this.customerOrThrow(userId);
    transaction(this.db, () => {
      const before = this.accounts.listPaymentMethods(userId).find((c) => c.id === id) ?? null;
      this.accounts.deletePaymentMethod(userId, id);
      this.audit.insert({
        actorUserId: actor.userId,
        action: 'customer.card.delete',
        entityType: 'payment_method',
        entityId: id,
        before,
        after: null,
        requestId: actor.requestId,
      });
    });
  }
}
