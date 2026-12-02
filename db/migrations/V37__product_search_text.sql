-- -----------------------------------------------------------------------------
-- V37 -- one column the search can actually index
-- -----------------------------------------------------------------------------
-- Search asks one question per word: is this word anywhere that describes the
-- product? "Anywhere" is six places -- our canonical name, the brand, the
-- article code, the leaf's Macedonian name, and the shop's own `raw_title`
-- and `product_url`, the last two of which live in `merchant_offer`. The
-- predicate says so directly, as a NOT EXISTS over the words whose body is a
-- NOT ILIKE against each column and a nested NOT EXISTS over the offers.
--
-- That shape cannot use an index. It is a negation of an OR across six
-- columns in two tables, so `product_name_trgm_idx` -- a perfectly good
-- GIN/pg_trgm index on `canonical_name` -- has never once been used by a
-- search. EXPLAIN ANALYZE on the size facet: Seq Scan on product, then
-- SubPlan 1 with loops=32758 and 105 382 shared buffer hits, per branch.
--
-- Measured on "nike air max", 553 products out of 32 758:
--
--     the predicate as it stands                 481 ms
--     the same without the merchant_offer hop     61 ms
--     one trigram-indexed column                  12 ms
--
-- The offer-side ILIKE is 87 percent of it. It also earns its place: 48 of
-- those 553 match only on the shop's own title or URL, and that is what
-- makes a pasted `dukser` find the products stored as `Дуксер`.
--
-- So the six places are concatenated into one column, which an index can be
-- put on. What this column is NOT is a replacement for the predicate. It is
-- a prefilter: a word found in any of the six is necessarily found in their
-- concatenation, so `search_text ILIKE '%word%'` is a condition every
-- matching product satisfies and most non-matching ones do not. The exact
-- per-column test stays exactly as it was, and runs on the few hundred rows
-- the index leaves instead of all 32 758. Same answer, by construction --
-- the prefilter can only remove rows the real test would have removed too.
--
-- Which also means the column may be redundant but must never be stale. A
-- product whose `search_text` is missing a word its offers do contain would
-- be filtered out before the honest test ever saw it. It is rebuilt
-- alongside `product_price_summary` for every product a promotion touches,
-- and swept for the whole table at the end of each nightly `derive` -- the
-- category's Macedonian name is in here too, and that is the one input a
-- promotion does not change.

ALTER TABLE product
    ADD COLUMN search_text text;

COMMENT ON COLUMN product.search_text IS
    'Everything a search looks in, concatenated, so that it can be indexed: '
    'canonical name, brand, article code, the leaf''s Macedonian name, and '
    'the raw title and URL of every active offer. A prefilter for the real '
    'per-column predicate, never a substitute for it -- it is allowed to be '
    'redundant and not allowed to be stale. Maintained by '
    '`promote.refresh_summary` per product and by `run_pipeline derive` for '
    'the whole table.';

-- The backfill, and the same expression the loader uses. Written out rather
-- than hidden in a function because it is read far more often than it is
-- run, and because a function would have to be kept in step with the Python
-- that calls it anyway.
-- Scalar subqueries rather than joins, so that a product with no category
-- -- there are some, and they are counted in the listing and left out of
-- the category control -- is updated like any other. `concat_ws` drops the
-- NULLs, which is the whole reason it is here rather than `||`: one NULL
-- in a `||` chain makes the entire result NULL, and a product with no MPN
-- would have ended up with no search text at all.
UPDATE product p
   SET search_text = concat_ws(' ',
           p.canonical_name,
           (SELECT b.name FROM brand b WHERE b.id = p.brand_id),
           p.primary_mpn,
           (SELECT c.name_mk FROM category c WHERE c.id = p.category_id),
           (SELECT string_agg(concat_ws(' ', mo.raw_title, mo.product_url),
                              ' ')
              FROM merchant_offer mo
             WHERE mo.product_id = p.id
               AND mo.status = 'active'));

-- `gin_trgm_ops`, not `gist`: GIN is slower to update and far faster to
-- search, and this column is written once a night and read on every
-- keystroke that reaches the server.
--
-- Not CONCURRENTLY. Flyway runs each migration in a transaction and
-- CREATE INDEX CONCURRENTLY cannot be one; on a table of 32 758 rows the
-- lock is a few seconds, and migrations here run before the API is let in.
CREATE INDEX product_search_trgm_idx
    ON product USING gin (search_text gin_trgm_ops);

-- The old one is now dead weight. Every search that could have used it can
-- use the new one, which covers strictly more text, and nothing else in the
-- codebase does a bare ILIKE on `canonical_name` alone. A GIN trigram index
-- is not free to maintain -- every rederive that renames a product pays for
-- it -- so keeping an index no plan can choose is a cost with no reader.
DROP INDEX product_name_trgm_idx;
