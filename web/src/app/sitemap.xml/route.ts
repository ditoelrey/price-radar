import { fetchFreshness, fetchSitemapProducts } from "@/lib/api";
import { CHUNK } from "@/lib/sitemap-chunks";
import { XML_HEADERS, sitemapIndex } from "@/lib/sitemap-xml";
import { SITE_URL } from "@/lib/site";

/**
 * The sitemap index: the one URL robots.txt advertises.
 *
 * It lists the chunk files rather than the URLs themselves, so the
 * catalogue can grow past one file's 50 000-URL limit without anything
 * here changing. See `lib/sitemap-xml` for why these two routes are
 * written by hand instead of through `app/sitemap.ts`.
 */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const [{ total }, lastCheckedAt] = await Promise.all([
    fetchSitemapProducts(0, 1),
    fetchFreshness(),
  ]);
  const chunks = Math.max(1, Math.ceil(total / CHUNK));

  // When a shop was last asked, not when this file was requested.
  //
  // It used to send `new Date()`, which made every fetch claim the
  // entire catalogue had changed in the moment Google asked -- a
  // `lastmod` that is always now is one a crawler learns to ignore,
  // and then the field is worth nothing on the day it is true.
  //
  // The chunks themselves have carried a real per-product date all
  // along; only this index was stamped. Both now read the same
  // column, `offer_variant.last_checked_at`, which is also what the
  // home page's „Проверени пред…" line says out loud.
  //
  // One date for every chunk, and that is honest: the sweep walks
  // every shop each night, so there is no chunk that did not change
  // when the others did.
  //
  // Falls back to now when the freshness call fails, which is the
  // old behaviour and still better than omitting the element.
  const lastModified = lastCheckedAt ? new Date(lastCheckedAt) : new Date();

  return new Response(
    sitemapIndex(
      Array.from({ length: chunks }, (_, id) => ({
        loc: `${SITE_URL}/sitemap/${id}.xml`,
        lastModified,
      })),
    ),
    { headers: XML_HEADERS },
  );
}
