"""Expiring the raw archive, which is the one store that grows unbounded.

415 336 files and 10.1 GB over 22 days when this was written, about
460 MB a night. The risk in a pruner is never that it fails to delete --
it is that it deletes the wrong thing, so most of these are about what it
leaves alone.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from mkagg.fetch.rawstore import LocalRawStore, prune_snapshots


def _day(root, merchant, day, n=2):
    """Write `n` snapshot pairs into `{merchant}/{day}/`."""
    d = root / merchant / day
    d.mkdir(parents=True, exist_ok=True)
    for i in range(n):
        (d / f"{i:016x}-{i:08x}.html.gz").write_bytes(b"x" * 100)
        (d / f"{i:016x}-{i:08x}.html.gz.meta.json").write_text("{}")
    return d


NOW = datetime(2026, 12, 2, 3, 0, tzinfo=timezone.utc)


def _ago(n):
    return (NOW - timedelta(days=n)).strftime("%Y-%m-%d")


class TestWhatItRemoves:
    def test_a_day_past_the_window_goes(self, tmp_path):
        old = _day(tmp_path, "buzz", _ago(20))
        r = prune_snapshots(tmp_path, keep_days=14, dry_run=False, today=NOW)
        assert not old.exists()
        assert (r.days_removed, r.files_removed) == (1, 4)
        # two .gz of 100 bytes plus two 2-byte sidecars
        assert r.bytes_removed == 204

    def test_it_counts_before_it_deletes(self, tmp_path):
        old = _day(tmp_path, "buzz", _ago(20))
        r = prune_snapshots(tmp_path, keep_days=14, dry_run=True, today=NOW)
        assert old.exists(), "a dry run must not delete"
        assert r.days_removed == 1 and r.dry_run

    def test_dry_is_the_default(self, tmp_path):
        old = _day(tmp_path, "buzz", _ago(90))
        prune_snapshots(tmp_path, keep_days=14, today=NOW)
        assert old.exists()


class TestWhatItLeavesAlone:
    def test_todays_partition_survives_a_running_sweep(self, tmp_path):
        """The case that matters while a crawl is writing.

        A sweep writes into today's partition for its whole four hours.
        Today is never older than any sane window, and the guard refuses
        it even when one is not sane.
        """
        today = _day(tmp_path, "sportvision", _ago(0))
        for days in (14, 1, 0):
            prune_snapshots(tmp_path, keep_days=days, dry_run=False, today=NOW)
            assert today.exists(), f"today deleted at keep_days={days}"

    def test_a_future_dated_partition_survives(self, tmp_path):
        """A clock that jumped, or a timezone that put a crawl a day
        ahead. Deleting it is never the right answer."""
        ahead = tmp_path / "buzz" / "2027-01-01"
        ahead.mkdir(parents=True)
        (ahead / "a.html.gz").write_bytes(b"x")
        prune_snapshots(tmp_path, keep_days=0, dry_run=False, today=NOW)
        assert ahead.exists()

    def test_the_boundary_day_stays(self, tmp_path):
        """The same boundary `find -mtime +14` draws: a day that is
        exactly fourteen days old is kept, the fifteenth is not."""
        edge = _day(tmp_path, "buzz", _ago(14))
        prune_snapshots(tmp_path, keep_days=14, dry_run=False, today=NOW)
        assert edge.exists()
        older = _day(tmp_path, "buzz", _ago(15))
        prune_snapshots(tmp_path, keep_days=14, dry_run=False, today=NOW)
        assert not older.exists()

    def test_a_directory_that_is_not_a_date_is_not_ours(self, tmp_path):
        """Whatever `media/`, `tmp/` or a stray folder is, it was not
        written by `snapshot_key` and is not this function's to remove."""
        stray = tmp_path / "buzz" / "notes"
        stray.mkdir(parents=True)
        (stray / "keep.txt").write_text("important")
        prune_snapshots(tmp_path, keep_days=0, dry_run=False, today=NOW)
        assert (stray / "keep.txt").exists()

    def test_a_loose_file_beside_the_merchants_is_untouched(self, tmp_path):
        (tmp_path / "README").write_text("x")
        prune_snapshots(tmp_path, keep_days=0, dry_run=False, today=NOW)
        assert (tmp_path / "README").exists()

    def test_a_missing_root_is_not_an_error(self, tmp_path):
        r = prune_snapshots(tmp_path / "nope", keep_days=14, today=NOW)
        assert r.days_removed == 0


class TestItAgreesWithTheStore:
    def test_what_the_store_wrote_is_what_prune_expires(self, tmp_path):
        """Not a hand-built tree: the real writer, then the real pruner.

        A test that builds its own layout passes forever after
        `snapshot_key` changes shape.
        """
        store = LocalRawStore(tmp_path)
        key = store.put("buzz", "https://x/p", b"<html></html>", "text/html")
        day = key.split("/")[1]
        assert day == datetime.now(timezone.utc).strftime("%Y-%m-%d")

        # Today's write survives a 14-day prune run right now.
        prune_snapshots(tmp_path, keep_days=14, dry_run=False)
        assert store.exists(key)

        # And is expired once the window has passed it.
        later = datetime.now(timezone.utc) + timedelta(days=40)
        prune_snapshots(tmp_path, keep_days=14, dry_run=False, today=later)
        assert not store.exists(key)


@pytest.mark.parametrize("keep", [0, 1, 7, 14, 30, 365])
def test_it_never_touches_the_root_itself(tmp_path, keep):
    _day(tmp_path, "buzz", _ago(400))
    prune_snapshots(tmp_path, keep_days=keep, dry_run=False, today=NOW)
    assert tmp_path.is_dir()
