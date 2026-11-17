-- 005_pricing: the one fixed EUR->CAD catalog snapshot, store-set prices and their history
-- (DATABASE.md §6.3, ADR-027). Snapshot rows are written once by db:setup; runtime never converts.
CREATE TABLE pricing_snapshot (
    pricing_snapshot_id INTEGER PRIMARY KEY CHECK (pricing_snapshot_id = 1),
    base_currency       TEXT NOT NULL DEFAULT 'EUR' CHECK (base_currency = 'EUR'),
    quote_currency      TEXT NOT NULL DEFAULT 'CAD' CHECK (quote_currency = 'CAD'),
    rate_micros         INTEGER NOT NULL CHECK (rate_micros = 1578500),
    source_label        TEXT NOT NULL,
    source_reference    TEXT NOT NULL,
    effective_date      TEXT NOT NULL CHECK (effective_date = '2026-10-21'),
    created_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Derived price-only mapping. This is not a copy of catalog product rows or specs.
CREATE TABLE catalog_prices (
    product_id             INTEGER PRIMARY KEY,      -- validated catalog product reference
    pricing_snapshot_id    INTEGER NOT NULL DEFAULT 1 REFERENCES pricing_snapshot(pricing_snapshot_id),
    source_price_eur_cents INTEGER NOT NULL CHECK (source_price_eur_cents >= 0),
    cad_price_cents        INTEGER NOT NULL CHECK (cad_price_cents >= 0)
);
CREATE INDEX idx_catalog_prices_cad ON catalog_prices(cad_price_cents, product_id);

CREATE TABLE product_overlays (
    product_id            INTEGER PRIMARY KEY,        -- product ref (catalog product)
    store_price_cad_cents INTEGER CHECK (store_price_cad_cents IS NULL OR store_price_cad_cents >= 0),
    description           TEXT,
    is_active             INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    image_path            TEXT,
    updated_at            TEXT NOT NULL DEFAULT (datetime('now')),
    updated_by            INTEGER REFERENCES users(user_id)
);

CREATE TABLE price_history (
    price_history_id      INTEGER PRIMARY KEY,
    product_id            INTEGER NOT NULL,           -- product ref
    store_price_cad_cents INTEGER,                    -- NULL = store price removed
    changed_at            TEXT NOT NULL DEFAULT (datetime('now')),
    actor_user_id         INTEGER REFERENCES users(user_id),
    reason                TEXT NOT NULL CHECK (reason IN ('admin_change', 'new_product'))
);
CREATE INDEX idx_price_history_product ON price_history(product_id, changed_at);
