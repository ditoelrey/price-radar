import { createHmac, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

import { CATALOG_TAG } from "@/lib/api";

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
  return NextResponse.json({
    revalidated: true,
    tag: CATALOG_TAG,
    at: new Date().toISOString(),
  });
}

/** Anything but POST, so a stray GET gets a clear answer instead of a 405 page. */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    { error: "POST with x-revalidate-secret" },
    { status: 405, headers: { Allow: "POST" } },
  );
}
