#!/usr/bin/env bash
#
# Bring the whole stack up, in the order it has to happen in.
#
# This script exists because of one line in docker-compose.yml:
#
#     profiles: ["crawl"]
#
# `docker compose up -d --build` skips a profiled service silently. It does
# not build it, does not start it, and does not mention it. On 2026-12-02
# that meant the ingest image was a day old for several hours while
# everything looked green -- the fix for a real bug sitting on disk,
# committed, and not running. Caddy is behind a profile too, for a good
# reason of its own, which doubles the chance of forgetting one.
#
# So: one command, every profile, in sequence. Run it for the first deploy
# and for every one after.
#
#     ./ops/deploy.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[31mdeploy: %s\033[0m\n' "$*" >&2; exit 1; }

# --------------------------------------------------------------- preflight
[ -f .env ] || die ".env is missing. Start from .env.example -- nothing in
       the repo carries secrets, so a fresh checkout has none."

# Read it the way compose will, without exporting the whole file into this
# shell's environment where a stray line could shadow something.
envget() { sed -n "s/^$1=//p" .env | tail -1; }

if [ "${1:-}" != "--force" ]; then
    # Unset counts as wrong, not as absent: compose substitutes its own
    # default for a variable that is not there, and that default is the
    # example value. A missing line and a copied line are the same bug.
    case "$(envget POSTGRES_PASSWORD)" in
        ""|mkagg_dev_only)
            die "POSTGRES_PASSWORD is unset or still the example value.
       Compose falls back to mkagg_dev_only when it is missing, so an
       absent line is the same as a copied one." ;;
    esac
    case "$(envget CLICK_IP_HASH_SALT)" in
        ""|change_me|dev-only-change-me)
            die "CLICK_IP_HASH_SALT is unset or still the example value.
       The click hashes are reversible until it changes." ;;
    esac
    case "$(envget NEXT_PUBLIC_SITE_URL)" in
        ""|*localhost*)
            die "NEXT_PUBLIC_SITE_URL is unset or still localhost. It is
       baked into the web image at build time, so every canonical URL,
       the sitemap and the JSON-LD would ship wrong, and the fix is a
       rebuild rather than a restart." ;;
    esac
    case "$(envget REVALIDATE_SECRET)" in
        "") printf '\n\033[33mdeploy: REVALIDATE_SECRET is empty. The purge
       endpoint will answer 503 and the catalogue will serve prices up to
       CATALOG_MAX_AGE old after every sweep.\033[0m\n' ;;
    esac
fi

bind=$(envget BIND_ADDR)
if [ "${bind:-127.0.0.1}" = "0.0.0.0" ]; then
    printf '\n\033[33mdeploy: BIND_ADDR is 0.0.0.0 -- Postgres, Redis and the
       API will answer the internet, and the iptables rules that Docker
       writes are not filtered by UFW. Ctrl-C now unless that is
       deliberate.\033[0m\n'
    sleep 10
fi

# --------------------------------------------------------------- migrate
# Before the API starts, and on its own: the `flyway` service has no
# `command:` of its own, so bringing it up as a dependency starts it,
# prints its usage and exits 0 without touching the schema. The only thing
# that migrates anything is this.
say "migrating the database"
docker compose run --rm flyway migrate

# ----------------------------------------------------------------- build
# Both profiles named explicitly. `--profile` on `up` covers the build too,
# but naming them here as well means a build failure stops us before
# anything is restarted.
say "building images"
docker compose --profile proxy --profile crawl build

# ------------------------------------------------------------------- run
say "starting"
docker compose --profile proxy --profile crawl up -d

# ----------------------------------------------------------------- check
say "waiting for health"
unhealthy=""
for _ in $(seq 1 40); do
    unhealthy=$(docker compose --profile proxy --profile crawl ps \
        --format '{{.Name}} {{.Health}}' | awk '$2 != "" && $2 != "healthy"')
    [ -z "$unhealthy" ] && break
    sleep 3
done
if [ -n "$unhealthy" ]; then
    die "still unhealthy after two minutes:
$unhealthy"
fi

say "up"
docker compose --profile proxy --profile crawl ps \
    --format 'table {{.Name}}\t{{.Status}}'

cat <<'EOF'

Next:
  - the scheduler logs its first line with the time of the next crawl:
      docker compose logs --tail 3 ingest
  - Caddy logs the certificate it got, or why it could not:
      docker compose logs --tail 20 caddy
  - the backup timer is separate and is installed once:
      see ops/DEPLOY.md
EOF
