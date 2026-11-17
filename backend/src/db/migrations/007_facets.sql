-- 007_facets: derived facet values parsed from verified specs (DATABASE.md §6.8, DQ-09).
-- Rebuildable, never hand-edited. Products whose value does not match a rule get no row.
CREATE TABLE product_facets (
    product_id  INTEGER NOT NULL,                    -- product ref
    facet_key   TEXT NOT NULL,                       -- registry key, e.g. 'memory-generation'
    value_text  TEXT,
    value_num   REAL,
    PRIMARY KEY (product_id, facet_key)
) WITHOUT ROWID;
CREATE INDEX idx_product_facets_text ON product_facets(facet_key, value_text);
CREATE INDEX idx_product_facets_num  ON product_facets(facet_key, value_num);
