#!/usr/bin/env bash
#
# A dump of the catalogue, taken on a timer, kept for a while, and proven
# restorable.
#
# Until this existed the 262 MB database was the only copy of 32 600
# products and 361 000 price points, and the crawl that produced them took
# four hours a night for three weeks. A re-crawl recovers today's prices;
# it does not recover the price history, which is the part that cannot be
# fetched again.
#
# `-Fc` -- the custom format -- rather than plain SQL: it compresses (the
# dump lands near 10 percent of the live size), it restores selectively if
# only one table is wanted, and `pg_restore --list` can read its table of
# contents without unpacking anything, which is what `verify` below does.
#
# Usage:
#   ops/backup.sh                  take a dump, prune old ones
#   ops/backup.sh verify FILE      restore into a scratch DB and count rows
#   ops/backup.sh list             what is on disk
#
# Install (production, as root):
#   cp ops/topcena-backup.{service,timer} /etc/systemd/system/
#   systemctl enable --now topcena-backup.timer
# or, with cron:
#   15 5 * * *  cd /srv/price-radar && ops/backup.sh >> /var/log/topcena-backup.log 2>&1
#
# 07:00 rather than midnight: the sweep starts at 02:00 and took 249
# minutes on 2026-12-03, and a dump taken mid-sweep captures a catalogue
# halfway
# through being rewritten. Not corrupt -- pg_dump is a consistent snapshot
# -- but a restore from it would show a night that never finished.

set -euo pipefail

# Git Bash rewrites anything that looks like a Unix path in an argument
# into a Windows one, so `docker cp f container:/tmp/x` lands as
# `C:/Users/.../tmp/x` inside the container and fails. Unset on Linux,
# where both variables are ignored.
export MSYS_NO_PATHCONV=1
export MSYS2_ARG_CONV_EXCL='*'

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backups}"
DB_NAME="${POSTGRES_DB:-mkagg}"
DB_USER="${POSTGRES_USER:-mkagg}"
SERVICE="${POSTGRES_SERVICE:-postgres}"

#: Daily dumps kept. Thirty covers "we noticed this month that something
#: went wrong a few weeks ago", which is the realistic detection window
#: for a catalogue nobody reads every day.
KEEP_DAILY="${KEEP_DAILY:-30}"
#: Plus one per week beyond that. A dump is 12 MB against a 262 MB
#: database, so thirty dailies and eight weeklies is about 460 MB -- a
#: third of a percent of the 128 GB disk.
KEEP_WEEKLY="${KEEP_WEEKLY:-8}"

log() { printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"; }
die() { log "ERROR: $*" >&2; exit 1; }

# `cd` rather than `-f "$ROOT/docker-compose.yml"`: with path conversion
# disabled above, a host path in an argument would reach Docker as
# `/c/Users/...` and not resolve. Running from the directory keeps every
# path Docker sees a container path.
compose() { (cd "$ROOT" && docker compose "$@"); }

# ---------------------------------------------------------------- take

take_backup() {
  mkdir -p "$BACKUP_DIR"
  local stamp out tmp size
  stamp="$(date '+%Y%m%d-%H%M%S')"
  out="$BACKUP_DIR/mkagg-$stamp.dump"
  tmp="$out.partial"

  compose ps --status running --services | grep -qx "$SERVICE" \
    || die "service '$SERVICE' is not running"

  log "dumping $DB_NAME"
  # Written to .partial and renamed only on success, so a dump interrupted
  # half way through is never mistaken for a backup by the pruner below.
  if ! compose exec -T "$SERVICE" \
        pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc --no-owner --no-acl > "$tmp"; then
    rm -f "$tmp"
    die "pg_dump failed"
  fi

  # A dump of nothing is still a file. Check it parses as an archive and
  # carries a plausible number of objects before trusting the rename.
  local entries
  entries="$(pg_restore_list "$tmp" | wc -l | tr -d ' ')"
  [ "$entries" -gt 20 ] || { rm -f "$tmp"; die "archive has only $entries entries"; }

  mv "$tmp" "$out"
  size="$(du -h "$out" | cut -f1)"
  log "wrote $out ($size, $entries archive entries)"
  prune
}

#: Copy a dump into the running container and echo the path it landed at.
#:
#: `docker cp` rather than piping into `exec -T`: compose does not give a
#: seekable stdin, and `pg_restore` seeks -- reading an archive from a pipe
#: fails with "did not find magic string in file header" even though the
#: file is perfectly good. Copying also avoids a bind mount, which would
#: mean recreating the postgres container to add one.
cid() { compose ps -q "$SERVICE"; }

push_to_container() {
  local src="$1" base dst container
  base="$(basename "$src")"
  dst="/tmp/$base"
  container="$(cid)"
  # The host side is given relative, the container side absolute. With
  # path conversion off an absolute host path would reach Docker as
  # `/c/Users/...`; with it on, the container path would be rewritten into
  # a Windows one. A relative source is the only form neither mangles.
  (cd "$(dirname "$src")" && docker cp "./$base" "$container:$dst" >/dev/null)
  printf '%s' "$dst"
}

drop_from_container() {
  docker exec "$(cid)" rm -f "$1" 2>/dev/null || true
}

#: Read an archive's table of contents without restoring it.
pg_restore_list() {
  local inside; inside="$(push_to_container "$1")"
  local out; out="$(docker exec "$(cid)" pg_restore --list "$inside")"
  drop_from_container "$inside"
  printf '%s\n' "$out"
}

# --------------------------------------------------------------- prune

prune() {
  mkdir -p "$BACKUP_DIR"
  local all keep n
  # Newest first. `ls -t` is not used: filenames carry a sortable stamp,
  # and sorting the names cannot be confused by a touched mtime.
  mapfile -t all < <(find "$BACKUP_DIR" -maxdepth 1 -name 'mkagg-*.dump' -printf '%f\n' | sort -r)
  [ "${#all[@]}" -gt 0 ] || return 0

  declare -A keep=()
  n=0
  for f in "${all[@]}"; do
    [ "$n" -lt "$KEEP_DAILY" ] && { keep["$f"]=1; n=$((n+1)); }
  done

  # One per ISO week for the older ones, oldest-wins within a week so the
  # kept dump is a stable choice rather than moving as the week fills.
  declare -A week_seen=()
  local kept_weeks=0
  for f in "${all[@]}"; do
    [ -n "${keep[$f]:-}" ] && continue
    local d wk
    d="${f#mkagg-}"; d="${d%%-*}"
    wk="$(date -d "$d" '+%G-W%V' 2>/dev/null || echo "$d")"
    if [ -z "${week_seen[$wk]:-}" ] && [ "$kept_weeks" -lt "$KEEP_WEEKLY" ]; then
      week_seen["$wk"]=1; keep["$f"]=1; kept_weeks=$((kept_weeks+1))
    fi
  done

  for f in "${all[@]}"; do
    if [ -z "${keep[$f]:-}" ]; then
      log "pruning $f"
      rm -f "$BACKUP_DIR/$f"
    fi
  done
  log "kept ${#keep[@]} of ${#all[@]} dumps"
}

# -------------------------------------------------------------- verify

#: Restore into a throwaway database and compare row counts against live.
#:
#: The only check that means anything. A dump that exists, parses and has
#: a sensible size can still restore into an empty schema, and the way to
#: find that out is not during an incident.
verify() {
  local file="${1:-}"
  [ -n "$file" ] || file="$(find "$BACKUP_DIR" -maxdepth 1 -name 'mkagg-*.dump' | sort | tail -1)"
  [ -f "$file" ] || die "no dump to verify"
  local scratch="mkagg_verify_$$"

  log "restoring $(basename "$file") into $scratch"
  compose exec -T "$SERVICE" psql -U "$DB_USER" -d postgres -q \
    -c "DROP DATABASE IF EXISTS $scratch" -c "CREATE DATABASE $scratch"

  # `|| true`: pg_restore warns about the roles and extensions it did not
  # create and exits non-zero for them. The row counts below are the test.
  local inside; inside="$(push_to_container "$file")"
  docker exec "$(cid)" \
    pg_restore -U "$DB_USER" -d "$scratch" --no-owner --no-acl "$inside" \
    > /dev/null 2>&1 || true
  drop_from_container "$inside"

  local failed=0
  for t in product merchant_offer offer_variant product_price_summary price_point brand category; do
    local live restored
    live="$(count_rows "$DB_NAME" "$t")"
    restored="$(count_rows "$scratch" "$t")"
    if [ "$live" = "$restored" ]; then
      printf '  %-24s %10s  ==  %-10s OK\n' "$t" "$live" "$restored"
    else
      printf '  %-24s %10s  !=  %-10s MISMATCH\n' "$t" "$live" "$restored"
      failed=1
    fi
  done

  compose exec -T "$SERVICE" psql -U "$DB_USER" -d postgres -q \
    -c "DROP DATABASE IF EXISTS $scratch"

  [ "$failed" -eq 0 ] || die "row counts differ -- this dump is not a backup"
  log "verified: every table matches"
}

count_rows() {
  compose exec -T "$SERVICE" psql -U "$DB_USER" -d "$1" -t -A \
    -c "SELECT count(*) FROM $2" 2>/dev/null | tr -d '\r' || echo "?"
}

# ----------------------------------------------------------------- cli

case "${1:-backup}" in
  backup)  take_backup ;;
  prune)   prune ;;
  verify)  verify "${2:-}" ;;
  list)    ls -lh "$BACKUP_DIR"/mkagg-*.dump 2>/dev/null || log "no dumps yet" ;;
  *)       die "usage: $0 [backup|verify FILE|prune|list]" ;;
esac
