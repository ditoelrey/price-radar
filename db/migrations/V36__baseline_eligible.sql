-- -----------------------------------------------------------------------------
-- V36 -- a run may be promoted and still not describe "normal"
-- -----------------------------------------------------------------------------
-- `ingest_run_baseline` answers one question: what does a sweep of this shop
-- usually look like? It answers it with the median of individual
-- `ingest_run` rows, which is the right answer only while one sweep means
-- one run.
--
-- On the night of 2026-11-30 that stopped being true. The first unattended
-- crawl ran eight `discover` processes at once, and all eight shared one
-- Redis queue, so each drained a slice of all eight shops. `run_once`
-- batches by (merchant, kind), so every shop came back as several runs of a
-- few hundred offers instead of one of several thousand. Schatze's eight
-- shards were rejected outright -- 134 offers against a median of 1 064 --
-- and 120 shards from the other shops were promoted and became the median.
--
-- The queue is namespaced per sweep now, so tonight each shop is one run
-- again. Which is exactly the problem this migration exists for: Buzz's one
-- run of some 1 800 footwear offers would be measured against a median of
-- 274 built from last night's shards, and rejected. The fix for the first
-- night would have caused a second.
--
-- Hence a column rather than a DELETE. Those 120 runs happened, they
-- promoted real offers, and the record of what reached the catalogue has to
-- stay readable. What they are not is evidence of a normal sweep, and that
-- is a different claim -- so it gets its own column, and the view reads it.
-- It is also the escape hatch for the next time the shape of a run changes
-- on purpose.

ALTER TABLE ingest_run
    ADD COLUMN baseline_eligible boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN ingest_run.baseline_eligible IS
    'Whether this run may serve as evidence of the merchant''s normal shape. '
    'False for runs whose offer count reflects how the work was split rather '
    'than what the shop was carrying -- see the 2026-11-30 shards. A '
    'promoted run with this false still counted: it published its offers, it '
    'just does not get a vote on the band.';

-- The 2026-11-30 shards. Bounded by date rather than by id so the statement
-- says what it means, and restricted to the sharded day: the four runs on
-- 11-29 and the whole-sweep runs before it are the baseline we want back.
UPDATE ingest_run
   SET baseline_eligible = false
 WHERE started_at >= TIMESTAMPTZ '2026-11-30 00:00:00+01'
   AND started_at <  TIMESTAMPTZ '2026-12-01 00:00:00+01';

CREATE OR REPLACE VIEW ingest_run_baseline AS
SELECT merchant_id,
       kind,
       count(*)                                   AS runs,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY offers_seen)     AS median_offers,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY sku_fill_rate)   AS median_sku_fill,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY price_fill_rate) AS median_price_fill,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY size_fill_rate)  AS median_size_fill
  FROM ingest_run
 WHERE status IN ('ok', 'degraded')
   AND promoted_at IS NOT NULL
   AND baseline_eligible
   AND started_at > now() - interval '7 days'
 GROUP BY merchant_id, kind;

COMMENT ON VIEW ingest_run_baseline IS
    'Seven-day median per merchant and run kind, over promoted runs that are '
    'evidence of a normal sweep. A rejected run must never widen the band '
    'that would have caught it, and neither must a run whose size says more '
    'about how the work was divided than about the shop.';
