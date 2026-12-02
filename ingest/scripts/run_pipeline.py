#!/usr/bin/env python3
"""The ingestion entrypoint: discovery, then the worker loop.

    discover -> queue -> Fetcher -> adapter -> loader -> Postgres

Everything goes through the fetcher, so the per-domain rate limiter, the
robots check and the circuit breaker apply to discovery and probing alike.

Examples::

    # enumerate up to 20 products per merchant and ingest them
    python -X utf8 scripts/run_pipeline.py discover --limit 20

    # one merchant only, tiny, for a smoke check
    python -X utf8 scripts/run_pipeline.py discover -m sportvision --limit 3

    # refresh what the scheduler says is due
    python -X utf8 scripts/run_pipeline.py probe

    # keep going (ctrl-c to stop)
    python -X utf8 scripts/run_pipeline.py serve --cycles 10
"""
from __future__ import annotations

import argparse
import contextlib
import functools
import hashlib
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

import psycopg  # noqa: E402

from mkagg.discover import discover, product_jobs  # noqa: E402
from mkagg.fetch import (CircuitBreaker, Fetcher, FetcherConfig,  # noqa: E402
                         LocalRawStore, MemoryFetchQueue, MemoryRateLimiter,
                         Priority, RedisFetchQueue, assign_tiers, enqueue_due)
from mkagg.fetch.http import DEFAULT_USER_AGENT, HttpxTransport  # noqa: E402
from mkagg.derive import rederive, walk_facets  # noqa: E402
from mkagg.load.promote import refresh_all_search_text  # noqa: E402
from mkagg import review  # noqa: E402
from mkagg.media import ImageStore, fetch_product_images  # noqa: E402
from mkagg.worker import run_forever, run_once  # noqa: E402

DSN = os.environ.get(
    "DATABASE_URL",
    "postgresql://mkagg:mkagg_dev_only@localhost:5433/mkagg")
#: Set it and the queue survives the process; leave it and the run keeps
#: its jobs in memory, which is right for a one-merchant smoke check and
#: wrong for anything unattended. See `build_queue`.
REDIS_URL = os.environ.get("REDIS_URL")
ARCHIVE = Path(os.environ.get("RAW_ARCHIVE", ROOT.parent / "raw_snapshots"))
MEDIA = Path(os.environ.get("MEDIA_ROOT", ROOT.parent / "media"))
#: Where the Next.js storefront answers, for the cache purge at the end of
#: a sweep. Only used by `revalidate`, and only when REVALIDATE_SECRET is
#: set as well.
STOREFRONT_URL = os.environ.get("STOREFRONT_URL", "http://web:3000")
USER_AGENT = os.environ.get("CRAWLER_USER_AGENT", DEFAULT_USER_AGENT)


def build_fetcher(rps: float) -> Fetcher:
    return Fetcher(
        HttpxTransport(),
        # One shared budget per merchant, with a token held back that only
        # user-facing work (click-time, hover) may spend.
        limiter=MemoryRateLimiter(rps=rps, capacity=max(2.0, rps * 2),
                                  reserve=1.0),
        breaker=CircuitBreaker(),
        raw_store=LocalRawStore(ARCHIVE),
        config=FetcherConfig(user_agent=USER_AGENT, respect_robots=True))


@contextlib.contextmanager
def exclusive(conn, scope: str):
    """Hold a Postgres advisory lock for `scope`, or yield False.

    Two sweeps of one shop at once draw twice the request rate from a
    budget sized for one, and race each other in `refresh_summary`. It has
    already happened here: runs 58 and 59 against merchant 8 overlapped by
    24 minutes, because the only thing stopping a second run was whether a
    person remembered the first was going.

    A scheduler makes that the normal case rather than the accident --
    anything that runs long enough meets its own next start. The lock is
    `try`, not blocking: a run that cannot get it is a run whose work is
    already being done, and queueing behind it only moves the collision.

    Session-scoped, so it is released when the connection closes, including
    when the process is killed. Nothing to clean up after a crash, which is
    the reason to prefer this over a row in a table.
    """
    # blake2b rather than hash(): Python's is salted per process, so the
    # same scope would take a different lock on every run.
    digest = hashlib.blake2b(scope.encode(), digest_size=8).digest()
    key = int.from_bytes(digest, "big", signed=True)
    with conn.cursor() as cur:
        cur.execute("SELECT pg_try_advisory_lock(%s)", (key,))
        got = cur.fetchone()[0]
    try:
        yield got
    finally:
        if got:
            with conn.cursor() as cur:
                cur.execute("SELECT pg_advisory_unlock(%s)", (key,))


def build_queue(scope: str):
    """The Redis queue when one is configured, the in-memory one otherwise.

    `RedisFetchQueue` has been written and unused since the fetcher was
    built. The difference matters the moment a crawl is unattended: a Sport
    Vision sweep takes about two hours, and with the queue in the process a
    crash at minute 90 loses every job it had left. In Redis the work is
    still there and the next run drains it.

    **`scope` is not decoration.** The nightly runs eight sweeps at once,
    one process per shop, and on one shared Redis key every process pops
    every other process's jobs. The first night it ran that way, each of
    the eight drained a slice of all eight shops: Schatze's 1 274 jobs came
    back as eight `ingest_run` rows of about 134 offers each instead of one
    of 1 075, every one of them outside the plus-or-minus 20 percent band
    around its 1 064 median, so the gate rejected a crawl that had worked
    and the shop went a night without a refresh.

    Worse than the rejections, and the reason this is a queue fix and not a
    gate fix: the rate limiter's budget is per domain *per process*, so the
    whole premise of running shops in parallel -- that they do not compete
    -- held only as long as each process stayed on its own shop. Eight
    processes holding Sport Vision jobs is eight times the agreed rate at
    one shop.

    The namespace is derived, never random, so the durability above
    survives: tomorrow's sweep of the same shop and vertical opens the same
    key and finds what last night's crash left in it.
    """
    if not REDIS_URL:
        return MemoryFetchQueue(), "memory"
    import redis  # imported here so the memory path needs no redis at all

    namespace = f"mkagg:q:{scope}"
    return (RedisFetchQueue(redis.from_url(REDIS_URL), namespace=namespace),
            f"{REDIS_URL} [{scope}]")


def queue_scope(merchants: list[str] | None, vertical: str) -> str:
    """One queue per thing that sweeps on its own.

    Keyed on what the command was asked to cover rather than on what it
    found, so a sweep that discovers nothing still drains the jobs its last
    attempt left behind.
    """
    who = "+".join(sorted(merchants)) if merchants else "all"
    return f"discover:{who}:{vertical}"


def active_merchants(conn, only: list[str] | None):
    with conn.cursor() as cur:
        cur.execute("""SELECT slug, adapter, base_url, api_requires_permission
                         FROM merchant WHERE is_active ORDER BY slug""")
        rows = cur.fetchall()
    if only:
        rows = [r for r in rows if r[0] in set(only)]
    return rows


def cmd_discover(args) -> int:
    """Sweep one vertical of each merchant: find products, then fetch them.

    `--vertical apparel` walks the apparel facet plans instead of the
    footwear ones, and because those facets carry a category and a gender,
    apparel products arrive already labelled -- footwear needed a second
    pass over finer facets to get the same thing.
    """
    fetcher = build_fetcher(args.rps)
    queue, where = build_queue(queue_scope(args.merchant, args.vertical))
    print(f"queue: {where}")
    with psycopg.connect(DSN) as conn:
        print(f"{'merchant':<14}{'strategy':<12}{'reqs':>6}{'found':>7}"
              f"{'queued':>8}   notes")
        total_found = 0
        swept = 0
        # Why a sweep might not be allowed to retire anything. Collected
        # rather than decided on the spot so the reason can be printed.
        unclean: list[str] = []
        for slug, adapter, base_url, _blocked in active_merchants(
                conn, args.merchant):
            # One lock per merchant and vertical: a footwear sweep of
            # sportvision and an apparel sweep of the same shop are
            # different work on the same request budget, and the budget is
            # what needs protecting.
            scope = f"discover:{slug}:{args.vertical}"
            with exclusive(conn, scope) as got:
                if not got:
                    print(f"{slug:<14}{'busy':<12}{'':>6}{'':>7}{'':>8}   "
                          "another run holds this merchant")
                    unclean.append(f"{slug}: skipped, already running")
                    continue
                report = discover(fetcher, slug, adapter, base_url,
                                  limit=args.limit,
                                  max_requests=args.max_requests,
                                  vertical=args.vertical)
                jobs = product_jobs(report, priority=Priority.COLD)
                queued = sum(1 for j in jobs if queue.push(j))
                total_found += report.count
                swept += 1
                note = report.notes[0] if report.notes else ""
                print(f"{slug:<14}{report.strategy:<12}{report.requests:>6}"
                      f"{report.count:>7}{queued:>8}   {note[:46]}")
                if report.exhausted_facets:
                    print(f"{'':<14}  {report.exhausted_facets} facet(s) did "
                          "not saturate -- unknown tail on this store")
                    unclean.append(
                        f"{slug}: {report.exhausted_facets} facet(s) did not "
                        "saturate")
                if report.errors:
                    unclean.append(f"{slug}: {report.errors} discovery error(s)")

        print(f"\ndiscovered {total_found} product URLs, "
              f"{len(queue)} jobs queued")
        if not len(queue):
            return 0 if swept else 75

        # The drain has to reach every job, or the offers it never looked at
        # would read as "not seen this run" to the delister.
        if len(queue) > args.max_jobs:
            unclean.append(f"queue of {len(queue)} exceeds --max-jobs "
                           f"{args.max_jobs}")
        if args.limit:
            unclean.append(f"--limit {args.limit} caps discovery")

        delist = args.full_sweep and not unclean
        if args.full_sweep and unclean:
            print("\nNOT retiring offers: this run did not cover everything")
            for reason in unclean:
                print(f"  - {reason}")

        print("\ndraining the queue ...")
        report = run_once(conn, fetcher, queue, max_jobs=args.max_jobs,
                          full_sweep=delist)
        print(f"  {report.summary()}")
        for outcome in report.ingests:
            print(f"  {outcome.summary()}")
    fetcher.close()
    return 0 if swept else 75


def cmd_facets(args) -> int:
    """Record which department each offer was found in. No product fetches.

    What this fixes: a product's category and gender are properties of the
    facet it was discovered through, and until V17 that context was read once
    by create_product and then discarded. Re-sweeping could not repair an
    already-created product, which is why 2,767 products sat in the generic
    footwear bucket and every one of 10,731 claimed to be unisex.
    """
    fetcher = build_fetcher(args.rps)
    with psycopg.connect(DSN) as conn:
        for slug, adapter, base_url, _blocked in active_merchants(
                conn, args.merchant):
            report = walk_facets(conn, fetcher, slug, adapter, base_url,
                                 max_requests=args.max_requests,
                                 limit=args.limit,
                                 vertical=args.vertical)
            print(f"  {report.summary()}")
            for note in report.notes:
                print(f"      {note[:88]}")
    fetcher.close()
    return 0


def cmd_review(args) -> int:
    """Export the manual-review tail, or apply a reviewed file back."""
    if not args.export and not args.apply:
        print("review: pass --export PATH or --apply PATH")
        return 2
    with psycopg.connect(DSN) as conn:
        if args.export:
            report = review.export(
                conn, args.export, limit=args.limit,
                include_accessory_gender=args.include_accessory_gender)
            print(f"  {report.summary()}")
        if args.apply:
            report = review.apply(conn, args.apply, dry_run=args.dry_run)
            for problem in report.errors:
                print(f"  ! {problem}")
            if report.errors:
                print(f"  nothing written: {len(report.errors)} rows need "
                      f"fixing first")
                return 1
            print(f"  {report.summary()}"
                  + ("  (dry run, nothing written)" if args.dry_run else ""))
    return 0


def cmd_derive(args) -> int:
    """Recompute every product's category and gender from its offers."""
    with psycopg.connect(DSN) as conn:
        report = rederive(conn, dry_run=args.dry_run, limit=args.limit)
        print(f"  {report.summary()}")
        # Here because this is the step that can move a product's leaf, and
        # the leaf's Macedonian name is part of what the search filters on.
        # A promotion refreshes the text for the products it touched; a
        # recategorisation touches no offer, so nothing else would.
        #
        # Skipped on a dry run for the obvious reason, and never fatal: a
        # stale search column makes a search slower and, in the worst case,
        # misses a product renamed since the last sweep. Failing the whole
        # derive over that would be the larger harm.
        if not args.dry_run:
            try:
                moved = refresh_all_search_text(conn)
                print(f"  search text: {moved} product(s) rewritten")
            except Exception as exc:  # noqa: BLE001 -- see above
                print(f"  search text REFRESH FAILED: {exc}")
        with conn.cursor() as cur:
            cur.execute("""SELECT c.slug, p.gender::text, count(*)
                             FROM product p
                             LEFT JOIN category c ON c.id = p.category_id
                            GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 14""")
            for slug, gender, n in cur.fetchall():
                print(f"      {str(slug):<16}{str(gender):<8}{n:>6}")
    return 0


def cmd_prune(args) -> int:
    """Expire archived days older than the retention window.

    The archive is the one thing here that grows without bound: 415 336
    files and 10.1 GB over 22 days, about 460 MB a night at ~51 KB a page.
    On the 128 GB production disk that is roughly eight months to fill,
    which is long enough to forget about and short enough to matter.

    Dry by default -- pass `--apply` to delete. See
    `mkagg.fetch.rawstore.prune_snapshots` for why this expires whole day
    partitions by their directory name rather than walking mtimes.
    """
    from mkagg.fetch.rawstore import prune_snapshots

    report = prune_snapshots(ARCHIVE, keep_days=args.days,
                             dry_run=not args.apply)
    print(f"  prune {ARCHIVE}: keep {args.days}d -- {report.summary()}")
    if report.dry_run and report.days_removed:
        print("  (dry run -- pass --apply to delete)")
    return 0


def cmd_revalidate(args) -> int:
    """Tell the storefront its cached prices are out of date.

    The storefront caches every price-bearing API response under one tag
    and does not expire it on a clock, because Next's Data Cache answers
    the first request after expiry with the *old* entry while it fetches a
    new one behind it. Prices move once a night, so a timed cache meant the
    first visitor to each category every morning was shown yesterday's
    figures -- and yesterday's „Проверена пред" beside them -- and today's
    only if they pressed F5. See the note on `catalogCache` in
    `web/src/lib/api.ts`.

    So the crawl says when it is done, and that is this. It runs after the
    whole sweep rather than after each shop: eight purges would each
    invalidate everything the previous one had just let the site rebuild.

    Unset `REVALIDATE_SECRET` and this prints and does nothing. A crawl must
    not fail over a cache hint, and a developer running the pipeline against
    a laptop has no storefront to tell.
    """
    secret = os.environ.get("REVALIDATE_SECRET")
    if not secret:
        print("  revalidate: REVALIDATE_SECRET unset, nothing to notify")
        return 0

    url = f"{STOREFRONT_URL.rstrip('/')}/api/revalidate"
    import urllib.error
    import urllib.request

    request = urllib.request.Request(
        url, data=b"", method="POST",
        headers={"x-revalidate-secret": secret,
                 "content-type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            print(f"  revalidate: {url} -> {response.status}")
        return 0
    except urllib.error.HTTPError as exc:
        # Loud, but not fatal. The catalogue is correct in Postgres either
        # way; what is wrong is how long the site takes to notice, and the
        # safety net in `catalogCache` bounds that.
        print(f"  revalidate FAILED: {url} -> {exc.code} {exc.reason}")
    except Exception as exc:                        # noqa: BLE001
        print(f"  revalidate FAILED: {url} -> {exc}")
    return 0


def cmd_probe(args) -> int:
    fetcher = build_fetcher(args.rps)
    # Probing shares one scope with `serve` because the two do the same
    # work and the "probe" advisory lock already allows only one of them at
    # a time. `enqueue_due` reads the whole due set, so there is nothing to
    # partition by shop here.
    queue, where = build_queue("probe")
    print(f"queue: {where}")
    try:
        with psycopg.connect(DSN) as conn:
            # One prober at a time, across every merchant. Unlike discovery
            # this is not partitioned by shop -- `enqueue_due` reads the
            # whole due set, so two probers would hand each other the same
            # variants and double the request rate on every domain at once.
            with exclusive(conn, "probe") as got:
                if not got:
                    print("another probe run is in flight; nothing to do")
                    return 75

                retiered = assign_tiers(conn)
                conn.commit()
                enq = enqueue_due(conn, queue, limit=args.limit or 500)
                print(f"re-tiered {retiered} variants; queued {enq.pushed} "
                      f"probes ({enq.deduped} deduped, {enq.blocked} "
                      "robots-blocked)")
                if enq.blocked_merchants:
                    print("  robots-blocked: "
                          + ", ".join(sorted(enq.blocked_merchants)))
                if not len(queue):
                    print("nothing due")
                    return 0
                # Never full_sweep here. A probe run covers only the
                # variants that were due, so "not seen in this run"
                # describes almost the whole catalogue -- the exact case
                # promote_run's docstring calls catastrophic.
                report = run_once(conn, fetcher, queue,
                                  max_jobs=args.max_jobs)
                print(f"  {report.summary()}")
                return 0
    finally:
        fetcher.close()


def cmd_images(args) -> int:
    """Download product photos we do not hold a copy of yet."""
    fetcher = build_fetcher(args.rps)
    store = ImageStore(MEDIA)
    with psycopg.connect(DSN) as conn:
        report = fetch_product_images(conn, fetcher, store,
                                      limit=args.limit or 200)
        print(f"  {report.summary()}")
        with conn.cursor() as cur:
            cur.execute("""SELECT count(*) FILTER (WHERE image_asset_id IS NOT NULL),
                                  count(*) FILTER (WHERE image_url IS NOT NULL),
                                  count(*) FROM product""")
            local, remote, total = cur.fetchone()
            print(f"  {local}/{total} products served locally "
                  f"({remote} have a remote URL)")
        print(f"  media on disk: {store.total_bytes() / 1024:.0f} KB in {MEDIA}")
    fetcher.close()
    return 0


def cmd_serve(args) -> int:
    fetcher = build_fetcher(args.rps)
    # The same scope as `probe`: this is that command in a loop, and the
    # "probe" lock already allows only one of the two at a time. Picking up
    # what an interrupted probe left queued is the point.
    queue, where = build_queue("probe")
    print(f"queue: {where}")
    try:
        with psycopg.connect(DSN) as conn:
            # Held for the whole loop, not just checked at the door: this
            # command runs until it is stopped, so releasing the lock after
            # the check would leave every later cycle unprotected.
            with exclusive(conn, "probe") as got:
                if not got:
                    print("another prober holds the lock; "
                          "not starting a second")
                    return 75

                def refill() -> None:
                    assign_tiers(conn)
                    conn.commit()
                    enqueue_due(conn, queue, limit=args.limit or 500)

                print(f"serving: rps={args.rps}/merchant  "
                      f"cycles={args.cycles}")
                run_forever(conn, fetcher, queue,
                            functools.partial(refill), cycles=args.cycles,
                            idle_sleep_s=args.idle_sleep)
    finally:
        fetcher.close()
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)

    for name, fn in (("discover", cmd_discover), ("probe", cmd_probe),
                     ("images", cmd_images), ("serve", cmd_serve),
                     ("facets", cmd_facets), ("derive", cmd_derive),
                     ("review", cmd_review), ("revalidate", cmd_revalidate),
                     ("prune", cmd_prune)):
        p = sub.add_parser(name)
        p.set_defaults(fn=fn)
        p.add_argument("-m", "--merchant", action="append",
                       help="restrict to this merchant slug (repeatable)")
        p.add_argument("--limit", type=int, default=None,
                       help="max product URLs per merchant / probes to queue")
        p.add_argument("--max-requests", type=int, default=400,
                       help="hard request ceiling per merchant for discovery")
        p.add_argument("--max-jobs", type=int, default=500,
                       help="max jobs drained in one worker cycle")
        p.add_argument("--rps", type=float, default=1.0,
                       help="requests per second per merchant domain")
        p.add_argument("--cycles", type=int, default=None)
        p.add_argument("--idle-sleep", type=float, default=5.0)
        p.add_argument("--dry-run", action="store_true",
                       help="derive: compute and report, write nothing")
        p.add_argument("--full-sweep", action="store_true",
                       help="discover: retire offers this run did not see. "
                            "Only correct when the run covered everything "
                            "the merchant sells in this vertical -- after a "
                            "partial or interrupted crawl it retires live "
                            "offers. Delisting is scoped to the run's own "
                            "vertical, so a footwear sweep cannot touch "
                            "apparel")
        p.add_argument("--vertical", default="footwear",
                       choices=("footwear", "apparel", "accessory",
                                "fragrance"),
                       help="discover/facets: which vertical to walk. An "
                            "apparel sweep opens its run as apparel_parse, "
                            "so its gate and baseline stay separate from "
                            "footwear's")

        if name == "review":
            p.add_argument("--export", metavar="PATH",
                           help="write the open questions to this CSV")
            p.add_argument("--apply", metavar="PATH",
                           help="read answers back from this CSV and record "
                                "them as manual, which derive never revises")
            p.add_argument("--include-accessory-gender", action="store_true",
                           help="also ask about accessory gender. Off by "
                                "default: a football has no gender, and NULL "
                                "is the true answer rather than a question")

        if name == "prune":
            p.add_argument("--days", type=int,
                           default=int(os.environ.get("SNAPSHOT_KEEP_DAYS",
                                                      "30")),
                           help="keep archived days newer than this "
                                "(default 30, or SNAPSHOT_KEEP_DAYS)")
            p.add_argument("--apply", action="store_true",
                           help="actually delete. Without it the command "
                                "reports what it would remove and exits")

    args = ap.parse_args()
    return args.fn(args)


if __name__ == "__main__":
    sys.exit(main())
