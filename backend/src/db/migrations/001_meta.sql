-- 001_meta: migration bookkeeping and setup metadata (DATABASE.md §6.9). app.db only.
CREATE TABLE schema_migrations (
    version     INTEGER PRIMARY KEY,
    name        TEXT NOT NULL,
    checksum    TEXT NOT NULL,                       -- SHA-256 of the migration file (LF line endings)
    applied_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE app_meta (
    key    TEXT PRIMARY KEY,   -- 'catalog_sha256', 'catalog_product_count', 'catalog_max_product_id', 'initialised_at'
    value  TEXT NOT NULL
);
