-- 012_order_admin: admin cancellation of paid orders (DATABASE.md §6.4, T-8.8, F-42, ADR-034).
-- status = 'cancelled' and the 'order_cancelled' movement reason already exist (009). The refund
-- is recorded only: no money moves in this demonstration store.
ALTER TABLE orders ADD COLUMN cancelled_at TEXT;
ALTER TABLE orders ADD COLUMN cancel_reason TEXT
    CHECK (cancel_reason IS NULL OR length(cancel_reason) BETWEEN 1 AND 200);
ALTER TABLE orders ADD COLUMN refunded_cad_cents INTEGER
    CHECK (refunded_cad_cents IS NULL OR refunded_cad_cents >= 0);
