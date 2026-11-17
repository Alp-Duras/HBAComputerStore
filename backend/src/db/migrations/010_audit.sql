-- 010_audit: audit trail of administrator actions (DATABASE.md §6.6, T-6.2, F-06). Before/after
-- JSON is redacted by the service: no password hashes, session tokens or card data.
CREATE TABLE audit_log (
    audit_id       INTEGER PRIMARY KEY,
    actor_user_id  INTEGER REFERENCES users(user_id),
    action         TEXT NOT NULL,
    entity_type    TEXT NOT NULL,
    entity_id      TEXT NOT NULL,
    before_json    TEXT,
    after_json     TEXT,
    request_id     TEXT,
    created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_audit_log_created ON audit_log(created_at);
CREATE INDEX idx_audit_log_entity  ON audit_log(entity_type, entity_id);
