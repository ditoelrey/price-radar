"""A 304 means "still here", and a full sweep must read it that way.

The defect this pins: `promote_run` builds its seen-list from staged
offers, and a page answering 304 produces no staged offer -- no body, so
nothing parses. The SKU is therefore absent from the list, and the
delisting query read that absence as "the shop no longer sells this" and
nominated a live offer for retirement.

It has never fired in production for two reasons that are both one line
of code away from changing: `FULL_SWEEP=0`, and `MemoryValidatorStore`
keeps ETags per process so almost no conditional request is ever sent
(measured: `304=0` on every run of a 20-run sweep). Making the validator
store persistent is an obvious optimisation, and the day someone does it
is the day this would have started deleting offers.
"""
from __future__ import annotations

import os

import pytest

from mkagg.load import CATALOG_KIND

DSN = os.environ.get(
    "DATABASE_URL_TEST",
    "postgresql://mkagg:mkagg_dev_only@localhost:5433/mkagg_test")


@pytest.fixture(scope="module")
def conn():
    psycopg = pytest.importorskip("psycopg")
    try:
        connection = psycopg.connect(DSN, connect_timeout=3)
    except Exception as exc:               # pragma: no cover
        pytest.skip(f"no database at {DSN}: {exc}")
    yield connection
    connection.rollback()
    connection.close()


@pytest.fixture
def db(conn):
    with conn.cursor() as cur:
        cur.execute("""
            TRUNCATE stage_offer, stage_variant, ingest_run, price_point,
                     click_event, verification_event, match_candidate,
                     user_price_report, product_price_summary, offer_variant,
                     merchant_offer, product_identifier, product
            RESTART IDENTITY CASCADE""")
    conn.commit()
    return conn


MERCHANT = "sportvision"


def _merchant_id(conn, slug=MERCHANT):
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM merchant WHERE slug = %s", (slug,))
        return cur.fetchone()[0]


def _seed(conn, sku, url):
    """One active footwear offer, as a sweep would have left it."""
    with conn.cursor() as cur:
        cur.execute(
            """INSERT INTO product (brand_id, category_id, model_name,
                                    canonical_name, primary_mpn, slug)
               VALUES ((SELECT id FROM brand LIMIT 1),
                       (SELECT id FROM category WHERE slug = 'sneakers'),
                       %s, %s, %s, %s) RETURNING id""",
            (sku, sku, sku, sku))
        pid = cur.fetchone()[0]
        cur.execute(
            """INSERT INTO merchant_offer (merchant_id, product_id,
                        merchant_sku, raw_title, product_url, status,
                        last_seen_at)
               VALUES (%s, %s, %s, %s, %s, 'active', now() - interval '2 days')
               RETURNING id""",
            (_merchant_id(conn), pid, sku, sku, url))
        conn.commit()
        return cur.fetchone()[0]


def _run(conn, *, started_minutes_ago=5):
    """An ingest_run whose start is in the past, as a real one's is by
    the time promotion happens."""
    with conn.cursor() as cur:
        cur.execute(
            """INSERT INTO ingest_run (merchant_id, kind, started_at)
               VALUES (%s, %s::fetch_kind,
                       now() - make_interval(mins => %s))
               RETURNING id""",
            (_merchant_id(conn), CATALOG_KIND, started_minutes_ago))
        conn.commit()
        return cur.fetchone()[0]


def _stage(conn, run_id, sku, url):
    """Stage one offer, as a parsed page would.

    Something has to be staged: `promote_run` refuses to delist at all
    when the seen-list is empty, because a sweep that parsed nothing has
    observed nothing. That guard is the reason the 304 bug was survivable
    -- it only bites when a run sees *some* pages and 304s others.
    """
    with conn.cursor() as cur:
        cur.execute(
            """INSERT INTO stage_offer (ingest_run_id, merchant_id,
                        merchant_sku, raw_title, product_url, currency_code,
                        category_hint)
               VALUES (%s, %s, %s, %s, %s, 'MKD', 'sneakers')
               RETURNING id""",
            (run_id, _merchant_id(conn), sku, sku, url))
        stage_id = cur.fetchone()[0]
        cur.execute(
            """INSERT INTO stage_variant (stage_offer_id, size_label,
                        price_minor, currency_code, in_stock)
               VALUES (%s, '42', 5000, 'MKD', true)""",
            (stage_id,))
    conn.commit()


def _candidates(conn, run_id):
    """The real delisting selection, via the real function."""
    from mkagg.load.promote import promote_run

    report = promote_run(conn, run_id, _merchant_id(conn), MERCHANT,
                         full_sweep=True, kind=CATALOG_KIND)
    conn.commit()
    return sorted(c.merchant_sku for c in report.delist_candidates)


class TestAThreeOhFourKeepsAnOfferAlive:
    def test_without_the_fix_the_offer_would_be_nominated(self, db):
        """The control. The sweep parsed A and never saw B at all, so B
        is a candidate. This is the behaviour that was correct all along
        and must not change."""
        _seed(db, "A-1", "https://shop/a")
        _seed(db, "B-2", "https://shop/b")
        run = _run(db)
        _stage(db, run, "A-1", "https://shop/a")
        assert _candidates(db, run) == ["B-2"]

    def test_a_revalidated_offer_is_not_a_candidate(self, db):
        """The fix. `mark_revalidated` is what the worker calls on a 304,
        and an offer it touched during this run is not unseen."""
        from mkagg.worker import mark_revalidated

        _seed(db, "A-1", "https://shop/a")
        _seed(db, "B-2", "https://shop/b")
        run = _run(db)
        _stage(db, run, "A-1", "https://shop/a")

        # B answered 304 during this run: unchanged, not gone.
        touched = mark_revalidated(db, _merchant_id(db), "https://shop/b")
        db.commit()
        assert touched == 1

        assert _candidates(db, run) == [], "a 304 offer was nominated"

    def test_a_revalidation_before_this_run_does_not_count(self, db):
        """Last night's 304 is not evidence about tonight.

        The guard compares against the run's own `started_at`, so an
        offer last seen before this sweep began is still a candidate --
        otherwise one 304, ever, would make an offer immortal.
        """
        from mkagg.worker import mark_revalidated

        _seed(db, "A-1", "https://shop/a")
        _seed(db, "B-2", "https://shop/b")
        mark_revalidated(db, _merchant_id(db), "https://shop/b")
        db.commit()
        # The run starts *after* that revalidation.
        run = _run(db, started_minutes_ago=0)
        _stage(db, run, "A-1", "https://shop/a")
        assert _candidates(db, run) == ["B-2"]


class TestMarkRevalidated:
    def test_it_bumps_only_last_seen_at(self, db):
        """Not the price, not the stock. A 304 says the page is
        byte-identical, so rewriting the figures with themselves would
        move `last_changed_at` and make a stable price look like news."""
        from mkagg.worker import mark_revalidated

        offer_id = _seed(db, "A-1", "https://shop/a")
        with db.cursor() as cur:
            cur.execute("""SELECT raw_title, status::text, product_id
                             FROM merchant_offer WHERE id = %s""", (offer_id,))
            before = cur.fetchone()

        mark_revalidated(db, _merchant_id(db), "https://shop/a")
        db.commit()

        with db.cursor() as cur:
            cur.execute("""SELECT raw_title, status::text, product_id,
                                  last_seen_at > now() - interval '1 minute'
                             FROM merchant_offer WHERE id = %s""", (offer_id,))
            after = cur.fetchone()
        assert after[:3] == before, "a 304 changed more than last_seen_at"
        assert after[3] is True

    def test_a_url_no_offer_points_at_touches_nothing(self, db):
        """A listing page answering 304 is normal and updates no offer."""
        from mkagg.worker import mark_revalidated

        _seed(db, "A-1", "https://shop/a")
        assert mark_revalidated(db, _merchant_id(db),
                                "https://shop/listing") == 0

    def test_a_delisted_offer_is_not_resurrected(self, db):
        """`status = 'active'` in the WHERE. A 304 from a page we already
        retired is not a reason to bring it back -- that decision was
        made by a direct fetch confirming it was gone."""
        from mkagg.worker import mark_revalidated

        offer_id = _seed(db, "A-1", "https://shop/a")
        with db.cursor() as cur:
            cur.execute("UPDATE merchant_offer SET status = 'delisted' "
                        "WHERE id = %s", (offer_id,))
        db.commit()
        assert mark_revalidated(db, _merchant_id(db), "https://shop/a") == 0
