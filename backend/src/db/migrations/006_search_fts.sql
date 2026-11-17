-- 006_search_fts: keyword search index (ADR-018, DATABASE.md §6.8). Contentless: it stores only
-- the inverted index, rowid = product_id. It is not a copy of catalog data and is rebuilt by
-- db:setup and `npm run search:rebuild`.
CREATE VIRTUAL TABLE products_fts USING fts5(
    name, brand, category, specs,
    content = '',
    contentless_delete = 1,
    tokenize = 'unicode61 remove_diacritics 2',
    prefix = '2 3 4'
);
