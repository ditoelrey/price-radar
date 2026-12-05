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

Daily at 07:00, after the sweep. 30 daily and 8 weekly dumps in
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

## 8. Cutover to Cloudflare

Everything in this section is reversible by turning the orange cloud off,
which is the first thing to try if anything below goes wrong.

The code and configuration side is already staged and deployed — Caddy
trusts Cloudflare's ranges and reads `CF-Connecting-IP`, and those settings
do nothing until traffic actually arrives from those ranges. Nothing in this
list has to be rushed.

### 8.1 Decide the origin certificate first

This is the one decision that can take the site down, so make it before
touching DNS.

Caddy currently gets a Let's Encrypt certificate itself and tries
`tls-alpn-01` before `http-01`. Behind an orange-clouded record:

- **`tls-alpn-01` cannot work.** The TLS handshake terminates at Cloudflare,
  so the challenge never reaches Caddy. Caddy falls back to `http-01`, which
  costs a failed attempt each time.
- **`http-01` does work**, because Cloudflare proxies plain HTTP through to
  the origin, including `/.well-known/acme-challenge/`. It is the slower
  path and it depends on Cloudflare continuing to pass that prefix through.

Two ways to stop depending on that:

**(a) Cloudflare Origin CA — recommended.** Issue an Origin CA certificate
in the Cloudflare dashboard (15 years), put the pair on the box, and point
Caddy at it:

```
tls /etc/caddy/origin.pem /etc/caddy/origin.key
```

ACME stops running entirely; there is no renewal to fail at 03:00 on a
Sunday. The trade-off is real and worth stating: an Origin CA certificate
is trusted **only by Cloudflare**. The moment the proxy is turned off, a
browser reaching the origin directly sees an untrusted certificate. That is
acceptable precisely because the firewall step below makes direct reach
impossible anyway — but it does mean "grey-cloud it to debug" stops being a
one-click action.

**(b) Keep Let's Encrypt over `http-01`.** Change nothing. Verify renewal
once, about sixty days in, rather than discovering it at expiry:

```sh
docker compose exec caddy caddy list-certificates
```

Either way, set Cloudflare SSL/TLS mode to **Full (Strict)**. Not Flexible —
that terminates TLS at the edge and talks to the origin over plain HTTP,
which turns the padlock into a lie and breaks the HSTS header this site
already sends.

### 8.2 Carry the DNS records over

Before changing nameservers, recreate in Cloudflare:

- `topcena.mk` → A → the VPS address
- `www.topcena.mk` → A → the VPS address
- **the Google Search Console TXT record**

That last one is the easiest to lose and the most annoying to notice. A zone
migration does not carry it; if it is missing when Google re-checks,
verification drops silently and the property stops reporting. Copy it from
the current provider now and paste it in before the nameserver change, not
after.

Start with both A records **grey-clouded** (DNS only). Confirm the site
works through the new nameservers exactly as it does today, then turn the
orange cloud on. Two changes at once is two things to bisect.

### 8.3 Check the real client IP arrives

The moment the proxy is on, before anything else:

```sh
curl -s https://topcena.mk/ -o /dev/null
docker compose logs caddy --since 2m | grep -o '"client_ip":"[^"]*"' | tail -5
```

`client_ip` must be your own address, not a Cloudflare one. If it shows a
Cloudflare address, `trusted_proxies` in `ops/Caddyfile` is out of date
against <https://www.cloudflare.com/ips/> — fix that before any clicks are
recorded, because `click_event.ip_hash` is unrecoverable once it has been
written wrong.

Then confirm the API agrees, by making one real outbound click and checking
that its row is not identical to its neighbours:

```sql
SELECT occurred_at, encode(ip_hash, 'hex'), is_bot
  FROM click_event ORDER BY occurred_at DESC LIMIT 5;
```

Different visitors must produce different hashes. All-identical hashes mean
the edge address is being hashed, and the fix is section 8.3, not 8.4.

### 8.4 Lock the origin to Cloudflare — with `DOCKER-USER`, not UFW

**UFW will not do this job**, for the reason already given in section 1:
Docker publishes Caddy's 80 and 443 and DNAT happens before UFW's rules are
consulted. A `ufw deny` that appears to work is the worst possible outcome
here, because it reads as done.

The chain that *is* consulted for published ports is `DOCKER-USER`. Allow
Cloudflare, drop the rest:

```sh
# IPv4 ranges, from https://www.cloudflare.com/ips-v4
for cidr in $(curl -s https://www.cloudflare.com/ips-v4); do
  iptables -I DOCKER-USER 1 -i eth0 -s "$cidr" \
          -p tcp -m multiport --dports 80,443 -j ACCEPT
done
iptables -A DOCKER-USER -i eth0 -p tcp -m multiport --dports 80,443 -j DROP

# IPv6, same shape
for cidr in $(curl -s https://www.cloudflare.com/ips-v6); do
  ip6tables -I DOCKER-USER 1 -i eth0 -s "$cidr" \
            -p tcp -m multiport --dports 80,443 -j ACCEPT
done
ip6tables -A DOCKER-USER -i eth0 -p tcp -m multiport --dports 80,443 -j DROP

# And UDP, which the TCP rules above do not cover.
iptables  -A DOCKER-USER -i eth0 -p udp -m multiport --dports 80,443 -j DROP
ip6tables -A DOCKER-USER -i eth0 -p udp -m multiport --dports 80,443 -j DROP
```

**The UDP pair has no Cloudflare `ACCEPT` counterpart, and should not get
one.** Cloudflare reaches origins over HTTP/1.1 or HTTP/2 and offers no
h3-to-origin option, so there is no legitimate inbound UDP on these ports
from anyone, Cloudflare included. A blanket drop is the whole rule.

It matters because `docker-proxy` publishes 443 on `0.0.0.0` and `[::]` for
UDP as well as TCP, whatever protocol Caddy is actually speaking. Today
`protocols h1 h2` in `ops/Caddyfile` means nothing answers there, so the
exposure is a published port in front of a dead socket rather than a live
QUIC listener. The moment someone deletes that line, it becomes a real
listener reachable from the whole internet past a lockdown that only ever
matched `-p tcp` — which is exactly the kind of gap that is invisible until
it is not.

Container egress is unaffected, for two independent reasons: `-i eth0`
excludes the bridge the containers send from, and replies to a container's
own outbound connection arrive with an ephemeral destination port, which
`--dports 80,443` does not match.

**`-i eth0` is not optional, and leaving it out is the mistake this
paragraph exists to prevent.** `DOCKER-USER` hangs off `FORWARD`, and every
packet a container sends to the internet is forwarded too -- so a rule that
matches `--dports 80,443` with no interface also matches the crawler's own
outbound HTTPS. The sweep would simply stop reaching any shop, at 02:00,
with nothing in the ingest log but timeouts. Container egress arrives on the
bridge (`docker0`, `br-*`), never on `eth0`, so naming the public interface
is what separates "the internet talking to us" from "us talking to the
internet".

Check the interface name rather than trusting this file; on this box it is
`eth0`:

```sh
ip -4 route show default        # default via 62.83.88.1 dev eth0
```

Order matters: the `ACCEPT`s are inserted at the top, the `DROP`s are
appended at the bottom. `DOCKER-USER` on this box ends with no `RETURN`, so
an append is reached; check that before trusting `-A` on a box where Docker
left the default `RETURN` in place. Port 22 is untouched, so SSH survives a
mistake here.

These rules do not survive a reboot on their own. Persist them:

```sh
apt install -y iptables-persistent   # it offers to save the current rules
netfilter-persistent save
```

Verify from somewhere that is not Cloudflare — your own machine will do,
since it reaches the origin by address rather than by name:

```sh
curl -sS --max-time 10 https://62.83.89.178/ -k ; echo "exit=$?"
```

A timeout or refused connection is the result you want. A page is a failure
of this step.

Then check the other direction, which is the one the interface scoping
protects:

```sh
docker compose exec -T ingest python -c "
import urllib.request
req = urllib.request.Request('https://www.sportvision.mk/',
                             headers={'User-Agent': 'Mozilla/5.0'})
print(urllib.request.urlopen(req, timeout=25).status)"
```

200 means the crawler can still reach the shops. Anything else means the
rules caught container egress, and the fix is `-i eth0`.

Do **not** run this before 8.3 passes. If the IP forwarding is wrong and the
origin is also sealed, debugging means undoing the firewall first.

### 8.5 Cache rules at the edge

The origin already says what may be held, and Cloudflare's default is to
respect origin headers for HTML. Set these as explicit page rules anyway,
because a default is not a guarantee:

| path | rule |
|------|------|
| `topcena.mk/out/*` | Cache Level: **Bypass** |
| `topcena.mk/api/*` | Cache Level: **Bypass** |
| `topcena.mk/` | respect origin headers (`s-maxage=300`) |

`/out/*` is the billable click; a cached redirect would send later shoppers
to one shopper's destination and stop the click reaching us at all.
`/api/revalidate` is the crawl's purge hook, and a cached response there
would make the purge appear to succeed while nothing was purged.

`/media/*`, `/images/*`, `/logos/*` and `/_next/static/*` want the opposite
and already send long `Cache-Control` values of their own. Leave them to it.

### 8.6 Revisit two settings that were right for a direct origin

- **`protocols h1 h2`** in `ops/Caddyfile` was measured against a Macedonian
  consumer line talking to this box. With Cloudflare in front, the browser's
  leg is browser-to-edge and that measurement no longer describes it. Turn
  HTTP/3 back on at the edge; the origin leg can stay h2.
- **The `@crawl_abuse` block** — the temporary 429 for `216.73.216.63` — can
  come out once the logs show that crawler obeying robots.txt. Behind
  Cloudflare the same job is better done by a WAF rule, which does not
  require a deploy to change.

### 8.7 Afterwards

- Search Console: confirm the property still reports, and that
  `https://topcena.mk/sitemap.xml` still fetches. Cloudflare's bot rules can
  block Googlebot if someone turns the aggressive settings on.
- GA4 Realtime: confirm hits still arrive.
- `docker compose logs caddy --since 1h | grep -c 'aborting with incomplete'`
  — should stay at zero.

### Rollback

Turn the orange cloud off. Everything in sections 8.3 to 8.6 is either inert
without the proxy or, in the case of the firewall, the one thing to undo:

```sh
iptables -F DOCKER-USER && ip6tables -F DOCKER-USER
```

If the origin certificate was switched to Origin CA, grey-clouding alone is
not enough — a browser reaching the origin directly will not trust it. Keep
the Let's Encrypt files in place until the proxy has been trusted for a
while.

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
