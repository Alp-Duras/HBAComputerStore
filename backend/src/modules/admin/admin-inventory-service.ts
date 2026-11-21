import {
  deriveAvailability,
  type AdminInventoryQuery,
  type InventoryAdjustmentRequest,
  type InventoryMovementDto,
  type InventoryRowDto,
  type MovementsQuery,
  type PageMeta,
} from '@bha/shared';
import type { AdminQueryDao, MovementRecord } from '../../dao/admin-query-dao';
import type { AuditDao } from '../../dao/audit-dao';
import type { InventoryDao } from '../../dao/inventory-dao';
import { transaction, type Db } from '../../db/database';
import { AppError } from '../../errors/app-error';
import type { Logger } from '../../logging/logger';
import type { CatalogService } from '../catalog/catalog-service';
import type { AdminActor } from './admin-customer-service';
import { ADMIN_PAGE_SIZE, pageMeta } from './admin-sales-service';

function toMovementDto(m: MovementRecord): InventoryMovementDto {
  return {
    id: m.id,
    productId: m.productId,
    product: m.productName ? { name: m.productName, sku: m.productSku ?? '' } : null,
    delta: m.delta,
    quantityAfter: m.quantityAfter,
    reason: m.reason,
    orderNumber: m.orderNumber,
    actor: m.actorId !== null ? { id: m.actorId, name: m.actorName ?? '' } : null,
    note: m.note,
    createdAt: m.createdAt,
  };
}

/**
 * Inventory maintenance (R-43, R-44, FR-ADM-3) on `app.db` inventory. Each adjustment changes the
 * stock, writes its movement and its audit row in one transaction; stock never goes below 0.
 */
export class AdminInventoryService {
  constructor(
    private readonly db: Db,
    private readonly queries: AdminQueryDao,
    private readonly inventory: InventoryDao,
    private readonly catalog: CatalogService,
    private readonly audit: AuditDao,
    private readonly lowStockThreshold: number,
    private readonly logger: Logger,
  ) {}

  list(query: AdminInventoryQuery): { data: InventoryRowDto[]; meta: PageMeta } {
    const page = query.page ?? 1;
    const { rows, total } = this.queries.listInventory(
      { q: query.q, category: query.category, stock: query.stock },
      this.lowStockThreshold,
      page,
      ADMIN_PAGE_SIZE,
    );
    return {
      data: rows.map((r) => ({
        productId: r.productId,
        sku: r.sku,
        name: r.name,
        category: { slug: r.categorySlug, name: r.categoryName },
        price:
          r.priceCadCents === null || r.priceBasis === null
            ? null
            : { amount: { cents: r.priceCadCents, currency: 'CAD' }, basis: r.priceBasis },
        stockQuantity: r.stockQuantity,
        availability: deriveAvailability(r.priceCadCents, r.stockQuantity, this.lowStockThreshold),
        isActive: r.isActive,
        origin: r.origin,
      })),
      meta: pageMeta(page, ADMIN_PAGE_SIZE, total),
    };
  }

  /** Adds or removes stock with a reason and note (R-43). */
  adjust(
    actor: AdminActor,
    productId: number,
    input: InventoryAdjustmentRequest,
  ): { productId: number; stockQuantity: number; movement: InventoryMovementDto } {
    this.catalog.findItem(productId); // 404 for unknown products before any write
    transaction(this.db, () => {
      const before = this.inventory.stockOf(productId) ?? 0;
      const after = this.inventory.adjust(productId, input.delta);
      if (after === null) {
        throw new AppError('VALIDATION_ERROR', 'Stock cannot go below 0.', {
          details: [
            { path: 'delta', message: `Stock is ${before}; you can remove at most ${before}.` },
          ],
        });
      }
      this.inventory.insertMovement({
        productId,
        delta: input.delta,
        quantityAfter: after,
        reason: input.reason,
        orderId: null,
        actorUserId: actor.userId,
        note: input.note,
      });
      this.audit.insert({
        actorUserId: actor.userId,
        action: 'inventory.adjust',
        entityType: 'product',
        entityId: productId,
        before: { stockQuantity: before },
        after: { stockQuantity: after, delta: input.delta, reason: input.reason, note: input.note },
        requestId: actor.requestId,
      });
    });
    const movement = this.queries.listMovements({ productId }, 1, 1).rows[0]!;
    this.logger.info(
      { productId, delta: input.delta, actorId: actor.userId },
      'inventory adjusted',
    );
    return {
      productId,
      stockQuantity: movement.quantityAfter,
      movement: toMovementDto(movement),
    };
  }

  /** One product's history (R-44); unknown products are 404. */
  productMovements(
    productId: number,
    page: number,
  ): { data: InventoryMovementDto[]; meta: PageMeta } {
    this.catalog.findItem(productId);
    const { rows, total } = this.queries.listMovements({ productId }, page, ADMIN_PAGE_SIZE);
    return { data: rows.map(toMovementDto), meta: pageMeta(page, ADMIN_PAGE_SIZE, total) };
  }

  /** The global movement log with date and reason filters (R-44). */
  movements(query: MovementsQuery): { data: InventoryMovementDto[]; meta: PageMeta } {
    const page = query.page ?? 1;
    const { rows, total } = this.queries.listMovements(
      { from: query.from, to: query.to, reason: query.reason },
      page,
      ADMIN_PAGE_SIZE,
    );
    return { data: rows.map(toMovementDto), meta: pageMeta(page, ADMIN_PAGE_SIZE, total) };
  }
}
