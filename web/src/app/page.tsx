import Link from "next/link";
import { Search } from "lucide-react";

import { ProductCard } from "@/components/catalog/product-card";
import { DealCarousel } from "@/components/home/deal-carousel";
import { SpreadCard } from "@/components/home/spread-card";
import {
  SavingsTabs,
  type SavingsTab,
} from "@/components/home/savings-tabs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import {
  fetchShopCount,
  fetchSpreadDeal,
  searchProducts,
  type SpreadDeal,
} from "@/lib/api";
import { groupDigits } from "@/lib/format";
import { listingHref } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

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

/** The words on a chip are also the query it runs. */
const QUICK_SEARCHES = [
  "Nike Air Force",
  "Adidas Samba",
  "Versace Eros",
  "New Balance",
  "Puma",
];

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
  const [spreads, deals, total, merchants] = await Promise.all([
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
  ]);

  const cards = spreads.filter((deal): deal is SpreadDeal => deal !== null);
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
      <SiteHeader />

      <main className="flex-1">
        {/* ---------------------------------------------------- the hero */}
        <section className="border-b bg-gradient-to-b from-price-muted/60 to-background">
          <div className="mx-auto w-full max-w-3xl px-4 py-10 text-center sm:px-6 sm:py-14">
            <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">
              Сите цени на едно место.{" "}
              {/* The claim and the promise, split so the second half can
                  carry the accent and survive a line break on a phone. */}
              <span className="text-price">Најниската прва.</span>
            </h1>

            <form action="/products" className="relative mx-auto mt-6 max-w-2xl">
              {/* The search covers the whole catalogue; without this the
                  API would answer "Versace" with footwear alone. */}
              <input type="hidden" name="kind" value="all" />
              <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                name="q"
                autoComplete="off"
                placeholder="Барај патики, облека, парфеми или бренд…"
                aria-label="Пребарај производи"
                className={cn(
                  "h-12 w-full rounded-full border border-input bg-background pl-12 pr-28 text-sm shadow-sm sm:h-14 sm:text-base",
                  "placeholder:text-muted-foreground focus-visible:outline-none",
                  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
                )}
              />
              <button
                type="submit"
                className="absolute right-1.5 top-1/2 h-9 -translate-y-1/2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 sm:h-11"
              >
                Барај
              </button>
            </form>

            {/* Not labelled as examples. They are the five things most
                often typed into this box, and a shopper who taps one has
                searched rather than read an instruction. */}
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {QUICK_SEARCHES.map((term) => (
                <Link
                  key={term}
                  href={listingHref({ kind: "all", q: term })}
                  className="rounded-full border border-input bg-background px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
                >
                  {term}
                </Link>
              ))}
            </div>

            {/* Two figures, both counted from the database on this request.
                Deliberately no freshness claim: the crawler is not on a
                daily schedule yet, and a site about honest prices cannot
                open with a date it cannot keep. */}
            <p className="mt-6 text-xs text-muted-foreground">
              <span className="tnum font-semibold text-foreground">
                {groupDigits(total.total ?? total.items.length, 0)}
              </span>{" "}
              производи ·{" "}
              <span className="tnum font-semibold text-foreground">
                {merchants}
              </span>{" "}
              продавници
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
                  Најголема разлика меѓу продавниците
                </h2>
              </div>
              <p className="mb-4 text-sm text-muted-foreground">
                Ист производ, различна цена. Толку чини да не споредите.
              </p>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {cards.map((deal) => (
                  <SpreadCard key={deal.slug} deal={deal} />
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
