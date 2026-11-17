-- 011_reviews: customer reviews and star ratings (DATABASE.md §6.6, T-8.6, F-18). product_id is a
-- catalog or store product reference validated by the service (no cross-database FK). The
-- "Verified purchase" label is computed at read time from order_items and is never stored.
CREATE TABLE reviews (
    review_id    INTEGER PRIMARY KEY,
    product_id   INTEGER NOT NULL,
    user_id      INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    rating       INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    title        TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    body         TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
    status       TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden')),
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (product_id, user_id)
);
CREATE INDEX idx_reviews_product ON reviews(product_id, status, created_at);
