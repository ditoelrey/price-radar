import type { Money, ProductDetail, ProductCard } from "@/lib/api";
import { listingHref } from "@/lib/navigation";
import {
  CURRENCY,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  SOCIAL_PROFILES,
  TRACKED_SHOPS,
  absolute,
} from "@/lib/site";

/**
 * Schema.org for a comparison site, where the shape of the claim matters.
 *
 * A shop marking up a `Product` says "I sell this at this price". We are
 * not a shop, and saying the same thing would be a lie that Google is good
 * at catching: an `Offer` whose `url` points at a page that does not take
 * payment is a structured-data violation, and a repeated one gets manual
 * action. So every offer here carries the *retailer* as its `seller` and
 * links to our comparison page, and the price band is an `AggregateOffer`
 * across shops rather than one price of ours.
 *
 * That shape is also the one an answer engine can use. "Where is this
 * jacket cheapest in Macedonia" is answered by `lowPrice`, `offerCount`
 * and a list of named sellers; it is not answered by a single number with
 * no provenance.
 *
 * Nothing in here is invented. A field we do not hold is left out, because
 * an absent property costs a rich result and a wrong one costs trust.
 */

/** The JSON-LD graph node type, loose enough not to fight the spec. */
export type JsonLd = Record<string, unknown>;

/**
 * Money as Schema.org wants it: a decimal string, no grouping, no symbol.
 *
 * MKD has no minor unit, so `amountMinor` is already denars -- but the
 * conversion is written out rather than assumed, because the day a
 * currency with cents arrives, a silent factor of 100 in a price is the
 * worst possible bug to ship.
 */
function priceString(money: Money): string {
  const value = money.amountMinor / 10 ** money.minorUnit;
  return value.toFixed(money.minorUnit);
}

/** Schema.org's availability URL for one of our three stock states. */
function availability(stock: string): string {
  if (stock === "IN_STOCK") return "https://schema.org/InStock";
  if (stock === "SOLD_OUT") return "https://schema.org/OutOfStock";
  // The shop publishes no availability at all. `InStock` would be a guess
  // and `OutOfStock` would be a guess that costs the shop a sale, so the
  // honest answer is the one that says we do not know.
  return "https://schema.org/LimitedAvailability";
}

export function organizationLd(): JsonLd {
  const sameAs = SOCIAL_PROFILES.map((p) => p.url).filter(Boolean);
  return {
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    url: SITE_URL,
    description: SITE_DESCRIPTION,
    // The 192px PNG rather than the SVG the tab uses.
    //
    // A logo in structured data is an image a search result may
    // render, and a raster of a known pixel size is the one thing
    // every consumer of it can handle. The SVG is still the favicon,
    // where being resolution-independent is the whole point.
    logo: absolute("/icons/icon-192.png"),
    areaServed: { "@type": "Country", name: "North Macedonia" },
    knowsAbout: TRACKED_SHOPS.map((shop) => shop.name),
    // Only once there is something true to say.
    //
    // `sameAs` is how an entity claims its own accounts, and naming
    // them is what stops a search engine attaching someone else's
    // page to this one. Emitting an empty array would not do that --
    // it asserts nothing, and the association is made from whatever
    // else can be found. So the property appears the day a real URL
    // is filled into `SOCIAL_PROFILES` and is absent until then.
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export function websiteLd(): JsonLd {
  return {
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    url: SITE_URL,
    name: SITE_NAME,
    description: SITE_DESCRIPTION,
    inLanguage: "mk",
    publisher: { "@id": `${SITE_URL}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/products?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

/** The trail, as the page's own breadcrumb renders it. */
export function breadcrumbLd(
  trail: ReadonlyArray<{ name: string; path: string }>,
): JsonLd {
  return {
    "@type": "BreadcrumbList",
    itemListElement: trail.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absolute(crumb.path),
    })),
  };
}

/**
 * One product, and the shops that sell it.
 *
 * `AggregateOffer` is the headline -- a band with a count, which is the
 * literal subject of the page -- and the individual offers sit under it so
 * that a reader can see which shop each end of the band belongs to.
 */
export function productLd(product: ProductDetail, url: string): JsonLd {
  const offers: JsonLd[] = [];
  for (const offer of product.offers) {
    // One entry per shop, not per size. Thirty sizes at one price is one
    // offer from that shop, and listing thirty would both bloat the
    // payload and misrepresent the market as thirty sellers.
    //
    // And the one chosen must be buyable where anything is, for the same
    // reason `rowsFor` picks that way on the page: the cheapest variant of
    // a jacket carried in fifteen sizes is routinely a sold-out one, and
    // marking the whole shop `OutOfStock` over it tells Google the offer
    // is dead while the page beside it shows a size in stock.
    const priced = offer.variants
      .filter((v) => v.price !== null)
      .sort(
        (a, b) => (a.price?.amountMinor ?? 0) - (b.price?.amountMinor ?? 0),
      );
    const cheapest =
      priced.find((v) => v.stock !== "SOLD_OUT") ?? priced[0];
    if (!cheapest?.price) continue;

    offers.push({
      "@type": "Offer",
      // Our comparison page, not the shop's. We do not sell this, and an
      // Offer url pointing at a page with no checkout is what gets a
      // comparison site penalised.
      url,
      priceCurrency: cheapest.price.currency,
      price: priceString(cheapest.price),
      availability: availability(cheapest.stock),
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: offer.merchantName },
    });
  }

  const node: JsonLd = {
    "@type": "Product",
    "@id": `${url}#product`,
    name: product.name,
    url,
    brand: { "@type": "Brand", name: product.brand },
    inLanguage: "mk",
  };

  // Absolute, always. Self-hosted photos arrive as `/media/...`, and a
  // relative `image` is the single commonest reason Google drops a Product
  // rich result -- it does not resolve them, it discards the field.
  if (product.imageUrl) node.image = absolute(product.imageUrl);
  if (product.mpn) node.mpn = product.mpn;
  if (product.categoryMk) node.category = product.categoryMk;
  if (product.colorway) node.color = product.colorway;
  // `sku` is ours, and saying so is the point: it is the identifier for
  // this comparison, not a code any one shop would recognise.
  node.sku = product.slug;

  if (product.lowestPrice && product.highestPrice && offers.length > 0) {
    node.offers = {
      "@type": "AggregateOffer",
      url,
      priceCurrency: product.lowestPrice.currency || CURRENCY,
      lowPrice: priceString(product.lowestPrice),
      highPrice: priceString(product.highestPrice),
      // Shops, not sizes: the number a shopper reads as "how many places
      // sell this".
      offerCount: product.merchantCount,
      offers,
    };
  }

  return node;
}

/**
 * A listing, as a page of items rather than a page of links.
 *
 * `ItemList` with positions, because the order is the site's whole claim:
 * these are sorted cheapest first, and a list that dropped the order would
 * be describing a different page.
 */
export function collectionLd(
  args: {
    name: string;
    description: string;
    url: string;
    items: ProductCard[];
    total: number;
  },
): JsonLd {
  return {
    "@type": "CollectionPage",
    "@id": `${args.url}#collection`,
    name: args.name,
    description: args.description,
    url: args.url,
    inLanguage: "mk",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: args.total,
      itemListOrder: "https://schema.org/ItemListOrderAscending",
      itemListElement: args.items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absolute(`/products/${item.slug}`),
        name: item.name,
      })),
    },
  };
}

/** The home page's own node, so the site has a described entry point. */
export function homeLd(): JsonLd {
  return {
    "@type": "WebPage",
    "@id": `${SITE_URL}/#webpage`,
    url: SITE_URL,
    name: SITE_NAME,
    description: SITE_DESCRIPTION,
    inLanguage: "mk",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Почетна",
          item: SITE_URL,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Сите попусти",
          item: absolute(listingHref({ kind: "all", sort: "savings" })),
        },
      ],
    },
  };
}

/**
 * Several nodes as one script.
 *
 * `@graph` rather than one `<script>` each, so the nodes can reference one
 * another by `@id` -- a product that says `isPartOf` the website is more
 * use to a parser than two unrelated blobs on the same page.
 */
export function graph(...nodes: JsonLd[]): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": nodes,
  });
}
