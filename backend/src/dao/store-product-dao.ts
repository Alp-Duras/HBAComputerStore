import type { Db, Statement } from '../db/database';

export interface NewStoreProduct {
  sku: string;
  name: string;
  categoryId: number;
  brandId: number;
  priceCadCents: number | null;
  description: string | null;
  imageUrl: string | null;
  createdBy: number;
}

export interface SpecInput {
  specName: string;
  valueText: string;
  valueNum: number | null;
  unit: string | null;
}

/**
 * Writes for administrator-created products and overlays on catalog products (DATABASE.md §6.3,
 * §6.5). Catalog rows are never written: overlays and store products live in `app.db`.
 */
export class StoreProductDao {
  private readonly nextProductIdStmt: Statement;
  private readonly nextBrandIdStmt: Statement;
  private readonly insertBrandStmt: Statement;
  private readonly brandByNameStmt: Statement;
  private readonly brandExistsStmt: Statement;
  private readonly skuExistsStmt: Statement;
  private readonly categoryIdStmt: Statement;
  private readonly insertProductStmt: Statement;
  private readonly insertSpecStmt: Statement;
  private readonly deleteSpecsStmt: Statement;
  private readonly insertInventoryStmt: Statement;
  private readonly updateProductStmt: Statement;
  private readonly overlayStmt: Statement;
  private readonly upsertOverlayStmt: Statement;
  private readonly priceHistoryStmt: Statement;
  private readonly catalogPriceStmt: Statement;

  constructor(db: Db) {
    this.catalogPriceStmt = db.prepare(
      'SELECT catalog_price_cad_cents FROM v_catalog_items WHERE product_id = ?',
    );
    // The reserved range starts at 100,000,000; catalog ids end at 47,878 (DATABASE.md §6.5).
    this.nextProductIdStmt = db.prepare(
      'SELECT MAX(COALESCE(MAX(product_id), 0), 99999999) + 1 AS id FROM main.store_products',
    );
    this.nextBrandIdStmt = db.prepare(
      'SELECT MAX(COALESCE(MAX(brand_id), 0), 99999999) + 1 AS id FROM main.store_brands',
    );
    this.insertBrandStmt = db.prepare(
      'INSERT INTO main.store_brands (brand_id, name) VALUES (?, ?)',
    );
    this.brandByNameStmt = db.prepare(
      'SELECT brand_id FROM v_brands WHERE name = ? COLLATE NOCASE',
    );
    this.brandExistsStmt = db.prepare('SELECT 1 AS x FROM v_brands WHERE brand_id = ?');
    this.skuExistsStmt = db.prepare('SELECT 1 AS x FROM v_catalog_items WHERE sku = ?');
    this.categoryIdStmt = db.prepare('SELECT category_id FROM catalog.categories WHERE slug = ?');
    this.insertProductStmt = db.prepare(
      `INSERT INTO main.store_products
         (product_id, sku, name, category_id, brand_id, price_cad_cents, description, image_url, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    this.insertSpecStmt = db.prepare(
      `INSERT INTO main.store_product_specs (product_id, spec_name, value_text, value_num, unit)
       VALUES (?, ?, ?, ?, ?)`,
    );
    this.deleteSpecsStmt = db.prepare('DELETE FROM main.store_product_specs WHERE product_id = ?');
    this.insertInventoryStmt = db.prepare(
      `INSERT INTO main.inventory (product_id, stock_quantity, initial_quantity, initial_source)
       VALUES (?, ?, ?, 'store_product')`,
    );
    this.updateProductStmt = db.prepare(
      `UPDATE main.store_products
       SET name = ?, price_cad_cents = ?, description = ?, is_active = ?, updated_at = datetime('now')
       WHERE product_id = ?`,
    );
    this.overlayStmt = db.prepare(
      'SELECT store_price_cad_cents, description, is_active FROM main.product_overlays WHERE product_id = ?',
    );
    this.upsertOverlayStmt = db.prepare(
      `INSERT INTO main.product_overlays (product_id, store_price_cad_cents, description, is_active, updated_by)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (product_id) DO UPDATE SET
         store_price_cad_cents = excluded.store_price_cad_cents,
         description = excluded.description,
         is_active = excluded.is_active,
         updated_by = excluded.updated_by,
         updated_at = datetime('now')`,
    );
    this.priceHistoryStmt = db.prepare(
      `INSERT INTO main.price_history (product_id, store_price_cad_cents, actor_user_id, reason)
       VALUES (?, ?, ?, ?)`,
    );
  }

  /** The fixed converted CAD snapshot price of a catalog product (never a runtime conversion). */
  catalogPriceOf(productId: number): number | null {
    const row = this.catalogPriceStmt.get(productId) as
      { catalog_price_cad_cents: number | null } | undefined;
    return row?.catalog_price_cad_cents ?? null;
  }

  categoryId(slug: string): number | undefined {
    return (this.categoryIdStmt.get(slug) as { category_id: number } | undefined)?.category_id;
  }

  brandExists(brandId: number): boolean {
    return this.brandExistsStmt.get(brandId) !== undefined;
  }

  /** An existing catalog or store brand with this name (case-insensitive), or a new store brand. */
  brandIdForName(name: string): number {
    const existing = this.brandByNameStmt.get(name) as { brand_id: number } | undefined;
    if (existing) return existing.brand_id;
    const id = (this.nextBrandIdStmt.get() as { id: number }).id;
    this.insertBrandStmt.run(id, name);
    return id;
  }

  skuExists(sku: string): boolean {
    return this.skuExistsStmt.get(sku) !== undefined;
  }

  /** Inserts a store product, its specs and its inventory row; returns the new id. */
  insertProduct(product: NewStoreProduct, specs: SpecInput[], initialQuantity: number): number {
    const id = (this.nextProductIdStmt.get() as { id: number }).id;
    this.insertProductStmt.run(
      id,
      product.sku,
      product.name,
      product.categoryId,
      product.brandId,
      product.priceCadCents,
      product.description,
      product.imageUrl,
      product.createdBy,
    );
    this.replaceSpecs(id, specs);
    this.insertInventoryStmt.run(id, initialQuantity, initialQuantity);
    return id;
  }

  replaceSpecs(productId: number, specs: SpecInput[]): void {
    this.deleteSpecsStmt.run(productId);
    for (const s of specs) {
      this.insertSpecStmt.run(productId, s.specName, s.valueText, s.valueNum, s.unit);
    }
  }

  updateStoreProduct(
    productId: number,
    fields: {
      name: string;
      priceCadCents: number | null;
      description: string | null;
      isActive: boolean;
    },
  ): void {
    this.updateProductStmt.run(
      fields.name,
      fields.priceCadCents,
      fields.description,
      fields.isActive ? 1 : 0,
      productId,
    );
  }

  overlay(
    productId: number,
  ):
    | { storePriceCadCents: number | null; description: string | null; isActive: boolean }
    | undefined {
    const row = this.overlayStmt.get(productId) as
      | { store_price_cad_cents: number | null; description: string | null; is_active: number }
      | undefined;
    return row
      ? {
          storePriceCadCents: row.store_price_cad_cents,
          description: row.description,
          isActive: row.is_active === 1,
        }
      : undefined;
  }

  upsertOverlay(
    productId: number,
    fields: { storePriceCadCents: number | null; description: string | null; isActive: boolean },
    actorUserId: number,
  ): void {
    this.upsertOverlayStmt.run(
      productId,
      fields.storePriceCadCents,
      fields.description,
      fields.isActive ? 1 : 0,
      actorUserId,
    );
  }

  /** Records a store-price change (F-31 groundwork). */
  recordPrice(
    productId: number,
    storePriceCadCents: number | null,
    actorUserId: number,
    reason: 'admin_change' | 'new_product',
  ): void {
    this.priceHistoryStmt.run(productId, storePriceCadCents, actorUserId, reason);
  }
}
