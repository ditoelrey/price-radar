import type { Metadata } from "next";

import { ProductCard } from "@/components/catalog/product-card";
import { DealCarousel } from "@/components/home/deal-carousel";
import { CrawlFreshness } from "@/components/home/crawl-freshness";
import { HeroSearch } from "@/components/home/hero-search";
import { SpreadCard } from "@/components/home/spread-card";
import {
  SavingsTabs,
  type SavingsTab,
} from "@/components/home/savings-tabs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { StructuredData } from "@/components/structured-data";
import { homeLd, organizationLd, websiteLd } from "@/lib/structured-data";
import {
  fetchFreshness,
  fetchShopCount,
  fetchSpreadDeal,
  searchProducts,
  type SpreadDeal,
} from "@/lib/api";
import { groupDigits } from "@/lib/format";
import { listingHref } from "@/lib/navigation";

export const dynamic = "force-dynamic";

/**
 * The home page's own canonical.
 *
 * Everything else inherits title and description from the root layout,
 * but a canonical cannot be inherited -- `metadataBase` resolves a
 * relative one, it does not invent it. Without this the origin's most
 * linked-to page was the only one shipping no `rel="canonical"`, which is
 * how `https://topcena.mk` and `https://topcena.mk/` and any tracking
 * parameter anyone pastes become separate pages to a crawler.
 */
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/**
 * The home page.
 *
 * It used to redirect to the footwear listing, on the reasoning that a
 * landing page only stands between a shopper and the prices. That holds
 * for a shopper who already knows what they want -- and they have the
 * search box -- but it threw away the one thing this site can say that no
 * shop can: that the same article costs 4 944 at one shop and 9 899 at
 * another. A listing of trainers does not say that. Three cards do.
 *
 * Everything on this page is a real figure from the catalogue. There is no
 * "updated today" strip, because the crawler does not run daily yet and the
 * one promise this site cannot afford to break is about prices being real.
 */

/**
 * The three verticals the comparison cards cover, and what to do when one
 * of them has nothing to compare.
 *
 * A card needs a product two shops both carry at two different prices.
 * Footwear has 1 433 of those and fragrance 79, so the fallback is real
 * rather than defensive: Опрема stands in when Парфеми has none.
 */
const SPREAD_SLOTS: ReadonlyArray<{ kind: string; fallback?: string }> = [
  { kind: "footwear" },
  { kind: "apparel" },
  { kind: "fragrance", fallback: "accessory" },
];

const DEAL_TABS: ReadonlyArray<{
  id: string;
  label: string;
  kind: string;
  gender?: string;
}> = [
  { id: "all", label: "Сите", kind: "all" },
  { id: "footwear", label: "Обувки", kind: "footwear" },
  { id: "apparel", label: "Облека", kind: "apparel" },
  { id: "kids", label: "Деца", kind: "all", gender: "kids" },
  { id: "fragrance", label: "Парфеми", kind: "fragrance" },
];

export default async function Home() {
  // One round of requests, all of it in parallel: three comparison cards,
  // five tabs of deals, and the two figures the trust strip is allowed to
  // claim. Nothing here waits on anything else.
  const [spreads, deals, total, merchants, lastCheckedAt] =
    await Promise.all([
    Promise.all(
      SPREAD_SLOTS.map(async (slot) => {
        const found = await fetchSpreadDeal(slot.kind);
        return found ?? (slot.fallback
          ? await fetchSpreadDeal(slot.fallback)
          : null);
      }),
    ),
    Promise.all(
      DEAL_TABS.map(async (tab) => ({
        tab,
        page: await searchProducts({
          kind: tab.kind,
          gender: tab.gender,
          sort: "savings",
          pageSize: 12,
        }),
      })),
    ),
    searchProducts({ kind: "all", pageSize: 1 }),
    fetchShopCount(),
    fetchFreshness(),
  ]);

  const cards = spreads.filter((deal): deal is SpreadDeal => deal !== null);
  // Biggest gap first on a phone. Only the top row there is certain to be
  // read, and 10.150 denars is a better thing to lead with than 4.955 --
  // but the desktop grid shows all three at once, where the menu's own
  // order reads better than a ranking. So the rank travels as a CSS
  // `order` the grid ignores, rather than as a different array.
  const mobileOrder = new Map(
    [...cards]
      .sort(
        (a, b) =>
          (b.spread?.amountMinor ?? 0) - (a.spread?.amountMinor ?? 0),
      )
      .map((deal, index) => [deal.slug, index + 1]),
  );
  // The grid is built here, on the server, and handed to the tab strip as
  // finished markup. Rendering it inside that client component instead put
  // `formatMoney` on both sides of the hydration boundary, where the two
  // sides disagree about Macedonian number grouping -- see the note in
  // `SavingsTabs`.
  const tabs: SavingsTab[] = deals
    .filter(({ page }) => page.items.length > 0)
    .map(({ tab, page }) => ({
      id: tab.id,
      label: tab.label,
      href: listingHref({
        kind: tab.kind,
        gender: tab.gender,
        sort: "savings",
      }),
      panel: (
        <DealCarousel>
          {page.items.map((product) => (
            // Four across on a desktop, and on a phone a card and a bit --
            // 46 percent leaves the next one visibly cut by the right
            // edge, which is what tells a thumb the row moves. The floor
            // keeps a card readable on a 320px screen.
            <div
              key={product.slug}
              className="w-[46%] min-w-[165px] shrink-0 snap-start md:w-[calc((100%-27px)/4)]"
            >
              <ProductCard product={product} showSaving />
            </div>
          ))}
        </DealCarousel>
      ),
    }));

  return (
    <div className="flex min-h-screen flex-col">
      {/* The site's identity, said once on the page that is most often
          the one an answer engine lands on first. WebSite carries the
          SearchAction, which is what lets a search box for this site
          appear in a result. */}
      <StructuredData nodes={[organizationLd(), websiteLd(), homeLd()]} />
      <SiteHeader />

      <main className="flex-1">
        {/* ---------------------------------------------------- the hero */}
        {/* Two decorative layers under the content, both pure paint:
            a pair of brand-coloured lights either side of the search
            box, and a dot grid masked so it dissolves before it
            reaches the edges. No image and no request, which is the
            constraint that matters here -- the LCP element is the
            headline, and nothing added for looks should queue in
            front of it.

            `aria-hidden` and `pointer-events-none` on both: they are
            texture, not content, and the search field sits on top of
            them. The content div takes `relative` so it paints above
            without anyone needing a z-index. */}
        <section className="relative border-b bg-gradient-to-b from-price-muted/60 to-background">
          <div
            aria-hidden
            className="hero-ambient pointer-events-none absolute inset-0"
          />
          <div
            aria-hidden
            className="hero-grid pointer-events-none absolute inset-0"
          />
          <div className="relative mx-auto w-full max-w-3xl px-4 py-10 text-center sm:px-6 sm:py-14">
            <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">
              Сите цени на едно место.{" "}
              <br className="hidden sm:inline" />
              <span className="text-price">Најниската прва.</span>
            </h1>

            <HeroSearch />

            {/* Three figures now, all three counted rather than claimed.

                This used to say, in a comment here, that there was
                deliberately no freshness claim because the crawler was
                not on a daily schedule and a site about honest prices
                cannot open with a date it cannot keep. The crawler runs
                at 02:00 nightly now, so the date is keepable -- and it
                is the one claim on this page a shop cannot make.

                It is still allowed to be absent: `fetchFreshness`
                answers null on any failure and the component renders
                nothing, so the strip loses a clause rather than the
                page losing a render. */}
            <p className="mt-6 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
              <CrawlFreshness iso={lastCheckedAt}>
                <span>
                  <span className="tnum font-semibold text-foreground">
                    {groupDigits(total.total ?? total.items.length, 0)}
                  </span>{" "}
                  производи
                </span>
                <span aria-hidden>·</span>
                <span>
                  <span className="tnum font-semibold text-foreground">
                    {merchants}
                  </span>{" "}
                  продавници
                </span>
              </CrawlFreshness>
            </p>
          </div>
        </section>

        <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
          {/* ------------------------------------------- the banner slot */}
          {/* Empty and labelled, rather than absent. A slot that only
              appears once it is sold is a slot nobody has seen the shape
              of; this one holds its space in both layouts so a partner's
              artwork can be checked against the page before it runs. */}
          <section aria-label="Спонзорирано">
            <div className="relative grid aspect-[350/110] w-full place-items-center overflow-hidden rounded-lg border border-dashed bg-muted/30 sm:aspect-[1200/180]">
              <span className="absolute left-2 top-2 rounded bg-background/80 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Спонзорирано
              </span>
              <span className="text-xs text-muted-foreground">
                Простор за рекламен банер
              </span>
            </div>
          </section>

          {/* ------------------------------------- the comparison cards */}
          {cards.length > 0 && (
            <section>
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
                  Производи со најголема разлика во цена
                </h2>
              </div>
              <p className="mb-4 text-sm text-muted-foreground">
                Ист производ, различна цена. Споредбата прави разлика.
              </p>
              {/* A column that becomes a grid. The column is what lets
                  `order` reshuffle the rows on a phone; inside the grid
                  every card goes back to document order, which on a
                  desktop is the order of the menu above. */}
              <div className="flex flex-col gap-3 md:grid md:grid-cols-3 md:gap-4">
                {cards.map((deal) => (
                  <SpreadCard
                    key={deal.slug}
                    deal={deal}
                    order={mobileOrder.get(deal.slug)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* --------------------------------------------- the deals rail */}
          <SavingsTabs tabs={tabs} />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
