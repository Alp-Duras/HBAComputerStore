import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transaction, type Db } from './database';

export const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

export interface MigrationFile {
  version: number;
  name: string;
  sql: string;
  checksum: string;
}

/** Loads `NNN_name.sql` files in version order. Line endings are normalised before hashing. */
export function loadMigrations(dir: string = MIGRATIONS_DIR): MigrationFile[] {
  const files = readdirSync(dir)
    .filter((f) => /^\d{3}_[a-z0-9_]+\.sql$/.test(f))
    .sort();
  return files.map((file, index) => {
    const version = Number(file.slice(0, 3));
    if (version !== index + 1) {
      throw new Error(`Migration numbering has a gap or duplicate at ${file}.`);
    }
    const sql = readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n');
    // Migrations apply to app.db only; DDL that touches the attached catalog is rejected.
    if (/\bcatalog\./i.test(sql.replace(/--.*$/gm, ''))) {
      throw new Error(`Migration ${file} references the read-only catalog schema.`);
    }
    return {
      version,
      name: file.replace(/\.sql$/, ''),
      sql,
      checksum: createHash('sha256').update(sql).digest('hex'),
    };
  });
}

interface AppliedRow {
  version: number;
  name: string;
  checksum: string;
}

function appliedMigrations(db: Db): AppliedRow[] {
  const exists = db
    .prepare("SELECT 1 AS x FROM main.sqlite_master WHERE type = 'table' AND name = 'schema_migrations'")
    .get();
  if (!exists) return [];
  return db
    .prepare('SELECT version, name, checksum FROM main.schema_migrations ORDER BY version')
    .all() as unknown as AppliedRow[];
}

/**
 * Applies pending migrations to `main`, each in its own transaction. Refuses when an applied
 * migration's checksum changed or the applied set is not a prefix of the files on disk.
 */
export function runMigrations(db: Db, migrations: MigrationFile[] = loadMigrations()): string[] {
  const applied = appliedMigrations(db);
  applied.forEach((row, i) => {
    const file = migrations[i];
    if (!file || file.version !== row.version) {
      throw new Error(`Applied migration ${row.name} has no matching file.`);
    }
    if (file.checksum !== row.checksum) {
      throw new Error(`Migration ${row.name} was edited after it was applied (checksum mismatch).`);
    }
  });
  const ran: string[] = [];
  for (const migration of migrations.slice(applied.length)) {
    transaction(db, () => {
      db.exec(migration.sql);
      db.prepare('INSERT INTO main.schema_migrations (version, name, checksum) VALUES (?, ?, ?)').run(
        migration.version,
        migration.name,
        migration.checksum,
      );
    });
    ran.push(migration.name);
  }
  return ran;
}

/** Throws unless every migration on disk has been applied (the server never migrates itself). */
export function assertSchemaReady(db: Db, migrations: MigrationFile[] = loadMigrations()): void {
  const applied = appliedMigrations(db);
  const latest = migrations.at(-1);
  if (applied.length !== migrations.length || (latest && applied.at(-1)?.checksum !== latest.checksum)) {
    throw new Error(
      `app.db is at migration ${applied.length} of ${migrations.length}. ` +
        'Run "npm run db:setup -- --reset" to recreate it (this deletes only backend/web-app-database/app.db).',
    );
  }
  runMigrations(db, migrations); // validates checksums; applies nothing
}
