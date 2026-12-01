import type { Filters } from "@/lib/filters";
import { listingHref } from "@/lib/navigation";

/**
 * Which listing URLs are worth indexing, and what each one's canonical is.
 *
 * The listing takes ten filter dimensions, most of them multi-valued, and
 * the combinations are effectively unbounded. Left alone, a crawler
 * following the filter rail finds `?kind=footwear&category=sneakers&
 * brand=nike&size=42&shop=buzz&price=0-1000` and several hundred thousand
 * of its cousins, each a near-copy of the same page. That is the textbook
 * way to spend a site's crawl budget on nothing and get the real category
 * pages demoted as duplicates.
 *
 * The split drawn here is between a *page* and a *refinement*:
 *
 * - A **page** is something a person would search for and a menu links
 *   to. "Машки патики", "Nike патики", "Парфеми EDP". These get a
 *   self-referencing canonical and are indexed.
 * - A **refinement** is a narrowing of one of those: a size, a shop, a
 *   price band, several brands at once. Nobody searches for "Nike
 *   trainers in size 42 at Buzz under 1 000 denars" as a landing page, and
 *   the page is the same products with some hidden. These canonicalise up
 *   to the page they refine, and are `noindex, follow` -- follow, because
 *   the products behind them are worth discovering even when the filtered
 *   view is not worth listing.
 *
 * A search (`?q=`) is never indexed. Its content is whatever the visitor
 * typed, which is the definition of a page that should not be in an index.
 */

/** The dimensions that make a listing a page of its own. */
type CanonicalScope = {
  kind?: string;
  category?: string;
  gender?: string;
  concentration?: string;
  brand?: string;
  sort?: Filters["sort"];
  page?: number;
};

export type ListingCanonical = {
  /** The path a `rel="canonical"` should point at, origin-relative. */
  path: string;
  /** False for refinements and searches. */
  indexable: boolean;
};

/**
 * A single value, or undefined when a group carries none or several.
 *
 * Several is deliberately not a page. Two categories at once is a view a
 * shopper built, not a thing anyone searches for, and indexing it would
 * mean indexing every pair.
 */
function only(values: string[]): string | undefined {
  return values.length === 1 ? values[0] : undefined;
}

export function listingCanonical(
  filters: Filters,
  page: number,
): ListingCanonical {
  const refined =
    filters.sizeEu.length > 0 ||
    filters.size.length > 0 ||
    filters.shop.length > 0 ||
    filters.price.length > 0 ||
    filters.brand.length > 1 ||
    filters.category.length > 1 ||
    filters.gender.length > 1;

  const scope: CanonicalScope = {
    kind: filters.kind,
    category: only(filters.category),
    gender: only(filters.gender),
    concentration: filters.concentration,
    brand: only(filters.brand),
    // Only the sort that makes a different page. „Сите попусти" is a real
    // destination with its own heading; „cheapest first" is this page's
    // default and `?sort=price_asc` is the same page spelled longer.
    sort: filters.sort === "savings" ? "savings" : undefined,
    // Page two is its own URL and its own canonical -- not a canonical
    // back to page one, which tells Google the rest of the catalogue is a
    // duplicate of its first screen and is how a paginated site loses its
    // deep pages.
    page: page > 0 ? page : undefined,
  };

  return {
    path: listingHref(scope),
    indexable: !refined && !filters.q,
  };
}
