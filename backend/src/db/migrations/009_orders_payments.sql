-- 009_orders_payments: simulated payments, immutable orders with CAD totals, itemized taxes and
-- the inventory movement log (DATABASE.md §6.4, T-5.3). No column can hold a card number or CVV.
CREATE TABLE payment_attempts (
    payment_attempt_id INTEGER PRIMARY KEY,
    user_id          INTEGER NOT NULL REFERENCES users(user_id),
    amount_cad_cents INTEGER NOT NULL CHECK (amount_cad_cents > 0),
    card_brand       TEXT,
    card_last4       TEXT,
    status           TEXT NOT NULL CHECK (status IN ('approved', 'declined', 'voided', 'captured', 'error')),
    provider_ref     TEXT,
    decline_reason   TEXT,
    order_id         INTEGER REFERENCES orders(order_id),
    created_at       TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_payment_attempts_status ON payment_attempts(status, created_at);
CREATE INDEX idx_payment_attempts_user   ON payment_attempts(user_id, created_at);

CREATE TABLE orders (
    order_id           INTEGER PRIMARY KEY,
    order_number       TEXT NOT NULL UNIQUE,
    user_id            INTEGER NOT NULL REFERENCES users(user_id),
    status             TEXT NOT NULL DEFAULT 'paid'
                       CHECK (status IN ('paid', 'processing', 'shipped', 'delivered', 'cancelled')),
    currency           TEXT NOT NULL DEFAULT 'CAD' CHECK (currency = 'CAD'),
    subtotal_cad_cents INTEGER NOT NULL CHECK (subtotal_cad_cents >= 0),
    discount_cad_cents INTEGER NOT NULL DEFAULT 0 CHECK (discount_cad_cents >= 0 AND discount_cad_cents <= subtotal_cad_cents),
    shipping_method    TEXT NOT NULL CHECK (shipping_method IN ('regular', 'express')),
    shipping_cad_cents INTEGER NOT NULL CHECK (shipping_cad_cents >= 0),
    tax_cad_cents      INTEGER NOT NULL CHECK (tax_cad_cents >= 0),
    total_cad_cents    INTEGER NOT NULL
                       CHECK (total_cad_cents = subtotal_cad_cents - discount_cad_cents + shipping_cad_cents + tax_cad_cents),
    tax_rates_version  TEXT NOT NULL,
    ship_full_name   TEXT NOT NULL, ship_line1 TEXT NOT NULL, ship_line2 TEXT,
    ship_city        TEXT NOT NULL, ship_province TEXT NOT NULL, ship_postal_code TEXT NOT NULL,
    ship_country     TEXT NOT NULL DEFAULT 'CA', ship_phone TEXT,
    bill_full_name   TEXT NOT NULL, bill_line1 TEXT NOT NULL, bill_line2 TEXT,
    bill_city        TEXT NOT NULL, bill_province TEXT NOT NULL, bill_postal_code TEXT NOT NULL,
    bill_country     TEXT NOT NULL DEFAULT 'CA',
    card_brand       TEXT, card_last4 TEXT,
    payment_attempt_id INTEGER REFERENCES payment_attempts(payment_attempt_id),
    placed_at        TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_orders_user   ON orders(user_id, placed_at);
CREATE INDEX idx_orders_placed ON orders(placed_at);
CREATE INDEX idx_orders_status ON orders(status, placed_at);

CREATE TABLE order_items (
    order_item_id               INTEGER PRIMARY KEY,
    order_id                    INTEGER NOT NULL REFERENCES orders(order_id) ON DELETE RESTRICT,
    product_id                  INTEGER NOT NULL,      -- product ref (app-enforced)
    sku_snapshot                TEXT NOT NULL,
    name_snapshot               TEXT NOT NULL,
    price_basis                 TEXT NOT NULL CHECK (price_basis IN ('catalog_converted', 'store_set')),
    source_unit_price_eur_cents INTEGER,
    unit_price_cad_cents        INTEGER NOT NULL CHECK (unit_price_cad_cents >= 0),
    quantity                    INTEGER NOT NULL CHECK (quantity > 0),
    line_total_cad_cents        INTEGER NOT NULL CHECK (line_total_cad_cents = unit_price_cad_cents * quantity),
    CHECK ((price_basis = 'catalog_converted') = (source_unit_price_eur_cents IS NOT NULL))
);
CREATE INDEX idx_order_items_order   ON order_items(order_id);
CREATE INDEX idx_order_items_product ON order_items(product_id);

CREATE TABLE order_tax_lines (
    order_id               INTEGER NOT NULL REFERENCES orders(order_id) ON DELETE RESTRICT,
    tax_code               TEXT NOT NULL CHECK (tax_code IN ('GST', 'HST', 'PST', 'QST', 'RST')),
    label                  TEXT NOT NULL,
    rate_ppm               INTEGER NOT NULL CHECK (rate_ppm > 0),
    taxable_base_cad_cents INTEGER NOT NULL CHECK (taxable_base_cad_cents >= 0),
    amount_cad_cents       INTEGER NOT NULL CHECK (amount_cad_cents >= 0),
    PRIMARY KEY (order_id, tax_code)
) WITHOUT ROWID;

CREATE TABLE inventory_movements (
    movement_id      INTEGER PRIMARY KEY,
    product_id       INTEGER NOT NULL,                -- product ref (app-enforced)
    delta            INTEGER NOT NULL CHECK (delta <> 0),
    quantity_after   INTEGER NOT NULL CHECK (quantity_after >= 0),
    reason           TEXT NOT NULL CHECK (reason IN ('sale', 'admin_adjustment', 'order_cancelled', 'correction')),
    order_id         INTEGER REFERENCES orders(order_id),
    actor_user_id    INTEGER REFERENCES users(user_id),
    note             TEXT,
    created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_inventory_movements_product ON inventory_movements(product_id, created_at);
CREATE INDEX idx_inventory_movements_created ON inventory_movements(created_at);
