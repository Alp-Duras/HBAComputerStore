import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { buildPricingSnapshot } from '../modules/pricing/snapshot-builder';
import { rebuildFacets, rebuildSearchIndex } from '../modules/search/index-builder';
import { catalogSha256 } from './catalog-file';
import { createTempViews, openRawConnection } from './connection';
import { transaction, type Db } from './database';
import { loadMigrations, runMigrations } from './migrate';

export interface SetupOptions {
  appDbPath: string;
  catalogDbPath: string;
  reset?: boolean;
  log?: (line: string) => void;
}

export interface SetupReport {
  migrations: string[];
  catalogSha256: string;
  catalogProducts: number;
  inventoryRows: number;
  pricedRows: number;
  derived: Record<string, number>;
}

/** Rebuildable derived indexes (search, facets), built inside the setup transaction. */
const derivedIndexBuilders: { name: string; build: (db: Db, log: (line: string) => void) => number }[] = [
  { name: 'search index rows', build: (db) => rebuildSearchIndex(db) },
  {
    name: 'derived facet rows',
    build: (db, log) => {
      const { rows, coverage } = rebuildFacets(db);
      for (const c of coverage) {
        const unmatched = c.unmatched.length > 0 ? `; unmatched: ${c.unmatched.join(', ')}` : '';
        log(`  facet rule ${c.rule}: ${c.matched} of ${c.values} values matched${unmatched}`);
      }
      return rows;
    },
  },
];

function assertSafeAppDbPath(appDbPath: string, catalogDbPath: string): void {
  const app = path.resolve(appDbPath);
  const catalogDir = path.dirname(path.resolve(catalogDbPath));
  if (app === path.resolve(catalogDbPath) || app.startsWith(catalogDir + path.sep)) {
    throw new Error('Refusing to use a path inside the catalog directory for app.db.');
  }
}

/**
 * Creates `app.db` (DATABASE.md §9.1): verifies the read-only catalog, applies migrations, seeds
 * live inventory from the catalog's initial stock snapshot, writes the one fixed CAD price
 * snapshot, builds derived indexes and runs ANALYZE. It never writes, copies or migrates the
 * catalog. Without `reset` it refuses to touch an existing app.db.
 */
export function setupAppDatabase(options: SetupOptions): SetupReport {
  const { appDbPath, catalogDbPath } = options;
  const log = options.log ?? (() => {});
  assertSafeAppDbPath(appDbPath, catalogDbPath);

  if (existsSync(appDbPath)) {
    if (!options.reset) {
      throw new Error(
        `${appDbPath} already exists. Use "npm run db:setup -- --reset" to delete and recreate it ` +
          '(only app.db is deleted; the catalog is never touched).',
      );
    }
    for (const suffix of ['', '-wal', '-shm']) rmSync(appDbPath + suffix, { force: true });
    log(`Deleted existing ${path.basename(appDbPath)}.`);
  }

  const hashBefore = catalogSha256(catalogDbPath);
  const db = openRawConnection(appDbPath, catalogDbPath);
  try {
    const quick = db.prepare('PRAGMA catalog.quick_check').get() as { quick_check: string };
    if (quick.quick_check !== 'ok') throw new Error(`Catalog quick_check failed: ${quick.quick_check}`);

    const migrations = runMigrations(db, loadMigrations());
    log(`Applied migrations: ${migrations.join(', ')}`);

    const report = transaction(db, () => {
      const stats = db
        .prepare(
          `SELECT count(*) AS products, max(product_id) AS max_id,
                  sum(price_cents IS NOT NULL) AS priced FROM catalog.products`,
        )
        .get() as { products: number; max_id: number; priced: number };

      // Copies only the initial stock number per product (DATABASE.md §1, permitted snapshot).
      const inventory = db
        .prepare(
          `INSERT INTO main.inventory (product_id, stock_quantity, initial_quantity, initial_source)
           SELECT product_id, stock_quantity, stock_quantity, 'catalog_snapshot' FROM catalog.products`,
        )
        .run();

      const snapshot = buildPricingSnapshot(db);
      if (snapshot.rows !== stats.priced) {
        throw new Error(`Expected ${stats.priced} priced products, snapshot has ${snapshot.rows}.`);
      }

      const setMeta = db.prepare('INSERT INTO main.app_meta (key, value) VALUES (?, ?)');
      setMeta.run('catalog_sha256', hashBefore);
      setMeta.run('catalog_product_count', String(stats.products));
      setMeta.run('catalog_max_product_id', String(stats.max_id));
      setMeta.run('catalog_priced_count', String(snapshot.rows));
      setMeta.run('pricing_rate_micros', '1578500');
      setMeta.run('initialised_at', new Date().toISOString());

      createTempViews(db);
      const derived: Record<string, number> = {};
      for (const builder of derivedIndexBuilders) derived[builder.name] = builder.build(db, log);

      return {
        catalogProducts: stats.products,
        inventoryRows: Number(inventory.changes),
        pricedRows: snapshot.rows,
        derived,
      };
    });
    log(`Seeded ${report.inventoryRows} inventory rows and ${report.pricedRows} fixed CAD prices.`);

    db.exec('ANALYZE main');
    const integrity = db.prepare('PRAGMA main.integrity_check').get() as { integrity_check: string };
    if (integrity.integrity_check !== 'ok') throw new Error(`app.db integrity_check: ${integrity.integrity_check}`);

    const hashAfter = catalogSha256(catalogDbPath);
    if (hashAfter !== hashBefore) throw new Error('The catalog file changed during setup.');

    db.close();
    return { migrations, catalogSha256: hashBefore, ...report };
  } catch (error) {
    // A half-built app.db is useless; remove it so the next run starts clean.
    if (db.isOpen) db.close();
    for (const suffix of ['', '-wal', '-shm']) rmSync(appDbPath + suffix, { force: true });
    throw error;
  }
}
