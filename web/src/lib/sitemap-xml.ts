/**
 * Sitemap XML, written here rather than by Next's metadata route.
 *
 * `app/sitemap.ts` was the obvious way and it could not do the job. Two
 * things went wrong with it, both silent:
 *
 * 1. **It emits `&` unescaped.** Every category URL on this site is
 *    query-based -- `/products?kind=footwear&category=sneakers` -- and a
 *    bare `&` makes the document not well-formed. A parser stops at the
 *    first one, so Search Console rejects the entire file rather than the
 *    one URL, and nothing anywhere reports an error.
 * 2. **`generateSitemaps` produces chunks and no index.** On 16.4.6
 *    `/sitemap/0.xml` is served and `/sitemap.xml` is a 404 -- verified
 *    against a production build. `/sitemap.xml` is the URL robots.txt
 *    advertises and the one every tool guesses, so the whole map was
 *    unreachable. It also reserves that path, which is why an index route
 *    could not simply be added beside it.
 *
 * Both are twenty lines to do properly, and doing them here means the
 * output is something a test can parse rather than something a framework
 * upgrade can change.
 */

export type SitemapUrl = {
  loc: string;
  lastModified?: Date | string | null;
  changeFrequency?: string;
  priority?: number;
};

/**
 * The five characters XML reserves.
 *
 * Applied to every value that reaches an element, not just to URLs: a
 * product slug is ours, but it is built from a merchant's product name.
 */
function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function urlSet(urls: SitemapUrl[]): string {
  const body = urls
    .map((url) => {
      const parts = [`    <loc>${esc(url.loc)}</loc>`];
      const lastmod = iso(url.lastModified);
      if (lastmod) parts.push(`    <lastmod>${lastmod}</lastmod>`);
      if (url.changeFrequency) {
        parts.push(`    <changefreq>${url.changeFrequency}</changefreq>`);
      }
      if (url.priority !== undefined) {
        parts.push(`    <priority>${url.priority.toFixed(1)}</priority>`);
      }
      return `  <url>\n${parts.join("\n")}\n  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`;
}

export function sitemapIndex(
  entries: ReadonlyArray<{ loc: string; lastModified?: Date | string | null }>,
): string {
  const body = entries
    .map((entry) => {
      const parts = [`    <loc>${esc(entry.loc)}</loc>`];
      const lastmod = iso(entry.lastModified);
      if (lastmod) parts.push(`    <lastmod>${lastmod}</lastmod>`);
      return `  <sitemap>\n${parts.join("\n")}\n  </sitemap>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</sitemapindex>
`;
}

/** One header for both files: XML, and short-lived because a crawl rewrites it. */
export const XML_HEADERS = {
  "content-type": "application/xml; charset=utf-8",
  "cache-control": "public, max-age=600, stale-while-revalidate=3600",
} as const;
