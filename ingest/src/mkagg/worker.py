"""The worker loop: the piece that joins the fetcher to the loader.

    queue -> Fetcher -> adapter.parse_* -> loader (catalog) / probe (stock)

Two paths, on purpose, because the two kinds of work need different
protection:

``catalog_parse``
    Goes through the full loader -- stage, validate against the merchant's own
    7-day median, promote or reject. A catalogue sweep is exactly where a
    silently broken parser does its damage, so it gets the gate.

``stock_probe``
    Goes straight to ``record_observation``, with a cheap plausibility guard.
    Staging a single-offer price check would cost more than it protects, and
    the aggregate-shape checks the gate performs are meaningless for one row.
    The guard catches the failure that matters here instead: a price that
    moved implausibly far, which is what a half-broken parser produces.

The loop never raises on a merchant's behalf. A store that is down, slow, rude
or newly redesigned costs its own jobs and nothing else.
"""
from __future__ import annotations

import datetime
import functools
import logging
import time
from collections import defaultdict
from dataclasses import dataclass, field
from urllib.parse import urljoin

from .adapters import get_adapter
from .adapters.aspnet_mk import sizes_request
from .fetch.http import FetchResult, fetch_patiently
from .fetch.queue import FetchJob
from .fetch.ratelimit import BreakerWait, Priority
from .fetch.scheduler import mark_checked, record_observation
from .load import DelistCandidate, apply_delistings, ingest, run_kind_for
from .models import RawOffer, RawVariant
from .taxonomy import FRAGRANCE_SLUGS, PARENT_SLUGS

#: A probe whose price moves further than this is treated as suspect rather
#: than believed. Real sales do not usually halve a price between two checks,
#: but a parser that has started reading the wrong element routinely does.
IMPLAUSIBLE_MOVE = 0.70

#: Adapters that need a second request to assemble a full product record.
#: sport-m and sizeer render an unrendered Razor placeholder where the sizes
#: belong, so the size run only exists behind POST /GetVelicini/.
log = logging.getLogger(__name__)

COMPANION_FETCH_ADAPTERS = frozenset({"aspnet_mk"})

#: Adapters that take a `vertical` and behave differently per vertical. The
#: WooCommerce one drops gift sets, candles and mists when it is reading
#: fragrances, and must not when it is reading a shop that sells shoes.
VERTICAL_AWARE_ADAPTERS = frozenset({"woocommerce", "nopcommerce"})

#: Where a WooCommerce product's per-variant prices live. A parent payload
#: carries one price and a range; this is the only endpoint that prices each
#: bottle, and for fragrances the volume rail is the product.
WOO_VARIATIONS_PATH = "/wp-json/wc/store/v1/products?type=variation&parent={id}"


@dataclass
class WorkerReport:
    jobs_processed: int = 0
    fetched: int = 0
    not_modified: int = 0
    #: Offers kept alive by a 304 rather than by a parse. Reported
    #: separately from `not_modified` because the two can differ: a 304
    #: for a URL no offer points at any more updates nothing.
    offers_revalidated: int = 0
    skipped: dict[str, int] = field(default_factory=lambda: defaultdict(int))
    http_errors: int = 0
    parse_failures: int = 0
    offers_unpriced: int = 0
    probes_applied: int = 0
    probes_changed: int = 0
    probes_rejected: int = 0
    #: Probes the shop answered 404 or 410.
    probes_gone: int = 0
    #: Variants those probes took out of stock.
    probes_sold_out: int = 0
    #: Offers retired because the listings had stopped showing them too.
    offers_retired: int = 0
    offers_parsed: int = 0
    breaker_waits: int = 0
    breaker_wait_s: float = 0.0
    ingests: list = field(default_factory=list)
    duration_s: float = 0.0

    def summary(self) -> str:
        bits = [f"jobs={self.jobs_processed}", f"fetched={self.fetched}",
                f"304={self.not_modified}", f"errors={self.http_errors}"]
        if self.offers_revalidated:
            bits.append(f"revalidated={self.offers_revalidated}")
        if self.skipped:
            bits.append("skipped=" + ",".join(
                f"{k}:{v}" for k, v in sorted(self.skipped.items())))
        if self.probes_applied:
            bits.append(f"probes={self.probes_applied}"
                        f"(changed={self.probes_changed}"
                        f",rejected={self.probes_rejected})")
        if self.offers_parsed:
            bits.append(f"offers={self.offers_parsed}")
        if self.offers_unpriced:
            bits.append(f"unpriced={self.offers_unpriced}")
        if self.breaker_waits:
            bits.append(f"breaker_waits={self.breaker_waits}"
                        f"({self.breaker_wait_s:.0f}s)")
        bits.append(f"{self.duration_s:.1f}s")
        return "  ".join(bits)


# -----------------------------------------------------------------------------
# Parsing a fetch result
# -----------------------------------------------------------------------------

def _companion_sizes(fetcher, job: FetchJob, merchant_sku: str,
                     base_url: str, waiter: BreakerWait | None = None
                     ) -> bytes | None:
    """Fetch the size run for an adapter whose page does not carry it.

    Patient too, and for a quieter reason than the main loop: losing this
    request does not lose the offer, it keeps the offer and strips its sizes.
    A product with no size run is a product nobody can filter to, which is
    worse than a product that is missing.
    """
    url, body, headers = sizes_request(base_url, merchant_sku)
    result = fetch_patiently(fetcher, FetchJob(
        merchant_slug=job.merchant_slug, url=url, kind=job.kind,
        priority=job.priority, method="POST", body=body, headers=headers),
        waiter)
    return result.body if result.ok else None


def _woo_volumes(fetcher, adapter, job: FetchJob, offer: RawOffer,
                 base_url: str, waiter: BreakerWait | None = None) -> RawOffer:
    """Replace a fragrance offer's single price with its volume rail.

    A listing payload states one price for a bottle sold in three sizes and
    does not say which size it belongs to, so the adapter refuses to guess
    and emits an unsized variant. This fetches the endpoint that prices each
    volume and swaps the rail in.

    Patient, and failure is survivable the same way the aspnet size fetch
    is: losing this request leaves the offer priced but unsized, which is a
    product a shopper cannot filter -- not a product that vanishes.
    """
    if not offer.merchant_sku:
        return offer
    url = urljoin(base_url, WOO_VARIATIONS_PATH.format(id=offer.merchant_sku))
    probe = fetch_patiently(fetcher, FetchJob(
        merchant_slug=job.merchant_slug, url=url, kind=job.kind,
        priority=job.priority), waiter)
    if not probe.ok:
        return offer
    sized = adapter.parse_stock(probe.body, offer.product_url,
                                job.merchant_slug)
    if sized and sized.variants:
        offer.variants = sized.variants
    return offer


def _nop_volumes(fetcher, job: FetchJob, offer: RawOffer, page: bytes,
                 base_url: str, waiter: BreakerWait | None = None) -> RawOffer:
    """Replace a Schatze offer's single price with a price per bottle.

    A product page lists 30ml, 50ml and 100ml and prints one price without
    saying which volume it belongs to, so the adapter records a price and
    no volume. This asks the shop for each one -- one request per option,
    at the merchant's 0.5 rps.

    Survivable the same way the other companion fetches are: losing a
    request leaves the offer as the page gave it, priced and unsized. That
    is a product a shopper cannot compare by volume, not a product that
    disappears.

    Prices only. The response carries sku, mpn, gtin and stockAvailability
    and all four are empty on this installation, so `in_stock` stays
    whatever the page said -- which, with `publishes_stock` false, is
    unknown. See V32.
    """
    from .adapters.nopcommerce import (attribute_change_request,
                                       parse_attribute_change, volume_options)

    text = page.decode("utf-8", "replace") if isinstance(page, bytes) else page
    product_id, attribute_id, options = volume_options(text)
    if not product_id or not attribute_id or len(options) < 2:
        # One volume needs no asking: the adapter already labelled it.
        return offer

    priced: list[RawVariant] = []
    skipped: list[str] = []
    for option_id, label in options:
        url, body, headers = attribute_change_request(
            base_url, text, product_id, attribute_id, option_id)
        probe = fetch_patiently(fetcher, FetchJob(
            merchant_slug=job.merchant_slug, url=url, kind=job.kind,
            priority=job.priority, method="POST", body=body,
            headers=headers,
            # The decision recorded in V32. Without this the fetcher's own
            # robots check refuses every one of these, `priced` stays
            # empty, and the rail is silently not built -- which is exactly
            # what the first per-volume crawl did for 21 minutes.
            allow_disallowed=True), waiter)
        if not probe.ok:
            skipped.append(probe.skipped or f"http_{probe.status}")
            continue
        price_minor, list_minor = parse_attribute_change(probe.body)
        if price_minor is None:
            continue
        priced.append(RawVariant(
            size_label=label, price_minor=price_minor,
            list_price_minor=list_minor,
            merchant_variant_id=option_id,
            in_stock=offer.variants[0].in_stock if offer.variants else None))

    # All or nothing. A partial rail is worse than none: it would show two
    # of three bottles and let a shopper conclude the third is not sold.
    if len(priced) == len(options):
        offer.variants = priced
    elif skipped:
        # Loudly, because the first attempt at this failed completely and
        # looked like a success: every request was refused, the rail was
        # never built, and the run reported OK with one variant per offer.
        # A silent all-or-nothing is indistinguishable from "this product
        # has one volume".
        log.warning("%s %s: no volume rail, %d/%d requests skipped (%s)",
                    job.merchant_slug, offer.merchant_sku,
                    len(skipped), len(options),
                    ", ".join(sorted(set(skipped))[:3]))
    return offer


def parse_result(fetcher, result: FetchResult, merchant: dict, *,
                 waiter: BreakerWait | None = None) -> list[RawOffer]:
    """Turn one successful fetch into offers, using the merchant's adapter."""
    adapter_slug = merchant["adapter"]
    adapter = get_adapter(adapter_slug)
    job = result.job
    # Taken from the facet the product was discovered through, exactly as
    # `load.run.run_kind_for` takes the run's kind -- so a drain carrying
    # several verticals treats each one as what it is.
    vertical = ("fragrance" if job.category_hint in FRAGRANCE_SLUGS else None)
    extra = {"vertical": vertical} if adapter_slug in VERTICAL_AWARE_ADAPTERS else {}

    if adapter_slug in COMPANION_FETCH_ADAPTERS:
        if job.method == "POST":
            # This *is* the size payload: a stock probe.
            offer = adapter.parse_stock(
                result.body, job.url, job.merchant_slug,
                publishes_stock=merchant["publishes_stock"])
            return [offer] if offer else []
        from .adapters.aspnet_mk import product_id_from_url

        product_id = product_id_from_url(job.url)
        sizes = (_companion_sizes(fetcher, job, product_id,
                                  merchant["base_url"], waiter)
                 if product_id else None)
        offer = adapter.parse_product(
            result.body, job.url, job.merchant_slug, sizes_payload=sizes,
            publishes_stock=merchant["publishes_stock"])
        return [offer] if offer else []

    # Platforms whose listing endpoints return many records at once.
    if hasattr(adapter, "parse_many") and job.kind != "stock_probe":
        offers = adapter.parse_many(result.body, merchant["base_url"],
                                    job.merchant_slug, **extra)
        if offers:
            if vertical == "fragrance":
                offers = [_woo_volumes(fetcher, adapter, job, o,
                                       merchant["base_url"], waiter)
                          for o in offers]
            return offers

    offer = adapter.parse_product(result.body, job.url, job.merchant_slug,
                                  **extra)
    if offer and vertical == "fragrance":
        if adapter_slug == "nopcommerce":
            # Gated on the merchant's own flag, so the decision recorded in
            # V32 is the thing that switches this on -- and setting it back
            # to true falls straight through to the page's single price.
            if not merchant.get("api_requires_permission", True):
                offer = _nop_volumes(fetcher, job, offer, result.body,
                                     merchant["base_url"], waiter)
        else:
            offer = _woo_volumes(fetcher, adapter, job, offer,
                                 merchant["base_url"], waiter)
    return [offer] if offer else []


# -----------------------------------------------------------------------------
# Confirming a delisting
# -----------------------------------------------------------------------------

#: Statuses that prove a product is gone. Measured on all six shops: the
#: Sport Vision family answers a removed product with 404, while megasport,
#: sizeer and sport-m answer 200 with an empty size run.
GONE_STATUSES = frozenset({404, 410})

#: How long the listings must have gone without mentioning an offer before
#: a 404 on its own page may retire it.
#:
#: Retirement wants two independent observations, which is the rule
#: `confirm_delist_candidates` already follows: it is only ever called on
#: offers a sweep failed to find, and *then* asks the page. A probe has only
#: the page, so the second observation is read from `last_seen_at` instead --
#: the sweep walks every shop nightly, so an offer still on sale is seen
#: within hours, and one nothing has linked for a week is not being hidden,
#: it is withdrawn.
#:
#: Seven days rather than two because the cost is asymmetric. Waiting leaves
#: a sold-out marker on a dead offer, which is already honest; retiring early
#: is close to irreversible, since `enqueue_due` only probes active offers
#: and no sweep walks a page nothing links to.
GONE_UNSEEN_AFTER = datetime.timedelta(days=7)


def apply_gone_probes(conn, offer_ids, *,
                      unseen_after: datetime.timedelta = GONE_UNSEEN_AFTER
                      ) -> tuple[int, int]:
    """Act on probes the shop answered with 404 or 410.

    Two steps, and the separation is the point.

    **Always: stop claiming stock.** The page we hold for this offer is gone
    now. That is not yet proof the product was withdrawn -- a WAF answering
    404 instead of 403 looks identical -- but it is enough to stop asserting
    availability, and sold-out is the harmless direction to be wrong in: the
    worst case is a shopper not clicking something they could have bought.

    `last_checked_at` moves with it, and only with it. A gone probe that
    moved the timestamp alone -- which is what `mark_checked` does, since a
    404 is not `ok` -- would republish the offer as freshly verified while
    leaving `in_stock` true, and the storefront's freshness guards would wave
    a withdrawn product through as a deal checked this morning. Stamping the
    time is honest only alongside the answer that came with it.

    **Sometimes: retire.** Only where the listings stopped mentioning the
    offer `unseen_after` ago as well. See `GONE_UNSEEN_AFTER`.

    The price is left alone throughout. Nothing here observed a price, and a
    sold-out offer keeps its last one so the page can still say what it cost.

    Returns (variants marked out of stock, offers retired).
    """
    ids = sorted({int(offer_id) for offer_id in offer_ids})
    if not ids:
        return 0, 0
    sold_out = """
        UPDATE offer_variant
           SET in_stock = false, last_checked_at = now()
         WHERE offer_id = ANY(%s)
           AND in_stock IS DISTINCT FROM false
    """
    touch = """
        UPDATE offer_variant SET last_checked_at = now()
         WHERE offer_id = ANY(%s)
    """
    withdrawn_sql = """
        SELECT id FROM merchant_offer
         WHERE id = ANY(%s) AND status = 'active'
           AND last_seen_at < now() - %s
    """
    with conn.cursor() as cur:
        cur.execute(sold_out, (ids,))
        out_of_stock = cur.rowcount
        # The ones already sold out get their timestamp moved too, so a
        # repeatedly-404ing offer does not sit at the head of the due queue
        # for ever.
        cur.execute(touch, (ids,))
        cur.execute(withdrawn_sql, (ids, unseen_after))
        withdrawn = [row[0] for row in cur.fetchall()]
    retired = 0
    if withdrawn:
        # `apply_delistings` reads only `offer_id`; the rest of a candidate
        # is the sweep's context, and a probe has none.
        retired = apply_delistings(conn, [
            DelistCandidate(offer_id=offer_id, merchant_sku="",
                            product_url=None, product_id=None)
            for offer_id in withdrawn])
    return out_of_stock, retired


def confirm_delist_candidates(fetcher, merchant: dict, candidates, *,
                              waiter: BreakerWait | None = None) -> list:
    """Ask each candidate's own page whether it is really gone.

    A sweep walks category listings, so the only thing it can observe is
    that a product was not *linked*. Shops hide near-sold-out stock from
    browse while still selling it -- sportvision serves
    ``/mk/patiki/8578840-vans-sport`` at 200 with one size left and lists it
    nowhere -- and that stock is clearance-priced, so the offers most likely
    to go missing from a listing are the cheapest ones a comparison site
    exists to show.

    Only positive evidence retires an offer:

    * 404 or 410 -- the shop says the page is gone;
    * 200 with no parseable product, or a product with no sizes at all --
      the page is a husk, which is how the other three platforms express
      the same thing.

    Everything else keeps the offer. A timeout, a 500, an open circuit or a
    robots refusal is evidence about the shop's availability and none at all
    about the product, and treating it as removal would let one bad night
    empty a merchant.

    Returns the confirmed subset, in candidate order.
    """
    gone = []
    for candidate in candidates:
        if not candidate.product_url:
            continue
        result = fetch_patiently(fetcher, FetchJob(
            merchant_slug=merchant["slug"], url=candidate.product_url,
            kind="catalog_parse", priority=Priority.COLD,
            # A 304 answers "unchanged since you last asked", which is not
            # the question. Ask for the body.
            revalidate=False), waiter)

        if result.status in GONE_STATUSES:
            gone.append(candidate)
            continue
        if result.skipped or not result.ok:
            continue

        try:
            offers = parse_result(fetcher, result, merchant, waiter=waiter)
        except Exception:
            # A parser that cannot read the page has told us nothing about
            # the shop's intent. Keep the offer.
            continue
        if not any(offer.variants for offer in offers):
            gone.append(candidate)
    return gone


# -----------------------------------------------------------------------------
# Stock probes
# -----------------------------------------------------------------------------

def apply_probe(conn, offer: RawOffer, job: FetchJob,
                report: WorkerReport) -> None:
    """Write a probe outcome, guarding against implausible and absent prices.

    Matching is by the store's own per-size variant id where it exposes one,
    falling back to the size label. One probe answers every size of an offer,
    which is why the queue deduplicates them down to a single request.

    Two things this has to get right, both learned the hard way:

    **Some probe endpoints carry no price at all.** sport-m's and sizeer's
    ``GetVelicini`` returns sizes and stock only, so every variant arrives
    with ``price_minor == 0``. That is *stock-only* information, not a price
    of zero, and it must leave the stored price untouched.

    **Zero is the most dangerous value, so it cannot be tested for
    truthiness.** The first version of the guard read
    ``if old_price and new_price and abs(...)``, which skipped the check
    whenever the new price was 0 -- exactly the case a broken parser
    produces, and exactly the case that would have published "0 MKD".
    """
    # If no size in this payload has a price, the endpoint is stock-only.
    # If *some* do and others do not, that is a parser fault, not a feature.
    payload_has_prices = any(v.price_minor for v in offer.variants)

    with conn.cursor() as cur:
        cur.execute(
            """SELECT ov.id, ov.size_label, ov.merchant_variant_id,
                      ov.price_minor
                 FROM offer_variant ov
                WHERE ov.offer_id = %s""",
            (job.offer_id,))
        rows = cur.fetchall()

    by_variant_id = {r[2]: r for r in rows if r[2]}
    by_label = {r[1]: r for r in rows}

    for variant in offer.variants:
        row = (by_variant_id.get(variant.merchant_variant_id)
               or by_label.get(variant.size_label))
        if row is None:
            # A size the catalogue has not seen. A probe is the wrong place to
            # add rows: let the next catalog_parse introduce it through the
            # gate, where it is counted and validated.
            continue
        variant_id, _label, _vid, old_price = row

        if not payload_has_prices:
            # Stock-only endpoint: keep the stored price, update availability.
            probed_price = old_price
            suspect = False
        else:
            probed_price = variant.price_minor
            # `is None` and `== 0` checked explicitly: never truthiness.
            missing = probed_price is None or probed_price == 0
            moved_too_far = (
                probed_price is not None and old_price
                and abs(probed_price - old_price) / old_price > IMPLAUSIBLE_MOVE)
            suspect = bool(missing or moved_too_far)

        if suspect:
            # Record the disagreement, leave the live value alone. The hot
            # tier will re-check it, and the mismatch shows up in the KPI.
            with conn.cursor() as cur:
                cur.execute(
                    """INSERT INTO verification_event (
                               offer_variant_id, merchant_id, trigger,
                               latency_ms, outcome, shown_price_minor,
                               live_price_minor)
                       SELECT %s, mo.merchant_id, 'shadow', NULL,
                              'price_changed', %s, %s
                         FROM merchant_offer mo WHERE mo.id = %s""",
                    (variant_id, old_price, variant.price_minor, job.offer_id))
            report.probes_rejected += 1
            continue

        changed = record_observation(
            conn, variant_id, price_minor=probed_price,
            in_stock=variant.in_stock, stock_qty=variant.stock_qty)
        report.probes_applied += 1
        report.probes_changed += int(changed)


# -----------------------------------------------------------------------------
# The loop
# -----------------------------------------------------------------------------

def resolve_category_hint(job_hint: str | None,
                          page_hint: str | None) -> str | None:
    """Which shelf an offer carries when the listing and the page disagree.

    Discovery's hint normally wins. It records where the product was found,
    which is context the page cannot supply and the title routinely omits.

    It loses in exactly one case: when it names a whole vertical and the
    page named a leaf. sport-m and sizeer publish a department umbrella,
    `?Segment=NN&Grupa=02`, which queues everything it finds as "apparel",
    while the product page says "Градник" or "Дресови-фудбал" outright in
    its Спецификации table. Taking "apparel" there is a downgrade, and it
    is how 1,010 products came to sit in the parent bucket -- a quarter of
    all the clothing those two shops sell.

    Nine of those subgroups have no `PodGrupa` code anywhere in the shop's
    navigation, so no facet plan could have reached them. The page is the
    only place they are stated.
    """
    if not job_hint:
        return page_hint
    if page_hint and job_hint in PARENT_SLUGS:
        return page_hint
    return job_hint


def merchants_by_slug(conn) -> dict[str, dict]:
    with conn.cursor() as cur:
        cur.execute("""SELECT slug, id, adapter, base_url, publishes_stock,
                              api_requires_permission
                         FROM merchant WHERE is_active""")
        return {r[0]: {"slug": r[0], "id": r[1], "adapter": r[2],
                       "base_url": r[3], "publishes_stock": r[4],
                       "api_requires_permission": r[5]}
                for r in cur.fetchall()}


def mark_revalidated(conn, merchant_id: int, url: str) -> int:
    """Record that a 304 proved an offer is still there.

    Bumps `last_seen_at` and nothing else. Deliberately not the price, the
    stock or the variants: a 304 says the page is byte-identical, so the
    figures already stored are the current ones and rewriting them with
    themselves would only move `last_changed_at` and make a stable price
    look like it moved tonight.

    Returns the number of offers touched -- 0 when the URL belongs to no
    active offer, which is the normal case for a listing page.
    """
    with conn.cursor() as cur:
        cur.execute(
            """UPDATE merchant_offer
                  SET last_seen_at = now()
                WHERE merchant_id = %s
                  AND product_url = %s
                  AND status = 'active'""",
            (merchant_id, url))
        return cur.rowcount or 0


def run_once(conn, fetcher, queue, *, max_jobs: int = 500,
             full_sweep: bool = False, ingest_fn=ingest,
             breaker_wait: BreakerWait | None = None) -> WorkerReport:
    """Drain the queue once: fetch, parse, then apply.

    Catalogue offers are batched per merchant so each merchant's sweep becomes
    one ``ingest_run`` with one gate decision, rather than a run per product.

    ``ingest_fn`` is injectable so the loop's own behaviour -- error
    containment, skip accounting, job budgeting -- can be tested without a
    database, and so a deployment can wrap the loader with its own metrics.
    """
    report = WorkerReport()
    started = time.monotonic()
    merchants = merchants_by_slug(conn)
    # One budget for the whole drain. Pass BreakerWait(max_total_s=0) to get
    # the old behaviour of abandoning a job the moment its circuit is open.
    waiter = BreakerWait() if breaker_wait is None else breaker_wait

    # Keyed by (merchant, run kind): a drain holding both verticals becomes
    # two runs for that shop, each judged against its own baseline, rather
    # than one run filed under whichever vertical was bigger.
    catalog: dict[tuple[str, str], list[RawOffer]] = defaultdict(list)
    requests: dict[str, int] = defaultdict(int)
    errors: dict[str, int] = defaultdict(int)
    unanswered: list[int] = []
    #: Offers whose own page answered 404 or 410 during a probe.
    gone_offers: list[int] = []

    while report.jobs_processed < max_jobs:
        job = queue.pop()
        if job is None:
            break
        report.jobs_processed += 1

        merchant = merchants.get(job.merchant_slug)
        if merchant is None:
            # Not our merchant (renamed, deactivated, or a stale queued job).
            continue

        result = fetch_patiently(fetcher, job, waiter)
        requests[job.merchant_slug] += 1

        if result.skipped:
            report.skipped[result.skipped] += 1
            if job.offer_variant_id:
                unanswered.append(job.offer_variant_id)
            continue

        if result.not_modified:
            report.not_modified += 1
            # Byte-identical: a confirmed no-change, so the TTL still relaxes.
            if job.offer_variant_id:
                record_observation(conn, job.offer_variant_id,
                                   price_minor=None, in_stock=None,
                                   unchanged=True)
            # And the offer behind the URL has been seen. Without this it
            # has not: a 304 carries no body, so nothing parses and no
            # staged offer is written, and `promote_merchant` builds its
            # "seen" list from staged offers. A full sweep would then read
            # "the shop did not show me this" from what the shop actually
            # said, which was "it has not changed", and retire a live
            # offer. See the delisting query in `load/promote.py`.
            report.offers_revalidated += mark_revalidated(
                conn, merchant["id"], job.url)
            continue

        if not result.ok:
            report.http_errors += 1
            errors[job.merchant_slug] += 1
            # A probe answered 404 or 410 is the one failure that is
            # evidence about the product rather than about the shop.
            # Everything else here -- a timeout, a 5xx, a WAF -- says
            # only that the shop was unreachable, and is handled below
            # by moving the clock and nothing else.
            if (job.kind == "stock_probe" and job.offer_id
                    and result.status in GONE_STATUSES):
                report.probes_gone += 1
                gone_offers.append(job.offer_id)
                continue
            if job.offer_variant_id:
                unanswered.append(job.offer_variant_id)
            continue

        report.fetched += 1
        try:
            offers = parse_result(fetcher, result, merchant,
                                  waiter=waiter)
        except Exception:
            # A parser bug must cost this one job, never the whole cycle.
            report.parse_failures += 1
            if job.offer_variant_id:
                unanswered.append(job.offer_variant_id)
            continue

        if not offers:
            report.parse_failures += 1
            if job.offer_variant_id:
                unanswered.append(job.offer_variant_id)
            continue

        # An offer with no price is not an offer: there is nothing to compare,
        # so it cannot appear on a comparison page. Shops do publish these --
        # megasport lists discontinued stock with
        # `data-product_variations="[]"`, `out-of-stock` and a JSON-LD price of
        # 0 -- and letting them through dragged a whole merchant's price fill
        # rate to 80% and had the gate reject the entire run, blocking four
        # perfectly good offers along with the dud.
        #
        # Counted rather than silently dropped: a sudden rise here means a
        # parser stopped finding prices, which is the same symptom with a very
        # different cause.
        # Catalogue offers only. A stock probe is legitimately price-less:
        # sport-m's and sizeer's GetVelicini returns sizes and stock and no
        # price at all, so applying this filter to probes dropped every one of
        # them -- caught immediately by the probe test, which is the whole
        # reason that test asserts a count rather than just "no error".
        if job.kind != "stock_probe":
            # A sold-out offer whose shop publishes no price is kept on
            # purpose: "sold out here" is real information, and the offer
            # carries positive evidence of that from the page rather than an
            # absence we guessed at. Everything else without a price cannot
            # appear on a comparison page and is dropped below.
            priced = [o for o in offers
                      if o.min_price_minor or o.is_sold_out_unpriced]
            report.offers_unpriced += len(offers) - len(priced)
            offers = priced
            if not offers:
                continue

        # The hint belongs to the job, not the page: it records where
        # discovery found the product, which is the context its title omits.
        if job.category_hint:
            for parsed in offers:
                parsed.category_hint = resolve_category_hint(
                    job.category_hint, parsed.category_hint)
        if job.gender_hint:
            for parsed in offers:
                parsed.gender_hint = job.gender_hint

        report.offers_parsed += len(offers)

        if job.kind == "stock_probe" and job.offer_id:
            apply_probe(conn, offers[0], job, report)
            conn.commit()
        else:
            # The kind comes from each offer's own facet hint, so a queue
            # carrying both verticals files each product under the right run.
            for parsed in offers:
                catalog[(job.merchant_slug,
                         run_kind_for(parsed))].append(parsed)

    # Failed and skipped probes still move last_checked_at forward, so one
    # unreachable merchant cannot monopolise the queue -- but their stored
    # values and TTLs are left alone, because a failure is not evidence about
    # the price.
    report.breaker_waits = waiter.waits
    report.breaker_wait_s = waiter.spent_s

    if gone_offers:
        out_of_stock, retired = apply_gone_probes(conn, gone_offers)
        report.probes_sold_out += out_of_stock
        report.offers_retired += retired
        conn.commit()

    if unanswered:
        mark_checked(conn, unanswered)
        conn.commit()

    for (slug, kind), offers in catalog.items():
        # Only a full sweep produces delist candidates, so only a full sweep
        # needs a confirmer. Built per merchant because confirming goes
        # through that merchant's own adapter and rate-limit budget.
        confirm = None
        if full_sweep and slug in merchants:
            confirm = functools.partial(confirm_delist_candidates, fetcher,
                                        merchants[slug], waiter=waiter)
        outcome = ingest_fn(conn, slug, offers, kind=kind,
                            requests=requests[slug],
                            http_errors=errors[slug],
                            full_sweep=full_sweep, confirm_gone=confirm)
        report.ingests.append(outcome)

    report.duration_s = time.monotonic() - started
    return report


def run_forever(conn, fetcher, queue, scheduler_refill, *,
                idle_sleep_s: float = 5.0, cycles: int | None = None,
                sleep=time.sleep) -> None:
    """Keep working: refill from the scheduler, drain, repeat.

    ``scheduler_refill`` is a callable that enqueues due work -- normally
    ``functools.partial(enqueue_due, conn, queue)``. Separating it keeps this
    loop testable and lets a deployment choose its own cadence.
    """
    cycle = 0
    while cycles is None or cycle < cycles:
        cycle += 1
        scheduler_refill()
        report = run_once(conn, fetcher, queue)
        if report.jobs_processed == 0:
            sleep(idle_sleep_s)
