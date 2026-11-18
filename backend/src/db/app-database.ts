import { existsSync } from 'node:fs';
import { createTempViews, openRawConnection } from './connection';
import type { Db } from './database';
import { assertSchemaReady } from './migrate';
import { verifyStartupState } from './verify';

/**
 * Opens the process's one long-lived connection for the server (DATABASE.md §10.1): app.db as
 * `main`, the catalog attached read-only, schema and catalog hash verified, TEMP views created.
 */
export function openAppDatabase(
  appDbPath: string,
  catalogDbPath: string,
  options: { knownCatalogSha256?: string } = {},
): Db {
  if (!existsSync(appDbPath)) {
    throw new Error(`${appDbPath} does not exist. Run "npm run db:setup" first.`);
  }
  const db = openRawConnection(appDbPath, catalogDbPath);
  try {
    assertSchemaReady(db);
    verifyStartupState(db, catalogDbPath, options.knownCatalogSha256);
    createTempViews(db);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
