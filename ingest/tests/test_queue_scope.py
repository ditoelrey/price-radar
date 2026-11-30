"""The nightly runs eight sweeps at once. They must not share a queue.

What happened without this. `build_queue` handed every caller the same
Redis key, and the nightly starts one `discover` process per shop. Each
process then popped whatever was on top, so all eight drained a slice of
all eight shops.

Two things broke, and the second is the serious one.

**The gate rejected good crawls.** `run_once` batches by (merchant, kind)
so that a shop's sweep is one `ingest_run` judged against that shop's own
median. Split across eight processes it became eight runs: Schatze's 1 274
jobs came back as eight rows of about 134 offers against a median of
1 064, so all eight fell outside the plus-or-minus 20 percent band and
none was promoted. The crawl had worked; the shop went a night without a
refresh anyway.

**The rate limit stopped meaning anything.** `MemoryRateLimiter` holds one
budget per domain *inside one process*. Running shops in parallel is only
polite because each process stays on its own shop; eight processes each
holding Sport Vision jobs is eight times the agreed rate at one shop. That
is the kind of bug a store notices before we do.
"""
from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import pytest

from mkagg.fetch import FetchJob, Priority, RedisFetchQueue

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"


def _load_pipeline():
    """Import `run_pipeline` the way the CLI does: by path, not as a package."""
    spec = importlib.util.spec_from_file_location(
        "run_pipeline", SCRIPTS / "run_pipeline.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules.setdefault("run_pipeline", module)
    spec.loader.exec_module(module)
    return module


class FakeRedis:
    """Enough of a client for the queue: one flat keyspace, no TTLs.

    A real Redis would also prove this, and would also mean a container in
    the unit suite. What is under test is which *key* each queue touches,
    and a dict shows that as well as a server does -- better, because a
    leak between namespaces shows up as a shared dict entry rather than as
    a job that happens to arrive.
    """

    def __init__(self) -> None:
        self.zsets: dict[str, dict[str, float]] = {}
        self.strings: dict[str, str] = {}

    def zadd(self, key, mapping):
        self.zsets.setdefault(key, {}).update(mapping)

    def zpopmin(self, key, count=1):
        items = self.zsets.get(key) or {}
        if not items:
            return []
        member = min(items, key=lambda m: items[m])
        score = items.pop(member)
        return [(member, score)]

    def zcard(self, key):
        return len(self.zsets.get(key) or {})

    def set(self, key, value, nx=False, ex=None):
        if nx and key in self.strings:
            return None
        self.strings[key] = value
        return True


def job(merchant: str, url: str) -> FetchJob:
    return FetchJob(merchant_slug=merchant, url=url, priority=Priority.COLD)


class TestQueueScope:
    def test_the_scope_names_the_sweep_not_the_run(self):
        pipeline = _load_pipeline()
        assert (pipeline.queue_scope(["schatze"], "fragrance")
                == "discover:schatze:fragrance")
        # Order of `-m` flags must not open a second key for the same work.
        assert (pipeline.queue_scope(["buzz", "sizeer"], "footwear")
                == pipeline.queue_scope(["sizeer", "buzz"], "footwear"))
        # No `-m` is every shop, which is its own scope and not any shop's.
        assert pipeline.queue_scope(None, "apparel") == "discover:all:apparel"
        assert pipeline.queue_scope([], "apparel") == "discover:all:apparel"

    def test_two_sweeps_do_not_pop_each_others_jobs(self):
        """The bug, in the smallest shape that reproduces it."""
        client = FakeRedis()
        schatze = RedisFetchQueue(client, namespace="mkagg:q:discover:schatze")
        buzz = RedisFetchQueue(client, namespace="mkagg:q:discover:buzz")

        for n in range(3):
            schatze.push(job("schatze", f"https://schatze.mk/p/{n}"))
        buzz.push(job("buzz", "https://buzz.mk/p/1"))

        assert len(schatze) == 3
        assert len(buzz) == 1

        drained = []
        while (popped := buzz.pop()) is not None:
            drained.append(popped.merchant_slug)
        assert drained == ["buzz"], "a sweep drained another shop's jobs"
        # And the shop it did not belong to still has all of its own work.
        assert len(schatze) == 3

    def test_the_same_sweep_reopens_the_same_key(self):
        """Durability: a crash leaves its jobs where tomorrow will find them."""
        client = FakeRedis()
        pipeline = _load_pipeline()
        scope = pipeline.queue_scope(["schatze"], "fragrance")

        crashed = RedisFetchQueue(client, namespace=f"mkagg:q:{scope}")
        crashed.push(job("schatze", "https://schatze.mk/p/1"))

        tomorrow = RedisFetchQueue(client, namespace=f"mkagg:q:{scope}")
        assert len(tomorrow) == 1
        assert tomorrow.pop().url == "https://schatze.mk/p/1"

    def test_dedupe_is_scoped_too(self):
        """Otherwise one sweep's dedupe window silently drops another's job."""
        client = FakeRedis()
        a = RedisFetchQueue(client, namespace="mkagg:q:discover:a")
        b = RedisFetchQueue(client, namespace="mkagg:q:discover:b")
        url = "https://shared.example/p/1"
        assert a.push(job("a", url)) is True
        assert b.push(job("b", url)) is True, "dedupe leaked across scopes"

    def test_build_queue_requires_a_scope(self):
        """A caller that forgets one is the bug coming back."""
        pipeline = _load_pipeline()
        with pytest.raises(TypeError):
            pipeline.build_queue()
