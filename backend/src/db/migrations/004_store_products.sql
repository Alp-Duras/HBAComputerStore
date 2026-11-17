-- 004_store_products: admin-created products (DATABASE.md §6.5). Empty until T-6.5; created now
-- because the unified TEMP views read these tables.
CREATE TABLE store_brands (
    brand_id    INTEGER PRIMARY KEY CHECK (brand_id >= 100000000),
    name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE store_products (
    product_id      INTEGER PRIMARY KEY CHECK (product_id >= 100000000),
    sku             TEXT NOT NULL UNIQUE,
    name            TEXT NOT NULL,
    category_id     INTEGER NOT NULL CHECK (category_id BETWEEN 1 AND 8),  -- catalog category ref
    brand_id        INTEGER NOT NULL,                                       -- catalog or store brand ref
    price_cad_cents INTEGER CHECK (price_cad_cents IS NULL OR price_cad_cents >= 0),
    description     TEXT,
    image_url       TEXT,
    image_path      TEXT,
    is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_by      INTEGER REFERENCES users(user_id),
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE store_product_specs (
    product_id  INTEGER NOT NULL REFERENCES store_products(product_id) ON DELETE CASCADE,
    spec_name   TEXT NOT NULL,
    value_text  TEXT NOT NULL,
    value_num   REAL,
    unit        TEXT,
    PRIMARY KEY (product_id, spec_name)
) WITHOUT ROWID;
