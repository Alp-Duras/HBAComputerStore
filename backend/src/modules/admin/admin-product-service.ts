import { randomInt } from 'node:crypto';
import {
  CATEGORY_SPEC_NAMES,
  type AdminProductDto,
  type CreateProductRequest,
  type UpdateProductRequest,
} from '@bha/shared';
import type { AuditDao } from '../../dao/audit-dao';
import type { CatalogItem, ProductDao } from '../../dao/product-dao';
import type { SearchDao } from '../../dao/search-dao';
import type { SpecInput, StoreProductDao } from '../../dao/store-product-dao';
import { transaction, type Db } from '../../db/database';
import { AppError } from '../../errors/app-error';
import type { CatalogService } from '../catalog/catalog-service';
import type { PricingService } from '../pricing/pricing-service';
import { deriveFacetsFor } from '../search/index-builder';
import type { AdminActor } from './admin-customer-service';

const SKU_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** `BHA-` + 6 random base-32 characters (DATABASE.md §6.5). */
function randomSku(): string {
  let s = 'BHA-';
  for (let i = 0; i < 6; i++) s += SKU_ALPHABET[randomInt(SKU_ALPHABET.length)];
  return s;
}

/**
 * Splits an entered spec value into the stored number and unit, the way the catalog stores them
 * ("4.7 GHz" → 4.7, "GHz"). Text values keep no number. Nothing is invented.
 */
export function toSpecInput(name: string, value: string): SpecInput {
  const match = /^(-?\d+(?:\.\d+)?)(?:\s*([A-Za-z%"][A-Za-z%"/ ]*))?$/.exec(value.trim());
  return {
    specName: name,
    valueText: value.trim(),
    valueNum: match ? Number(match[1]) : null,
    unit: match?.[2]?.trim() || null,
  };
}

function validation(path: string, message: string): AppError {
  return new AppError('VALIDATION_ERROR', 'Some fields need attention.', {
    details: [{ path, message }],
  });
}

/**
 * New store products and edits to catalog products through overlays (R-45, FR-ADM-4/5). The
 * read-only catalog is never written. Store-price changes write `price_history`; every change has
 * an audit row in the same transaction; store products are kept in the search and facet indexes.
 */
export class AdminProductService {
  constructor(
    private readonly db: Db,
    private readonly products: ProductDao,
    private readonly store: StoreProductDao,
    private readonly search: SearchDao,
    private readonly catalog: CatalogService,
    private readonly pricing: PricingService,
    private readonly audit: AuditDao,
  ) {}

  /** The edit view: EUR source, fixed CAD snapshot, store price, specs (DESIGN.md §13). */
  get(productId: number): AdminProductDto {
    const item = this.catalog.findItem(productId);
    return this.toDto(item);
  }

  private toDto(item: CatalogItem): AdminProductDto {
    const isCatalog = item.origin === 'catalog';
    const storePriceCents = isCatalog
      ? (this.store.overlay(item.id)?.storePriceCadCents ?? null)
      : item.priceCadCents;
    const catalogPrice = isCatalog ? this.store.catalogPriceOf(item.id) : null;
    return {
      id: item.id,
      sku: item.sku,
      name: item.name,
      origin: item.origin,
      category: { slug: item.categorySlug, name: item.categoryName },
      brand: { id: item.brandId, name: item.brandName },
      isActive: item.isActive,
      description: item.description,
      sourcePrice:
        isCatalog && item.sourcePriceEurCents !== null
          ? { cents: item.sourcePriceEurCents, currency: 'EUR' }
          : null,
      catalogPrice: catalogPrice === null ? null : { cents: catalogPrice, currency: 'CAD' },
      storePrice: storePriceCents === null ? null : { cents: storePriceCents, currency: 'CAD' },
      price: this.pricing.priceOf(item, { includeSource: true }),
      stockQuantity: item.stockQuantity,
      imageUrl: item.imageUrl,
      specs: this.products
        .specsFor(item.id)
        .map((s) => ({ name: s.specName, valueText: s.valueText })),
    };
  }

  /** Creates a store product with a generated SKU, stock, specs and index entries (R-45). */
  create(actor: AdminActor, input: CreateProductRequest): AdminProductDto {
    const categoryId = this.store.categoryId(input.category);
    if (categoryId === undefined) throw validation('category', 'Choose a category.');
    if (input.brandId !== undefined && !this.store.brandExists(input.brandId)) {
      throw validation('brandId', 'Choose an existing brand.');
    }
    const specs = (input.specs ?? []).map((s) => toSpecInput(s.name, s.value));
    const id = transaction(this.db, () => {
      const brandId = input.brandId ?? this.store.brandIdForName(input.newBrandName!);
      let sku = randomSku();
      while (this.store.skuExists(sku)) sku = randomSku();
      const productId = this.store.insertProduct(
        {
          sku,
          name: input.name,
          categoryId,
          brandId,
          priceCadCents: input.priceCadCents,
          description: input.description ?? null,
          imageUrl: input.imageUrl ?? null,
          createdBy: actor.userId,
        },
        specs,
        input.initialQuantity,
      );
      if (input.priceCadCents !== null) {
        this.store.recordPrice(productId, input.priceCadCents, actor.userId, 'new_product');
      }
      this.search.indexProduct(productId);
      deriveFacetsFor(this.db, { id: productId, categorySlug: input.category, specs });
      this.audit.insert({
        actorUserId: actor.userId,
        action: 'product.create',
        entityType: 'product',
        entityId: productId,
        before: null,
        after: { ...input, sku },
        requestId: actor.requestId,
      });
      return productId;
    });
    return this.get(id);
  }

  /**
   * Catalog products: store CAD price (null returns to the fixed snapshot), description, active.
   * Store products: also name and specs.
   */
  update(actor: AdminActor, productId: number, input: UpdateProductRequest): AdminProductDto {
    const item = this.catalog.findItem(productId);
    const before = this.toDto(item);
    if (item.origin === 'catalog' && (input.name !== undefined || input.specs !== undefined)) {
      throw validation(
        'name',
        'Catalog product names and specs come from the catalog and cannot be edited.',
      );
    }
    const allowed = CATEGORY_SPEC_NAMES[item.categorySlug];
    const unknownSpec = (input.specs ?? []).findIndex((s) => !allowed.includes(s.name));
    if (unknownSpec >= 0) {
      throw validation(`specs.${unknownSpec}.name`, 'This spec does not belong to the category.');
    }
    const nextPrice =
      input.storePriceCadCents !== undefined
        ? input.storePriceCadCents
        : (before.storePrice?.cents ?? null);
    const nextDescription = input.description !== undefined ? input.description : item.description;
    const nextActive = input.isActive ?? item.isActive;
    const priceChanged = nextPrice !== (before.storePrice?.cents ?? null);

    transaction(this.db, () => {
      if (item.origin === 'catalog') {
        this.store.upsertOverlay(
          productId,
          { storePriceCadCents: nextPrice, description: nextDescription, isActive: nextActive },
          actor.userId,
        );
      } else {
        this.store.updateStoreProduct(productId, {
          name: input.name ?? item.name,
          priceCadCents: nextPrice,
          description: nextDescription,
          isActive: nextActive,
        });
        if (input.specs) {
          const specs = input.specs.map((s) => toSpecInput(s.name, s.value));
          this.store.replaceSpecs(productId, specs);
          deriveFacetsFor(this.db, { id: productId, categorySlug: item.categorySlug, specs });
        }
        this.search.indexProduct(productId);
      }
      if (priceChanged) this.store.recordPrice(productId, nextPrice, actor.userId, 'admin_change');
      this.audit.insert({
        actorUserId: actor.userId,
        action: priceChanged ? 'product.price.set' : 'product.update',
        entityType: 'product',
        entityId: productId,
        before: {
          storePriceCadCents: before.storePrice?.cents ?? null,
          description: before.description,
          isActive: before.isActive,
          name: before.name,
        },
        after: {
          storePriceCadCents: nextPrice,
          description: nextDescription,
          isActive: nextActive,
          name: input.name ?? item.name,
        },
        requestId: actor.requestId,
      });
    });
    return this.get(productId);
  }
}
