# Deploying TopCena.mk

Target: a VPS 1000 G12.5 — 4 vCore, 8 GB, 128 GB SSD — running **Debian 13
(trixie) minimal**.

Everything below assumes the checkout lives at `/srv/price-radar`. The
backup unit hardcodes that path; put it elsewhere and edit
`ops/topcena-backup.service` too.

---

## 1. The box

Docker from Docker's own repository, not Debian's. `docker.io` in trixie
ships an older engine and no Compose v2 plugin, and `docker compose`
(two words) is what every command here uses.

```sh
apt update && apt install -y ca-certificates curl git
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/debian/gpg \
  -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
https://download.docker.com/linux/debian $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  > /etc/apt/sources.list.d/docker.list
apt update
apt install -y docker-ce docker-ce-cli containerd.io \
  docker-buildx-plugin docker-compose-plugin
```

### The firewall, and why it is not enough on its own

Open 22, 80 and 443:

```sh
apt install -y ufw
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp
ufw enable
```

**UFW does not filter Docker's published ports.** Docker writes its own
`DOCKER` chain in `nat`/`filter`, and traffic to a published port is
DNAT'd before UFW's rules are consulted — so a port published on
`0.0.0.0` is open to the internet no matter what `ufw status` says. That
is why every port in `docker-compose.yml` is published through
`${BIND_ADDR:-127.0.0.1}` and only Caddy binds the public interface.
Leave `BIND_ADDR` alone.

### DNS

`topcena.mk` and `www.topcena.mk`, both A records to the VPS, **before**
the first start. Caddy proves control of the domain over port 80; with
DNS not yet pointing here, issuance fails, and Let's Encrypt allows five
failures per hostname per week. While you are still moving DNS, uncomment
`acme_ca` (the staging endpoint) in `ops/Caddyfile` — untrusted
certificates, no rate limit.

---

## 2. The checkout and `.env`

```sh
git clone <repo> /srv/price-radar
cd /srv/price-radar
cp .env.example .env
```

Then fill it in. Three must change or `ops/deploy.sh` refuses to run:

| | |
|---|---|
| `POSTGRES_PASSWORD` | `openssl rand -base64 24` |
| `CLICK_IP_HASH_SALT` | `openssl rand -hex 32` |
| `NEXT_PUBLIC_SITE_URL` | `https://topcena.mk` |

And set `SITE_DOMAIN=topcena.mk`, `ACME_EMAIL`, and
`REVALIDATE_SECRET` (`openssl rand -hex 32`). Without the last one the
purge endpoint answers 503 and the catalogue serves hour-old prices after
every sweep instead of fresh ones.

### Build-time, not run-time

`NEXT_PUBLIC_SITE_URL` and `API_BASE_URL` are read by `next build`, not by
the running container — the first is compiled into the client bundle, the
second into the route manifest that `rewrites()` produces. Get either
wrong and the fix is a rebuild, not a restart. This has already bitten
once: the first containerised run served every product photo and every
buy button as a 500 because the manifest had been built with the config's
laptop default.

---

## 3. First start

```sh
./ops/deploy.sh
```

It migrates, builds, starts and waits for health. It names both profiles
explicitly, which is the point of it: `docker compose up -d --build` on
its own silently skips `ingest` and `caddy` — no build, no start, no
message.

The order matters and the script keeps it:

1. **`docker compose run --rm flyway migrate`.** The `flyway` service has
   no `command:`, so starting it as a dependency prints its usage and
   exits 0 without touching the schema. Migrations only run when invoked
   like this. A fresh database takes V1 through V37 in order.
2. Build both profiles.
3. `up -d` both profiles.

Then check the two things that can be wrong without failing:

```sh
docker compose logs --tail 20 caddy    # the certificate, or why not
docker compose logs --tail 3 ingest    # "next crawl in N min"
```

`RUN_ON_START=0` means the first crawl waits for `CRAWL_AT` (02:00
Europe/Skopje). To seed the catalogue immediately, set it to `1` for one
start and put it back — a sweep is about four hours.

---

## 4. Backups

```sh
cp ops/topcena-backup.{service,timer} /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now topcena-backup.timer
systemctl list-timers topcena-backup.timer
```

Daily at 05:15, after the sweep. 30 daily and 8 weekly dumps in
`/srv/price-radar/backups`. Verify one by hand before trusting the timer:

```sh
./ops/backup.sh backup && ./ops/backup.sh list && ./ops/backup.sh verify
```

The dumps live on the same disk as the database, which protects against a
bad migration and not against losing the VPS. Copy them off the box.

---

## 5. Disk

| | |
|---|---|
| `media/` | 4.5 GB today — self-hosted product photos |
| `raw_snapshots/` | ~460 MB a night, pruned at `SNAPSHOT_KEEP_DAYS=30`, so ~14 GB once the window fills |
| `pgdata` | Docker volume |
| `backups/` | 38 dumps |

Both of the first two are bind mounts relative to the compose file, so
they are inside `/srv/price-radar`. Comfortable on 128 GB; the archive is
the only one that grows, and the nightly prune is what bounds it.

---

## 6. Memory

Measured against a live sweep and sized for 8 GB:

| | memory | cpus |
|---|---|---|
| postgres | 2 GiB | 2.0 |
| api | 1 GiB (heap 768 MB) | 1.5 |
| ingest | 768 MiB | 1.0 |
| web | 512 MiB | 1.0 |
| redis | 320 MiB + `maxmemory 256mb` | 0.5 |
| caddy | 256 MiB | 0.5 |

About 4.8 GiB committed of 8. The CPU ceilings matter more than the
memory ones: the crawl runs for four hours and gets one core, so the
other three stay with Postgres and the API and the site stays fast
throughout.

---

## 7. Updating

```sh
cd /srv/price-radar && git pull && ./ops/deploy.sh
```

A schema change goes out the same way — `deploy.sh` migrates before it
builds. Flyway refuses to apply migrations out of order, so a `git pull`
that brings two new ones applies both in sequence.

---

## Known, and deliberate

- **No Content-Security-Policy.** Next inlines its bootstrap script, so a
  real policy needs per-request nonces threaded through the app. A policy
  loose enough to avoid that is a header that says nothing.
- **`FULL_SWEEP=0`.** Delisting after a sweep stays off until several
  unattended crawls have been read by a human.
- **The API has no public port.** The storefront proxies `/out` and
  `/media` through its own rewrites, which is what keeps an outbound
  click same-origin. Nothing else needs to reach it.
- **`TRUST_FORWARDED_FOR=true`** is correct only because of the line
  above. If you ever publish the API directly, a caller can forge
  `X-Forwarded-For` and poison `click_event.ip_hash`.
