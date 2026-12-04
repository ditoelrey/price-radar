#!/bin/sh
# The nightly crawl: every shop at once, each shop's verticals in turn.
#
# Why this shape. The rate limiter's budget is per domain, so two shops do
# not compete and running them together costs nothing extra -- measured end
# to end, sequential is about 14 hours and parallel is about 4, which is the
# difference between fitting in a night and not. Within one shop the
# verticals go one after another, because they do share a budget, and
# because the advisory lock would refuse the second one anyway.
#
# Why a sleep loop rather than cron. There is no cron in a slim Python image
# and adding one means adding a second thing that can fail silently. This
# loop is visible in `docker logs`, restarts cleanly with the container, and
# has no state of its own.
set -u

CRAWL_AT="${CRAWL_AT:-02:00}"
CRAWL_RPS="${CRAWL_RPS:-1.0}"
MAX_JOBS="${MAX_JOBS:-20000}"
MAX_REQUESTS="${MAX_REQUESTS:-4000}"
RUN_ON_START="${RUN_ON_START:-0}"

# How many due stock probes to run after the sweep.
#
# A sweep only revisits what a shop still lists, so an offer the shop
# quietly withdrew is never looked at again: its price and stock freeze
# at whatever they were, and the storefront goes on showing them. The
# probe step asks those pages directly, and a 404 or 410 now takes the
# offer out of stock -- and retires it once the listings have been
# silent about it for a week too. See `apply_gone_probes`.
#
# 750 is bounded on purpose. Probes share the per-domain budget with
# nothing else at this point in the night, so at CRAWL_RPS they cost a
# couple of minutes across eight shops -- against the sweep's four
# hours, it is noise. The oldest variants are tiered first, so a
# backlog drains over a few nights rather than in one burst against
# every shop at once.
PROBE_LIMIT="${PROBE_LIMIT:-750}"
PROBE_MAX_JOBS="${PROBE_MAX_JOBS:-1000}"

# Off, and it stays off until a few unattended runs have been read by a
# human. With it on, one interrupted sweep retires live offers -- the guard
# in run_pipeline.py refuses the obvious cases, but "the guard did not
# object" is not the same as "we have watched this work".
FULL_SWEEP="${FULL_SWEEP:-0}"

# Which verticals each shop actually sells, from what its runs have
# recorded. A fragrance sweep of a sneaker shop is requests spent to find
# nothing.
SPORT_SHOPS="sportvision sportreality buzz sportm sizeer megasport"
SPORT_VERTICALS="footwear apparel accessory"
SCENT_SHOPS="eelixir schatze"
SCENT_VERTICALS="fragrance"

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

sweep_shop() {
    shop="$1"
    verticals="$2"
    for vertical in $verticals; do
        log "$shop/$vertical: start"
        set -- discover -m "$shop" --vertical "$vertical" \
              --rps "$CRAWL_RPS" --max-jobs "$MAX_JOBS" \
              --max-requests "$MAX_REQUESTS"
        [ "$FULL_SWEEP" = "1" ] && set -- "$@" --full-sweep
        if python -X utf8 /app/scripts/run_pipeline.py "$@"; then
            log "$shop/$vertical: done"
        else
            status=$?
            # 75 is "someone else holds the lock", which is information, not
            # a fault. Anything else is a real failure of one shop, and the
            # other shops carry on.
            [ "$status" = "75" ] \
                && log "$shop/$vertical: skipped, already running" \
                || log "$shop/$vertical: FAILED (exit $status)"
        fi
    done
}

crawl() {
    started=$(date +%s)
    log "crawl start (rps=$CRAWL_RPS full_sweep=$FULL_SWEEP)"
    for shop in $SPORT_SHOPS; do
        sweep_shop "$shop" "$SPORT_VERTICALS" &
    done
    for shop in $SCENT_SHOPS; do
        sweep_shop "$shop" "$SCENT_VERTICALS" &
    done
    wait
    # Before `derive`, and well before `revalidate`: this step changes
    # stock and can retire offers, and the storefront should be told
    # about the catalogue once, after it is settled, rather than cached
    # in the state the sweep alone left it in.
    #
    # Never fatal. A probe run that fails has told us nothing about any
    # product, and the sweep that just succeeded is still worth
    # publishing. 75 is the advisory lock -- another probe or a `serve`
    # loop already holds it -- which is information, not a fault.
    log "probing $PROBE_LIMIT due offers (rps=$CRAWL_RPS)"
    python -X utf8 /app/scripts/run_pipeline.py probe \
        --limit "$PROBE_LIMIT" --rps "$CRAWL_RPS" \
        --max-jobs "$PROBE_MAX_JOBS"
    probe_status=$?
    [ "$probe_status" = "0" ] \
        || { [ "$probe_status" = "75" ] \
             && log "probe: skipped, already running" \
             || log "probe FAILED (exit $probe_status)"; }
    # The derive pass reads the facets the sweep recorded and settles each
    # product's category and gender. It is cheap, touches no network, and
    # the catalogue is wrong without it.
    log "deriving categories"
    python -X utf8 /app/scripts/run_pipeline.py derive || log "derive FAILED"
    # Last, and only once. The storefront holds its cached prices until
    # something tells it they moved, so until this runs the catalogue is
    # new in Postgres and old on the site. After `derive`, because a
    # product whose category has not been settled yet is a product the
    # site would cache under the wrong listing.
    log "telling the storefront"
    python -X utf8 /app/scripts/run_pipeline.py revalidate
    # The archive grew by about 460 MB tonight and nothing else expires
    # it. Here rather than on its own timer because it is this sweep's
    # bytes being accounted for, and because expiring by day partition
    # cannot touch the partition this run just wrote -- see
    # `rawstore.prune_snapshots`. Never fatal: a full disk is a problem,
    # a failed prune is not a reason to fail the crawl that succeeded.
    log "pruning the archive (keep ${SNAPSHOT_KEEP_DAYS:-30}d)"
    python -X utf8 /app/scripts/run_pipeline.py prune \
        --days "${SNAPSHOT_KEEP_DAYS:-30}" --apply || log "prune FAILED"
    log "crawl finished in $(( ($(date +%s) - started) / 60 )) min"
}

# Strip a leading zero so POSIX arithmetic reads a decimal number.
#
# `date` zero-pads every field, and `$(( ))` follows C integer-constant
# rules: a leading zero means octal, so `08` and `09` are not numbers at
# all. The whole expression then errors out and the caller is handed an
# empty string -- which is how the 2026-12-02 sweep ended. It finished at
# 06:08:00, `seconds_until` died on the `08`, printed nothing, `sleep ''`
# failed, and the scheduler fell straight into a second crawl.
#
# `10#08` would also work in bash, but /bin/sh here is dash and dash has
# no base prefix. Parameter expansion works in any POSIX shell.
decimal() {
    stripped=${1#0}
    echo "${stripped:-0}"
}

seconds_until() {
    # Seconds from now until the next HH:MM, today or tomorrow.
    #
    # One `date` call rather than three: read separately, the fields can
    # straddle a boundary and return the hour before midnight with the
    # minute after it -- a 24-hour wait instead of a 1-minute one.
    target_h=$(decimal "${1%%:*}")
    target_m=$(decimal "${1##*:}")
    now=$(date +%H:%M:%S)
    rest=${now#*:}
    now_h=$(decimal "${now%%:*}")
    now_m=$(decimal "${rest%%:*}")
    now_sec=$(decimal "${rest##*:}")
    now_s=$(( now_h * 3600 + now_m * 60 + now_sec ))
    want_s=$(( target_h * 3600 + target_m * 60 ))
    delta=$(( want_s - now_s ))
    [ "$delta" -le 0 ] && delta=$(( delta + 86400 ))
    echo "$delta"
}

log "scheduler up: nightly at $CRAWL_AT ($(date '+%Z %z'))"
[ "$RUN_ON_START" = "1" ] && crawl

while true; do
    wait_s=$(seconds_until "$CRAWL_AT")
    # The octal bug above was survivable; the loop having no floor was
    # not. A `wait_s` that is empty or junk means `sleep` fails and the
    # body runs immediately, so the scheduler hammers eight shops back
    # to back. An hour is wrong, but it is wrong once a day at worst.
    case $wait_s in
        '' | *[!0-9]*)
            log "seconds_until gave '$wait_s'; waiting 1h instead"
            wait_s=3600
            ;;
    esac
    log "next crawl in $(( wait_s / 60 )) min"
    sleep "$wait_s"
    crawl
done
