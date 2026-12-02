import { createHmac, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

import { CATALOG_TAG } from "@/lib/api";
import { QUICK_SEARCHES } from "@/lib/search";

/**
 * Purge the catalogue cache. Called by the crawler, by nothing else.
 *
 * The storefront caches every price-bearing API response under one tag and
 * lets it sit there rather than expiring it on a timer -- see the note on
 * `catalogCache` in `lib/api.ts` for why a timer served yesterday's prices
 * to the first visitor of every category. This is the other half: when a
 * sweep finishes and the figures in Postgres have moved, `run_pipeline.py
 * revalidate` posts here and the next request for any of them is a miss.
 *
 * POST rather than GET so a crawler, a prefetch or a link preview cannot
 * trip it, and so it is never cached by anything in front of this app.
 */
export const dynamic = "force-dynamic";

/**
 * Constant-time comparison that does not leak the secret's length.
 *
 * `timingSafeEqual` throws on a length mismatch, which is itself a signal,
 * so both sides are hashed to a fixed width first. The hash is keyed with
 * the secret rather than plain, so a collision cannot be searched for
 * offline.
 */
function matches(given: string, expected: string): boolean {
  const key = Buffer.from(expected);
  const a = createHmac("sha256", key).update(given).digest();
  const b = createHmac("sha256", key).update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function POST(request: Request): Promise<NextResponse> {
  const expected = process.env.REVALIDATE_SECRET;

  // No secret configured means no authenticated caller is possible, so the
  // endpoint must refuse rather than fall open. The *caller* is the side
  // that no-ops quietly when it has no secret; an unsecured purge endpoint
  // answering anyone would be a free way to make this site re-fetch its
  // whole catalogue on demand.
  if (!expected) {
    return NextResponse.json(
      { revalidated: false, reason: "REVALIDATE_SECRET is not configured" },
      { status: 503 },
    );
  }

  const given =
    request.headers.get("x-revalidate-secret") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";

  if (!given || !matches(given, expected)) {
    return NextResponse.json({ revalidated: false }, { status: 401 });
  }

  // `"max"` is the profile, not a duration: it tells Next to expire every
  // entry under this tag rather than extend it. Next 16 made the second
  // argument required precisely so that this is a decision -- a
  // `{ expire }` here would set a new lifetime instead of ending the old
  // one, which is the opposite of what a crawl finishing means.
  revalidateTag(CATALOG_TAG, "max");
  const warmed = await warmQuickSearches(request);
  return NextResponse.json({
    revalidated: true,
    tag: CATALOG_TAG,
    warmed,
    at: new Date().toISOString(),
  });
}

/**
 * Run the home page's three chips once, so the first shopper does not.
 *
 * The purge above empties the cache for every query at once, which is
 * correct and also means that every morning the first person to touch each
 * of these three pays the full cold cost: measured at 1.4s for a listing
 * whose entries have just been dropped. These are not arbitrary queries --
 * they are the three the home page prints as buttons and invites people to
 * press -- so leaving them cold means the site is slowest at precisely the
 * three places it points newcomers.
 *
 * Done here rather than in `run_pipeline.py` for two reasons: this is the
 * moment the cache became empty, with no second call to get wrong or to
 * skip when the first one fails, and the list lives next to the component
 * that renders it, so adding a chip warms it with no other edit.
 *
 * Never fatal, and never slow enough to matter. The crawler is waiting on
 * this response, so each request gets a short timeout and a failure is
 * reported rather than thrown: a cold cache is a slow page, not a broken
 * one, and it is not worth failing a purge that already succeeded.
 */
async function warmQuickSearches(request: Request): Promise<string[]> {
  const origin = new URL(request.url).origin;
  const warmed: string[] = [];

  // One at a time, not `Promise.all`. Each of these renders a listing,
  // each listing is seven facet queries, and Postgres has two cores here:
  // measured, three at once took 9.8s and left anything else arriving in
  // that window waiting behind them. Sequentially the same three take
  // about 7s and the database is never more loaded than one shopper
  // makes it. Nothing is waiting on this but the crawler, which has just
  // spent four hours.
  for (const term of QUICK_SEARCHES) {
    const target = `${origin}/products?kind=all&q=${encodeURIComponent(term)}`;
    try {
      // `cache: "no-store"` on the outer request only. It stops Next
      // caching this fetch of its own page; the `fetch` calls the page
      // makes to the API are the ones being warmed, and they are tagged.
      const response = await fetch(target, {
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });
      // The body has to be read, or the render is cancelled before the
      // API responses it is waiting on are written to the cache.
      await response.text();
      if (response.ok) warmed.push(term);
    } catch {
      // Reported by omission from `warmed`, never thrown. A cold cache is
      // a slow page, not a broken one, and the purge above has already
      // succeeded -- failing the response now would tell the crawler that
      // the thing it actually came for did not happen.
    }
  }
  return warmed;
}

/** Anything but POST, so a stray GET gets a clear answer instead of a 405 page. */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    { error: "POST with x-revalidate-secret" },
    { status: 405, headers: { Allow: "POST" } },
  );
}
