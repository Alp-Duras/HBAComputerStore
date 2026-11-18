import { CONVERSION_SNAPSHOT } from '@bha/shared';
import { catalogSha256 } from './catalog-file';
import type { Db } from './database';

export const EXPECTED_RATE_MICROS = 1_578_500;

function meta(db: Db, key: string): string | undefined {
  const row = db.prepare('SELECT value FROM main.app_meta WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row?.value;
}

/**
 * Startup check (DATABASE.md §7, §8.5): the attached catalog is the one app.db was built from and
 * the fixed CAD snapshot exists with its documented metadata. Never converts or refreshes prices.
 * `knownCatalogSha256` lets callers that already hashed the file skip re-reading 38 MB.
 */
export function verifyStartupState(db: Db, catalogDbPath: string, knownCatalogSha256?: string): void {
  const expectedHash = meta(db, 'catalog_sha256');
  if (!expectedHash) throw new Error('app.db has no recorded catalog hash. Run "npm run db:setup".');
  const actualHash = knownCatalogSha256 ?? catalogSha256(catalogDbPath);
  if (actualHash !== expectedHash) {
    throw new Error(
      'backend/product-database/pcparts.db does not match the catalog app.db was built from, so stored product references ' +
        'may no longer be valid. Restore the original catalog file, or recreate app.db with ' +
        '"npm run db:setup -- --reset".',
    );
  }
  const snapshot = db
    .prepare('SELECT rate_micros, effective_date, source_label FROM main.pricing_snapshot WHERE pricing_snapshot_id = 1')
    .get() as { rate_micros: number; effective_date: string; source_label: string } | undefined;
  if (
    !snapshot ||
    snapshot.rate_micros !== EXPECTED_RATE_MICROS ||
    snapshot.effective_date !== CONVERSION_SNAPSHOT.effectiveDate ||
    snapshot.source_label !== CONVERSION_SNAPSHOT.sourceLabel
  ) {
    throw new Error('The fixed CAD pricing snapshot is missing or altered. Run "npm run db:setup -- --reset".');
  }
  const rows = db.prepare('SELECT count(*) AS n FROM main.catalog_prices').get() as { n: number };
  if (String(rows.n) !== meta(db, 'catalog_priced_count')) {
    throw new Error('The CAD price snapshot row count does not match setup. Run "npm run db:setup -- --reset".');
  }
}
