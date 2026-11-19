import type { CategorySlug, PriceBasis, SortKey, StockPreset } from '@bha/shared';
import type { Db, Statement } from '../db/database';

/** A product as read from `v_catalog_items` (catalog row merged with app.db data). */
export interface CatalogItem {
  id: number;
  sku: string;
  name: string;
  categoryId: number;
  categorySlug: CategorySlug;
  categoryName: string;
  brandId: number;
  brandName: string;
  sourcePriceEurCents: number | null;
  priceCadCents: number | null;
  priceBasis: PriceBasis | null;
  description: string | null;
  isActive: boolean;
  imagePath: string | null;
  imageUrl: string | null;
  sourceUrl: string | null;
  ratingCount: number;
  stockQuantity: number;
  origin: 'catalog' | 'store';
  createdAt: string;
  updatedAt: string;
}

export interface SpecRow {
  productId: number;
  specName: string;
  valueText: string;
  valueNum: number | null;
  unit: string | null;
}

/** Spec- or derived-facet conditions, already translated from registry keys by the service. */
export interface FacetCondition {
  source: 'spec' | 'derived';
  /** spec_name for `spec`, facet_key for `derived`. */
  name: string;
  values?: string[];
  min?: number;
  max?: number;
}

export interface ProductFilter {
  category?: CategorySlug;
  brandIds?: number[];
  productIds?: number[];
  /** Stock presets (T-8.2); several are OR-ed. */
  stock?: StockPreset[];
  minPriceCents?: number;
  maxPriceCents?: number;
  facets?: FacetCondition[];
  /** A sanitised FTS5 MATCH expression (search module). */
  match?: string;
}

interface CatalogItemRow {
  product_id: number;
  sku: string;
  name: string;
  category_id: number;
  category_slug: CategorySlug;
  category_name: string;
  brand_id: number;
  brand_name: string;
  source_price_eur_cents: number | null;
  price_cad_cents: number | null;
  price_basis: PriceBasis | null;
  description: string | null;
  is_active: number;
  image_path: string | null;
  image_url: string | null;
  source_url: string | null;
  rating_count: number;
  stock_quantity: number;
  origin: 'catalog' | 'store';
  created_at: string;
  updated_at: string;
}

const ITEM_COLUMNS = `v.product_id, v.sku, v.name, v.category_id, v.category_slug, v.category_name,
  v.brand_id, v.brand_name, v.source_price_eur_cents, v.price_cad_cents, v.price_basis,
  v.description, v.is_active, v.image_path, v.image_url, v.source_url, v.rating_count,
  v.stock_quantity, v.origin, v.created_at, v.updated_at`;

/** Allow-listed ORDER BY clauses (API.md §3.2). Every one ends with a deterministic tiebreaker. */
const SORT_SQL: Record<SortKey, string> = {
  relevance: 'm.rank, v.product_id',
  price_asc: 'v.price_cad_cents IS NULL, v.price_cad_cents ASC, v.product_id',
  price_desc: 'v.price_cad_cents IS NULL, v.price_cad_cents DESC, v.product_id',
  name_asc: 'v.name COLLATE NOCASE ASC, v.product_id',
  name_desc: 'v.name COLLATE NOCASE DESC, v.product_id',
  popularity: 'v.rating_count DESC, v.product_id',
  newest: 'v.created_at DESC, v.product_id DESC',
};

export const PURCHASABLE_SQL =
  'v.price_cad_cents IS NOT NULL AND v.stock_quantity > 0 AND v.is_active = 1';

/** Fixed SQL per stock preset. Unpriced products are neither in nor out of stock. */
const STOCK_SQL: Record<StockPreset, string> = {
  in: PURCHASABLE_SQL,
  out: 'v.price_cad_cents IS NOT NULL AND v.stock_quantity = 0 AND v.is_active = 1',
};

function mapItem(r: CatalogItemRow): CatalogItem {
  return {
    id: r.product_id,
    sku: r.sku,
    name: r.name,
    categoryId: r.category_id,
    categorySlug: r.category_slug,
    categoryName: r.category_name,
    brandId: r.brand_id,
    brandName: r.brand_name,
    sourcePriceEurCents: r.source_price_eur_cents,
    priceCadCents: r.price_cad_cents,
    priceBasis: r.price_basis,
    description: r.description,
    isActive: r.is_active === 1,
    imagePath: r.image_path,
    imageUrl: r.image_url,
    sourceUrl: r.source_url,
    ratingCount: r.rating_count,
    stockQuantity: r.stock_quantity,
    origin: r.origin,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export interface WhereClause {
  sql: string;
  params: (string | number)[];
}

/**
 * Builds the WHERE clause for listing queries from fixed fragments; every value is bound.
 * `exclude` drops one facet condition (facet counts are computed "as if this facet were unset").
 */
export function buildWhere(filter: ProductFilter, exclude?: FacetCondition): WhereClause {
  const clauses = ['v.is_active = 1'];
  const params: (string | number)[] = [];
  if (filter.category) {
    clauses.push('v.category_slug = ?');
    params.push(filter.category);
  }
  if (filter.brandIds && filter.brandIds.length > 0) {
    clauses.push(`v.brand_id IN (${filter.brandIds.map(() => '?').join(', ')})`);
    params.push(...filter.brandIds);
  }
  if (filter.productIds && filter.productIds.length > 0) {
    clauses.push(`v.product_id IN (${filter.productIds.map(() => '?').join(', ')})`);
    params.push(...filter.productIds);
  }
  if (filter.stock && filter.stock.length > 0) {
    clauses.push(`(${filter.stock.map((s) => `(${STOCK_SQL[s]})`).join(' OR ')})`);
  }
  if (filter.minPriceCents !== undefined) {
    clauses.push('v.price_cad_cents >= ?');
    params.push(filter.minPriceCents);
  }
  if (filter.maxPriceCents !== undefined) {
    clauses.push('v.price_cad_cents <= ?');
    params.push(filter.maxPriceCents);
  }
  for (const f of filter.facets ?? []) {
    if (f === exclude) continue;
    const table = f.source === 'spec' ? 'v_product_specs' : 'main.product_facets';
    const nameCol = f.source === 'spec' ? 'spec_name' : 'facet_key';
    const parts = [`s.product_id = v.product_id`, `s.${nameCol} = ?`];
    params.push(f.name);
    if (f.values && f.values.length > 0) {
      parts.push(`s.value_text IN (${f.values.map(() => '?').join(', ')})`);
      params.push(...f.values);
    }
    if (f.min !== undefined) {
      parts.push('s.value_num >= ?');
      params.push(f.min);
    }
    if (f.max !== undefined) {
      parts.push('s.value_num <= ?');
      params.push(f.max);
    }
    clauses.push(`EXISTS (SELECT 1 FROM ${table} s WHERE ${parts.join(' AND ')})`);
  }
  if (filter.match) {
    clauses.push(
      'v.product_id IN (SELECT rowid FROM main.products_fts WHERE products_fts MATCH ?)',
    );
    params.push(filter.match);
  }
  return { sql: clauses.join(' AND '), params };
}

/** All product SQL. Reads only through the TEMP view `v_catalog_items` (DATABASE.md §6.7). */
export class ProductDao {
  private readonly byIdStmt: Statement;
  private readonly specsStmt: Statement;

  constructor(private readonly db: Db) {
    this.byIdStmt = db.prepare(
      `SELECT ${ITEM_COLUMNS} FROM v_catalog_items v WHERE v.product_id = ?`,
    );
    this.specsStmt = db.prepare(
      'SELECT product_id, spec_name, value_text, value_num, unit FROM v_product_specs WHERE product_id = ?',
    );
  }

  /** One product by id, including inactive ones (callers decide visibility). */
  findById(id: number): CatalogItem | undefined {
    const row = this.byIdStmt.get(id) as CatalogItemRow | undefined;
    return row ? mapItem(row) : undefined;
  }

  /** Products by ids, in no particular order. */
  findByIds(ids: number[]): CatalogItem[] {
    if (ids.length === 0) return [];
    const rows = this.db
      .prepare(
        `SELECT ${ITEM_COLUMNS} FROM v_catalog_items v
         WHERE v.product_id IN (SELECT value FROM json_each(?))`,
      )
      .all(JSON.stringify(ids)) as unknown as CatalogItemRow[];
    return rows.map(mapItem);
  }

  /** One page of matching products plus the total count. */
  list(
    filter: ProductFilter,
    sort: SortKey,
    page: number,
    pageSize: number,
  ): { items: CatalogItem[]; total: number } {
    const where = buildWhere(filter);
    const total = (
      this.db
        .prepare(`SELECT count(*) AS n FROM v_catalog_items v WHERE ${where.sql}`)
        .get(...where.params) as {
        n: number;
      }
    ).n;
    if (total === 0 || (page - 1) * pageSize >= total) return { items: [], total };

    let sql: string;
    const params = [...where.params];
    if (sort === 'relevance' && filter.match) {
      // Rank the FTS matches first, then look each one up in the view by primary key.
      sql = `WITH m AS MATERIALIZED (
               SELECT rowid AS id, bm25(products_fts, 10.0, 4.0, 1.0, 1.0) AS rank
               FROM main.products_fts WHERE products_fts MATCH ?)
             SELECT ${ITEM_COLUMNS} FROM m JOIN v_catalog_items v ON v.product_id = m.id
             WHERE ${where.sql}
             ORDER BY ${SORT_SQL.relevance} LIMIT ? OFFSET ?`;
      params.unshift(filter.match);
    } else {
      const order = sort === 'relevance' ? SORT_SQL.price_asc : SORT_SQL[sort];
      sql = `SELECT ${ITEM_COLUMNS} FROM v_catalog_items v WHERE ${where.sql} ORDER BY ${order} LIMIT ? OFFSET ?`;
    }
    params.push(pageSize, (page - 1) * pageSize);
    const rows = this.db.prepare(sql).all(...params) as unknown as CatalogItemRow[];
    return { items: rows.map(mapItem), total };
  }

  /** Every spec row for one product. */
  specsFor(productId: number): SpecRow[] {
    return (this.specsStmt.all(productId) as unknown as SpecDbRow[]).map(mapSpec);
  }

  /** Spec rows for many products (used for listing key specs). */
  specsForMany(productIds: number[], specNames?: readonly string[]): SpecRow[] {
    if (productIds.length === 0) return [];
    const nameClause = specNames ? 'AND spec_name IN (SELECT value FROM json_each(?))' : '';
    const params: string[] = [JSON.stringify(productIds)];
    if (specNames) params.push(JSON.stringify(specNames));
    const rows = this.db
      .prepare(
        `SELECT product_id, spec_name, value_text, value_num, unit FROM v_product_specs
         WHERE product_id IN (SELECT value FROM json_each(?)) ${nameClause}`,
      )
      .all(...params) as unknown as SpecDbRow[];
    return rows.map(mapSpec);
  }
}

interface SpecDbRow {
  product_id: number;
  spec_name: string;
  value_text: string;
  value_num: number | null;
  unit: string | null;
}

function mapSpec(r: SpecDbRow): SpecRow {
  return {
    productId: r.product_id,
    specName: r.spec_name,
    valueText: r.value_text,
    valueNum: r.value_num,
    unit: r.unit,
  };
}
