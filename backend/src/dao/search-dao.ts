import { CATEGORY_LABELS, type CategorySlug } from '@bha/shared';
import type { Db, Statement } from '../db/database';

export interface SuggestCategoryRow {
  slug: CategorySlug;
  name: string;
  count: number;
}

export interface SuggestBrandRow {
  id: number;
  name: string;
  count: number;
}

/**
 * FTS matches ranked first (name weighs most). The `v.product_id IN (SELECT id FROM m)` term lets
 * SQLite push the ids into both branches of `v_catalog_items` and use primary-key lookups.
 */
const MATCHES = `WITH m AS MATERIALIZED (
  SELECT rowid AS id, bm25(products_fts, 10.0, 4.0, 1.0, 1.0) AS rank
  FROM main.products_fts WHERE products_fts MATCH ?)`;

/** SQL for the FTS5 index `products_fts` (ADR-018). */
export class SearchDao {
  private readonly deleteOneStmt: Statement;
  private readonly insertStmt: Statement;
  private readonly topIdsStmt: Statement;
  private readonly topIdsInCategoryStmt: Statement;
  private readonly categoriesStmt: Statement;
  private readonly brandsStmt: Statement;

  constructor(private readonly db: Db) {
    this.deleteOneStmt = db.prepare('DELETE FROM main.products_fts WHERE rowid = ?');
    this.insertStmt = db.prepare(
      'INSERT INTO main.products_fts (rowid, name, brand, category, specs) VALUES (?, ?, ?, ?, ?)',
    );
    const top = (categoryClause: string) =>
      db.prepare(
        `${MATCHES} SELECT v.product_id FROM m JOIN v_catalog_items v ON v.product_id = m.id
         WHERE v.product_id IN (SELECT id FROM m) AND v.is_active = 1 ${categoryClause} ORDER BY m.rank, v.product_id LIMIT ?`,
      );
    this.topIdsStmt = top('');
    this.topIdsInCategoryStmt = top('AND v.category_slug = ?');
    this.categoriesStmt = db.prepare(
      `${MATCHES} SELECT v.category_slug AS slug, v.category_name AS name, count(*) AS count
       FROM v_catalog_items v WHERE v.product_id IN (SELECT id FROM m) AND v.is_active = 1
       GROUP BY v.category_id ORDER BY count DESC LIMIT ?`,
    );
    this.brandsStmt = db.prepare(
      `${MATCHES} SELECT v.brand_id AS id, v.brand_name AS name, count(*) AS count
       FROM v_catalog_items v WHERE v.product_id IN (SELECT id FROM m) AND v.is_active = 1
       GROUP BY v.brand_id ORDER BY count DESC LIMIT ?`,
    );
  }

  /** Rebuilds the whole index from the unified views. Returns the number of indexed products. */
  rebuildAll(): number {
    this.db.exec('DELETE FROM main.products_fts');
    const rows = this.db
      .prepare(
        `SELECT v.product_id, v.name, v.brand_name, v.category_slug, v.category_name,
                (SELECT group_concat(s.value_text, ' ') FROM v_product_specs s WHERE s.product_id = v.product_id) AS specs
         FROM v_catalog_items v`,
      )
      .all() as unknown as {
      product_id: number;
      name: string;
      brand_name: string;
      category_slug: CategorySlug;
      category_name: string;
      specs: string | null;
    }[];
    for (const r of rows) {
      this.insertStmt.run(
        r.product_id,
        r.name,
        r.brand_name,
        `${r.category_name} ${CATEGORY_LABELS[r.category_slug].plural}`,
        r.specs ?? '',
      );
    }
    return rows.length;
  }

  /** (Re)indexes one product from the unified views, in the caller's transaction. */
  indexProduct(productId: number): void {
    this.deleteOneStmt.run(productId);
    const r = this.db
      .prepare(
        `SELECT v.product_id, v.name, v.brand_name, v.category_slug, v.category_name,
                (SELECT group_concat(s.value_text, ' ') FROM v_product_specs s WHERE s.product_id = v.product_id) AS specs
         FROM v_catalog_items v WHERE v.product_id = ?`,
      )
      .get(productId) as
      | {
          product_id: number;
          name: string;
          brand_name: string;
          category_slug: CategorySlug;
          category_name: string;
          specs: string | null;
        }
      | undefined;
    if (!r) return;
    this.insertStmt.run(
      r.product_id,
      r.name,
      r.brand_name,
      `${r.category_name} ${CATEGORY_LABELS[r.category_slug].plural}`,
      r.specs ?? '',
    );
  }

  /** Removes one product from the index (used before re-indexing a changed store product). */
  deleteProduct(productId: number): void {
    this.deleteOneStmt.run(productId);
  }

  /** Product ids ranked by relevance. */
  topProductIds(match: string, limit: number, category?: CategorySlug): number[] {
    const rows = (
      category
        ? this.topIdsInCategoryStmt.all(match, category, limit)
        : this.topIdsStmt.all(match, limit)
    ) as { product_id: number }[];
    return rows.map((r) => r.product_id);
  }

  /** Categories with the most matches. */
  topCategories(match: string, limit: number): SuggestCategoryRow[] {
    return this.categoriesStmt.all(match, limit) as unknown as SuggestCategoryRow[];
  }

  /** Brands with the most matches. */
  topBrands(match: string, limit: number): SuggestBrandRow[] {
    return this.brandsStmt.all(match, limit) as unknown as SuggestBrandRow[];
  }
}
