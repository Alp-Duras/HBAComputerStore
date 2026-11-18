import type { Db, Statement } from '../db/database';
import type { DerivedFacet } from '../modules/search/facet-rules';
import { buildWhere, type FacetCondition, type ProductFilter } from './product-dao';

export interface FacetValueCount {
  value: string;
  count: number;
}

export interface FacetRange {
  min: number | null;
  max: number | null;
  coverage: number;
}

export interface BrandFacetCount {
  id: number;
  name: string;
  count: number;
}

/** Number of TEMP scope tables kept on the connection (one per distinct filter in a request). */
const MAX_SCOPES = 8;

/**
 * Facet counts over the current filters, and the derived `product_facets` index.
 *
 * Counting scans the unified view once per distinct filter: the matching ids, brands and prices
 * are copied into a TEMP "scope" table, and every facet is then counted by primary-key lookups
 * against that small set. Measured on Memory (14,085 rows): about 4× faster than one view scan
 * per facet (DATABASE.md §10.5). The TEMP tables hold only ids from the current request.
 */
export class FacetDao {
  private readonly insertStmt: Statement;
  private readonly scopeKeys: (string | null)[] = new Array<string | null>(MAX_SCOPES).fill(null);

  constructor(private readonly db: Db) {
    this.insertStmt = db.prepare(
      'INSERT INTO main.product_facets (product_id, facet_key, value_text, value_num) VALUES (?, ?, ?, ?)',
    );
    for (let i = 0; i < MAX_SCOPES; i++) {
      db.exec(
        `CREATE TEMP TABLE IF NOT EXISTS facet_scope_${i} (
           product_id INTEGER PRIMARY KEY, brand_id INTEGER NOT NULL, price_cad_cents INTEGER,
           stock_quantity INTEGER NOT NULL)`,
      );
    }
  }

  /** Spec values of one spec name within a category, for the derivation rules. */
  specValues(categorySlug: string, specName: string): { productId: number; valueText: string }[] {
    return (
      this.db
        .prepare(
          `SELECT s.product_id, s.value_text FROM v_product_specs s
           JOIN v_catalog_items v ON v.product_id = s.product_id
           WHERE v.category_slug = ? AND s.spec_name = ?`,
        )
        .all(categorySlug, specName) as { product_id: number; value_text: string }[]
    ).map((r) => ({ productId: r.product_id, valueText: r.value_text }));
  }

  /** Empties the derived table (rebuild). */
  clear(): void {
    this.db.exec('DELETE FROM main.product_facets');
  }

  /** Removes one product's derived values (before re-deriving a changed store product). */
  deleteProduct(productId: number): void {
    this.db.prepare('DELETE FROM main.product_facets WHERE product_id = ?').run(productId);
  }

  /** Stores derived values for one product. */
  insert(productId: number, facets: DerivedFacet[]): void {
    for (const f of facets) this.insertStmt.run(productId, f.facetKey, f.valueText, f.valueNum);
  }

  /** Starts a counting session: forgets the scopes materialised by the previous request. */
  resetScopes(): void {
    this.scopeKeys.fill(null);
  }

  /**
   * Materialises the products matching `filter` (minus `exclude`) and returns the TEMP table
   * name. Identical filters within one session reuse the same table.
   */
  scope(filter: ProductFilter, exclude?: FacetCondition): string {
    const where = buildWhere(filter, exclude);
    const key = `${where.sql}\u0000${JSON.stringify(where.params)}`;
    let slot = this.scopeKeys.indexOf(key);
    if (slot === -1) {
      slot = this.scopeKeys.indexOf(null);
      if (slot === -1) throw new Error('Too many distinct facet scopes in one request.');
      const table = `temp.facet_scope_${slot}`;
      this.db.exec(`DELETE FROM ${table}`);
      this.db
        .prepare(
          `INSERT INTO ${table} (product_id, brand_id, price_cad_cents, stock_quantity)
           SELECT v.product_id, v.brand_id, v.price_cad_cents, v.stock_quantity
           FROM v_catalog_items v WHERE ${where.sql}`,
        )
        .run(...where.params);
      this.scopeKeys[slot] = key;
    }
    return `temp.facet_scope_${slot}`;
  }

  /** Value counts of a multi-select facet within a scope. */
  valueCounts(scope: string, cond: Pick<FacetCondition, 'source' | 'name'>): FacetValueCount[] {
    const { table, nameCol } = target(cond.source);
    return this.db
      .prepare(
        `SELECT s.value_text AS value, count(*) AS count
         FROM ${scope} f JOIN ${table} s ON s.product_id = f.product_id AND s.${nameCol} = ?
         WHERE s.value_text IS NOT NULL
         GROUP BY s.value_text ORDER BY count DESC, s.value_text`,
      )
      .all(cond.name) as unknown as FacetValueCount[];
  }

  /** Minimum, maximum and coverage of a numeric facet within a scope. */
  range(scope: string, cond: Pick<FacetCondition, 'source' | 'name'>): FacetRange {
    const { table, nameCol } = target(cond.source);
    return this.db
      .prepare(
        `SELECT min(s.value_num) AS min, max(s.value_num) AS max, count(*) AS coverage
         FROM ${scope} f JOIN ${table} s ON s.product_id = f.product_id AND s.${nameCol} = ?
         WHERE s.value_num IS NOT NULL`,
      )
      .get(cond.name) as unknown as FacetRange;
  }

  /** Brand counts within a scope. */
  brandCounts(scope: string): BrandFacetCount[] {
    return this.db
      .prepare(
        `SELECT f.brand_id AS id, b.name AS name, count(*) AS count
         FROM ${scope} f JOIN v_brands b ON b.brand_id = f.brand_id
         GROUP BY f.brand_id ORDER BY count DESC, b.name COLLATE NOCASE`,
      )
      .all() as unknown as BrandFacetCount[];
  }

  /** In stock / out of stock counts within a scope (scopes hold active products only). */
  stockCounts(scope: string): { in: number; out: number } {
    const row = this.db
      .prepare(
        `SELECT coalesce(sum(price_cad_cents IS NOT NULL AND stock_quantity > 0), 0) AS in_count,
                coalesce(sum(price_cad_cents IS NOT NULL AND stock_quantity = 0), 0) AS out_count
         FROM ${scope}`,
      )
      .get() as { in_count: number; out_count: number };
    return { in: row.in_count, out: row.out_count };
  }

  /** Effective CAD price bounds within a scope. */
  priceRange(scope: string): FacetRange {
    return this.db
      .prepare(
        `SELECT min(price_cad_cents) AS min, max(price_cad_cents) AS max, count(price_cad_cents) AS coverage
         FROM ${scope}`,
      )
      .get() as unknown as FacetRange;
  }
}

function target(source: FacetCondition['source']) {
  return source === 'spec'
    ? { table: 'v_product_specs', nameCol: 'spec_name' }
    : { table: 'main.product_facets', nameCol: 'facet_key' };
}
