import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { Db } from './database';

/** SHA-256 of the catalog file, used to detect a replaced catalog (DATABASE.md §7). */
export function catalogSha256(catalogDbPath: string): string {
  return createHash('sha256').update(readFileSync(catalogDbPath)).digest('hex');
}

/** The read-only URI for the catalog. `mode=ro` makes every write to `catalog.*` fail. */
export function catalogReadOnlyUri(catalogDbPath: string): string {
  return `${pathToFileURL(catalogDbPath).href}?mode=ro`;
}

/**
 * Attaches the catalog read-only as schema `catalog` on the given connection. The connection must
 * be opened by `node:sqlite`, which honours URI filenames (better-sqlite3 13 does not; ADR-031).
 */
export function attachCatalogReadOnly(db: Db, catalogDbPath: string): void {
  if (!existsSync(catalogDbPath)) {
    throw new Error(`The catalog database was not found at ${catalogDbPath}.`);
  }
  db.prepare('ATTACH DATABASE ? AS catalog').run(catalogReadOnlyUri(catalogDbPath));
  const row = db.prepare("SELECT count(*) AS n FROM catalog.sqlite_master WHERE name = 'products'").get() as
    | { n: number }
    | undefined;
  if (!row || row.n !== 1) {
    throw new Error(`${catalogDbPath} does not look like the BHA product catalog.`);
  }
}
