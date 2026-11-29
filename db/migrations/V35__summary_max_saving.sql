-- -----------------------------------------------------------------------------
-- V35 -- what a saving is worth in denars, not in percent
-- -----------------------------------------------------------------------------
-- `max_discount_pct` (V15) answers "how deeply is this cut", and for sorting a
-- deals page that is the wrong question. Measured on the live catalogue, the
-- top of that ordering is:
--
--     Lonsdale Color             -80%    858 den
--     Slazenger Logo             -80%    618 den
--     Slazenger Polo             -80%    498 den
--     Lonsdale Flag Logo Heart   -80%    278 den
--
-- -- Sport Vision's own labels, every one of them under a thousand denars.
-- The same products ordered by what the shopper actually keeps:
--
--     Colmar Black Signature     saves 25 145 den
--     Colmar Down Jacket         saves 24 495 den
--     Ellesse Cavalcature        saves 21 413 den
--
-- Both numbers are true and they rank the catalogue completely differently.
-- Percent flatters cheap goods, because a 278-denar tee only has to drop 222
-- denars to read as -80 percent. The homepage needs the second ordering, so
-- the second figure has to be stored beside the first rather than computed
-- per request over `offer_variant`.
--
-- Minor units, like every other money column here: MKD has no subunit, so
-- 25145 is 25 145 denars.

ALTER TABLE product_price_summary
    ADD COLUMN IF NOT EXISTS max_saving_minor bigint
        CHECK (max_saving_minor IS NULL OR max_saving_minor > 0);

COMMENT ON COLUMN product_price_summary.max_saving_minor IS
    'Largest advertised saving on this product in minor units: max of '
    '(list_price_minor - price_minor) over in-stock variants of active '
    'offers. NULL when no shop advertises a saving, which is not zero -- '
    'zero would claim a shop crossed out a price and reduced it by nothing. '
    'Companion to max_discount_pct: the same event measured in denars rather '
    'than percent, because percent ranks a 278-denar tee above a 25 000-denar '
    'jacket and the shopper keeps the jacket money.';

-- Mirrors the discount index. `DESC NULLS LAST` so the products nobody is
-- discounting sort to the end rather than to the front.
CREATE INDEX IF NOT EXISTS product_price_summary_saving_idx
    ON product_price_summary (country_code, max_saving_minor DESC NULLS LAST);

-- -----------------------------------------------------------------------------
-- Backfill
-- -----------------------------------------------------------------------------
-- Same shape as V15's, and the same conditions as the ingest UPSERT that will
-- maintain it: active offers, active merchants, in-stock variants only. A
-- sold-out variant's crossed-out price is not a saving anyone can take.

UPDATE product_price_summary s
   SET max_saving_minor = f.saving
  FROM (
        SELECT mo.product_id,
               max(ov.list_price_minor - ov.price_minor) AS saving
          FROM offer_variant ov
          JOIN merchant_offer mo ON mo.id = ov.offer_id
          JOIN merchant m        ON m.id = mo.merchant_id
         WHERE mo.status = 'active'
           AND m.is_active
           AND ov.price_minor IS NOT NULL
           AND ov.list_price_minor IS NOT NULL
           AND ov.list_price_minor > ov.price_minor
           AND ov.in_stock IS NOT FALSE
         GROUP BY mo.product_id
       ) f
 WHERE f.product_id = s.product_id
   AND f.saving > 0;
