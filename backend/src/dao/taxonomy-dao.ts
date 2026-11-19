import type { CategorySlug } from '@bha/shared';
import type { Db, Statement } from '../db/database';
import { PURCHASABLE_SQL } from './product-dao';

export interface CategoryCount {
  slug: CategorySlug;
  name: string;
  productCount: number;
  purchasableCount: number;
}

export interface BrandCount {
  id: number;
  name: string;
  productCount: number;
}

/** Category and brand counts over active products in `v_catalog_items`. */
export class TaxonomyDao {
  private readonly categoriesStmt: Statement;
  private readonly brandsStmt: Statement;
  private readonly brandsInCategoryStmt: Statement;
  private readonly brandStmt: Statement;
  private readonly brandCategoriesStmt: Statement;

  constructor(db: Db) {
    // One grouped scan of the view instead of two subqueries per category.
    this.categoriesStmt = db.prepare(
      `SELECT c.slug, c.name, COALESCE(t.product_count, 0) AS product_count,
              COALESCE(t.purchasable_count, 0) AS purchasable_count
       FROM catalog.categories c
       LEFT JOIN (SELECT v.category_id, count(*) AS product_count,
                         sum(${PURCHASABLE_SQL}) AS purchasable_count
                  FROM v_catalog_items v WHERE v.is_active = 1 GROUP BY v.category_id) t
         ON t.category_id = c.category_id
       ORDER BY c.category_id`,
    );
    this.brandsStmt = db.prepare(
      `SELECT v.brand_id, v.brand_name, count(*) AS product_count FROM v_catalog_items v
       WHERE v.is_active = 1 GROUP BY v.brand_id ORDER BY v.brand_name COLLATE NOCASE, v.brand_id`,
    );
    this.brandsInCategoryStmt = db.prepare(
      `SELECT v.brand_id, v.brand_name, count(*) AS product_count FROM v_catalog_items v
       WHERE v.is_active = 1 AND v.category_slug = ?
       GROUP BY v.brand_id ORDER BY v.brand_name COLLATE NOCASE, v.brand_id`,
    );
    this.brandStmt = db.prepare('SELECT brand_id, name FROM v_brands WHERE brand_id = ?');
    this.brandCategoriesStmt = db.prepare(
      `SELECT v.category_slug, v.category_name, count(*) AS product_count FROM v_catalog_items v
       WHERE v.is_active = 1 AND v.brand_id = ? GROUP BY v.category_id ORDER BY v.category_id`,
    );
  }

  /** The 8 categories with active and purchasable counts. */
  categories(): CategoryCount[] {
    return (
      this.categoriesStmt.all() as unknown as {
        slug: CategorySlug;
        name: string;
        product_count: number;
        purchasable_count: number;
      }[]
    ).map((r) => ({
      slug: r.slug,
      name: r.name,
      productCount: r.product_count,
      purchasableCount: r.purchasable_count,
    }));
  }

  /** Brands with active-product counts, optionally within one category, A to Z. */
  brands(category?: CategorySlug): BrandCount[] {
    const rows = (category
      ? this.brandsInCategoryStmt.all(category)
      : this.brandsStmt.all()) as unknown as {
      brand_id: number;
      brand_name: string;
      product_count: number;
    }[];
    return rows.map((r) => ({ id: r.brand_id, name: r.brand_name, productCount: r.product_count }));
  }

  /** One brand with its per-category counts, or undefined when the id is unknown. */
  brand(id: number):
    | {
        id: number;
        name: string;
        categories: { slug: CategorySlug; name: string; productCount: number }[];
      }
    | undefined {
    const brand = this.brandStmt.get(id) as { brand_id: number; name: string } | undefined;
    if (!brand) return undefined;
    const cats = this.brandCategoriesStmt.all(id) as unknown as {
      category_slug: CategorySlug;
      category_name: string;
      product_count: number;
    }[];
    return {
      id: brand.brand_id,
      name: brand.name,
      categories: cats.map((c) => ({
        slug: c.category_slug,
        name: c.category_name,
        productCount: c.product_count,
      })),
    };
  }
}
