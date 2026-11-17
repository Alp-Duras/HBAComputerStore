-- 002_identity: users, sessions, addresses, card display metadata (DATABASE.md §6.1).
-- Schema only; identity logic arrives in T-4.1. No column can hold a card number or CVV (ADR-028).
CREATE TABLE users (
    user_id        INTEGER PRIMARY KEY,
    username       TEXT NOT NULL UNIQUE COLLATE NOCASE
                   CHECK (length(username) BETWEEN 3 AND 30 AND username NOT LIKE '%@%'),
    email          TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash  TEXT NOT NULL,
    first_name     TEXT NOT NULL,
    last_name      TEXT NOT NULL,
    phone          TEXT,
    role           TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
    status         TEXT NOT NULL DEFAULT 'active'   CHECK (status IN ('active', 'disabled')),
    created_at     TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
    last_login_at  TEXT
);

CREATE TABLE sessions (
    session_id     TEXT PRIMARY KEY,                -- SHA-256 hex of the cookie token
    user_id        INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    created_at     TEXT NOT NULL DEFAULT (datetime('now')),
    last_seen_at   TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at     TEXT NOT NULL
);
CREATE INDEX idx_sessions_user    ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

CREATE TABLE addresses (
    address_id     INTEGER PRIMARY KEY,
    user_id        INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    kind           TEXT NOT NULL CHECK (kind IN ('shipping', 'billing')),
    is_default     INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
    full_name      TEXT NOT NULL,
    line1          TEXT NOT NULL,
    line2          TEXT,
    city           TEXT NOT NULL,
    province       TEXT NOT NULL CHECK (province IN ('AB','BC','MB','NB','NL','NS','NT','NU','ON','PE','QC','SK','YT')),
    postal_code    TEXT NOT NULL,
    country        TEXT NOT NULL DEFAULT 'CA' CHECK (country = 'CA'),
    phone          TEXT,
    created_at     TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_addresses_user ON addresses(user_id, kind);
CREATE UNIQUE INDEX ux_addresses_default ON addresses(user_id, kind) WHERE is_default = 1;

CREATE TABLE payment_methods (
    payment_method_id  INTEGER PRIMARY KEY,
    user_id            INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    cardholder_name    TEXT NOT NULL,
    brand              TEXT NOT NULL CHECK (brand IN ('visa', 'mastercard', 'amex', 'other')),
    last4              TEXT NOT NULL CHECK (length(last4) = 4 AND last4 NOT GLOB '*[^0-9]*'),
    exp_month          INTEGER NOT NULL CHECK (exp_month BETWEEN 1 AND 12),
    exp_year           INTEGER NOT NULL CHECK (exp_year BETWEEN 2000 AND 2100),
    billing_address_id INTEGER REFERENCES addresses(address_id) ON DELETE SET NULL,
    is_default         INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
    created_at         TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_payment_methods_user ON payment_methods(user_id);
CREATE UNIQUE INDEX ux_payment_methods_default ON payment_methods(user_id) WHERE is_default = 1;
