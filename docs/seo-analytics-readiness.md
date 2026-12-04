# Search Console, GA4 and the Phase 2 overlap

A read-only audit of the live site on **2026-12-04**, before registering
`topcena.mk` with Google Search Console, and before the Cloudflare migration.
Nothing here was changed; this is the state found and what to do about it.

---

## 1. Register now, not after Cloudflare

Search Console data is retrospective. It begins accumulating at verification
and cannot be backfilled, so registering before the migration buys a
**pre-Cloudflare baseline** — the only way to later tell "Cloudflare broke
crawling" apart from "it was always like that".

DNS TXT verification is the right method. It outlives the hosting and the
certificate, both of which Phase 2 touches.

> **Phase 2 checklist item.** The TXT record lives at the *current* DNS
> provider. Moving the zone to Cloudflare does not carry it across. If it is
> missing when Google re-checks, verification drops silently and the property
> stops reporting. Recreate it in Cloudflare as part of the cutover, before
> changing the nameservers if the registrar allows it.

---

## 2. What the audit found

In good shape. The notes below are the exceptions, not the summary.

### Sitemap

A sitemap index at `/sitemap.xml` pointing at four chunks. **33 251 URLs**,
all returning 200:

| chunk | urls | size | fetch |
|-------|-------|--------|-------|
| 0 | 10 091 | 2,0 MB | 1,12s |
| 1 | 10 000 | 2,1 MB | 2,45s |
| 2 | 10 000 | 2,0 MB | 1,69s |
| 3 | 3 160 | 0,7 MB | 1,30s |

Well inside the 50 000 URL / 50 MB limits. Six product URLs sampled at
random: all 200 in 0,5–0,6s.

No parameter bloat. The 85 parameterised URLs in the index are `kind`,
`category`, `gender`, `concentration` and `sort` — bounded sets, each worth
its own result. **Zero** `sizeEu`, `size` or `page` URLs anywhere in the four
chunks, which is the crawl trap that took the site down on 2026-12-03 and is
the thing most worth keeping out.

### robots.txt

`/out/` is **already disallowed**, for `*` and for all fifteen named
answer-engine bots, as are `/api/` and the three trap parameters. Googlebot
will not be firing outbound redirects or writing `click_event` rows. No
change needed.

### Canonicals

Belt and braces, and correct:

    /products?kind=footwear             self-canonical
    /products?kind=footwear&gender=men  self-canonical, distinct <title>
    /products?kind=footwear&sizeEu=42   noindex, follow + canonical to the
                                        clean listing

The `noindex` matters independently of robots.txt: robots only stops
*crawling*, and a URL someone links to can be indexed without ever being
fetched. Blocking and de-indexing are different jobs and both are being done.

### Structured data

Product pages carry `Product` + `AggregateOffer` (`priceCurrency: MKD`,
`lowPrice`, `highPrice`, `offerCount`) with one nested `Offer` per shop,
each with `availability`, `itemCondition` and an `Organization` seller, plus
`Brand` and `BreadcrumbList`. The home page carries `WebSite` with a
`SearchAction`, `Organization` and `WebPage`.

---

## 3. Two small things to fix

Neither is urgent and neither blocks registration.

### `lastmod` says nothing

All four chunks report the same timestamp, and that timestamp is the moment
the sitemap was requested. Every fetch therefore claims the entire catalogue
changed just now, which is a signal Google learns to discount.

The honest value already exists: `max(offer_variant.last_checked_at)`, the
same column `/api/v1/meta/freshness` returns for the home page's „Проверени
пред…" line. Using it would make `lastmod` mean what it says.

### Paginated listings share a title

`/products?kind=footwear&page=3` is self-canonical, which is right, but its
`<title>` is identical to page 1's. Harmless, slightly wasteful.
`Обувки — страница 3` would do it.

---

## 4. GA4, and why not GTM

Nothing is installed today: no `gtag`, no container, and
`@next/third-parties` is not a dependency. There is also no
Content-Security-Policy, so neither option needs anything allowlisted.

**Prefer GA4 directly.** Tag Manager exists so that people without repository
access can add tags without a deploy. There is no marketing team here — there
is a repository and a deploy pipeline. What that unused flexibility costs is
a container fetch plus roughly 90 KB before GA4 has loaded at all, and GTM is
the heavier of the two on INP, which is the Core Web Vital most exposed on a
low-end Android.

    npm i @next/third-parties
    # <GoogleAnalytics gaId="G-XXXXXXX" /> in app/layout.tsx

It loads `afterInteractive`, so it starts after hydration rather than before
paint: LCP and the 0,10s warm render are untouched. If a real need for Tag
Manager appears later, `<GoogleTagManager gtmId>` is a one-line swap.

### Do not bill from GA4

GA4's outbound-click tracking races the navigation and loses. Every click is
already recorded server-side in `click_event` *before* the 302, with the
price frozen at click time — strictly better data than GA4 can produce.
Expect GA4's outbound number to read lower than the ledger, and treat the
ledger as the invoice.

---

## 5. The real performance ceiling is caching, not tags

The home page answers with:

    Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate

It is `force-dynamic`, so the HTML is never cached by a browser, a proxy or a
CDN. No analytics choice changes that, and neither will Cloudflare — putting
a CDN in front of a `no-store` document caches nothing.

That makes "what is cacheable, and for how long" a **Phase 2 decision**, and
one worth more to Core Web Vitals than anything in section 4. It is not free:
the figures in the hero and the prices in the listings are the site's whole
claim to being current, and the freshness line now says out loud how current
they are. Any caching has to be shorter than that claim, or purge on the
crawl's revalidate hook the way the catalogue reads already do.

---

## Related

- `ops/DEPLOY.md` — the deploy procedure and the backup timer.
- `ops/Caddyfile` — headers, the HTTP/3 decision, and the temporary
  crawler block that is to be removed once robots.txt is being honoured.
