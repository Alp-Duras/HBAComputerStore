-- 008_cart: server-side carts for guests and customers (DATABASE.md §6.2, F-01). Carts store no
-- prices; every read resolves the effective CAD price from v_catalog_items.
CREATE TABLE carts (
    cart_id          INTEGER PRIMARY KEY,
    user_id          INTEGER UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
    guest_token_hash TEXT UNIQUE,                    -- SHA-256 of the guest cart cookie token
    created_at       TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK ((user_id IS NULL) <> (guest_token_hash IS NULL))   -- exactly one owner
);

CREATE TABLE cart_items (
    cart_id     INTEGER NOT NULL REFERENCES carts(cart_id) ON DELETE CASCADE,
    product_id  INTEGER NOT NULL,                    -- product ref (catalog or store product), app-enforced
    quantity    INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99),
    added_at    TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (cart_id, product_id)
) WITHOUT ROWID;
CREATE INDEX idx_cart_items_product ON cart_items(product_id);
