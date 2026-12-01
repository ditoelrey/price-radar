import { notFound } from "next/navigation";

import { fetchSitemapProducts } from "@/lib/api";
import { nonProductRoutes } from "@/lib/seo-routes";
import { CHUNK } from "@/lib/sitemap-chunks";
import { XML_HEADERS, urlSet, type SitemapUrl } from "@/lib/sitemap-xml";
import { absolute } from "@/lib/site";

/**
 * One chunk of the map: `/sitemap/0.xml`, `/sitemap/1.xml`, …
 *
 * Chunk 0 carries the browsable pages ahead of its share of the products,
 * so the first file a crawler opens is the one with the categories in it
 * -- those are the pages worth recrawling, because each is the route to
 * several thousand products.
 *
 * `lastModified` is real throughout. For a product it is the later of the
 * product's own row and its price summary's, which is the honest answer
 * to "has this page changed": what changes on a comparison page is almost
 * always a price. Sending `new Date()` for everything, the usual
 * shortcut, trains a crawler to ignore the field.
 */
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
): Promise<Response> {
  const { file } = await params;
  const match = /^(\d+)\.xml$/.exec(file);
  // Anything else is a guess at a filename, and a 404 is the honest
  // answer. Serving chunk 0 for `/sitemap/anything.xml` would hand a
  // crawler an unbounded set of URLs all holding the same content.
  if (!match) notFound();
  const chunk = Number(match[1]);

  const { total, items } = await fetchSitemapProducts(chunk * CHUNK, CHUNK);
  const chunks = Math.max(1, Math.ceil(total / CHUNK));
  if (chunk >= chunks) notFound();

  const urls: SitemapUrl[] = [];

  if (chunk === 0) {
    for (const route of nonProductRoutes()) {
      urls.push({
        loc: absolute(route.path),
        // The listings are built from the same prices as the products, so
        // their content moves whenever any of it does. Dated now rather
        // than guessed: this file is regenerated on request, and requests
        // follow the nightly crawl.
        lastModified: new Date(),
        changeFrequency: route.changeFrequency,
        priority: route.priority,
      });
    }
  }

  for (const entry of items) {
    urls.push({
      loc: absolute(`/products/${entry.slug}`),
      lastModified: entry.lastModified,
      changeFrequency: "daily",
      // Below every category page. A product page is the destination, but
      // a category page is the one worth recrawling first when the budget
      // runs out.
      priority: 0.5,
    });
  }

  return new Response(urlSet(urls), { headers: XML_HEADERS });
}
