import { fetchSitemapProducts } from "@/lib/api";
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
  const { total } = await fetchSitemapProducts(0, 1);
  const chunks = Math.max(1, Math.ceil(total / CHUNK));
  const now = new Date();

  return new Response(
    sitemapIndex(
      Array.from({ length: chunks }, (_, id) => ({
        loc: `${SITE_URL}/sitemap/${id}.xml`,
        lastModified: now,
      })),
    ),
    { headers: XML_HEADERS },
  );
}
