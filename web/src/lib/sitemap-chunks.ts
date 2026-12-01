/**
 * How many product URLs go in one sitemap file.
 *
 * Its own module because two routes have to agree on it exactly:
 * `sitemap.ts` slices the catalogue by it, and `sitemap.xml/route.ts`
 * divides by it to decide how many files to list in the index. If those
 * two numbers ever drift, the index advertises files that are empty or
 * omits ones that are not, and nothing in the build would say so.
 *
 * Well under the 50 000-URL limit a sitemap may hold, and small enough
 * that one file is cheap to regenerate after every crawl.
 */
export const CHUNK = 10_000;
