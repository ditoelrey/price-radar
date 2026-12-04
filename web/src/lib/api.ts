/**
 * Client for the Price Radar serving API.
 *
 * Every call runs on the server (React Server Components), which is why
 * filtering is driven by URL search params rather than client state: the
 * browser never talks to the Spring API, so there is no CORS surface, no API
 * origin to expose, and a filtered page is a real URL a shopper can share or
 * bookmark.
 *
 * The types mirror `mk.priceradar.api.catalog.Dtos` exactly. They are hand
 * written rather than generated because they are small and because a drift
 * between the two is something a reader should be able to spot.
 */

const API_BASE =
  process.env.API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8080";

/**
 * The cache tag every price-bearing response carries.
 *
 * One tag, not one per category. What changes the prices is a crawl, and a
 * crawl changes all of them at once, so there is nothing a finer tag would
 * let us keep.
 */
export const CATALOG_TAG = "catalog";

/**
 * How the catalogue is cached, and why it is not a short `revalidate`.
 *
 * It used to be `next: { revalidate: 60 }`, which looks conservative and is
 * the wrong shape for this data. Next's Data Cache is
 * stale-while-revalidate: once an entry is past its window the *next*
 * request is served the old entry while a fresh one is fetched behind it.
 * Prices change once a night, so by morning every entry is hours past 60
 * seconds, and the first visitor to each category got yesterday's prices
 * and yesterday's „Проверена пред" — then saw today's only on F5, and then
 * hit exactly the same thing on the next category. Shortening the window
 * does not help: it makes the stale serve more frequent, not less.
 *
 * So the cache is invalidated by event, not by clock. Entries do not expire
 * on their own; the crawl purges this tag when it finishes (see
 * `/api/revalidate` and `run_pipeline.py revalidate`), and the first request
 * after that is a real miss rather than a stale hit.
 *
 * `CATALOG_MAX_AGE` is only the safety net for a purge that never arrives --
 * a crawl that died, a secret that was never set. An hour of staleness after
 * a missed purge, and one stale-first serve to pay for it, is the lesser
 * failure. Set `CATALOG_MAX_AGE=false` to disable it once the hook is
 * trusted in production.
 */
const CATALOG_MAX_AGE: number | false = (() => {
  const raw = process.env.CATALOG_MAX_AGE;
  if (raw === "false") return false;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 3600;
})();

/** The cache directives for anything whose answer a crawl can change. */
function catalogCache(): RequestInit {
  return { next: { tags: [CATALOG_TAG], revalidate: CATALOG_MAX_AGE } };
}

/** Integer money plus its exponent. MKD has none: 2863 means 2 863 denars. */
export type Money = {
  amountMinor: number;
  currency: string;
  minorUnit: number;
};

/** What we can honestly say about a size's availability. */
export type StockState =
  | "IN_STOCK"
  | "SOLD_OUT"
  /** The shop does not publish availability at all (sizeer). */
  | "NOT_PUBLISHED"
  /** Last checked too long ago to keep asserting "in stock". */
  | "STALE";

/**
 * One listing card.
 *
 * The three fields the fragrance vertical added are marked optional, and
 * that is about Next's fetch cache rather than about the API. A listing
 * response is cached for 60 seconds; deploy an API that gained a field and
 * the next render can still be served a body from before it existed. The
 * card then reads `.length` off undefined and takes the whole page down --
 * which is what happened to Обувки, Облека and Опрема the first time
 * these shipped, until a refresh picked up a fresh body.
 *
 * Optional here forces every reader to say what it does without them, so a
 * version skew degrades a card instead of breaking a vertical.
 */
export type ProductCard = {
  slug: string;
  name: string;
  brand: string;
  colorway: string | null;
  imageUrl: string | null;
  mpn: string | null;
  /**
   * Canonical category leaf, English: `sneakers`, `cleats`, `shoes_boots`,
   * `slides_sandals`, or the parent `footwear` meaning "a shoe, kind
   * unspecified". Null when nothing has said yet, which is a real answer and
   * not a bug: a guessed category is how a pack of socks once reached the
   * footwear storefront.
   */
  category: string | null;
  /** The same category in Macedonian. Display comes from the API, not here. */
  categoryMk: string | null;
  /**
   * `men`, `women`, `kids`, `unisex`, or null when no shop department or
   * title said. `unisex` is a finding -- the article is listed in both adult
   * departments -- not a fallback for silence.
   */
  gender: string | null;
  fromPrice: Money | null;
  /**
   * The dearest variant, or null when there is no range to show.
   *
   * Null in two cases, and the card must treat them the same: a product
   * sold in one size, and any size-filtered page, where the product's
   * overall maximum covers sizes the shopper has filtered out. Both mean
   * "quote one price, not a range".
   */
  toPrice?: Money | null;
  offerCount: number;
  merchantCount: number;
  /**
   * True when `fromPrice` was computed for the requested size rather than
   * taken from the product's overall minimum. The distinction is the whole
   * point of the size filter and the UI has to show it.
   */
  fromPriceIsSizeSpecific: boolean;
  availableSizesEu: number[];
  /**
   * Letter sizes, smallest first, already in ladder order from the API.
   * Never re-sorted here: sorting these as strings gives 3XL, L, M, S, XL.
   *
   * A product fills this or `availableSizesEu`, never both, so which one has
   * entries is how the rail knows which axis it is on.
   */
  availableSizes: string[];
  /**
   * Bottle volumes in millilitres a shopper can buy, smallest first.
   *
   * The third size axis. A product fills exactly one of the three -- EU
   * numbers for shoes, letters for garments, millilitres for fragrances --
   * so which list has entries tells the card which rail to draw.
   *
   * Empty is a real answer for a fragrance whose every bottle is sold out,
   * since the rail only ever lists what is buyable.
   */
  availableVolumesMl?: number[];
  /**
   * Normalised fragrance strength -- `EDP`, `EDT`, `EDC`, `PARFUM`,
   * `EXTRAIT`, `ELIXIR`, `ABSOLU`, `COLOGNE` -- or null outside the
   * fragrance vertical.
   */
  concentration?: string | null;
  /**
   * Best advertised saving on this product, as whole percent, or null when
   * no shop is discounting it. Null rather than 0, so the card can treat
   * "present" as "worth a badge".
   */
  discountPct: number | null;
  /**
   * The same saving in denars, or null when nobody is discounting this.
   *
   * Both figures, because they rank a catalogue differently: percent is
   * what catches the eye, denars are what the shopper keeps. Optional for
   * cache skew, like the fields above it.
   */
  saving?: Money | null;
  updatedAt: string | null;
};

/**
 * One product the shops disagree about, and by how much.
 *
 * The homepage's own claim: not a discount a shop advertises about itself,
 * but the gap between two shops on the same article. Each shop is reduced
 * to its own cheapest in-stock offer first, so this is a disagreement
 * between shops rather than between sizes.
 */
export type SpreadDeal = {
  slug: string;
  name: string;
  brand: string;
  categoryMk: string | null;
  imageUrl: string | null;
  cheapest: Money | null;
  dearest: Money | null;
  spread: Money | null;
  cheapestShop: string;
  cheapestShopSlug: string;
  dearestShop: string;
  dearestShopSlug: string;
};

export type ProductPage = {
  items: ProductCard[];
  page: number;
  pageSize: number;
  hasMore: boolean;
  /**
   * Every product the filters match, not just this page's worth.
   *
   * Optional for cache skew: an ISR payload rendered before the API served
   * this field has none, and the pagination bar falls back to what it can
   * infer from `hasMore` rather than claiming "page 3 of 1".
   */
  total?: number;
  appliedSizeFilter: string | null;
};

export type OfferVariant = {
  id: number;
  /** Whatever the shop printed, junk included. Prefer `displaySize`. */
  sizeLabel: string;
  sizeEu: number | null;
  /** The canonical letter, or null when this variant is not on that ladder. */
  sizeAlpha: string | null;
  /**
   * `alpha`, `age`, `height`, `numeric`, or null.
   *
   * `numeric` is the sizing parser's catch-all rather than a system, and on
   * apparel it is almost entirely Sport Vision's template dictionary -- NS,
   * 1X, YMD, 2XLT -- rendered into every garment page and sold in none of
   * them. 2 479 NS variants exist and not one is in stock.
   */
  sizeSystem: string | null;
  /**
   * The upper letter when the shop's label names a span ("M/L"), with
   * `sizeAlpha` the lower. Null for an ordinary single letter.
   */
  sizeAlphaMax?: string | null;
  /**
   * Foot length in centimetres, as the shop publishes it beside the EU
   * number on its size widget. Not converted from `sizeEu` and not
   * convertible: EU 22 is 12.0 to 14.7 cm depending on the last.
   *
   * Null where the shop does not publish one, which is why the detail page
   * only offers the CM tab when every rung of a product has it.
   */
  sizeCm?: number | null;
  /**
   * A child's height in centimetres: the shop's own figure, or the one its
   * age band maps to through the kids' size chart. Null for a band the
   * chart does not cover.
   */
  sizeHeightCm?: number | null;
  price: Money | null;
  listPrice: Money | null;
  shipping: Money | null;
  totalPrice: Money | null;
  stock: StockState;
  stockQty: number | null;
  checkedAt: string | null;
  /** Always our own endpoint, never the shop's URL. */
  outUrl: string;
};

export type Offer = {
  id: number;
  merchantSlug: string;
  merchantName: string;
  merchantRating: number | null;
  merchantReviewCount: number;
  publishesStock: boolean;
  deliveryEstimate: string | null;
  fromPrice: Money | null;
  fromTotalPrice: Money | null;
  /** Set when another shop on this page shares an operator with it. */
  sameOperatorAs: string | null;
  variants: OfferVariant[];
};

export type ProductDetail = {
  slug: string;
  name: string;
  brand: string;
  /**
   * The brand's own slug, as `?brand=` wants it.
   *
   * Optional only for cache skew: a payload rendered before the API served
   * this field has none, and the breadcrumb falls back to dropping the
   * brand filter rather than guessing a slug. Guessing is what it used to
   * do -- lower-case the name, spaces to hyphens -- and that is wrong for
   * 18 brands, most of them perfumeries: `dolce-&-gabbana`, `lancôme`,
   * `joop!`, `van-cleef-&-arpels`.
   */
  brandSlug?: string;
  colorway: string | null;
  gender: string | null;
  mpn: string | null;
  imageUrl: string | null;
  /** `footwear`, `apparel`, ... or null when nothing has classified it. */
  categoryKind: string | null;
  category: string | null;
  /** The leaf in Macedonian, for the breadcrumb. */
  categoryMk: string | null;
  lowestPrice: Money | null;
  highestPrice: Money | null;
  offerCount: number;
  merchantCount: number;
  availableSizesEu: number[];
  availableSizes: string[];
  updatedAt: string | null;
  priceDisclaimer: string;
  offers: Offer[];
};

/**
 * One option of one filter group, with the number beside it.
 *
 * The shape every control shares. `value` is what travels in the URL, `label`
 * is what the API knows to call it -- a brand's own name, a leaf's Macedonian
 * name, a bare gender or price band id the storefront words itself.
 */
export type FacetOption = {
  value: string;
  label: string;
  productCount: number;
};

/** One size option, and which of the three ladders it is a rung of. */
export type SizeFacetOption = {
  /** `eu`, `alpha` or `ml`. */
  axis: string;
  value: string;
  productCount: number;
};

/**
 * Every filter control for one listing scope, in one response.
 *
 * Each group is counted with every other group's filters applied and its own
 * left out, so a count reads as "this many if you tick this too" rather than
 * "this many, given what you have already picked". That is what makes a
 * multi-select usable: with its own filter applied, every unticked option in
 * a group would count zero.
 *
 * Optional fields for cache skew, the same reason the card's are: a body
 * cached by `fetch` before the API served a group has none, and a missing
 * group renders as no section rather than taking the page down.
 */
export type Facets = {
  genders?: FacetOption[];
  categories?: FacetOption[];
  /**
   * Fragrance strengths, which are that vertical's product types.
   *
   * `fragrances` is its only category leaf, so the Производи control is
   * filled from here instead: EDT, EDP, a cologne, a parfum -- the thing a
   * shopper on that storefront actually picks between.
   */
  concentrations?: FacetOption[];
  sizes?: SizeFacetOption[];
  brands?: FacetOption[];
  shops?: FacetOption[];
  prices?: FacetOption[];
};

export type SearchParams = {
  q?: string;
  /**
   * Every filter group takes a comma-separated list now: `nike,adidas` is a
   * page about both. One value is still one value, so every link written
   * before this change means what it meant.
   */
  brand?: string;
  sizeEu?: string;
  /** Letters and millilitres, which share this parameter. */
  size?: string;
  /** Merchant slugs. */
  shop?: string;
  /** Price band ids: `0-1000`, `10000-`. */
  price?: string;
  /**
   * Which category kinds the listing serves: `footwear` (the default on the
   * API side), `apparel`, `accessory`, `equipment`, or `all`.
   */
  kind?: string;
  /** One canonical leaf. Matched exactly, so it never returns the parent. */
  category?: string;
  /** `men` and `women` include unisex, as the shops' own departments do. */
  gender?: string;
  /** A fragrance strength, or several separated by commas. */
  concentration?: string;
  /** One of `SORTS` in `sort-select`; the API falls back to cheapest. */
  sort?: string;
  page?: number;
  pageSize?: number;
};

function buildQuery(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "" && !Number.isNaN(value)) {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { Accept: "application/json" },
    ...catalogCache(),
  });
  if (!response.ok) {
    throw new Error(`API ${response.status} for ${path}`);
  }
  return (await response.json()) as T;
}

export async function searchProducts(params: SearchParams): Promise<ProductPage> {
  return get<ProductPage>(
    `/api/v1/products${buildQuery({
      q: params.q,
      brand: params.brand,
      sizeEu: params.sizeEu,
      size: params.size,
      kind: params.kind,
      category: params.category,
      gender: params.gender,
      shop: params.shop,
      price: params.price,
      concentration: params.concentration,
      sort: params.sort,
      page: params.page ?? 0,
      pageSize: params.pageSize ?? 24,
    })}`,
  );
}

/**
 * Every filter control for the current scope.
 *
 * Asked with the listing's own filters, all of them: the API leaves each
 * group's own filter out of that group's count, which is the only way the
 * numbers beside the boxes mean anything in a multi-select.
 *
 * Failure is survivable and silent, like the two facet calls it replaces. A
 * listing with no filters is still a usable listing; a listing that throws
 * because a facet call failed is not. Every group comes back empty and the
 * sidebar renders nothing rather than a guess -- guessing is what the old
 * hardcoded brand list and shop rail did.
 */
export async function fetchFacets(
  params: Omit<SearchParams, "sort" | "page" | "pageSize">,
): Promise<Facets> {
  try {
    return await get<Facets>(
      `/api/v1/facets${buildQuery({
        q: params.q,
        brand: params.brand,
        sizeEu: params.sizeEu,
        size: params.size,
        kind: params.kind,
        category: params.category,
        gender: params.gender,
        shop: params.shop,
        price: params.price,
        concentration: params.concentration,
        limit: 120,
      })}`,
    );
  } catch {
    return {};
  }
}

/**
 * How many shops the catalogue currently compares.
 *
 * Counted rather than written down: the homepage says the number out loud,
 * and a hardcoded "6 продавници" was wrong within a month of being typed.
 * Zero on failure, and the caller draws nothing rather than a guess.
 */
/**
 * When a shop was last asked anything, or null.
 *
 * Swallows its failure the way `fetchShopCount` does: the home page
 * renders without the line rather than not rendering. A missing
 * freshness claim is a smaller problem than a 500 on the landing
 * page, and this is the one figure on the strip that is decoration
 * if it is absent and a lie if it is wrong.
 *
 * Cached under the catalogue tag like every other read here, so the
 * value is recomputed when the crawl posts /api/revalidate -- which
 * is the moment it changes, and the only moment it changes.
 */
export async function fetchFreshness(): Promise<string | null> {
  try {
    const res = await get<{ lastCheckedAt: string | null }>(
      "/api/v1/meta/freshness",
    );
    return res.lastCheckedAt;
  } catch {
    return null;
  }
}

export async function fetchShopCount(): Promise<number> {
  try {
    const shops = await get<FacetOption[]>(
      "/api/v1/merchants?kind=all&limit=50",
    );
    return shops.length;
  } catch {
    return 0;
  }
}

/**
 * The biggest gap between two shops in one vertical, or null.
 *
 * Null is a real answer, not a failure: a vertical needs a product carried
 * by two shops at two different prices, and only 79 fragrances qualify
 * against 1 433 pairs of shoes. The homepage draws the card it has.
 */
export async function fetchSpreadDeal(
  kind: string,
): Promise<SpreadDeal | null> {
  try {
    const response = await fetch(
      `${API_BASE}/api/v1/deals/spread?kind=${encodeURIComponent(kind)}`,
      { headers: { Accept: "application/json" }, ...catalogCache() },
    );
    if (!response.ok) return null;
    return (await response.json()) as SpreadDeal;
  } catch {
    return null;
  }
}

export async function getProduct(
  slug: string,
  sizeEu?: number,
  /** The non-EU axis: a letter, or a kids' age or height band. */
  size?: string,
): Promise<ProductDetail | null> {
  const response = await fetch(
    `${API_BASE}/api/v1/products/${encodeURIComponent(slug)}${buildQuery({ sizeEu, size })}`,
    { headers: { Accept: "application/json" }, ...catalogCache() },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`API ${response.status} for ${slug}`);
  return (await response.json()) as ProductDetail;
}

/** One product URL for the sitemap, and when anything behind it last moved. */
export type SitemapEntry = {
  slug: string;
  lastModified: string | null;
};

export type SitemapPage = {
  /** Every product with a live offer, not just this page's worth. */
  total: number;
  items: SitemapEntry[];
};

/**
 * One chunk of the sitemap's product list.
 *
 * Not tagged with `CATALOG_TAG` and not cached at all. It is read by
 * `sitemap.ts` during a build or a background regeneration, where there is
 * no request to amortise a cache over, and a 10 000-row response held in
 * the Data Cache would evict a great deal of what shoppers are actually
 * waiting on.
 *
 * Returns an empty page rather than throwing when the API cannot answer.
 * A sitemap is a hint: serving one that is missing its products is
 * recoverable on the next regeneration, and failing the route means
 * /sitemap.xml returns a 500 to every crawler until someone notices.
 */
export async function fetchSitemapProducts(
  offset: number,
  limit: number,
): Promise<SitemapPage> {
  try {
    const response = await fetch(
      `${API_BASE}/api/v1/sitemap/products?offset=${offset}&limit=${limit}`,
      { headers: { Accept: "application/json" }, cache: "no-store" },
    );
    if (!response.ok) return { total: 0, items: [] };
    return (await response.json()) as SitemapPage;
  } catch {
    return { total: 0, items: [] };
  }
}

/** Where an outbound click goes. Our endpoint logs it, then 302s to the shop. */
export function outboundUrl(variantId: number): string {
  return `${
    process.env.NEXT_PUBLIC_OUT_BASE_URL?.replace(/\/$/, "") ?? ""
  }/out/${variantId}`;
}
