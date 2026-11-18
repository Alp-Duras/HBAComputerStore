import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { attachCatalogReadOnly } from './catalog-file';
import { DatabaseSync, type Db } from './database';

/** Opens app.db (created if missing) and attaches the catalog read-only. No views yet. */
export function openRawConnection(appDbPath: string, catalogDbPath: string): Db {
  if (appDbPath !== ':memory:') mkdirSync(path.dirname(appDbPath), { recursive: true });
  const db = new DatabaseSync(appDbPath);
  db.exec('PRAGMA foreign_keys = ON');
  if (appDbPath !== ':memory:') db.exec('PRAGMA main.journal_mode = WAL');
  db.exec('PRAGMA synchronous = NORMAL');
  db.exec('PRAGMA busy_timeout = 5000');
  attachCatalogReadOnly(db, catalogDbPath);
  return db;
}

/**
 * The unified TEMP read views (DATABASE.md §6.7). SQLite forbids permanent views in `main` that
 * reference an attached database, so they are created on every connection. DAOs read products
 * only through these views; they join the stored CAD cents and never convert currency.
 */
export function createTempViews(db: Db): void {
  db.exec(`
CREATE TEMP VIEW IF NOT EXISTS v_brands AS
SELECT brand_id, name FROM catalog.brands
UNION ALL
SELECT brand_id, name FROM main.store_brands;

CREATE TEMP VIEW IF NOT EXISTS v_product_specs AS
SELECT product_id, spec_name, value_text, value_num, unit FROM catalog.product_specs
UNION ALL
SELECT product_id, spec_name, value_text, value_num, unit FROM main.store_product_specs;

-- Each UNION ALL branch does its own joins so SQLite can push WHERE terms (product_id, category)
-- into both branches and use primary keys. A CTE-then-join shape forced a full 47,878-row
-- materialisation per query (38 ms for one product_id lookup; 0.02 ms in this shape).
CREATE TEMP VIEW IF NOT EXISTS v_catalog_items AS
SELECT p.product_id, p.sku, p.name, p.category_id, p.brand_id,
       p.price_cents AS source_price_eur_cents, cp.cad_price_cents AS catalog_price_cad_cents,
       o.store_price_cad_cents, o.description, COALESCE(o.is_active, 1) AS is_active,
       o.image_path, p.image_url, p.source_url, p.rating_count,
       p.created_at, p.updated_at, 'catalog' AS origin,
       c.slug AS category_slug, c.name AS category_name, b.name AS brand_name,
       COALESCE(i.stock_quantity, 0) AS stock_quantity,
       COALESCE(o.store_price_cad_cents, cp.cad_price_cents) AS price_cad_cents,
       CASE
         WHEN o.store_price_cad_cents IS NOT NULL THEN 'store_set'
         WHEN cp.cad_price_cents IS NOT NULL THEN 'catalog_converted'
       END AS price_basis
FROM catalog.products p
JOIN catalog.categories c          ON c.category_id = p.category_id
JOIN catalog.brands b              ON b.brand_id    = p.brand_id
LEFT JOIN main.product_overlays o  ON o.product_id  = p.product_id
LEFT JOIN main.catalog_prices cp   ON cp.product_id = p.product_id
LEFT JOIN main.inventory i         ON i.product_id  = p.product_id
UNION ALL
SELECT s.product_id, s.sku, s.name, s.category_id, s.brand_id,
       NULL, NULL, s.price_cad_cents, s.description, s.is_active,
       s.image_path, s.image_url, NULL, 0, s.created_at, s.updated_at, 'store',
       c.slug, c.name, b.name,
       COALESCE(i.stock_quantity, 0),
       s.price_cad_cents,
       CASE WHEN s.price_cad_cents IS NOT NULL THEN 'store_set' END
FROM main.store_products s
JOIN catalog.categories c  ON c.category_id = s.category_id
JOIN v_brands b            ON b.brand_id    = s.brand_id
LEFT JOIN main.inventory i ON i.product_id  = s.product_id;
`);
}
