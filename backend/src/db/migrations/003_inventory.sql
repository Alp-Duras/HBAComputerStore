-- 003_inventory: live stock for every product (DATABASE.md §6.4). Seeded by db:setup from the
-- catalog's initial stock snapshot; catalog.products.stock_quantity is never read afterwards.
CREATE TABLE inventory (
    product_id        INTEGER PRIMARY KEY,            -- product ref (catalog or store product), app-enforced
    stock_quantity    INTEGER NOT NULL CHECK (stock_quantity >= 0),
    initial_quantity  INTEGER NOT NULL CHECK (initial_quantity >= 0),
    initial_source    TEXT NOT NULL CHECK (initial_source IN ('catalog_snapshot', 'store_product')),
    updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);
